import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { refreshAfterFonts, scheduleScrollRefresh } from '../lib/scrollRefresh';
import { TOUCH_MOTION, blur } from '../lib/touchMotion';

gsap.registerPlugin(ScrollTrigger);

export type SceneKind = 'hero' | 'process';

// All times below are viewports of scroll (one viewport = the stage's height). How long each frame stays
// stuck is CSS's business (--hold, scenes.css): the script reads it from the two boxes.

// Scrub smoothing in seconds: the car scene carries more inertia than lettering.
const scrubLag: Record<SceneKind, number> = { hero: 0.7, process: 0.5 };
// A finger's own momentum already smooths the scroll: with the full lag, the lettering kept drifting after it.
const TOUCH_LAG = 0.5;

// Take-off: over the end of the hold the content starts up with power1.in across half that scroll, so it is
// moving at exactly the scroll's speed when the sticky frame lets go: no jolt from still to moving.
const TAKE_OFF = { desktop: 0.3, mobile: 0.2 };

// Rolling entrance: the rear quarter starts outside the right edge, then the whole car
// centres over a stationary floor. Translation and wheel rotation share this exact interval.
const HERO_ROLL = { desktop: { start: 0.106, duration: 1.193 }, mobile: { start: 0.0125, duration: 0.2925 } };
// Scrub smoothing for the car alone, in seconds: it trails the scroll a little and settles, as the user likes.
const HERO_ROLL_LAG = 1.3;
// Once centred the car never stands still while the page scrolls: it keeps rolling forward at this share of
// its entrance speed until the hero has left the screen, while the camera descends.
const HERO_DRIFT = 0.4;
// The headline and its description are gone before the frame lets go.
const HERO_EXIT = {
  desktop: { title: 0.32, stagger: 0.1, duration: 0.89, ui: 0.39, uiDuration: 0.53 },
  mobile: { title: 0.1, stagger: 0.03, duration: 0.3, ui: 0.08, uiDuration: 0.24 },
};
// The garage lights go down as the camera leaves: from shortly before the frame lets go until the wall is
// off screen. Never to black: the floor's own fall into the dark does the rest.
const DIM = { opacity: 0.6, before: 0.25, after: 0.7 };

// Change ink and its contrast backing together: the wall's bright and dark patches
// have no shared AA crossover. Fading a dark backing in under black ink would make it worse.
// On mobile there is no backing, so the ink switches where black and white contrast equally.
const HERO_TONE_DARK = { desktop: 0.29, mobile: 0.46 };
const HERO_HEADER_SUPPORT = { opacity: 0.36, end: 0.58 };

function heroHeaderSupport(darkness: number, size: 'desktop' | 'mobile') {
  if (size === 'mobile' || darkness < HERO_TONE_DARK.desktop) return 0;
  return HERO_HEADER_SUPPORT.opacity * Math.max(0,
    (HERO_HEADER_SUPPORT.end - darkness) / (HERO_HEADER_SUPPORT.end - HERO_TONE_DARK.desktop));
}

// Viewports each Process step dominates, with a crossfade centred on each boundary.
const STEP = { desktop: 0.459, mobile: 0.288 };
const CROSSFADE = 0.889;
// Process lands instead of stopping dead: its lettering rises this much lower and, once the frame sticks,
// keeps rising and slows to rest over twice that scroll. power1.out starts at twice its average speed,
// so the lettering leaves the scroll at the scroll's own speed (the take-off, mirrored).
const PROCESS_LANDING = 0.08;

/** Each scene is a section in normal flow with one sticky frame; only what is inside the frame moves. */
export function useGsapScene(kind: SceneKind) {
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const matchMedia = gsap.matchMedia();
    matchMedia.add(
      {
        desktop: '(min-width: 1024px)',
        mobile: '(max-width: 1023px)',
        reducedMotion: '(prefers-reduced-motion: reduce)',
        enoughHeight: '(min-height: 600px)',
        touch: TOUCH_MOTION,
      },
      (context) => {
        const { desktop, reducedMotion, enoughHeight, touch } = context.conditions!;
        const select = gsap.utils.selector(section);
        const frame = select('[data-scene-frame]')[0] as HTMLElement;
        const stage = select('[data-scene-stage]')[0] as HTMLElement;
        const world = select('[data-scene-world]');
        const media = select('[data-scene-media]');
        const wheels = select('[data-hero-wheel]');
        const titles = select('[data-scene-title]');
        const ui = select('[data-scene-ui]');
        const handoff = select('[data-scene-handoff]');
        const words = select('[data-process-word]');

        section.dataset.motion = reducedMotion || !enoughHeight ? 'static' : 'scroll';
        section.dataset.progress = '0';
        if (kind === 'hero') {
          delete section.dataset.headerTone;
          delete section.dataset.headerSupport;
        }

        // Short landscape viewports also use the readable layout in plain flow.
        if (reducedMotion || !enoughHeight) {
          if (words.length) gsap.set(words, { opacity: 1, filter: 'none' });
          return;
        }

        const size = desktop ? 'desktop' : 'mobile';
        // The stage's own height (the large viewport, scenes.css), not innerHeight: on phones innerHeight
        // changes with the URL bar while the CSS boxes do not.
        const vh = () => stage.offsetHeight;
        // Frame and section are both sized in lvh, so these counts in viewports hold across refreshes.
        const hold = (section.offsetHeight - frame.offsetHeight) / vh();
        const leaving = section.offsetHeight / vh();
        const takeOff = TAKE_OFF[size];
        const range = (viewports: number, scrub: number | boolean) => ({
          trigger: section, start: 'top top', invalidateOnRefresh: true,
          end: () => `+=${vh() * viewports}`,
          scrub,
        });

        // The scene's own timeline runs over the hold, with some lag. All its tweens are reversible.
        const timeline = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            ...range(hold, scrubLag[kind] * (touch ? TOUCH_LAG : 1)),
            id: `scene-${kind}`,
            onUpdate: (trigger) => {
              section.dataset.progress = trigger.progress.toFixed(4);
            },
          },
        });
        timeline.to({}, { duration: hold }, 0);

        // The camera follows the scroll without lag: it must match the scroll's speed where the frame
        // sticks or lets go.
        const camera = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: range(leaving, true) });
        camera.to({}, { duration: leaving }, 0);
        const lift = (targets: gsap.TweenTarget) => camera.fromTo(targets, { y: 0 }, {
          y: () => -vh() * takeOff / 2,
          duration: takeOff,
          ease: 'power1.in',
          immediateRender: false,
        }, hold - takeOff);

        if (kind === 'hero') {
          // Read layout only when GSAP initialises/refreshes, never integrate frame deltas.
          // CSS supplies the initial left; a centred finish also fits narrow/mobile viewports.
          const travel = () => {
            const layout = getComputedStyle(media[0]);
            return (stage.clientWidth - parseFloat(layout.width)) / 2 - parseFloat(layout.left);
          };
          // The car has its own, heavier scrub: it trails the scroll and settles, so it feels weighty.
          // Car and wheels stay on that one timeline, so the tires never slip.
          const roll = HERO_ROLL[size];
          const rolling = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: range(leaving, HERO_ROLL_LAG * (touch ? TOUCH_LAG : 1)),
          });
          const rollEnd = roll.start + roll.duration;
          const drift = leaving - rollEnd;
          const onward = () => travel() * (1 + HERO_DRIFT * drift / roll.duration);
          const spin = (wheel: Element, distance: number) =>
            distance / (Math.PI * parseFloat(getComputedStyle(wheel).width)) * 360;
          rolling.to(media, { x: travel, duration: roll.duration }, roll.start);
          rolling.to(media, { x: onward, duration: drift }, rollEnd);
          wheels.forEach((wheel) => {
            rolling.to(wheel, { rotation: () => spin(wheel, travel()), duration: roll.duration }, roll.start);
            rolling.to(wheel, { rotation: () => spin(wheel, onward()), duration: drift }, rollEnd);
          });

          const exit = HERO_EXIT[size];
          titles.forEach((title, index) => {
            timeline.to(title, {
              x: () => window.innerWidth * (index === 0 ? -0.18 : 0.12),
              yPercent: index === 0 ? -65 : -38,
              opacity: 0,
              ...blur(touch, 12),
              duration: exit.duration,
            }, exit.title + index * exit.stagger);
          });
          timeline.to(ui, { autoAlpha: 0, y: -24, duration: exit.uiDuration }, exit.ui);

          lift(world);
          camera.fromTo(handoff, { opacity: 0 }, {
            opacity: DIM.opacity, duration: DIM.before + DIM.after, ease: 'sine.inOut',
          }, hold - DIM.before);

          // The header follows the lights: its ink turns white once the wall behind it is dim enough.
          const publishTone = () => {
            const darkness = Number(gsap.getProperty(handoff[0], 'opacity'));
            const tone = darkness >= HERO_TONE_DARK[size] ? 'dark' : '';
            const support = heroHeaderSupport(darkness, size).toFixed(4);
            // Both writes reach the header in one MutationObserver batch, before the next paint.
            if (section.dataset.headerSupport !== support) section.dataset.headerSupport = support;
            if (section.dataset.headerTone !== tone) section.dataset.headerTone = tone;
          };
          camera.eventCallback('onUpdate', publishTone);
          publishTone();
          // A refresh re-renders the timeline, possibly without an update afterwards.
          ScrollTrigger.addEventListener('refresh', publishTone);
          return () => ScrollTrigger.removeEventListener('refresh', publishTone);
        }

        const step = STEP[size];
        const fade = step * CROSSFADE;
        gsap.set(words, { opacity: 0.26, ...blur(touch, 0.4) });
        gsap.set(words[0], { opacity: 1, ...blur(touch, 0) });
        // Animate the whole row so its number, word and detail share one envelope.
        words.forEach((word, index) => {
          if (index > 0) {
            timeline.to(word, { opacity: 1, ...blur(touch, 0), duration: fade }, index * step - fade / 2);
          }
          if (index < words.length - 1) {
            timeline.to(word, { opacity: 0.26, ...blur(touch, 0.4), duration: fade }, (index + 1) * step - fade / 2);
          }
        });
        timeline.to(words, { y: -18, duration: hold }, 0);

        // The lettering lands as the frame sticks and leaves upward with the page; it never fades to black.
        const lettering = [words[0].parentElement, ...ui];
        camera.fromTo(lettering, { y: () => vh() * PROCESS_LANDING }, {
          y: 0, duration: PROCESS_LANDING * 2, ease: 'power1.out',
        }, 0);
        lift(lettering);
      },
      section,
    );

    // Fonts and translations may change the layout. Images do not: their boxes are sized by CSS, and a
    // refresh for each late image interrupted the scroll on phones.
    refreshAfterFonts();
    const observer = new MutationObserver(scheduleScrollRefresh);
    observer.observe(section, { characterData: true, subtree: true });
    scheduleScrollRefresh();

    return () => {
      observer.disconnect();
      matchMedia.revert();
      delete section.dataset.motion;
      delete section.dataset.progress;
      delete section.dataset.headerTone;
      delete section.dataset.headerSupport;
    };
  }, [kind]);

  return sectionRef;
}
