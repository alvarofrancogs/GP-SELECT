import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { CarHandoffScene } from '../sections/CarHandoffScene';

// ScrollTrigger asks for matchMedia as it registers, on import.
vi.hoisted(() => {
  window.matchMedia = (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) as unknown as MediaQueryList;
  window.scrollTo = () => {};
});

let stacked = false;
let carHeight = 500;
let carTop = 180;

beforeEach(() => {
  stacked = false;
  carHeight = 500;
  carTop = 180;
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    get matches() {
      if (query.includes('prefers-reduced-motion') || query.includes('pointer')) return false;
      if (query.includes('max-width: 1023px')) return stacked;
      if (query.includes('min-width: 1024px')) return !stacked;
      return query === '(min-height: 600px)';
    },
    media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loaded' } });
  // jsdom lays nothing out: a 900 px screen and the car's box inside it.
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.matches('[data-car]') ? carHeight : 900;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(() => carTop);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const mount = () => render(<MemoryRouter><LanguageProvider><CarHandoffScene /></LanguageProvider></MemoryRouter>)
  .container.querySelector<HTMLElement>('#coches')!;
const timeline = (id: string) => ScrollTrigger.getById(id)!.animation as gsap.core.Timeline;

it('turns the header with the sky it paints, without waiting for a scroll', () => {
  const section = mount();
  const sky = timeline('scene-car-handoff');
  act(() => { sky.progress(0.95); });
  expect(section.dataset.headerTone).toBe('dark');
  expect(section.dataset.progress).toBe('0.9500');
  act(() => { sky.progress(0.2); });
  expect(section.dataset.headerTone).toBe('light');
  expect(section.dataset.headerSupport).toBe('0.00');
});

it('times the climb again when a refresh finds the car elsewhere', () => {
  mount();
  const climb = () => timeline('scene-car-handoff-cars').getChildren()[1].duration();
  const before = climb();
  carTop = 90;
  act(() => { ScrollTrigger.refresh(); });
  expect(climb()).toBeGreaterThan(before);
});

it('takes the still layout when the stacked screen leaves no room for the car', () => {
  stacked = true;
  carHeight = 2;
  const section = mount();
  expect(section.dataset.motion).toBe('static');
  carHeight = 200;
  act(() => { window.dispatchEvent(new Event('resize')); });
  expect(section.dataset.motion).toBe('scroll');
});
