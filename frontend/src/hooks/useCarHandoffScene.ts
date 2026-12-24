import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { refreshAfterFonts, scheduleScrollRefresh } from '../lib/scrollRefresh';
import { TOUCH_MOTION, blur } from '../lib/touchMotion';

gsap.registerPlugin(ScrollTrigger);

// The frame sticks at this position of the choreography, in viewports of scroll; before it the sky is still
// arriving under the dawn.
const STICK = 0.75;
// The sky lands: it arrives this much lower (viewports) and keeps coming for twice that scroll, slowing to
// rest with power1.out, which starts at the scroll's own speed: no hard stop as the frame sticks.
const LANDING = { desktop: 0.15, mobile: 0.1 };
// Everything after the frame sticks runs on 15 % less scroll since 17-10-2026 (it took too much scrolling), and on
// phones on less again after the user tried it on an iPhone the same day.
const PACE = { desktop: 0.85, mobile: 0.55 };
// The header turns white a little before the lettering does, and while the sky is still a mid grey, where
// neither ink reads well, it has a dark backing that fades as the weather closes in (choreography positions).
const HEADER_INK = { lead: 0.12, support: 0.24, fade: 0.5 };
// Gap between the headlines, as a multiple of the car width, plus a margin per side.
const GAP_FACTOR = 1.3;
const GAP_MARGIN = 24;
// The car fills the middle three quarters of its box; the rest is room for its shadow.
const CAR_SHARE = 0.75;
// Share of the box height above the car's nose.
const NOSE_INSET = 0.055;
// The car comes in closer to the camera and shrinks to its parked size as it flies off. Unlike
// a jet's narrow nose, a car is wide all along, so side by side it starts exactly as wide as the
// lane the headlines are fitted around (GAP_FACTOR) and never covers them, in every language
// (stacked: below the lettering). Measuring the words instead made its size change with the language.
const CAR_FROM = { sideBySide: GAP_FACTOR, stacked: 1.25 };
// Photograph mask height (% of the box): whole at the start, gone at the end.
const CURTAIN_FROM = 240;
/** The scene in viewport heights of scroll, after Jesko Jets' jet: it rises with the scroll, shrinks with an
    accelerating ease, parks, and a soft curtain turns the photograph into the plan. `at` places a position of
    the original choreography on the shorter scroll. */
function timing(pace: number) {
  const at = (t: number) => (t <= STICK ? t : STICK + (t - STICK) * pace);
  return {
    at,
    pace,
    // Up to here the frame stays stuck (the hold in car-handoff.css is this minus STICK); afterwards the
    // scene leaves with the page.
    distance: at(4.9),
    rise: 0.7,
    shrink: [0.7, at(3.1)],
    curtain: [at(3.1), at(4.15)],
    weather: [at(1.5), at(4.15)],
    ink: at(3.5),
    // The text lanes darken from the moment «Potencia» leaves until the interlude has fully entered.
    contrast: [at(3.25), at(3.85)],
  };
}

const STACKED = '(max-width: 1023px)';
const STILL = '(prefers-reduced-motion: reduce), (max-height: 599px)';
// Stacked, the car's box is what the lettering and the catalogue pill leave of the screen (car-handoff.css): on
// short screens that is a sliver, a couple of pixels at worst. Below this the scene takes its still layout.
const MIN_CAR_HEIGHT = 120;
// A finger's own momentum already smooths the scroll: with the full lag, the car kept drifting after it.
const TOUCH_LAG = 0.5;

/** Shrinks a word from its CSS size (the hero's) only when it does not fit its room. */
function fitWord(word: HTMLElement, room: number) {
  word.style.fontSize = '';
  const width = word.getBoundingClientRect().width;
  if (width > room) {
    word.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(word).fontSize) * room / width)}px`;
  }
}

/** Each headline word takes the largest size of the hero recipe that fits its lane beside the car. */
function fitHeadlines(section: HTMLElement) {
  const car = section.querySelector<HTMLElement>('[data-car]');
  if (!car) return;
  const stacked = window.matchMedia(STACKED).matches;
  const isStatic = section.dataset.motion === 'static';
  const center = section.clientWidth / 2;
  const half = (car.offsetWidth * CAR_SHARE * GAP_FACTOR) / 2 + GAP_MARGIN;
  let side = Infinity;

  section.querySelectorAll<HTMLElement>('[data-headline]').forEach((headline) => {
    const box = headline.getBoundingClientRect();
    const layout = headline.closest<HTMLElement>('[data-layout]')?.dataset.layout;
    const [left, right] = headline.querySelectorAll<HTMLElement>('[data-word]');
    // Lanes measured from the section edges, so a stacked headline gets the whole side.
    const leftLane = center - half - box.left;
    const rightLane = box.right - (center + half);
    if (stacked || isStatic) {
      fitWord(left, box.width);
      fitWord(right, box.width);
      return;
    }
    if (layout === 'split') side = Math.min(side, leftLane);
    fitWord(left, layout === 'right' ? rightLane : leftLane);
    fitWord(right, layout === 'left' ? leftLane : rightLane);
  });
  // Supporting lines never cross into the car's lane.
  section.style.setProperty('--handoff-side', stacked || isStatic ? 'none' : `${Math.floor(side)}px`);
}

/** Whether the room CSS computes for the stacked car is too small to show it. Measured as the scrolling layout,
    whichever layout is on. */
function cramped(section: HTMLElement, stage: HTMLElement) {
  if (!window.matchMedia(STACKED).matches) return false;
  const car = section.querySelector<HTMLElement>('[data-car]');
  const motion = section.dataset.motion;
  section.dataset.motion = 'scroll';
  const result = car !== null && stage.offsetHeight > 0 && car.offsetHeight < MIN_CAR_HEIGHT;
  section.dataset.motion = motion;
  return result;
}

export function useCarHandoffScene(locale: string) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // New copy is fitted in the same commit, before the language crossfade takes its snapshot:
  // waiting for the next refresh left the new words at the old ones' size and then made them jump.
  useLayoutEffect(() => {
    if (sectionRef.current) fitHeadlines(sectionRef.current);
  }, [locale]);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (!section || !stage) return;
    // The section's height (CSS: dawn, frame and hold) must be in place before the timelines are built.
    let tight = cramped(section, stage);
    section.dataset.motion = tight || window.matchMedia(STILL).matches ? 'static' : 'scroll';

    const fit = () => fitHeadlines(section);
    ScrollTrigger.addEventListener('refreshInit', fit);
    fit();

    // The scene is several screens below the first view, so on the first visit its timelines are built right
    // after the first paint: that takes their cost out of the page's start-up (the preloader still covers the
    // page then). The section already has its final height.
    let media: gsap.MatchMedia | null = null;
    const build = () => (media = gsap.matchMedia()).add({
      // Re-run when the layout switches between stacked and side by side. One of the two always matches,
      // so the callback runs on every screen (GSAP skips it when no condition matches: a short phone in
      // landscape was left with every state of the scene shown at once in the same box).
      desktop: '(min-width: 1024px)',
      mobile: '(max-width: 1023px)',
      reduced: '(prefers-reduced-motion: reduce)',
      enoughHeight: '(min-height: 600px)',
      touch: TOUCH_MOTION,
    }, (context) => {
      const { desktop, reduced, enoughHeight, touch } = context.conditions!;
      tight = cramped(section, stage);
      const still = reduced || !enoughHeight || tight;
      section.dataset.motion = still ? 'static' : 'scroll';
      fit();
      if (still) {
        // Each still frame publishes its tone at the middle of the header, including after refresh.
        const panels = Array.from(section.querySelectorAll<HTMLElement>('.car-handoff__panel'));
        const headerLine = () => (document.querySelector('.site-header')?.clientHeight ?? 0) / 2;
        const publishTone = () => {
          const line = headerLine();
          const active = panels.find((panel) => {
            const box = panel.getBoundingClientRect();
            return box.top <= line && box.bottom > line;
          });
          section.dataset.headerTone = active?.dataset.handoffTone ?? '';
        };
        panels.forEach((panel) => {
          ScrollTrigger.create({
            trigger: panel,
            start: () => `top ${headerLine()}px`,
            end: () => `bottom ${headerLine()}px`,
            onToggle: publishTone,
            onRefresh: publishTone,
          });
        });
        publishTone();
        return;
      }

      const select = gsap.utils.selector(section);
      const car = select('[data-car]')[0] as HTMLElement;
      const photo = select('[data-car-photo]')[0] as HTMLElement;
      const lines = (state: string) => select(`[data-text="${state}"] [data-line]`);
      // The stage's own height and the scroll above the sticky frame inside the section (the dawn: CSS padding).
      let height = 0;
      let above = 0;
      const measure = () => {
        height = stage.offsetHeight;
        above = parseFloat(getComputedStyle(section).paddingTop);
      };
      measure();
      const vh = () => height;
      const dawn = () => above;
      const carFrom = desktop ? CAR_FROM.sideBySide : CAR_FROM.stacked;
      const landing = desktop ? LANDING.desktop : LANDING.mobile;
      const AT = timing(desktop ? PACE.desktop : PACE.mobile);
      const { at, pace } = AT;
      // The nose starts just below the frame, with the car at its start scale around its centre.
      const startY = () => vh() - car.offsetTop
        - (car.offsetHeight * (1 - carFrom)) / 2 - car.offsetHeight * carFrom * NOSE_INSET;

      // Position STICK of the timelines falls where the frame sticks.
      const trigger = {
        trigger: section,
        start: () => `top+=${dawn() - STICK * vh()} top`,
        end: () => `+=${AT.distance * vh()}`,
        invalidateOnRefresh: true,
      };

      // The camera, over the hold: no scrub lag, it has to meet the scroll at the scroll's own speed. It lands as
      // the frame sticks and takes off before it lets go (power1.in across twice the distance), as on the rest of
      // the Home, so the sky never goes from still to moving at once.
      const hold = AT.distance - STICK;
      const world = select('[data-handoff-world]')[0] as HTMLElement;
      const onward = select('[data-handoff-onward]')[0] as HTMLElement;
      // As far as the sky is painted below itself (car-handoff.css).
      const rise = () => onward.offsetTop + onward.offsetHeight - world.offsetHeight;
      const takeOff = 2 * rise() / vh();
      const camera = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: section,
          start: () => `top+=${dawn()} top`,
          end: () => `+=${hold * vh()}`,
          scrub: true,
          invalidateOnRefresh: true,
        },
      });
      camera.to({}, { duration: hold }, 0);
      camera.fromTo(select('[data-camera]'), { y: () => landing * vh() },
        { y: 0, duration: landing * 2, ease: 'power1.out' }, 0);
      camera.fromTo(select('[data-camera]'), { y: 0 },
        { y: () => -rise(), duration: takeOff, ease: 'power1.in', immediateRender: false }, hold - takeOff);

      // Scene timeline, in viewport heights: weather, light, lettering and CTA.
      const scene = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { ...trigger, id: 'scene-car-handoff', scrub: 0.5 * (touch ? TOUCH_LAG : 1) },
      });
      scene.to({}, { duration: AT.distance }, 0);

      // Hidden is also the lettering's state outside the timeline: a refresh reverts the timeline and renders
      // only the first line of a staggered entrance again, which left the others on screen from the start.
      const enter = (targets: gsap.TweenTarget, position: number) => {
        const hidden = { opacity: 0, yPercent: 30, ...blur(touch, 10) };
        gsap.set(targets, hidden);
        scene.fromTo(targets, hidden,
          { opacity: 1, yPercent: 0, ...blur(touch, 0), duration: 0.27 * pace, stagger: 0.054 * pace, ease: 'power3.out' }, position);
      };
      const leave = (targets: gsap.TweenTarget, position: number) => scene.to(targets,
        { opacity: 0, yPercent: -20, ...blur(touch, 8), duration: 0.18 * pace, stagger: 0.036 * pace }, position);

      // The first headline simply arrives with the sky, already there.
      // Once the car has parked, the first headline drops out of the frame behind it, a little
      // faster than the scroll, as if the car flew on and left it behind (Jesko's «Fly in / Luxury»).
      // Stacked above the car, it leaves through the top instead, as Jesko's mobile layout does,
      // fading before it reaches the header.
      const stacked = () => window.matchMedia(STACKED).matches;
      scene.fromTo(select('[data-text="a"]'), { y: 0, opacity: 1 }, {
        y: () => (stacked() ? -0.1 : 1) * vh(),
        opacity: () => (stacked() ? 0 : 1),
        duration: 0.85 * pace,
      }, at(1.85));
      enter(lines('b'), at(2.6));
      leave(lines('b'), at(3.25));
      enter(lines('interlude'), at(3.6));
      leave(lines('interlude'), at(4.0));
      // Weather closes in progressively: bright → overcast, and one light dims world and car together.
      const [weatherFrom, weatherTo] = AT.weather;
      scene.fromTo(select('[data-handoff-overcast]'), { opacity: 0 }, { opacity: 1, duration: weatherTo - weatherFrom }, weatherFrom);
      scene.fromTo(select('[data-handoff-grade]'), { backgroundColor: '#ffffff' },
        { backgroundColor: '#b9bfc9', duration: weatherTo - weatherFrom }, weatherFrom);
      // The sky above the frame takes over from the dawn as the weather starts, while both are still near sunny.
      scene.fromTo(select('[data-handoff-above]'), { opacity: 0 },
        { opacity: 1, duration: (weatherTo - weatherFrom) / 5 }, weatherFrom);
      // Ink over the bright sky, white over the overcast one: switched while no lettering is shown.
      scene.fromTo(section, { '--handoff-ink': '#101112' }, { '--handoff-ink': '#fffcf7', duration: 0.05 * pace }, AT.ink);
      const [contrastFrom, contrastTo] = AT.contrast;
      scene.fromTo(select('[data-handoff-contrast]'), { opacity: 0 }, { opacity: 1, duration: contrastTo - contrastFrom }, contrastFrom);
      enter(lines('c'), at(4.25));

      // Car timeline: same range, heavier scrub for some inertia. The world never moves, only the car.
      const cars = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { ...trigger, id: 'scene-car-handoff-cars', scrub: touch ? TOUCH_LAG : 1 },
      });
      cars.to({}, { duration: AT.distance }, 0);
      // It rises at the speed of the scroll until it reaches its box, as if the page carried it…
      // GSAP reads a duration once: each refresh sets it again, or a resized screen kept the old speed.
      const climb = gsap.fromTo(car, { y: startY }, { y: 0, ease: 'none', duration: startY() / vh() });
      cars.add(climb, AT.rise);
      // …while it shrinks slowly, then faster, as it flies away from the camera.
      const [shrinkFrom, shrinkTo] = AT.shrink;
      cars.fromTo(car, { scale: carFrom }, { scale: 1, duration: shrinkTo - shrinkFrom, ease: 'power3.in' }, shrinkFrom);
      // Curtain: the photograph's mask shrinks towards the nose and uncovers the cutaway little by little.
      // The mask height is a CSS variable tweened by GSAP (not written by hand), so it is restored
      // correctly whenever ScrollTrigger refreshes: a hand-written onUpdate left the photograph back
      // on screen after a refresh once the curtain had finished.
      const [curtainFrom, curtainTo] = AT.curtain;
      cars.fromTo(photo, { '--curtain': `${CURTAIN_FROM}%` }, {
        '--curtain': '0%',
        duration: curtainTo - curtainFrom,
        ease: 'power1.inOut',
      }, curtainFrom);

      // Header ink, its backing and the progress others watch come from the timeline that paints the sky, not from
      // the scroll: they change with it, also while its scrub is still catching up after the scroll has stopped.
      const publish = () => {
        const position = scene.time();
        const tone = position < AT.ink - HEADER_INK.lead * pace ? 'light' : 'dark';
        const left = gsap.utils.clamp(0, 1, (AT.ink + HEADER_INK.fade * pace - position) / ((HEADER_INK.fade + HEADER_INK.lead) * pace));
        const support = (tone === 'dark' ? HEADER_INK.support * left : 0).toFixed(2);
        const progress = scene.progress().toFixed(4);
        if (section.dataset.headerSupport !== support) section.dataset.headerSupport = support;
        if (section.dataset.headerTone !== tone) section.dataset.headerTone = tone;
        if (section.dataset.progress !== progress) section.dataset.progress = progress;
      };
      scene.eventCallback('onUpdate', publish);
      publish();
      const onRefreshInit = () => {
        measure();
        climb.duration(startY() / vh());
      };
      ScrollTrigger.addEventListener('refreshInit', onRefreshInit);
      // A refresh re-renders the timeline, possibly without an update afterwards.
      ScrollTrigger.addEventListener('refresh', publish);

      return () => {
        ScrollTrigger.removeEventListener('refreshInit', onRefreshInit);
        ScrollTrigger.removeEventListener('refresh', publish);
        photo.style.removeProperty('--curtain');
        delete section.dataset.progress;
        delete section.dataset.headerSupport;
      };
    }, section);
    const start = () => {
      build();
      scheduleScrollRefresh();
    };
    // Whether there is room for the car is not a media query: a resize that changes it builds the scene again.
    const onResize = () => {
      if (!media || cramped(section, stage) === tight) return;
      media.revert();
      start();
    };
    window.addEventListener('resize', onResize);
    // Under the preloader, when the browser is idle, so the hero photograph paints first; within half a
    // second in any case. Without it (back to the Home from another page) at once.
    let idle = 0;
    let timer = 0;
    let frame = 0;
    if (document.querySelector('.preloader')) {
      frame = requestAnimationFrame(() => {
        if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(start, { timeout: 500 });
        else timer = window.setTimeout(start, 50);
      });
    } else {
      start();
    }

    // Images never change the layout (boxes sized by CSS): only fonts and translations ask for a refresh.
    refreshAfterFonts();
    const observer = new MutationObserver(scheduleScrollRefresh);
    observer.observe(section, { characterData: true, subtree: true });
    scheduleScrollRefresh();

    return () => {
      cancelAnimationFrame(frame);
      if (idle) cancelIdleCallback(idle);
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      ScrollTrigger.removeEventListener('refreshInit', fit);
      media?.revert();
      delete section.dataset.motion;
      delete section.dataset.progress;
      delete section.dataset.headerTone;
      delete section.dataset.headerSupport;
    };
  }, []);

  return { sectionRef, stageRef };
}
