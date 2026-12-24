import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { gsap } from 'gsap';
import { useLanguage } from '../i18n/useLanguage';
import { matchPage, pageKey } from '../i18n/routes';
import '../styles/catalogue-cta.css';

// The pull is deliberately small: 90 % stable, 10 % magnetic.
const MAGNET_REACH = 72; // px around the button where it starts to notice the cursor
const MAGNET_PULL = 0.05; // fraction of the cursor offset the button follows
const MAGNET_MAX = 6; // px

// Surfaces light enough for ink type, and the dark stretches inside them.
const LIGHT_SURFACES = '#servicios, #seleccion, .interior-page, .planned-page, .car-handoff';
const DARK_SURFACES = '.interior-band, [data-dark-surface]';
// Content the pill would cover: it steps aside over the footer and, on phones, over Services and the featured
// car's details.
const AWAY = '.site-footer';
const AWAY_STACKED = '.site-footer, #seleccion';
// Services' headline and list need the screen too (phones): there it leaves once the section holds this share of
// it, not as soon as the section's top edge reaches the pill.
const SERVICES_SHARE = 0.15;
// On the Home it waits for the last step of Process («Entregamos» takes over two thirds into the hold,
// 3 of its 4.5 steps): away over the hero and through the first three steps.
const PROCESS_DELIVERY = 0.65;
// The sky's first lettering rises (and on wide screens drops out) through the pill's place: it would cover it.
const SKY_LETTERING = '.car-handoff[data-motion="scroll"] [data-text="a"] :is([data-word], .hero-description)';

/** The one global conversion: a small editorial glass button, fixed at the bottom centre of the public site. */
export function CatalogueCta({ onNavigate }: { onNavigate: (link: HTMLAnchorElement) => void }) {
  const { copy, href } = useLanguage();
  const { pathname } = useLocation();
  const match = matchPage(pathname);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const bodyRef = useRef<HTMLSpanElement>(null);
  // Not on the catalogue itself, nor over the contact and appointment forms it would cover.
  const hidden = match?.page === 'vehicles' || match?.page === 'vehicle' || match?.page === 'contact' || match?.page === 'import' || match?.page === 'appointments';
  const page = pageKey(pathname);

  useEffect(() => {
    const link = linkRef.current;
    const body = bodyRef.current;
    if (!link || !body) return;

    const media = gsap.matchMedia();
    // Mouse only: no magnetism on touch or coarse pointers, none with reduced motion.
    media.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
      const moveX = gsap.quickTo(body, 'x', { duration: 0.6, ease: 'power3.out' });
      const moveY = gsap.quickTo(body, 'y', { duration: 0.6, ease: 'power3.out' });
      const clamp = gsap.utils.clamp(-MAGNET_MAX, MAGNET_MAX);
      let pulled = false;

      const onMove = (event: PointerEvent) => {
        // The link itself never moves, so its box is a stable reference.
        const box = link.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height / 2);
        const near = Math.abs(dx) < box.width / 2 + MAGNET_REACH && Math.abs(dy) < box.height / 2 + MAGNET_REACH;
        if (near) {
          pulled = true;
          moveX(clamp(dx * MAGNET_PULL));
          moveY(clamp(dy * MAGNET_PULL));
          // Where the light enters the glass follows the cursor.
          link.style.setProperty('--glass-x', `${Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100))}%`);
        } else if (pulled) {
          pulled = false;
          moveX(0);
          moveY(0);
        }
      };
      const onLeave = () => { pulled = false; moveX(0); moveY(0); };

      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      return () => {
        window.removeEventListener('pointermove', onMove);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        gsap.set(body, { clearProps: 'transform' });
      };
    });
    return () => media.revert();
  }, [hidden]);

  // The label follows what is under the pill: ink over paper and the garage, white elsewhere.
  useEffect(() => {
    const link = linkRef.current;
    if (!link) return;
    let frame = 0;
    // The surfaces and the pill's height above the bottom edge do not change while scrolling:
    // read them once (and on resize), not on every scroll frame.
    let light: HTMLElement[] = [];
    let dark: HTMLElement[] = [];
    let away: HTMLElement[] = [];
    let services: HTMLElement | null = null;
    let hero: HTMLElement[] = [];
    let garage: HTMLElement[] = [];
    let process: HTMLElement[] = [];
    let lettering: HTMLElement[] = [];
    let offset = 0;
    let size = { width: 0, height: 0 };
    const collect = () => {
      light = Array.from(document.querySelectorAll<HTMLElement>(LIGHT_SURFACES));
      dark = Array.from(document.querySelectorAll<HTMLElement>(DARK_SURFACES));
      const stacked = window.matchMedia('(max-width: 1023px)').matches;
      away = Array.from(document.querySelectorAll<HTMLElement>(stacked ? AWAY_STACKED : AWAY));
      services = stacked ? document.getElementById('servicios') : null;
      hero = Array.from(document.querySelectorAll<HTMLElement>('.hero-scene'));
      garage = Array.from(document.querySelectorAll<HTMLElement>('.hero-stage'));
      process = Array.from(document.querySelectorAll<HTMLElement>('.process-scene'));
      lettering = Array.from(document.querySelectorAll<HTMLElement>(SKY_LETTERING));
      size = { width: link.offsetWidth, height: link.offsetHeight };
      offset = link.offsetHeight / 2 + parseFloat(getComputedStyle(link).bottom);
    };
    const covers = (elements: HTMLElement[], y: number) => elements.some((el) => {
      const box = el.getBoundingClientRect();
      return box.top <= y && box.bottom >= y && Number(getComputedStyle(el).opacity) > 0.5;
    });
    // Against the pill's resting place: stepping aside moves it, and must not bring it straight back.
    const under = (elements: HTMLElement[], y: number) => elements.some((el) => {
      const box = el.getBoundingClientRect();
      return box.top < y + size.height / 2 && box.bottom > y - size.height / 2
        && box.left < (window.innerWidth + size.width) / 2 && box.right > (window.innerWidth - size.width) / 2;
    });
    const measure = () => {
      const y = window.innerHeight - offset;
      // Process starts over the dark foot of the hero.
      const inProcess = covers(process, y);
      const overGarage = covers(garage, y) && !inProcess;
      const isLight = overGarage || (covers(light, y) && !covers(dark, y));
      if (overGarage) link.dataset.heroSurface = ''; else delete link.dataset.heroSurface;
      if (isLight) link.dataset.tone = 'light'; else delete link.dataset.tone;
      const beforeDelivery = inProcess && process.some((el) => Number(el.dataset.progress ?? 0) < PROCESS_DELIVERY);
      const list = services?.getBoundingClientRect();
      const inServices = list !== undefined && list.top <= window.innerHeight * (1 - SERVICES_SHARE) && list.bottom >= y;
      if (inServices || covers(away, y) || (covers(hero, y) && !inProcess) || beforeDelivery || under(lettering, y)) link.dataset.away = ''; else delete link.dataset.away;
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const resize = () => { collect(); schedule(); };
    collect();
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', resize);
    // Process and the sky publish their progress after the scroll event: measure again when they do. A change of
    // layout (reduced motion, a short screen) also changes which lettering there is to step aside from.
    const progress = new MutationObserver((records) => {
      if (records.some((record) => record.attributeName === 'data-motion')) resize(); else schedule();
    });
    document.querySelectorAll('.process-scene, .car-handoff').forEach((el) => progress.observe(el, { attributeFilter: ['data-progress', 'data-motion'] }));
    // Scenes change under a still scroll position when assets and fonts settle.
    const settle = window.setTimeout(resize, 600);
    return () => {
      cancelAnimationFrame(frame);
      progress.disconnect();
      window.clearTimeout(settle);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', resize);
    };
  }, [hidden, page]);

  if (hidden) return null;

  return (
    <Link ref={linkRef} to={href('/vehiculos')} className="catalogue-cta" onClick={(event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onNavigate(event.currentTarget);
    }}>
      <span ref={bodyRef} className="catalogue-cta__body">
        <span className="catalogue-cta__glass" aria-hidden="true" />
        <span className="catalogue-cta__label">{copy.common.catalogue}</span>
        <span className="catalogue-cta__arrow" aria-hidden="true">
          <svg viewBox="0 0 16 19" xmlns="http://www.w3.org/2000/svg">
            <path d="M7 18C7 18.5523 7.44772 19 8 19C8.55228 19 9 18.5523 9 18H7ZM8.70711 0.292893C8.31658 -0.0976311 7.68342 -0.0976311 7.29289 0.292893L0.928932 6.65685C0.538408 7.04738 0.538408 7.68054 0.928932 8.07107C1.31946 8.46159 1.95262 8.46159 2.34315 8.07107L8 2.41421L13.6569 8.07107C14.0474 8.46159 14.6805 8.46159 15.0711 8.07107C15.4616 7.68054 15.4616 7.04738 15.0711 6.65685L8.70711 0.292893ZM9 18L9 1H7L7 18H9Z" />
          </svg>
        </span>
      </span>
    </Link>
  );
}
