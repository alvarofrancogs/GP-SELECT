import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { CatalogueCta } from './CatalogueCta';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })));
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('steps aside while the first lettering of the sky is under it, and comes back once it has gone', () => {
  const sky = document.body.appendChild(document.createElement('section'));
  sky.className = 'car-handoff';
  sky.dataset.motion = 'scroll';
  sky.innerHTML = '<div data-text="a"><span data-word>Mercado</span></div>';
  // jsdom lays nothing out: the pill rests at the bottom centre; the word is moved by hand.
  let wordTop = window.innerHeight;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.matches('[data-word]')) return new DOMRect(0, 0, 0, 0);
    return new DOMRect(0, wordTop, window.innerWidth, 40);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
  document.body.appendChild(document.createElement('style')).textContent = '.catalogue-cta { bottom: 30px; }';
  render(<MemoryRouter><LanguageProvider><CatalogueCta onNavigate={() => {}} /></LanguageProvider></MemoryRouter>);
  const pill = screen.getByRole('link');
  const scroll = () => act(() => { window.dispatchEvent(new Event('scroll')); vi.advanceTimersByTime(50); });
  scroll();
  expect(pill.dataset.away).toBeUndefined();
  wordTop = window.innerHeight - 70;
  scroll();
  expect(pill.dataset.away).toBe('');
  wordTop = 100;
  scroll();
  expect(pill.dataset.away).toBeUndefined();
});

const renderPill = () => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
  document.body.appendChild(document.createElement('style')).textContent = '.catalogue-cta { bottom: 30px; }';
  render(<MemoryRouter><LanguageProvider><CatalogueCta onNavigate={() => {}} /></LanguageProvider></MemoryRouter>);
  return screen.getByRole('link');
};
const scroll = () => act(() => { window.dispatchEvent(new Event('scroll')); vi.advanceTimersByTime(50); });

it('looks for the lettering again when the sky starts moving, without a resize', async () => {
  const sky = document.body.appendChild(document.createElement('section'));
  sky.className = 'car-handoff';
  sky.dataset.motion = 'static';
  sky.innerHTML = '<div data-text="a"><span data-word>Mercado</span></div>';
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return new DOMRect(0, this.matches('[data-word]') ? window.innerHeight - 70 : 0, window.innerWidth, this.matches('[data-word]') ? 40 : 0);
  });
  const pill = renderPill();
  await act(async () => { vi.advanceTimersByTime(700); });
  expect(pill.dataset.away).toBeUndefined();
  await act(async () => { sky.dataset.motion = 'scroll'; });
  act(() => { vi.advanceTimersByTime(50); });
  expect(pill.dataset.away).toBe('');
});

it('on phones leaves once Services holds 15 % of the screen, not as soon as its edge reaches the pill', () => {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: query === '(max-width: 1023px)', media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })));
  const services = document.body.appendChild(document.createElement('section'));
  services.id = 'servicios';
  let top = window.innerHeight * 0.9;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.id === 'servicios' ? new DOMRect(0, top, window.innerWidth, 900) : new DOMRect(0, 0, 0, 0);
  });
  const pill = renderPill();
  scroll();
  expect(pill.dataset.away).toBeUndefined();
  top = window.innerHeight * 0.8;
  scroll();
  expect(pill.dataset.away).toBe('');
});

