import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { es } from '../i18n/es';
import { VehicleCard } from './VehicleCard';
import { VehicleGallery } from './VehicleGallery';
import type { VehicleImage, VehicleSummary } from '../types/vehicle';

const image = (n: number): VehicleImage => ({ src: `/p${n}.jpg`, fit: 'cover', alt: `foto ${n}` } as VehicleImage);
const images = [image(0), image(1), image(2)];
const vehicle = (video: string | null): VehicleSummary => ({
  slug: 'bmw-m4', make: 'BMW', model: 'M4', variant: null, firstRegistrationYear: 2021, firstRegistrationMonth: null,
  mileageKm: 12000, priceEur: 80000, powerHp: 510, fuelType: 'Gasolina', transmission: 'Automático', bodyType: 'Coupé',
  availability: 'available', images, video,
});

let loaded = true;
const playingNow = new Set<HTMLMediaElement>();
// The gallery stage reports itself fully visible as soon as it is observed; `stageInView` changes that later.
let stageObserver: { callback: IntersectionObserverCallback; target: Element } | null = null;
function stageInView(ratio: number) {
  const { callback, target } = stageObserver!;
  act(() => callback([{ target, isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry], {} as IntersectionObserver));
}
beforeEach(() => {
  playingNow.clear();
  loaded = true;
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { configurable: true, get(this: HTMLMediaElement) { return loaded || !this.closest('dialog') ? 4 : 0; } });
  HTMLMediaElement.prototype.load = vi.fn();
  window.matchMedia = vi.fn((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
  stageObserver = null;
  vi.stubGlobal('IntersectionObserver', vi.fn(function (callback: IntersectionObserverCallback) {
    return {
      observe(target: Element) {
        if (!target.classList.contains('vehicle-gallery__stage')) return;
        stageObserver = { callback, target };
        callback([{ target, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], {} as IntersectionObserver);
      },
      unobserve() {}, disconnect() {},
    };
  }));
  HTMLMediaElement.prototype.pause = vi.fn(function (this: HTMLMediaElement) { playingNow.delete(this); });
  HTMLMediaElement.prototype.play = vi.fn(async function (this: HTMLMediaElement) { playingNow.add(this); });
  Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get(this: HTMLMediaElement) { return !playingNow.has(this); } });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

// The card asks the router whether its photo is in a view transition: that needs a data router, as in the app.
const card = (video: string | null) => render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <LanguageProvider><VehicleCard vehicle={vehicle(video)} /></LanguageProvider> }])} />);
const gallery = (video: string | null) => render(<MemoryRouter><LanguageProvider><VehicleGallery images={images} name="BMW M4" video={video} /></LanguageProvider></MemoryRouter>);

describe('VehicleCard cover', () => {
  it('stops downloading once its card is gone', async () => {
    const view = card(null);
    const img = document.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/p0.jpg');
    view.unmount();
    await Promise.resolve();
    expect(img.getAttribute('src')).toBe('');
  });
});

describe('VehicleCard preview video', () => {
  it('renders no video without one', () => {
    card(null);
    expect(document.querySelector('video')).toBeNull();
  });
  it('renders a muted, hidden, source-less video over the poster', () => {
    card('/m4.mp4');
    const video = document.querySelector('video')!;
    expect(video.muted).toBe(true);
    expect(video.getAttribute('aria-hidden')).toBe('true');
    expect(video.hasAttribute('src')).toBe(false);
    expect(video.classList.contains('is-active')).toBe(false);
  });
});

describe('VehicleGallery with a video', () => {
  it('opens on the video with the poster, counted as item 1', () => {
    gallery('/m4.mp4');
    const video = document.querySelector('.vehicle-gallery__slide video') as HTMLVideoElement;
    expect(video.controls).toBe(true);
    expect(video.getAttribute('poster')).toBe('/p0.jpg');
    expect(video.getAttribute('src')).toBe('/m4.mp4');
    expect(document.querySelectorAll('.vehicle-gallery__slide')).toHaveLength(3);
    expect(screen.getAllByText('1 / 3').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: es.vehicles.video })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${es.vehicles.image} 2` })).toBeTruthy();
  });
  it('is unchanged without a video', () => {
    gallery(null);
    expect(document.querySelector('video')).toBeNull();
    expect(screen.getByRole('button', { name: `${es.vehicles.image} 1` })).toBeTruthy();
  });

  const inline = () => document.querySelector('.vehicle-gallery__slide video') as HTMLVideoElement;
  const enlarged = () => document.querySelector('.vehicle-gallery__dialog > video') as HTMLVideoElement;
  const open = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(es.vehicles.enlarge) }));
  const close = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(es.vehicles.close) }));

  it('does not force the inline video to play after the dialog when it was paused', () => {
    gallery('/m4.mp4');
    inline().currentTime = 4;
    inline().pause();
    open();
    expect(enlarged().currentTime).toBe(4);
    expect(playingNow.has(enlarged())).toBe(false);
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    close();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(playingNow.has(inline())).toBe(false);
  });
  it('hands playback to the dialog and back when the inline video was playing', () => {
    gallery('/m4.mp4');
    expect(playingNow.has(inline())).toBe(true);
    open();
    expect(playingNow.has(inline())).toBe(false);
    expect(playingNow.has(enlarged())).toBe(true);
    close();
    expect(playingNow.has(inline())).toBe(true);
    expect(playingNow.has(enlarged())).toBe(false);
  });
  it('keeps the inline video quiet while the dialog is open after leaving and returning to the video', () => {
    gallery('/m4.mp4');
    open();
    const next = () => fireEvent.click(screen.getAllByRole('button', { name: es.vehicles.next })[1]);
    const previous = () => fireEvent.click(screen.getAllByRole('button', { name: es.vehicles.previous })[1]);
    next();
    previous();
    expect(playingNow.has(inline())).toBe(false);
    expect(playingNow.has(enlarged())).toBe(false);
  });
  it('applies the dialog seek once its metadata has loaded', () => {
    gallery('/m4.mp4');
    loaded = false;
    inline().currentTime = 4.1;
    open();
    expect(enlarged().currentTime).not.toBe(4.1);
    expect(playingNow.has(enlarged())).toBe(false);
    fireEvent(enlarged(), new Event('loadedmetadata'));
    expect(enlarged().currentTime).toBe(4.1);
    expect(playingNow.has(enlarged())).toBe(true);
  });
  it('ignores a late loadedmetadata after the dialog closed and keeps the inline state', () => {
    gallery('/m4.mp4');
    loaded = false;
    inline().currentTime = 4.1;
    open();
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    const dialogVideo = enlarged();
    close();
    fireEvent(dialogVideo, new Event('loadedmetadata'));
    expect(playingNow.has(dialogVideo)).toBe(false);
    expect(inline().currentTime).toBe(4.1);
    expect(playingNow.has(inline())).toBe(true);
  });
  it('pauses while less than half of the gallery is visible and resumes when it is back', () => {
    gallery('/m4.mp4');
    expect(playingNow.has(inline())).toBe(true);
    stageInView(0.4);
    expect(playingNow.has(inline())).toBe(false);
    stageInView(0.6);
    expect(playingNow.has(inline())).toBe(true);
    expect(inline().muted).toBe(true);
  });
  it('keeps a video the visitor paused paused when it scrolls back into view', () => {
    gallery('/m4.mp4');
    inline().pause();
    stageInView(0);
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    stageInView(1);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(playingNow.has(inline())).toBe(false);
  });
  it('does not resume behind the open dialog when the gallery scrolls back into view', () => {
    gallery('/m4.mp4');
    stageInView(0);
    open();
    stageInView(1);
    expect(playingNow.has(inline())).toBe(false);
  });
  it('does not restart a paused video when a phone swipe settles on the same slide', () => {
    window.matchMedia = vi.fn((query: string) => ({ matches: query === '(max-width: 767px)', media: query, addEventListener() {}, removeEventListener() {},
      addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
    gallery('/m4.mp4');
    const stage = document.querySelector('.vehicle-gallery__stage') as HTMLElement;
    Object.defineProperty(stage, 'clientWidth', { configurable: true, value: 390 });
    // Paused in the dialog: closing it keeps the inline video paused.
    inline().pause();
    open();
    close();
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    fireEvent.scroll(stage);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(playingNow.has(inline())).toBe(false);
  });
  it('tries a new video again after one failed', () => {
    const view = gallery('/a.mp4');
    fireEvent.error(inline());
    expect(document.querySelector('video')).toBeNull();
    view.rerender(<MemoryRouter><LanguageProvider><VehicleGallery images={images} name="BMW M4" video="/b.mp4" /></LanguageProvider></MemoryRouter>);
    expect(inline().getAttribute('src')).toBe('/b.mp4');
  });
});

describe('VehicleGallery photos', () => {
  // Downloads that finish only when the test says so.
  let downloads: FakeImage[] = [];
  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    fetchPriority = 'auto';
    private url = '';
    set src(url: string) { this.url = url; if (url) downloads.push(this); }
    getAttribute() { return this.url; }
    decode() { return Promise.resolve(); }
  }
  const asked = () => downloads.map((image) => image.getAttribute());
  const finish = (url: string) => act(async () => { downloads.find((image) => image.getAttribute() === url)!.onload!(); });
  const photos = (set: string, full: boolean): VehicleImage[] => [0, 1, 2, 3, 4].map((n) => ({
    ...image(n), src: `/${set}${n}-${full ? 'full' : 'card'}.jpg`, smallSrc: `/${set}${n}-card.jpg`,
  }));
  const show = (list: VehicleImage[]) => <MemoryRouter><LanguageProvider><VehicleGallery images={list} name="BMW M4" /></LanguageProvider></MemoryRouter>;
  const slide = (n: number) => document.querySelectorAll<HTMLElement>('.vehicle-gallery__slide')[n];
  const sources = (element: Element) => [...element.querySelectorAll('img')].map((img) => img.getAttribute('src'));
  const counter = () => document.querySelector('.vehicle-gallery__dialog .type-numeric')!.textContent;

  beforeEach(() => { downloads = []; vi.stubGlobal('Image', FakeImage); });

  it('keeps every slide when the detail replaces the card photos, and adds the full one only once it is whole', async () => {
    const view = render(show(photos('a', false)));
    const first = slide(0);
    const small = first.querySelector('img')!;
    expect(sources(first)).toEqual(['/a0-card.jpg']);
    expect(asked()).toEqual([]);
    view.rerender(show(photos('a', true)));
    expect(slide(0)).toBe(first);
    expect(first.querySelector('img')).toBe(small);
    expect(sources(first)).toEqual(['/a0-card.jpg']);
    // The visible photo first; its neighbours once it is in.
    expect(asked()).toEqual(['/a0-full.jpg']);
    await finish('/a0-full.jpg');
    expect(sources(first)).toEqual(['/a0-card.jpg', '/a0-full.jpg']);
    expect(asked()).toEqual(expect.arrayContaining(['/a1-full.jpg', '/a4-full.jpg']));
    expect(asked()).not.toContain('/a2-full.jpg');
  });

  it('opens enlarged on a tap, not on a drag, and pages with a swipe', () => {
    render(show(photos('b', false)));
    const dialog = document.querySelector('dialog')!;
    fireEvent.pointerDown(slide(0), { clientX: 200, clientY: 100, isPrimary: true });
    fireEvent.click(slide(0), { clientX: 120, clientY: 100 });
    expect(dialog.open).toBeFalsy();
    fireEvent.pointerDown(slide(0), { clientX: 200, clientY: 100, isPrimary: true });
    fireEvent.click(slide(0), { clientX: 202, clientY: 101 });
    expect(dialog.open).toBe(true);
    const viewer = document.querySelector('div.vehicle-gallery__media')!;
    expect(sources(viewer)).toEqual(['/b0-card.jpg']);
    const drag = (to: number) => {
      fireEvent.pointerDown(viewer, { clientX: 300, clientY: 300, isPrimary: true, pointerType: 'touch' });
      fireEvent.pointerUp(viewer, { clientX: to, clientY: 305, pointerType: 'touch' });
    };
    drag(200);
    expect(counter()).toBe('2 / 5');
    drag(400);
    drag(400);
    expect(counter()).toBe('5 / 5');
    drag(290);
    expect(counter()).toBe('5 / 5');
    close();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: new RegExp(es.vehicles.enlarge) }));
  });
  const close = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(es.vehicles.close) }));

  const enlarge = () => screen.getByRole('button', { name: new RegExp(es.vehicles.enlarge) }) as HTMLButtonElement;

  it('uses the full photo when the card copy fails, and gives up only when both do', async () => {
    const view = render(show(photos('e', true)));
    fireEvent.error(slide(0).querySelector('img')!);
    expect(enlarge().disabled).toBe(false);
    await finish('/e0-full.jpg');
    expect(sources(slide(0))).toEqual(['/e0-full.jpg']);
    expect(slide(0).querySelector('img')!.getAttribute('alt')).toBe('foto 0');
    view.unmount();
    render(show(photos('f', true)));
    fireEvent.error(slide(0).querySelector('img')!);
    await act(async () => { downloads.find((entry) => entry.getAttribute() === '/f0-full.jpg')!.onerror!(); });
    expect(slide(0).textContent).toBe(es.vehicles.noImage);
    expect(enlarge().disabled).toBe(true);
  });

  it('fades in a card copy that was still to come, never one that was there', () => {
    render(show(photos('g', false)));
    const img = slide(0).querySelector('img')!;
    expect(img.className).toBe('is-waiting');
    fireEvent.load(img);
    expect(img.className).toBe('is-fading');
  });

  it('stays on the same photo when the detail reorders them, or on the nearest place', () => {
    const list = photos('h', false);
    const view = render(show(list));
    fireEvent.click(screen.getByRole('button', { name: `${es.vehicles.image} 4` }));
    view.rerender(show([list[3], ...list.slice(0, 3)]));
    expect(document.querySelector('.vehicle-gallery__slide.is-active img')!.getAttribute('src')).toBe('/h3-card.jpg');
    fireEvent.click(screen.getByRole('button', { name: `${es.vehicles.image} 4` }));
    view.rerender(show(list.slice(0, 2)));
    expect(slide(1).classList.contains('is-active')).toBe(true);
  });

  it('asks only for the photos around the visitor when there is no card copy', () => {
    render(show(photos('i', true).map((photo) => ({ ...photo, smallSrc: undefined }))));
    const shown = () => [...document.querySelectorAll('.vehicle-gallery__slide')].map((figure) => sources(figure).length);
    expect(shown()).toEqual([1, 1, 0, 0, 1]);
    fireEvent.click(screen.getByRole('button', { name: `${es.vehicles.image} 3` }));
    expect(shown()).toEqual([1, 1, 1, 1, 1]);
  });

  it('shares only the cover with the catalogue card', () => {
    render(<MemoryRouter><LanguageProvider><VehicleGallery images={photos('j', false)} name="BMW M4" travelling /></LanguageProvider></MemoryRouter>);
    const shared = () => [...document.querySelectorAll<HTMLElement>('.vehicle-photo__frame')].filter((frame) => frame.style.viewTransitionName);
    expect(shared()).toEqual([slide(0).querySelector('.vehicle-photo__frame')]);
    fireEvent.click(screen.getByRole('button', { name: `${es.vehicles.image} 2` }));
    expect(shared()).toEqual([]);
  });
});
