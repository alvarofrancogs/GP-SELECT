import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openVehicle, preloadCatalogue, preloadPhoto, preloadVehicle } from './vehiclePreload';
import { getVehicle } from '../services/vehicles';
import type { VehicleDetail } from '../types/vehicle';

vi.mock('../services/vehicles', () => ({ getVehicle: vi.fn(), cachedVehicle: () => null }));

let downloads: FakeImage[] = [];
class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  fetchPriority = 'auto';
  private url = '';
  set src(url: string) { this.url = url; if (url) downloads.push(this); else this.cancelled = true; }
  cancelled = false;
  getAttribute() { return this.url; }
  decode() { return Promise.resolve(); }
}
const asked = () => downloads.map((image) => image.getAttribute());
const tick = () => new Promise((resolve) => setTimeout(resolve));
const finish = async (url: string) => { downloads.find((image) => image.getAttribute() === url)!.onload!(); await tick(); };
/** Each test its own cars: what was downloaded stays known for the whole visit. */
const cars = (set: string) => [1, 2, 3, 4].map((n) => ({ slug: `${set}${n}`, cover: `/${set}${n}-card.jpg` }));
const detail = (slug: string) => ({ slug, images: [{ src: `/${slug}-full.jpg`, smallSrc: `/${slug}-card.jpg` }] }) as unknown as VehicleDetail;
const requested = () => vi.mocked(getVehicle).mock.calls.map(([slug]) => slug);

beforeEach(() => {
  downloads = [];
  vi.stubGlobal('Image', FakeImage);
  vi.mocked(getVehicle).mockReset().mockImplementation(async (slug) => detail(slug));
  Object.defineProperty(navigator, 'connection', { configurable: true, value: undefined });
});

describe('preloading from the catalogue', () => {
  it('asks for every cover at once, then two cars at a time', async () => {
    const stop = preloadCatalogue(cars('a'));
    expect(asked()).toEqual(['/a1-card.jpg', '/a2-card.jpg', '/a3-card.jpg', '/a4-card.jpg']);
    expect(downloads[0].fetchPriority).toBe('high');
    expect(downloads[3].fetchPriority).toBe('auto');
    expect(requested()).toEqual([]);
    for (const car of cars('a')) await finish(car.cover);
    expect(requested()).toEqual(['a1', 'a2']);
    expect(asked().slice(4)).toEqual(['/a1-full.jpg', '/a2-full.jpg']);
    await finish('/a1-full.jpg');
    expect(requested()).toEqual(['a1', 'a2', 'a3']);
    stop();
  });

  it('downloads only covers, and the car pointed at, when data is being saved', async () => {
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    const stop = preloadCatalogue(cars('b'));
    for (const car of cars('b')) await finish(car.cover);
    expect(requested()).toEqual([]);
    void preloadVehicle('b3');
    await tick();
    expect(asked().slice(4)).toEqual(['/b3-full.jpg']);
    stop();
  });

  it('ends with the small copy of every other photo, and drops what is left on leaving', async () => {
    vi.mocked(getVehicle).mockImplementation(async (slug) => ({ slug, images: [1, 2, 3, 4, 5, 6].map((n) =>
      ({ src: `/${slug}-${n}-full.jpg`, smallSrc: `/${slug}-${n}-card.jpg` })) }) as unknown as VehicleDetail);
    const stop = preloadCatalogue([{ slug: 'd1', cover: '/d1-1-card.jpg' }]);
    await finish('/d1-1-card.jpg');
    expect(asked().slice(1)).toEqual(['/d1-1-full.jpg']);
    await finish('/d1-1-full.jpg');
    // Four at a time, in the background, and never the full-size ones.
    expect(asked().slice(2)).toEqual([2, 3, 4, 5].map((n) => `/d1-${n}-card.jpg`));
    expect(downloads.slice(2).every((image) => image.fetchPriority === 'low')).toBe(true);
    await finish('/d1-2-card.jpg');
    expect(asked().slice(6)).toEqual(['/d1-6-card.jpg']);
    stop();
    expect(downloads.filter((image) => image.cancelled)).toHaveLength(4);
  });

  it('cancels the queue on leaving, except the car that was opened', async () => {
    const stop = preloadCatalogue(cars('c'));
    for (const car of cars('c')) await finish(car.cover);
    openVehicle('c2');
    // Pointed at afterwards: that is not the car being opened.
    void preloadVehicle('c1');
    await tick();
    stop();
    const image = (url: string) => downloads.find((entry) => entry.cancelled ? false : entry.getAttribute() === url);
    expect(image('/c2-full.jpg')).toBeTruthy();
    expect(downloads.filter((entry) => entry.cancelled)).toHaveLength(1);
    // The one it kept is not asked for again.
    void preloadPhoto('/c2-full.jpg');
    expect(asked().filter((url) => url === '/c2-full.jpg')).toHaveLength(1);
  });

  it('cancels covers still coming in, except the opened car\'s, and leaves nobody waiting', async () => {
    const stop = preloadCatalogue(cars('e'));
    const settled = vi.fn();
    preloadPhoto('/e1-card.jpg').then(() => settled('in'), () => settled('cancelled'));
    openVehicle('e2');
    await tick();
    stop();
    await tick();
    expect(settled).toHaveBeenCalledWith('cancelled');
    expect(downloads.filter((image) => image.cancelled)).toHaveLength(3);
    // Forgotten, so it is asked for again when wanted again.
    downloads = [];
    void preloadPhoto('/e1-card.jpg');
    void preloadPhoto('/e2-card.jpg');
    expect(asked()).toEqual(['/e1-card.jpg']);
  });

  it('holds on to the twelve photos used last', async () => {
    const load = async (n: number) => { void preloadPhoto(`/kept-${n}.jpg`); if (asked().includes(`/kept-${n}.jpg`)) await finish(`/kept-${n}.jpg`); };
    for (let n = 0; n < 12; n++) await load(n);
    await load(0);
    await load(12);
    downloads = [];
    void preloadPhoto('/kept-0.jpg');
    void preloadPhoto('/kept-1.jpg');
    expect(asked()).toEqual(['/kept-1.jpg']);
  });
});
