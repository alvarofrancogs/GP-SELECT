import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { Header } from './Header';

const originalHitTest = Object.getOwnPropertyDescriptor(document, 'elementsFromPoint');

function Page() {
  const { pathname } = useLocation();
  return <><Header /><main id="main-content" tabIndex={-1} /><output data-testid="path">{pathname}</output></>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: query === '(max-width: 767px)', media: query, addEventListener() {}, removeEventListener() {},
  })));
  Object.defineProperty(document, 'elementsFromPoint', { configurable: true, value: () => [] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (originalHitTest) Object.defineProperty(document, 'elementsFromPoint', originalHitTest);
  else Reflect.deleteProperty(document, 'elementsFromPoint');
});

it.each(['/contacto', '/CONTACTO/', '/en/contact'])('returns focus to Menu when closing from the current page: %s', (path) => {
  const { container } = render(<MemoryRouter initialEntries={[path]}><LanguageProvider><Page /></LanguageProvider></MemoryRouter>);
  const toggle = screen.getByRole('button');
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  const current = container.querySelector<HTMLAnchorElement>('#mobile-navigation a[aria-current="page"]')!;
  act(() => { current.focus(); });
  fireEvent.click(current);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(toggle);
  act(() => { vi.advanceTimersByTime(500); });
  expect(document.activeElement).toBe(toggle);
  expect(container.querySelector('header')?.classList.contains('site-header--menu')).toBe(false);
});

it('leaves focus handoff to the page when following a different menu link', () => {
  const { container } = render(<MemoryRouter initialEntries={['/contacto']}><LanguageProvider><Page /></LanguageProvider></MemoryRouter>);
  const toggle = screen.getByRole('button');
  fireEvent.click(toggle);
  const target = within(container.querySelector<HTMLElement>('#mobile-navigation')!).getByRole('link', { name: 'Vehículos' });
  act(() => { target.focus(); });
  fireEvent.click(target);
  expect(screen.getByTestId('path').textContent).toBe('/vehiculos');
  expect(document.activeElement).not.toBe(toggle);
});

it('backs white ink where a dark stretch of the Home asks for it, and only there', () => {
  const stretch = document.body.appendChild(document.createElement('div'));
  stretch.dataset.darkSurface = '';
  stretch.dataset.headerSupport = '0.2';
  let top = 0;
  stretch.getBoundingClientRect = () => new DOMRect(0, top, 100, 100);
  const { container } = render(<MemoryRouter><LanguageProvider><Page /></LanguageProvider></MemoryRouter>);
  const header = container.querySelector('header')!;
  expect(header.dataset.surface).toBe('dark');
  expect(header.style.getPropertyValue('--header-support')).toBe('0.2');
  top = 500;
  act(() => { window.dispatchEvent(new Event('scroll')); vi.advanceTimersByTime(50); });
  expect(header.style.getPropertyValue('--header-support')).toBe('');
  stretch.remove();
});

it('keeps hero surface and tone during top rubber-banding', () => {
  const hero = document.body.appendChild(document.createElement('section'));
  hero.id = 'hero';
  hero.dataset.headerTone = 'light';
  let top = 0;
  let scrollY = 0;
  hero.getBoundingClientRect = () => new DOMRect(0, top, 400, 800);
  const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrollY });
  try {
    const { container } = render(<MemoryRouter><LanguageProvider><Page /></LanguageProvider></MemoryRouter>);
    const header = container.querySelector('header')!;
    expect(header.dataset.heroSurface).toBe('light');
    expect(header.dataset.tone).toBe('light');
    top = 60;
    scrollY = -60;
    act(() => { window.dispatchEvent(new Event('scroll')); vi.advanceTimersByTime(50); });
    expect(header.dataset.heroSurface).toBe('light');
    expect(header.dataset.tone).toBe('light');
    scrollY = 0;
    act(() => { window.dispatchEvent(new Event('scroll')); vi.advanceTimersByTime(50); });
    expect(header.dataset.heroSurface).toBeUndefined();
    expect(header.dataset.tone).toBeUndefined();
  } finally {
    if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY);
    else Reflect.deleteProperty(window, 'scrollY');
    hero.remove();
  }
});
