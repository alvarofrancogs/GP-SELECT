/** A car's photo travels between its catalogue card and its page. The route changes at once, and before the new page
    is painted its own photo is put where the old one was and animated home (FLIP): transform on the compositor, plus
    clip-path where the card crops what the page shows whole. No View Transition: iOS drew its layers shifted by the
    scroll for a frame, and it froze the page to take its snapshots. */
import { notePhotoSize } from './vehiclePreload';

type Box = { left: number; top: number; width: number; height: number };
/** Where the whole picture is drawn, and the part of it that shows (less when the card crops it). */
type Shot = { picture: Box; shown: Box };
type Side = 'card' | 'car';

const DURATION = 480;
const FADE = 200;
// Leaves gently: the site's --ease-out jumped up to 65 px in its first frame on long flights.
const EASE = 'cubic-bezier(.4, 0, .1, 1)';

let tapped: string | null = null;
// The photo of the page being left. It lasts only until the page arriving in the same commit takes it.
let departure: (Shot & { from: Side; slug: string; src: string }) | null = null;
// The browser animated this history step itself (iOS edge swipe): nothing of ours on top of it.
let swiped = false;
// The header had slid away when the visitor left: the new page's one slides back instead of popping in.
let headerAway = false;

const noteHeader = () => { headerAway = Boolean(document.querySelector('.site-header[data-hidden]')); };
if (typeof window !== 'undefined') {
  window.addEventListener('click', () => { swiped = false; noteHeader(); }, true);
  window.addEventListener('popstate', (event) => {
    swiped = Boolean((event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition);
    noteHeader();
  });
}

const cardImage = (slug: string) => document.querySelector<HTMLElement>(`[data-vehicle="${slug}"] img`);
/** The gallery's photo frame; `cover`: only if it is the photo the card shows that is open. */
const galleryFrame = (cover = false) => document.querySelector<HTMLElement>(
  `.vehicle-gallery__slide.is-active${cover ? ':first-child' : ''} .vehicle-photo__frame`);

function measure(element: HTMLElement): Shot {
  const outer = element.getBoundingClientRect();
  if (!(element instanceof HTMLImageElement)) return { picture: outer, shown: outer };
  const style = getComputedStyle(element);
  const pad = (value: string) => parseFloat(value) || 0;
  const left = outer.left + pad(style.paddingLeft);
  const top = outer.top + pad(style.paddingTop);
  const width = outer.width - pad(style.paddingLeft) - pad(style.paddingRight);
  const height = outer.height - pad(style.paddingTop) - pad(style.paddingBottom);
  const box = { left, top, width, height };
  const { naturalWidth, naturalHeight } = element;
  const fit = style.objectFit;
  if ((fit !== 'cover' && fit !== 'contain') || !naturalWidth || !naturalHeight) return { picture: box, shown: box };
  const scale = (fit === 'cover' ? Math.max : Math.min)(width / naturalWidth, height / naturalHeight);
  const picture = {
    width: naturalWidth * scale, height: naturalHeight * scale,
    left: left + (width - naturalWidth * scale) / 2, top: top + (height - naturalHeight * scale) / 2,
  };
  return { picture, shown: fit === 'cover' ? box : picture };
}

const onScreen = (box: Box) => box.width > 0 && box.height > 0 && box.top < window.innerHeight && box.top + box.height > 0
  && box.left < window.innerWidth && box.left + box.width > 0;

const painted = (image: HTMLImageElement | null) => Boolean(image?.complete && image.naturalWidth);

function leave(from: Side, slug: string, element: HTMLElement | null) {
  if (!element) return;
  const image = element instanceof HTMLImageElement ? element : element.querySelector('img');
  if (image && !painted(image)) return;
  // The page that opens knows the photo's shape from its first render.
  if (image) notePhotoSize(image);
  const shot = measure(element);
  if (!onScreen(shot.shown)) return;
  const mine = departure = { ...shot, from, slug, src: image?.getAttribute('src') ?? '' };
  queueMicrotask(() => { if (departure === mine) departure = null; });
}

/** A card was followed: its photo is the one that will leave. */
export function tapCar(slug: string): void {
  tapped = slug;
}

/** Layout-effect cleanups: the DOM of the page being left is still in place. */
export function leaveCatalogue(): void {
  if (tapped) leave('card', tapped, cardImage(tapped));
  tapped = null;
}

export function leaveCar(slug: string): void {
  leave('car', slug, galleryFrame(true));
}

/** Layout effects of the page arriving, once it stands at its scroll position and before it is painted. */
export function landOnCar(slug: string): void {
  arrive('card', (left) => left === slug ? galleryFrame() : null);
}

export function landOnCatalogue(): void {
  arrive('car', cardImage);
}

const moving = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The page's own fade-ins (global.css, interiors.css) would hide the photo, or follow the browser's swipe. */
function still() {
  document.querySelectorAll<HTMLElement>('#main-content, .interior-header__title')
    .forEach((element) => { element.style.animation = 'none'; });
}

/** Held at its first keyframe until that frame has been painted: WebKit counts the time the new page took to build
    as time already played, and the first visible step was a jump. */
function start(element: Element, keyframes: Keyframe[], duration: number, easing: string): Animation | undefined {
  const animation = element.animate?.(keyframes, { duration, easing, fill: 'backwards' });
  if (!animation) return;
  animation.pause();
  // Not if it was finished meanwhile: playing it again would rewind it.
  requestAnimationFrame(() => requestAnimationFrame(() => { if (animation.playState === 'paused') animation.play(); }));
  return animation;
}

/** Everything but the photo fades in: what sits beside it, and beside each of its parents up to <main>. */
function fadeRest(photo: Element) {
  const fadeIn = (element: Element) => start(element, [{ opacity: 0, offset: 0 }], FADE, 'ease-out');
  for (let node = photo; node.id !== 'main-content' && node.parentElement; node = node.parentElement) {
    for (const sibling of node.parentElement.children) if (sibling !== node) fadeIn(sibling);
  }
  document.querySelectorAll('.site-footer').forEach(fadeIn);
}

function arrive(from: Side, find: (slug: string) => HTMLElement | null) {
  if (swiped) { still(); return; }
  const left = departure;
  if (!left || left.from !== from) return;
  departure = null;
  if (!moving()) return;
  if (headerAway) document.querySelectorAll('.site-header, .header-backdrop').forEach((element) =>
    start(element, [{ transform: 'translateY(calc(-100% - var(--header-rise)))' }, { transform: 'none' }], DURATION, EASE));
  const element = find(left.slug);
  if (element) fly(element, left);
}

function fly(element: HTMLElement, from: Shot & { src: string }) {
  if (!element.animate) return;
  let image = element instanceof HTMLImageElement ? element : element.querySelector('img');
  // A video's poster is not painted on the first frame: the card's copy of it covers the video while it travels.
  let cover: HTMLImageElement | null = null;
  if (!image) {
    image = cover = new Image();
    cover.src = from.src;
    cover.alt = '';
    element.append(cover);
  }
  const end = measure(element);
  // Not ready, or landing out of sight: just the page.
  if (!painted(image) || !onScreen(end.shown)) { cover?.remove(); return; }
  image.decoding = 'sync';
  still();

  // A card crops its photo inside the <img>, which cannot be animated open: for the flight the element takes the
  // size of the whole picture (same place in the layout) and clip-path does the cropping.
  let box = element.getBoundingClientRect();
  const wider = end.picture.width - box.width;
  const taller = end.picture.height - box.height;
  if (element instanceof HTMLImageElement && (wider > .5 || taller > .5)) {
    Object.assign(element.style, {
      width: `${end.picture.width}px`, height: `${end.picture.height}px`, maxWidth: 'none',
      margin: `${-taller / 2}px ${-wider / 2}px`,
    });
    box = element.getBoundingClientRect();
  }
  const sx = from.picture.width / end.picture.width;
  const sy = from.picture.height / end.picture.height;
  const x = from.picture.left - box.left - sx * (end.picture.left - box.left);
  const y = from.picture.top - box.top - sy * (end.picture.top - box.top);
  // What shows at each end, in the element's own untransformed pixels.
  const inset = (shown: Box, scaleX: number, scaleY: number, moveX: number, moveY: number) => {
    const left = (shown.left - box.left - moveX) / scaleX;
    const top = (shown.top - box.top - moveY) / scaleY;
    return [top, box.width - left - shown.width / scaleX, box.height - top - shown.height / scaleY, left];
  };
  const first = inset(from.shown, sx, sy, x, y);
  const last = inset(end.shown, 1, 1, 0, 0);
  const css = (sides: number[]) => `inset(${sides.map((side) => `${side}px`).join(' ')})`;

  // The gallery's strip clips what leaves it: the whole stage is lifted, not the frame.
  const lifted = element.closest('.vehicle-gallery__stage') ?? element;
  lifted.classList.add('is-flying');
  element.style.transformOrigin = '0 0';
  const travel = start(element, [{ transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})` }, { transform: 'none' }], DURATION, EASE)!;
  // On its own, so the transform stays on the compositor.
  const crop = first.some((side, index) => Math.abs(side - last[index]!) > .5)
    ? start(element, [{ clipPath: css(first) }, { clipPath: css(last) }], DURATION, EASE) : undefined;
  const landed = () => {
    lifted.classList.remove('is-flying');
    Object.assign(element.style, { width: '', height: '', maxWidth: '', margin: '', transformOrigin: '' });
    cover?.remove();
  };
  travel.onfinish = travel.oncancel = landed;
  // Using the gallery ends the flight at once: its strip cannot page while it is lifted.
  const finish = () => { if (travel.playState !== 'finished') { travel.finish(); crop?.finish(); landed(); } };
  const gallery = element.closest('.vehicle-gallery');
  for (const event of ['pointerdown', 'keydown']) gallery?.addEventListener(event, finish, { capture: true, once: true });
  fadeRest(element);
}
