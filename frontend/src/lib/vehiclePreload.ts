import { useEffect, useState } from 'react';
import { cachedVehicle, getVehicle } from '../services/vehicles';

type Priority = 'high' | 'low' | 'auto';
type Size = { width: number; height: number };

/** Decoded photos held on to; older ones are left to the browser's own cache. */
const KEPT = 12;
// Downloading or ready to paint, least recently asked for first.
const photos = new Map<string, { image: HTMLImageElement; done: Promise<void>; ready: boolean; cancel: () => void }>();
// The shape of every photo seen: its frame is known before it is painted again, even once it is no longer held.
const sizes = new Map<string, Size>();

export const photoSize = (url: string): Size | undefined => sizes.get(url);
export function notePhotoSize(image: HTMLImageElement): Size | undefined {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) return;
  const size = { width, height };
  sizes.set(image.getAttribute('src')!, size);
  return size;
}

/** Resolves once the loaded image can be painted in one go. Safari may reject decode() for a large photo
    that loaded correctly: that one counts too. */
function decode(image: HTMLImageElement): Promise<void> {
  if (typeof image.decode !== 'function') return Promise.resolve();
  return image.decode().catch((error: unknown) => {
    if (!image.complete || !image.naturalWidth) throw error;
  });
}

function trim() {
  for (const [url, photo] of photos) {
    if (photos.size <= KEPT) return;
    if (photo.ready) photos.delete(url);
  }
}

/** Downloads and decodes a photo once; asking again for the same one waits for the first. */
export function preloadPhoto(url: string, priority: Priority = 'auto'): Promise<void> {
  const known = photos.get(url);
  if (known) {
    photos.delete(url);
    photos.set(url, known);
    return known.done;
  }
  const image = new Image();
  image.fetchPriority = priority;
  let cancel = () => {};
  const done = new Promise<void>((resolve, reject) => {
    // Forgotten at once, so a later request (even one in this same task) starts again.
    const fail = () => {
      if (photos.get(url)?.image === image) photos.delete(url);
      reject(new Error(`Photo not loaded: ${url}`));
    };
    cancel = () => {
      image.onload = image.onerror = null;
      // An <img> on screen with the same address keeps its download.
      image.src = '';
      fail();
    };
    image.onload = () => {
      decode(image).then(() => {
        const photo = photos.get(url);
        if (photo?.image === image) {
          photo.ready = true;
          notePhotoSize(image);
          trim();
        }
        resolve();
      }, fail);
    };
    image.onerror = fail;
    image.src = url;
  });
  photos.set(url, { image, done, ready: false, cancel });
  // Cancelled ones may have nobody waiting.
  done.catch(() => {});
  return done;
}

function cancelPhoto(url: string) {
  const photo = photos.get(url);
  if (photo && !photo.ready) photo.cancel();
}

/** Ref of a catalogue cover: an <img> taken off the page goes on downloading unless told to stop. */
export function stopWhenRemoved(image: HTMLImageElement) {
  // Looked at once the removal is done (React lets go of the ref just before).
  return () => queueMicrotask(() => { if (!image.isConnected && !image.complete) image.src = ''; });
}

/** Whether a photo can be painted whole now, asking for it if not. `fade`: it had to be waited for. */
export function useDecodedPhoto(url: string | undefined, priority: Priority = 'auto') {
  const [arrived, setArrived] = useState<{ url: string; fade: boolean } | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const fade = !photos.get(url)?.ready;
    preloadPhoto(url, priority).then(() => { if (live) setArrived({ url, fade }); }, () => { if (live) setBroken(url); });
    return () => { live = false; };
  }, [url, priority]);
  const here = Boolean(url) && arrived?.url === url;
  return { ready: Boolean(url) && (here || Boolean(photos.get(url!)?.ready)), fade: here && arrived!.fade, failed: Boolean(url) && broken === url };
}

/** Data saver or a 2G/3G connection: nothing is downloaded ahead of being asked for. */
export function isSlowConnection(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData) || /2g|3g/.test(connection?.effectiveType ?? '');
}

/** The queue only needs a car's photo addresses: what was already read will do. */
function queuedVehicle(slug: string, signal: AbortSignal) {
  const known = cachedVehicle(slug);
  return known ? Promise.resolve(known) : getVehicle(slug, signal);
}

// Cars whose data or first photo is on its way.
const jobs = new Map<string, { controller: AbortController; photo?: string; done?: Promise<void> }>();
/** The car opened from the catalogue: leaving cancels everything but what it needs. */
let opened = '';

/** The car's data and its first full-size photo, ahead of the page that shows them. */
function loadCar(slug: string, priority: Priority, read: typeof queuedVehicle = getVehicle): Promise<void> {
  const running = jobs.get(slug);
  if (running) return running.done!;
  const job: { controller: AbortController; photo?: string; done?: Promise<void> } = { controller: new AbortController() };
  jobs.set(slug, job);
  job.done = read(slug, job.controller.signal).then((vehicle) => {
    const cover = vehicle?.images?.[0];
    // Without a card size (older API) the only photo is already the cover.
    if (job.controller.signal.aborted || !cover?.smallSrc) return;
    job.photo = cover.src;
    return preloadPhoto(cover.src, priority);
  }).catch(() => { /* The vehicle page asks again and reports it. */ })
    .then(() => { if (jobs.get(slug) === job) jobs.delete(slug); });
  return job.done;
}

/** Pointer, focus or touch on a car's link: it jumps the queue. */
export function preloadVehicle(slug: string): Promise<void> {
  return loadCar(slug, 'auto');
}

/** The car's link is followed: leaving the catalogue must not cancel its downloads. */
export function openVehicle(slug: string): void {
  opened = slug;
  void preloadVehicle(slug);
}

const AT_ONCE = 2;
/** Small photos of a gallery downloading together, once everything ahead of them is in. */
const SMALL_AT_ONCE = 4;

/** How far a car's card is from the screen; cars whose card is not on the page yet come last, in list order. */
function distance(slug: string): number {
  const rect = document.querySelector(`[data-vehicle="${slug}"]`)?.getBoundingClientRect();
  if (!rect) return Number.MAX_SAFE_INTEGER;
  return Math.max(0, rect.top - window.innerHeight, -rect.bottom);
}

/** The one nearest to the screen, taken out of the set. */
function takeNearest(slugs: Set<string>): string {
  let slug = '';
  let best = Infinity;
  for (const candidate of slugs) {
    const away = distance(candidate);
    if (away < best) { slug = candidate; best = away; }
  }
  slugs.delete(slug);
  return slug;
}

/** Downloads a photo for the browser's cache only: decoding dozens nobody may look at would waste a phone's memory. */
function fetchPhoto(url: string, cancels: Set<() => void>): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    const end = () => { cancels.delete(cancel); image.onload = image.onerror = null; resolve(); };
    const cancel = () => { end(); image.src = ''; };
    cancels.add(cancel);
    image.fetchPriority = 'low';
    image.onload = image.onerror = end;
    image.src = url;
  });
}

/** On the catalogue: every cover at once; when those are in, each car's data and full-size cover, two at a time; and
    last, the card-size copy of all its other photos, so a gallery is complete when it opens. Always the car nearest
    to the screen first. Returns the way to stop it. */
export function preloadCatalogue(cars: { slug: string; cover: string | null }[]): () => void {
  let stopped = false;
  let running = 0;
  const leaving = new AbortController();
  const cancels = new Set<() => void>();
  const waiting = new Set(cars.map((car) => car.slug));
  const galleries = new Set(waiting);
  // The first row ahead of the rest.
  const covers = cars.map((car, index) => car.cover ? preloadPhoto(car.cover, index < 3 ? 'high' : 'auto') : null);

  async function rest() {
    while (!stopped && galleries.size) {
      const vehicle = await queuedVehicle(takeNearest(galleries), leaving.signal).catch(() => null);
      const small = vehicle?.images?.slice(1).flatMap((image) => image.smallSrc ?? []) ?? [];
      const one = async () => { while (!stopped && small.length) await fetchPhoto(small.shift()!, cancels); };
      await Promise.all(Array.from({ length: SMALL_AT_ONCE }, one));
    }
  }

  function next() {
    if (stopped) return;
    if (!waiting.size) {
      if (!running) void rest();
      return;
    }
    running += 1;
    void loadCar(takeNearest(waiting), 'low', queuedVehicle).then(() => { running -= 1; next(); });
  }

  void Promise.allSettled(covers).then(() => {
    if (!isSlowConnection()) for (let i = 0; i < AT_ONCE; i++) next();
  });
  return () => {
    stopped = true;
    // The page that opens now asks for its own photos: what else is still coming would only compete with them.
    leaving.abort();
    for (const cancel of cancels) cancel();
    for (const car of cars) if (car.cover && car.slug !== opened) cancelPhoto(car.cover);
    for (const [slug, job] of jobs) {
      if (slug === opened) continue;
      jobs.delete(slug);
      job.controller.abort();
      if (job.photo) cancelPhoto(job.photo);
    }
    opened = '';
  };
}
