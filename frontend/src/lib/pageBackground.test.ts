import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setTopColor, watchPageEnd } from './pageBackground';

// A 3000 px page on an 800 px screen: the end is at 2200.
let stop: () => void;
const atEnd = () => document.documentElement.hasAttribute('data-page-end');

function scrollAt(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  window.dispatchEvent(new Event('scroll'));
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 3000 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  stop = watchPageEnd();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

it('takes the colour at the top of the screen, or leaves the stylesheet its own', () => {
  setTopColor('#dbe9f7');
  expect(document.body.style.backgroundColor).toBe('rgb(219, 233, 247)');
  setTopColor('');
  expect(document.body.style.backgroundColor).toBe('');
});

it('marks the end of the page, at rest there or pulled past it', () => {
  scrollAt(2150);
  scrollAt(2160);
  expect(atEnd()).toBe(false);
  scrollAt(2200);
  expect(atEnd()).toBe(true);
  scrollAt(2260);
  expect(atEnd()).toBe(true);
  scrollAt(2100);
  expect(atEnd()).toBe(false);
});

it('is ready a little before when arriving fast, and undone if the page grows', () => {
  scrollAt(1900);
  scrollAt(2050);
  expect(atEnd()).toBe(true);
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 6000 });
  window.dispatchEvent(new Event('resize'));
  expect(atEnd()).toBe(false);
});

it('takes the early mark back when the page stops short, and never marks far from the end', () => {
  scrollAt(1900);
  scrollAt(2050);
  vi.advanceTimersByTime(200);
  expect(atEnd()).toBe(false);
  scrollAt(0);
  scrollAt(1800);
  expect(atEnd()).toBe(false);
});

it('leaves a page pulled past its top alone, and cleans up', () => {
  scrollAt(-60);
  expect(atEnd()).toBe(false);
  scrollAt(2200);
  stop();
  expect(atEnd()).toBe(false);
  scrollAt(2210);
  expect(atEnd()).toBe(false);
});
