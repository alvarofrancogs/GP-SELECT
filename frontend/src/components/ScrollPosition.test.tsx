import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ScrollReset, ScrollRestore } from './ScrollPosition';

// ScrollTrigger asks for matchMedia as it registers, on import.
vi.hoisted(() => {
  window.matchMedia = (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) as unknown as MediaQueryList;
});

let y = 0;

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn((options: ScrollToOptions) => { y = options.top ?? y; }));
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
});
afterEach(() => {
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  vi.unstubAllGlobals();
});

const visit = (top: number) => act(() => { y = top; window.dispatchEvent(new Event('scroll')); });

it('lands back and forward where each entry was left, and new visits at the top', async () => {
  const router = createMemoryRouter([{ path: '*', element: <><ScrollReset /><main id="main-content" /><ScrollRestore /></> }]);
  render(<RouterProvider router={router} />);
  // A scene that follows the scroll without smoothing has no scrub tween: restoring must not trip on it.
  ScrollTrigger.create({ start: 0, end: 100, scrub: true });
  const go = (to: string | number) => act(async () => { await router.navigate(to as string); });

  visit(500);
  await go('/nosotros');
  expect(y).toBe(0);
  visit(200);
  await go(-1);
  expect(y).toBe(500);
  await go(1);
  expect(y).toBe(200);
  await go('/');
  expect(y).toBe(0);

  // Switching language keeps the scroll, and that new entry remembers it without any further scroll.
  visit(300);
  await go('/en');
  await go('/en/about');
  await go(-1);
  expect(y).toBe(300);

  // The catalogue puts itself back (lib/catalogueReturn.ts).
  await go('/vehiculos');
  visit(700);
  await go('/nosotros');
  await go(-1);
  expect(y).toBe(0);
});
