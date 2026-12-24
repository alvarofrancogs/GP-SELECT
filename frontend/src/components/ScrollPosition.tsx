import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { matchPage, pageKey } from '../i18n/routes';

gsap.registerPlugin(ScrollTrigger);

/** Where each history entry was left. In memory on purpose: a reload starts at the top. */
const positions = new Map<string, number>();
// Any of these and the visitor has taken over: stop looking for the old position.
const TAKE_OVER = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
// How long the position is held while the page still settles (content on its way can shrink and grow it).
const SETTLE_MS = 4000;

/** Remembers each entry's scroll, and resets it before the page below creates its scroll triggers. Layout effects
    run in tree order, so this must sit before <main>: otherwise the Home would be built (and painted) at the
    previous page's scroll. */
export function ScrollReset() {
  const { pathname, key } = useLocation();
  // The page, not its address: switching language keeps the scroll where it was.
  const page = pageKey(pathname);
  const entry = useRef({ key, page });
  useLayoutEffect(() => {
    // A new entry on the same page (language, filters) starts where the previous one stands.
    if (entry.current.key !== key && entry.current.page === page) positions.set(key, window.scrollY);
    entry.current = { key, page };
  }, [key, page]);
  useEffect(() => {
    const remember = () => positions.set(entry.current.key, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, []);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    // The browser's own restoration would move the page being left, before the next one is there.
    ScrollTrigger.clearScrollMemory('manual');
  }, [page]);
  // After a client-side navigation keyboard focus would be lost to <body>: move it to the new page.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [page]);
  return null;
}

/** Scrolls there with every scrubbed scene already in its state: catching up would play the ones in between. */
function goTo(top: number) {
  window.scrollTo({ top, behavior: 'instant' });
  ScrollTrigger.update();
  // Unsmoothed triggers have no tween (GSAP gives 0, not nothing).
  ScrollTrigger.getAll().forEach((trigger) => { const scrub = trigger.getTween(); if (scrub) scrub.progress(1); });
}

/** Back and forward land where that entry was left. Must sit after <main>, so the page below is already mounted
    and its scenes have their height. The catalogue restores its own place (lib/catalogueReturn.ts). */
export function ScrollRestore() {
  const { pathname, key } = useLocation();
  const type = useNavigationType();
  const page = pageKey(pathname);
  const shown = useRef(page);
  useLayoutEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    const top = positions.get(key);
    if (type !== 'POP' || matchPage(pathname)?.page === 'vehicles' || !top) return;
    goTo(top);
    // Content still on its way (a car's data) moves the page under it: hold the position until the visitor takes over.
    const main = document.getElementById('main-content');
    if (!main || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => goTo(top));
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      TAKE_OVER.forEach((event) => window.removeEventListener(event, stop));
    };
    const timer = window.setTimeout(stop, SETTLE_MS);
    TAKE_OVER.forEach((event) => window.addEventListener(event, stop, { passive: true }));
    observer.observe(main);
    return stop;
    // Only a change of page: another entry of the same one (language) keeps the scroll as it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  return null;
}
