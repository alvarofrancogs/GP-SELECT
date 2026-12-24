import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { landOnCar, landOnCatalogue, leaveCar, leaveCatalogue, tapCar } from './photoFlight';

type Run = { target: Element; keyframes: Keyframe[]; animation: Animation };
let runs: Run[];
const rects = new Map<Element, () => [number, number, number, number]>();

function place(element: Element, rect: () => [number, number, number, number]) {
  rects.set(element, rect);
}

/** A 1500 × 1000 photo, decoded. */
function photo(img: HTMLImageElement) {
  Object.defineProperties(img, { complete: { value: true }, naturalWidth: { value: 1500 }, naturalHeight: { value: 1000 } });
}

/** A card: a 4:3 box that crops the 3:2 photo. With inline size (set for the flight) the box is that size. */
function cataloguePage(box: [number, number, number, number] = [20, 500, 300, 225]) {
  document.body.innerHTML = `<header class="site-header"></header><main id="main-content"><article>
    <a data-vehicle="m4"><figure><img src="/m4-card.jpg" style="object-fit: cover"></figure><h2>BMW M4</h2></a></article></main>`;
  const img = document.querySelector('img')!;
  photo(img);
  place(img, () => img.style.width ? [box[0] + parseFloat(img.style.marginLeft), box[1], parseFloat(img.style.width), parseFloat(img.style.height)] : box);
  return img;
}

/** The car's page: the gallery's frame has the photo's own shape. */
function carPage(active = 0) {
  document.body.innerHTML = `<header class="site-header"></header><main id="main-content"><article><h1>BMW M4</h1>
    <section class="vehicle-gallery"><div class="vehicle-gallery__stage">${[0, 1].map((index) =>
      `<figure class="vehicle-gallery__slide${index === active ? ' is-active' : ''}"><span class="vehicle-photo__frame"><img src="/m4-${index}.jpg"></span></figure>`).join('')}
    </div><button type="button">→</button></section></article></main>`;
  document.querySelectorAll('img').forEach(photo);
  const frame = document.querySelector<HTMLElement>('.vehicle-photo__frame')!;
  document.querySelectorAll('.vehicle-photo__frame').forEach((element) => place(element, () => [0, 200, 390, 260]));
  return frame;
}

/** One commit: the old page is left, the new one arrives. */
function openCar() {
  cataloguePage();
  tapCar('m4');
  leaveCatalogue();
  const frame = carPage();
  landOnCar('m4');
  return frame;
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));
const travels = () => runs.filter((run) => 'transform' in run.keyframes[0]!);
const flying = () => document.querySelectorAll('.is-flying').length;

describe('the photo between catalogue card and car page', () => {
  beforeEach(() => {
    runs = [];
    rects.clear();
    // A fresh click forgets an earlier swipe.
    document.body.click();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [left, top, width, height] = rects.get(this)?.() ?? [0, 0, 0, 0];
      return { left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) };
    });
    vi.stubGlobal('requestAnimationFrame', () => 0);
    Element.prototype.animate = function (this: Element, keyframes) {
      const animation = { playState: 'paused', onfinish: null, pause: vi.fn(), play: vi.fn(),
        finish: vi.fn(function (this: { playState: string }) { this.playState = 'finished'; }) } as unknown as Animation;
      runs.push({ target: this, keyframes: keyframes as Keyframe[], animation });
      return animation;
    };
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (Element.prototype as Partial<Element>).animate;
    document.body.innerHTML = '';
  });

  it('starts the car page photo exactly over the card, cropped as the card crops it', () => {
    const frame = openCar();
    // The whole 3:2 photo behind the card's 300 × 225 box is 337.5 wide and starts 18.75 to its left.
    const [travel] = travels();
    expect(travel!.target).toBe(frame);
    const scale = 337.5 / 390;
    expect(travel!.keyframes).toEqual([{ transform: `translate(1.25px, 300px) scale(${scale}, ${225 / 260})` }, { transform: 'none' }]);
    const crop = runs.find((run) => 'clipPath' in run.keyframes[0]!)!;
    const [top, right, bottom, left] = String(crop.keyframes[0]!.clipPath).match(/-?[\d.]+(?=px)/g)!.map(Number);
    expect(left! * scale).toBeCloseTo(18.75);
    expect(right! * scale).toBeCloseTo(18.75);
    expect([top, bottom]).toEqual([0, 0]);
    expect(crop.keyframes[1]).toEqual({ clipPath: 'inset(0px 0px 0px 0px)' });
    expect(flying()).toBe(1);
    travel!.animation.onfinish!(new Event('finish') as AnimationPlaybackEvent);
    expect(flying()).toBe(0);
    expect(frame.getAttribute('style')).toBe('');
  });

  it('fades the rest of the page in, never the photo or what holds it', () => {
    const frame = openCar();
    const faded = runs.filter((run) => 'opacity' in run.keyframes[0]!).map((run) => run.target);
    expect(faded).toContain(document.querySelector('h1'));
    expect(faded.filter((element) => element.contains(frame))).toEqual([]);
    expect(document.getElementById('main-content')!.style.animation).toBe('none');
  });

  it('gives the card the whole picture for the way back, and takes it away on landing', () => {
    carPage();
    leaveCar('m4');
    const img = cataloguePage();
    landOnCatalogue();
    expect(img.style.width).toBe('337.5px');
    expect(img.style.margin).toBe('0px -18.75px');
    expect(travels()[0]!.target).toBe(img);
    expect(travels()[0]!.keyframes[0]).toEqual({ transform: `translate(-1.25px, -300px) scale(${390 / 337.5}, ${260 / 225})` });
    travels()[0]!.animation.onfinish!(new Event('finish') as AnimationPlaybackEvent);
    expect(img.style.width).toBe('');
    expect(img.style.margin).toBe('');
    expect(img.style.objectFit).toBe('cover');
  });

  it('ends at once when the gallery is used during the flight', () => {
    openCar();
    document.querySelector('button')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(travels()[0]!.animation.finish).toHaveBeenCalled();
    expect(flying()).toBe(0);
  });

  it('brings a header that had slid away back with the photo', () => {
    cataloguePage();
    document.querySelector('.site-header')!.setAttribute('data-hidden', '');
    document.body.click();
    tapCar('m4');
    leaveCatalogue();
    carPage();
    landOnCar('m4');
    expect(travels().map((run) => run.target.className)).toEqual(['site-header', 'vehicle-photo__frame']);
  });

  it.each([
    ['another photo of the car is open', () => { carPage(1); leaveCar('m4'); cataloguePage(); landOnCatalogue(); }],
    ['the photo is off screen', () => { carPage(); place(document.querySelector('.vehicle-photo__frame')!, () => [0, -900, 390, 260]); leaveCar('m4'); cataloguePage(); landOnCatalogue(); }],
    ['the card lands off screen', () => { carPage(); leaveCar('m4'); cataloguePage([20, 3000, 300, 225]); landOnCatalogue(); }],
    ['another car arrives', () => { cataloguePage(); tapCar('m4'); leaveCatalogue(); carPage(); landOnCar('rs3'); }],
  ])('does not fly when %s', (_, visit) => {
    visit();
    expect(travels()).toEqual([]);
    expect(flying()).toBe(0);
  });

  it('forgets the photo once the next page is on screen', async () => {
    carPage();
    leaveCar('m4');
    await nextTask();
    cataloguePage();
    landOnCatalogue();
    expect(runs).toEqual([]);
  });

  it('does nothing with reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    openCar();
    expect(runs).toEqual([]);
  });

  it('adds nothing to a swipe the browser already animated', () => {
    cataloguePage();
    carPage();
    window.dispatchEvent(Object.assign(new Event('popstate'), { hasUAVisualTransition: true }));
    leaveCar('m4');
    cataloguePage();
    landOnCatalogue();
    expect(runs).toEqual([]);
    expect(document.getElementById('main-content')!.style.animation).toBe('none');
  });
});
