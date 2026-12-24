// The two colours of the page outside itself. The document's background: Safari 26 tints the strip under the clock with
// it, and it shows when the page is pulled down. It takes the colour at the top of the screen (published by the header,
// lib/themeColor.ts). And below the end of the page, the footer's dark (.page-end in global.css).

// This close to the end only the foot of the footer is left. Arriving fast, a few steps earlier, as iOS reports the
// scroll late, but never before the footer fills the bottom of the screen.
const NEAR_PX = 16;
const STEPS_AHEAD = 3;
const FAST_MAX_PX = 240;
// Without scroll events for this long the page is at rest: an early mark that came to nothing is taken back.
const REST_MS = 150;

let written = '';

/** Writes only on change: each write repaints the whole page. Empty leaves the stylesheet's colour. */
export function setTopColor(color: string) {
  if (color === written) return;
  written = color;
  document.body.style.backgroundColor = color;
}

/** Marks <html> while the page is at its end, or pulled past it. */
export function watchPageEnd() {
  const root = document.documentElement;
  let lastY = window.scrollY;
  let rest = 0;
  function update() {
    window.clearTimeout(rest);
    const step = Math.max(0, window.scrollY - lastY);
    lastY = window.scrollY;
    const remaining = root.scrollHeight - window.innerHeight - window.scrollY;
    const early = Math.min(step * STEPS_AHEAD, FAST_MAX_PX);
    root.toggleAttribute('data-page-end', window.scrollY > 0 && remaining < Math.max(NEAR_PX, early));
    if (step) rest = window.setTimeout(update, REST_MS);
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  // The page can grow under a still scroll position (more cars in the catalogue).
  const growth = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
  growth?.observe(document.body);
  return () => {
    window.clearTimeout(rest);
    growth?.disconnect();
    window.removeEventListener('scroll', update);
    window.removeEventListener('resize', update);
    root.removeAttribute('data-page-end');
  };
}
