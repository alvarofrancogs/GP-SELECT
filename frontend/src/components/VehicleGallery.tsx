import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { VehicleImage } from '../types/vehicle';
import { useLanguage } from '../i18n/useLanguage';
import { useGalleryVideo, useHalfVisible } from '../hooks/usePreviewVideo';
import { isSlowConnection, photoSize, preloadPhoto, useDecodedPhoto } from '../lib/vehiclePreload';
import { PhotoFrame, VehiclePhoto } from './VehiclePhoto';

const STRIP = '(max-width: 767px)';
/** Finger or mouse travel beyond this is a swipe or a drag, not a tap on the photo. */
const TAP = 10;

/** The card-size copy never changes when the detail arrives, so it identifies a photo (and its slide). */
const smallOf = (image: VehicleImage) => image.smallSrc ?? image.src;
/** The full-size copy, when there is one beside the card-size one. */
const fullOf = (image: VehicleImage) => image.smallSrc && image.smallSrc !== image.src ? image.src : undefined;

const idle = () => new Promise<void>((resolve) => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => resolve(), { timeout: 2000 });
  else window.setTimeout(resolve, 200);
});

/** A seek before the metadata is loaded is dropped: wait for it (and ask for it) when it is missing. */
function whenReady(video: HTMLVideoElement, run: () => void) {
  if (video.readyState >= 1) { run(); return () => {}; }
  video.addEventListener('loadedmetadata', run, { once: true });
  video.preload = 'auto';
  video.load();
  return () => video.removeEventListener('loadedmetadata', run);
}

export function VehicleGallery({ images, name, video = null, travelling = false }: {
  images: VehicleImage[]; name: string; video?: string | null; travelling?: boolean;
}) {
  const { copy } = useLanguage();
  const text = copy.vehicles;
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const fail = useCallback((src: string) => setFailed((previous) => previous.has(src) ? previous : new Set(previous).add(src)), []);
  const strip = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogVideo = useRef<HTMLVideoElement>(null);
  // With a video, images[0] is its poster: slide 0 plays the video and the photos follow.
  const [failedVideo, setFailedVideo] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const hasVideo = Boolean(video) && failedVideo !== video;
  const playing = hasVideo && active === 0;
  // The inline video stays quiet while the dialog is open: the dialog owns playback then.
  // `held`: the video was paused in the dialog, so closing it must not restart the inline one.
  const [held, setHeld] = useState(false);
  // The slide plays only while at least half of the gallery is on screen. A video the visitor paused stays paused
  // when it scrolls back into view.
  const visible = useHalfVisible(strip, () => {
    if (videoRef.current?.paused && !dialog.current?.open) setHeld(true);
  });
  const { videoRef } = useGalleryVideo(playing && !dialogOpen && !held && visible);
  const startOnOpen = useRef(false);
  const wasPlaying = useRef(false);
  const seeked = useRef(false);
  // The pending wait for metadata: it must not fire after the dialog closed or the slide changed.
  const pending = useRef<() => void>(() => {});
  const cancelPending = () => { pending.current(); pending.current = () => {}; };
  useEffect(() => () => pending.current(), []);
  const handBack = useRef<{ time: number; muted: boolean; playing: boolean } | null>(null);
  const current = images[active] ?? images[0];
  // Every slide has its card-size photo. The full-size one is for the visible slide, then its neighbours (and a
  // slide keeps it), then the rest one at a time while the browser is idle.
  const around = (index: number) => [index - 1, index, index + 1].map((i) => (i + images.length) % images.length);
  const [reached, setReached] = useState(() => new Set(around(0)));
  // The detail may bring another set of photos than the list did: stay on the same one, or on the nearest place.
  const keys = images.map(smallOf).join('\n');
  const [seenKeys, setSeenKeys] = useState(keys);
  if (seenKeys !== keys) {
    const url = seenKeys.split('\n')[active];
    const same = images.findIndex((image) => smallOf(image) === url);
    const index = same >= 0 ? same : Math.max(0, Math.min(active, images.length - 1));
    setSeenKeys(keys);
    setActive(index);
    setReached(new Set(around(index)));
  }
  const stripKeys = useRef(keys);
  useLayoutEffect(() => {
    if (stripKeys.current === seenKeys) return;
    stripKeys.current = seenKeys;
    if (window.matchMedia(STRIP).matches && strip.current) strip.current.scrollTo({ left: active * strip.current.clientWidth, behavior: 'instant' });
  }, [seenKeys, active]);
  const fulls = images.map((image) => fullOf(image) ?? '').join('\n');
  // The list of photos whose visible one is already in: until then the neighbours wait.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  useEffect(() => {
    let stopped = false;
    const urls = fulls.split('\n');
    const get = (step: number, priority: 'high' | 'low' | 'auto') => {
      const url = urls[(active + step + urls.length) % urls.length];
      return url ? preloadPhoto(url, priority).catch(() => {}) : Promise.resolve();
    };
    void (async () => {
      await get(0, 'high');
      if (stopped) return;
      setOpenedFor(fulls);
      await Promise.all([get(1, 'auto'), get(-1, 'auto')]);
      if (isSlowConnection()) return;
      for (let step = 2; step < urls.length - 1; step++) {
        await idle();
        if (stopped) return;
        await get(step, 'low');
      }
    })();
    return () => { stopped = true; };
  }, [active, fulls]);
  // The video's poster is the same photo the catalogue showed, then the full-size one.
  const poster = useDecodedPhoto(images[0] && fullOf(images[0]), 'high').ready ? images[0].src : images[0] && smallOf(images[0]);
  // A tap on the photo opens it enlarged; a swipe or a drag does not.
  const press = useRef<{ x: number; y: number } | null>(null);
  const down = (event: PointerEvent) => { press.current = event.isPrimary ? { x: event.clientX, y: event.clientY } : null; };
  const enlargeButton = useRef<HTMLButtonElement>(null);
  // Enlarged, a horizontal swipe pages the photos (touch only, and not while pinch-zoomed or on the video).
  function swipe(event: PointerEvent) {
    const from = press.current;
    press.current = null;
    if (!from || event.pointerType === 'mouse' || (window.visualViewport?.scale ?? 1) > 1.01) return;
    const x = event.clientX - from.x;
    if (images.length > 1 && Math.abs(x) > 40 && Math.abs(x) > 1.5 * Math.abs(event.clientY - from.y)) select(active + (x < 0 ? 1 : -1));
  }

  function show(index: number) {
    cancelPending();
    setActive(index);
    setHeld(false);
    setReached((previous) => around(index).every((i) => previous.has(i)) ? previous : new Set([...previous, ...around(index)]));
  }
  function select(index: number) {
    const next = (index + images.length) % images.length;
    show(next);
    if (window.matchMedia(STRIP).matches && strip.current) {
      // The strip uses native scrolling; paging never moves the document vertically.
      strip.current.scrollTo({ left: next * strip.current.clientWidth, behavior: 'instant' });
    }
  }
  // Wider screens stack the photos without scrolling: entering the strip (a phone turned upright) shows the active one.
  useEffect(() => {
    const phone = window.matchMedia(STRIP);
    const sync = () => {
      if (phone.matches && strip.current) strip.current.scrollTo({ left: active * strip.current.clientWidth, behavior: 'instant' });
    };
    phone.addEventListener('change', sync);
    return () => phone.removeEventListener('change', sync);
  }, [active]);
  // The enlarged video continues where the inline one is, and starts only if the inline one was playing.
  function openDialog() {
    const inline = videoRef.current;
    cancelPending();
    wasPlaying.current = playing && Boolean(inline) && !inline!.paused;
    startOnOpen.current = wasPlaying.current;
    inline?.pause();
    setDialogOpen(true);
    dialog.current?.showModal();
  }
  function onDialogClose() {
    const enlarged = dialogVideo.current;
    const inline = videoRef.current;
    cancelPending();
    if (enlarged && inline) {
      // Without metadata the dialog never took over: the inline video keeps its own time and state.
      handBack.current = seeked.current
        ? { time: enlarged.currentTime, muted: enlarged.muted, playing: !enlarged.paused }
        : { time: inline.currentTime, muted: inline.muted, playing: wasPlaying.current };
      setHeld(!handBack.current.playing);
      enlarged.pause();
    }
    setDialogOpen(false);
    enlargeButton.current?.focus({ preventScroll: true });
  }
  // Runs after useGalleryVideo's own effect, so the dialog's state wins over its autoplay.
  useEffect(() => {
    const inline = videoRef.current;
    const enlarged = dialogVideo.current;
    if (dialogOpen && enlarged && inline) {
      const { muted, currentTime } = inline;
      const start = startOnOpen.current;
      startOnOpen.current = false;
      enlarged.muted = muted;
      cancelPending();
      seeked.current = false;
      pending.current = whenReady(enlarged, () => {
        seeked.current = true;
        enlarged.currentTime = currentTime;
        if (start) void enlarged.play().catch(() => {});
      });
    } else if (!dialogOpen && handBack.current && inline) {
      const { time, muted, playing: resume } = handBack.current;
      handBack.current = null;
      inline.muted = muted;
      cancelPending();
      pending.current = whenReady(inline, () => {
        inline.currentTime = time;
        if (resume) void inline.play().catch(() => {});
        else inline.pause();
      });
    }
  }, [dialogOpen, playing, videoRef]);
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.target instanceof HTMLVideoElement) return; // native keyboard seeking
    event.preventDefault();
    select(active + (event.key === 'ArrowRight' ? 1 : -1));
  }
  if (!current) return <div className="vehicle-media-empty type-ui">{text.noImage}</div>;
  return <section className="vehicle-gallery" aria-label={text.gallery} onKeyDown={onKeyDown}>
    <div className="vehicle-gallery__stage" ref={strip} tabIndex={0} aria-label={text.gallery}
      onScroll={(event) => {
        if (!window.matchMedia(STRIP).matches) return;
        const element = event.currentTarget;
        const index = Math.round(element.scrollLeft / element.clientWidth);
        // A scroll that stays on the current slide must not undo a pause.
        if (index >= 0 && index < images.length && index !== active) show(index);
      }}>
      {images.map((image, index) => {
        const small = smallOf(image);
        const isVideo = index === 0 && hasVideo;
        const zoom = !isVideo && !failed.has(small);
        // Only the cover is on the catalogue card: going back from another photo, the page just crossfades.
        const shared = travelling && index === active && index === 0;
        return <figure key={`${small}-${index}`} className={`vehicle-gallery__slide${index === active ? ' is-active' : ''}${zoom ? ' is-zoomable' : ''}`}
          onPointerDown={zoom ? down : undefined}
          onClick={zoom ? (event) => {
            const from = press.current;
            if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > TAP) return;
            openDialog();
          } : undefined}>
          {isVideo ? <PhotoFrame size={photoSize(small)} shared={shared}>
            <video ref={videoRef} src={video!} poster={poster} controls={!shared} muted playsInline loop preload="metadata" onError={() => setFailedVideo(video)}
              aria-label={`${text.video} · ${name}`} width={image.width ?? 1500} height={image.height ?? 1000} />
          </PhotoFrame>
          : failed.has(small) ? <div className="vehicle-media-empty type-ui">{text.noImage}</div>
          // Without a card-size copy (admin preview) the photo is the full one: only for the slides around the visitor.
          : !image.smallSrc && index !== active && !reached.has(index) ? <span className="vehicle-photo" />
          : <VehiclePhoto small={small} full={fullOf(image)} load={index === active || (reached.has(index) && openedFor === fulls)}
            priority={index === active ? 'high' : 'low'} shared={shared} onError={() => fail(small)}
            alt={image.temporary ? '' : image.alt ?? `${name} · ${index + 1}`} />}
        </figure>;
      })}
    </div>
    <div className="vehicle-gallery__caption type-ui">
      <p>{current.temporary ? copy.common.temporaryAsset : name}</p>
      <button type="button" ref={enlargeButton} className="editorial-link" disabled={failed.has(smallOf(current))} onClick={openDialog}>{text.enlarge}<span aria-hidden="true">→</span></button>
    </div>
    <div className="vehicle-gallery__controls type-ui">
      <button type="button" disabled={images.length < 2} aria-label={text.previous} onClick={() => select(active - 1)}>←</button>
      <p className="type-numeric" aria-live="polite" aria-atomic="true">{active + 1} / {images.length}</p>
      <button type="button" disabled={images.length < 2} aria-label={text.next} onClick={() => select(active + 1)}>→</button>
    </div>
    {images.length > 1 ? <div className="vehicle-gallery__thumbnails">{images.map((image, index) =>
      <button type="button" key={`${smallOf(image)}-${index}`} data-video={hasVideo && index === 0 ? '' : undefined} aria-current={active === index ? 'true' : undefined}
        aria-label={hasVideo && index === 0 ? text.video : `${text.image} ${index + 1}`} onClick={() => select(index)}>
        <img src={smallOf(image)} alt="" width={image.width ?? 150} height={image.height ?? 100} loading="lazy"
          onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} />
        {hasVideo && index === 0 ? <span className="vehicle-gallery__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg></span> : null}
      </button>)}</div> : null}
    <dialog className="vehicle-gallery__dialog" ref={dialog} aria-label={`${text.gallery} · ${name}`} onClose={onDialogClose}>
      <div className="vehicle-gallery__dialog-top type-ui"><p>{name}</p><button type="button" className="editorial-link" autoFocus onClick={() => dialog.current?.close()}>{text.close} ×</button></div>
      {playing && video ? <video ref={dialogVideo} className="vehicle-gallery__media" src={video} poster={poster} controls muted playsInline loop preload="none" aria-label={`${text.video} · ${name}`} />
      : <div className="vehicle-gallery__media" onPointerDown={down} onPointerUp={swipe} onPointerCancel={() => { press.current = null; }}>
        {!dialogOpen ? null : failed.has(smallOf(current)) ? <div className="vehicle-media-empty type-ui">{text.noImage}</div>
        : <VehiclePhoto key={smallOf(current)} small={smallOf(current)} full={fullOf(current)} priority="high" onError={() => fail(smallOf(current))}
          alt={current.temporary ? copy.common.temporaryAsset : current.alt ?? name} />}
      </div>}
      {current.temporary ? <p className="type-ui">{copy.common.temporaryAsset}</p> : null}
      <div className="vehicle-gallery__controls type-ui"><button type="button" aria-label={text.previous} disabled={images.length < 2} onClick={() => select(active - 1)}>←</button><p className="type-numeric" aria-live="polite">{active + 1} / {images.length}</p><button type="button" aria-label={text.next} disabled={images.length < 2} onClick={() => select(active + 1)}>→</button></div>
    </dialog>
  </section>;
}
