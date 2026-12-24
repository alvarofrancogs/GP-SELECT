import { afterEach, expect, it, vi } from 'vitest';
import { homeThemeColor, mixColor, setThemeColor, THEME } from './themeColor';

afterEach(() => { document.head.innerHTML = ''; document.body.innerHTML = ''; vi.restoreAllMocks(); });

/** Places every element of a class so the screen's top edge is that far down it. */
function place(tops: Record<string, number>) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = tops[this.className];
    return (top === undefined ? { top: 500, bottom: 500, height: 0 } : { top: -top * 100, bottom: 100 - top * 100, height: 100 }) as DOMRect;
  });
}

it('mixes in steps and writes the browser colour only on change', () => {
  expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080');
  expect(mixColor('#000000', '#ffffff', 0.501)).toBe('#808080');
  expect(mixColor('#000000', '#ffffff', 2)).toBe('#ffffff');
  document.head.innerHTML = '<meta name="theme-color" content="#f5f2ec">';
  setThemeColor(THEME.dark);
  expect(document.querySelector('meta')!.content).toBe(THEME.dark);
});

it('follows the dawn from the dark into the sky, and the weather after it', () => {
  document.body.innerHTML = `<div class="car-handoff" data-motion="scroll"><div class="car-handoff__dawn"></div>
    <div class="car-handoff__frame"></div><div data-handoff-overcast style="opacity: 1"></div></div>`;
  place({ 'car-handoff': 0, 'car-handoff__dawn': 0.05 });
  expect(homeThemeColor(THEME.paper)).toBe(THEME.dark);
  place({ 'car-handoff': 0.1, 'car-handoff__dawn': 0.97 });
  expect(homeThemeColor(THEME.paper)).toBe(THEME.sky);
  place({ 'car-handoff': 0.5, 'car-handoff__frame': 0.1 });
  expect(homeThemeColor(THEME.paper)).toBe(THEME.overcast);
});

it('gives back the given colour below the Home scenes', () => {
  place({});
  expect(homeThemeColor(THEME.paper)).toBe(THEME.paper);
});

it('turns from the wall to the floor when the floor reaches the top of the screen', () => {
  document.documentElement.style.setProperty('--page-top', '#d6c1ad');
  document.body.innerHTML = '<div class="hero-stage"><div class="hero-floor"></div></div>';
  place({ 'hero-stage': 0.75, 'hero-floor': -0.07 });
  expect(homeThemeColor(THEME.paper)).toBe('#d6c1ad');
  place({ 'hero-stage': 0.85, 'hero-floor': 0.03 });
  expect(homeThemeColor(THEME.paper)).toBe(THEME.floor);
});

it('keeps the wall colour when the hero top is positive, and yields once it has scrolled past', () => {
  document.documentElement.style.setProperty('--page-top', '#c4a98d');
  document.body.innerHTML = '<div class="hero-stage"></div>';
  // 0.3 px subpixel settle and 60 px top rubber-band bounce.
  place({ 'hero-stage': -0.003 });
  expect(homeThemeColor(THEME.paper)).toBe('#c4a98d');
  place({ 'hero-stage': -0.6 });
  expect(homeThemeColor(THEME.paper)).toBe('#c4a98d');
  // Hero scrolled past the top of the viewport.
  place({ 'hero-stage': 1.2 });
  expect(homeThemeColor(THEME.paper)).toBe(THEME.paper);
});

