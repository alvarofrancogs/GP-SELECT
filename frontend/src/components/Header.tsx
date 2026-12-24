import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useLanguage } from '../i18n/useLanguage';
import { LanguageSwitcher } from './LanguageSwitcher';
import { scrollToTop } from '../lib/scrollToTop';
import { footerCopy } from '../i18n/footerCopy';
import { matchPage, pageKey } from '../i18n/routes';
import { homeThemeColor, setThemeColor, THEME } from '../lib/themeColor';
import { setTopColor } from '../lib/pageBackground';

// A little after the curtain's closing transition in global.css (420 ms): the page stays locked until it has lifted,
// and Safari must see the curtain gone before the header's row is back under its bar.
const MENU_CLOSE_MS = 500;
// Everything behind the open menu: out of the tab order and the accessibility tree while it covers them.
const BEHIND_MENU = '#main-content, .site-footer, .catalogue-cta, .skip-link';
// The Home's scroll scenes keep the see-through header when it returns.
const SCENES = '#hero, #criterio, #coches';
// Scroll needed in one direction before the header hides or comes back (ignores jitter).
const QUICK_RETURN_PX = 8;
// Dark stretches that turn the header white: those marked in the Home's scenes (Process, the foot of the
// garage's fall, the top of the dawn; no background of their own, so measured by position), dark bands and
// the footer.
const DARK_LAYERS = '[data-dark-surface], .interior-band, .site-footer';

function covers(element: Element, y: number) {
  const box = element.getBoundingClientRect();
  return box.top <= y && box.bottom > y;
}

// The last one in the document: inner and later stretches lie over the others.
const darkUnder = (y: number) => Array.from(document.querySelectorAll<HTMLElement>(DARK_LAYERS)).filter((layer) => covers(layer, y)).pop();

/** Tone of the full-width surface under the header line, or null over a scene. */
function surfaceAt(y: number): 'light' | 'dark' | null {
  const width = window.innerWidth;
  const top = document.elementsFromPoint(width / 2, y)
    .find((element) => !element.closest('.site-header, .header-backdrop, .catalogue-cta, .preloader'));
  if (!top || top.closest(SCENES)) return null;
  // Cards and photographs are not surfaces: only a full-width block with a solid colour counts.
  for (let node: Element | null = top; node; node = node.parentElement) {
    if (node.getBoundingClientRect().width < width * 0.9) continue;
    const [r, g, b, a = 1] = (getComputedStyle(node).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
    if (a === 0 || r === undefined) continue;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 128 ? 'light' : 'dark';
  }
  return 'light';
}

export function Header() {
  const { copy, locale, href } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  // Stays true while the curtain lifts, so the header keeps its menu colours until it is gone.
  const [menuShown, setMenuShown] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  // The page whatever its language: switching language is not a new page for the header.
  const page = pageKey(pathname);
  const links = [
    { to: href('/nosotros'), label: copy.nav.about },
    { to: href('/vehiculos'), label: copy.nav.vehicles },
    { to: href('/importacion'), label: copy.nav.import },
    { to: href('/contacto'), label: copy.nav.contact },
    { to: href('/citas'), label: copy.nav.appointments },
  ];

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    // Scenes that change colour under the header publish the tone it needs.
    const scenes = ['hero', 'coches']
      .map((id) => document.getElementById(id))
      .filter((scene): scene is HTMLElement => scene !== null);
    const hero = document.getElementById('hero');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    function updateContrast() {
      if (!header) return;
      // Follow top rubber-banding so the hero stays under the sample point while scrollY is negative.
      const y = header.offsetHeight / 2 + Math.max(0, -window.scrollY);
      const dark = darkUnder(y);
      // A scene's tone counts only while that scene is what lies under the header.
      const under = dark ? undefined : scenes.find((scene) => covers(scene, y));
      const tone = under?.dataset.headerTone;
      if (under && tone) {
        header.dataset.tone = tone;
        header.dataset.toneScene = under.id;
      } else {
        delete header.dataset.tone;
        delete header.dataset.toneScene;
      }
      // Without the blend, the header takes the colour of whatever is under it when no scene sets its tone.
      if (dark) header.dataset.surface = 'dark';
      else delete header.dataset.surface;
      // The garage has an explicit contrast surface, including the reduced-motion view.
      const garage = hero !== null && under === hero;
      if (garage) header.dataset.heroSurface = tone === 'dark' ? 'dark' : 'light';
      else delete header.dataset.heroSurface;
      // Where a gradient leaves neither ink enough contrast, the dark stretch or the scene under white ink asks
      // for a soft dark backing behind the header.
      const support = dark?.dataset.headerSupport ?? (tone === 'dark' ? under?.dataset.headerSupport : undefined);
      if (support) header.style.setProperty('--header-support', support);
      else header.style.removeProperty('--header-support');

      // The browser's own bar, where it takes a colour, matches what is at the top of the page.
      const surface = dark ? THEME.dark : THEME.paper;
      const color = hero ? homeThemeColor(surface) : surface;
      setThemeColor(color);
      setTopColor(color);
    }
    // Never cancel a pending frame: while a scrubbed scene keeps publishing its tone, that would
    // starve the update and leave the previous contrast on screen.
    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; updateContrast(); });
    }
    updateContrast();
    // Scrubbed scenes keep moving after the scroll stops, so follow their tone directly.
    const observer = new MutationObserver((records) => {
      // The hero publishes tone and backing together. Apply both before paint, without a
      // second RAF of delay behind its dimming; other scenes keep their existing schedule.
      if (records.some((record) => (record.target as HTMLElement).id === 'hero')) updateContrast();
      else onScroll();
    });
    scenes.forEach((scene) => observer.observe(scene, { attributeFilter: ['data-header-tone', 'data-header-support', 'data-progress'] }));
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    reducedMotion.addEventListener('change', onScroll);
    // Fonts and late images move the page under a still scroll position while it settles.
    const settle = window.setTimeout(onScroll, 600);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      reducedMotion.removeEventListener('change', onScroll);
      delete header.dataset.tone;
      delete header.dataset.toneScene;
      delete header.dataset.surface;
      delete header.dataset.heroSurface;
      header.style.removeProperty('--header-support');
      setThemeColor(THEME.paper);
      setTopColor('');
    };
  }, [page]);

  // Quick return: reading down the page the header slides away, so text never runs under the logo and
  // links; any scroll up brings it back. Home scenes stay see-through; other content gets glass.
  useEffect(() => {
    const header = headerRef.current;
    const backdrop = backdropRef.current;
    if (!header || !backdrop) return;
    let frame = 0;
    let lastY = window.scrollY;
    let goingDown = false;
    function set(element: HTMLElement, key: 'hidden' | 'glass', value: string | null) {
      if (value === null) delete element.dataset[key];
      else if (element.dataset[key] !== value) element.dataset[key] = value;
    }
    function update() {
      frame = 0;
      if (!header || !backdrop) return;
      const y = window.scrollY;
      if (Math.abs(y - lastY) >= QUICK_RETURN_PX) {
        goingDown = y > lastY;
        lastY = y;
      }
      const surface = surfaceAt(header.offsetHeight / 2);
      const pastTop = y > header.offsetHeight;
      // Never hidden at the top or while keyboard focus is in it; CSS also keeps the open menu visible.
      const hidden = pastTop && goingDown && !header.contains(document.activeElement);
      const glass = surface !== null && pastTop ? surface : null;
      [header, backdrop].forEach((element) => {
        set(element, 'hidden', hidden ? '' : null);
        set(element, 'glass', glass);
      });
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    // Fonts and images move the page under a still scroll position while it settles.
    const settle = window.setTimeout(schedule, 600);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    header.addEventListener('focusin', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      header.removeEventListener('focusin', schedule);
      [header, backdrop].forEach((element) => {
        delete element.dataset.hidden;
        delete element.dataset.glass;
      });
    };
  }, [page]);

  useEffect(() => {
    if (menuOpen) {
      setMenuShown(true);
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setMenuShown(false), reduced ? 0 : MENU_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [menuOpen]);

  // While the menu covers the page: no scrolling behind it and nothing behind it reachable by keyboard.
  useEffect(() => {
    if (!menuShown) return;
    const behind = Array.from(document.querySelectorAll<HTMLElement>(BEHIND_MENU));
    document.documentElement.classList.add('menu-open');
    behind.forEach((element) => { element.inert = true; });
    return () => {
      document.documentElement.classList.remove('menu-open');
      behind.forEach((element) => { element.inert = false; });
    };
  }, [menuShown]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }
    // The menu only exists below 1200 px: crossing to the desktop nav closes it.
    const desktop = window.matchMedia('(min-width: 1200px)');
    function handleDesktop() { if (desktop.matches) setMenuOpen(false); }
    window.addEventListener('keydown', handleEscape);
    desktop.addEventListener('change', handleDesktop);
    return () => {
      window.removeEventListener('keydown', handleEscape);
      desktop.removeEventListener('change', handleDesktop);
    };
  }, [menuOpen]);

  return (
    <>
      {/* The header's glass, outside it: inside, it would be blended too. */}
      <div ref={backdropRef} className="header-backdrop" aria-hidden="true" />
      <header ref={headerRef} className={`site-header${menuShown ? ' site-header--menu' : ''}${menuOpen ? ' site-header--open' : ''}`}>
        <div className="header-inner">
          <nav className="header-nav" aria-label={copy.nav.label}>
            {links.map((link) => <NavLink key={link.to} className="nav-link" to={link.to}>{link.label}</NavLink>)}
          </nav>
          <Link to={href('/')} className="header-brand" aria-label={`${copy.brand} · ${copy.nav.home}`} onClick={(event) => {
            setMenuOpen(false);
            // Already on the Home: rewind to the top instead of reloading the same route.
            if (matchPage(pathname)?.page === 'home') { event.preventDefault(); scrollToTop(); }
          }}>
            {/* The logo's own lettering, painted in the header's colour so it keeps the blend over every scene. */}
            <span className="brand-logo" aria-hidden="true" />
          </Link>
          <div className="header-actions">
            <LanguageSwitcher />
            <button className="menu-toggle" ref={menuButton} type="button" aria-expanded={menuOpen}
              aria-controls="mobile-navigation" aria-label={copy.common.menu}
              onClick={() => setMenuOpen((open) => !open)}>
              <span className="menu-toggle__icon" aria-hidden="true"><span /><span /></span>
            </button>
          </div>
        </div>
        {/* Always rendered so it can open and close as a curtain; hidden (and unfocusable) while closed. */}
        <nav id="mobile-navigation" className="mobile-nav" aria-label={copy.nav.label}>
          <ul className="mobile-nav__list">
            {links.map((link, index) => (
              <li key={link.to} className="mobile-nav__item" style={{ '--i': index } as CSSProperties}>
                <NavLink className="mobile-nav__link" to={link.to} onClick={() => {
                  setMenuOpen(false);
                  // No new page means ScrollReset will not move focus off the closing link.
                  if (pageKey(link.to) === page) menuButton.current?.focus({ preventScroll: true });
                }}>
                  <span className="mobile-nav__mask"><span className="mobile-nav__label">{link.label}</span></span>
                  <span className="mobile-nav__mask" aria-hidden="true">
                    <svg className="mobile-nav__arrow" viewBox="0 0 16 19" xmlns="http://www.w3.org/2000/svg">
                      <path d="M7 18C7 18.5523 7.44772 19 8 19C8.55228 19 9 18.5523 9 18H7ZM8.70711 0.292893C8.31658 -0.0976311 7.68342 -0.0976311 7.29289 0.292893L0.928932 6.65685C0.538408 7.04738 0.538408 7.68054 0.928932 8.07107C1.31946 8.46159 1.95262 8.46159 2.34315 8.07107L8 2.41421L13.6569 8.07107C14.0474 8.46159 14.6805 8.46159 15.0711 8.07107C15.4616 7.68054 15.4616 7.04738 15.0711 6.65685L8.70711 0.292893ZM9 18L9 1H7L7 18H9Z" />
                    </svg>
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
          <p className="mobile-nav__meta">{footerCopy[locale].location}</p>
        </nav>
      </header>
    </>
  );
}
