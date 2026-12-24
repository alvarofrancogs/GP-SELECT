// Safari 15–18 and Chrome on Android tint their bar with <meta name="theme-color">: a fixed colour was a
// mismatched strip over most of the Home, so it follows the colour at the top of the page, gradients included.
export const THEME = {
  paper: '#f5f2ec',
  dark: '#090a0c',
  /** The garage floor, as the hero's stage paints it (scenes.css). */
  floor: '#bda995',
  /** The top of the bright sky plate, and of the overcast one under the weather's light. */
  sky: '#dbe9f7',
  overcast: '#4a5669',
} as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value));

/** A colour between two #rrggbb ones, in eight steps: neither the bar nor the document's background (a repaint of
    the whole page) is rewritten at every pixel. */
export function mixColor(from: string, to: string, amount: number) {
  const step = Math.round(clamp(amount) * 8) / 8;
  return `#${[1, 3, 5].map((at) => {
    const [a, b] = [from, to].map((color) => parseInt(color.slice(at, at + 2), 16));
    return Math.round(a + (b - a) * step).toString(16).padStart(2, '0');
  }).join('')}`;
}

/** How far down an element the top edge of the screen is (0–1), or null when it is not there. */
function into(element: Element | null) {
  const box = element?.getBoundingClientRect();
  // A sticky frame can settle a fraction of a pixel below 0.
  return box && box.height && box.top <= 1 && box.bottom > 0 ? Math.max(0, -box.top / box.height) : null;
}

/** The colour at the top of the screen on the Home, from where its stretches are and how far their lights have
    gone (GSAP writes the opacities inline); `elsewhere` below its scenes. */
export function homeThemeColor(elsewhere: string) {
  const find = (selector: string) => document.querySelector<HTMLElement>(selector);
  const opacity = (selector: string) => Number(find(selector)?.style.opacity || 0);
  // Later stretches lie over earlier ones where they overlap, so they are asked first.
  const car = find('.car-handoff');
  const dawn = into(find('.car-handoff__dawn'));
  if (dawn !== null) return mixColor(THEME.dark, THEME.sky, smooth((dawn - 0.06) / 0.94));
  if (into(car) !== null && into(find('.car-handoff__frame')) !== null) {
    const still = car?.dataset.motion === 'static';
    const overcast = still ? Number(car?.dataset.headerTone === 'dark') : opacity('[data-handoff-overcast]');
    return mixColor(THEME.sky, THEME.overcast, overcast);
  }
  const dim = opacity('[data-scene-handoff]');
  // Before Process: on phones its top lies over the descent, which is what shows there.
  const descent = into(find('.hero-descent'));
  if (descent !== null) return mixColor(mixColor(THEME.floor, THEME.dark, dim), THEME.dark, smooth(descent));
  if (into(find('.process-scene')) !== null) return THEME.dark;
  // The hero is first on the page: during top rubber-banding its top goes positive, yet its wall still leads.
  const heroStage = find('.hero-stage')?.getBoundingClientRect();
  if (!heroStage || !heroStage.height || heroStage.bottom <= 0) return elsewhere;
  // The floor's own top edge: where it falls on the screen depends on its shape.
  const floor = find('.hero-floor')?.getBoundingClientRect();
  const wall = getComputedStyle(document.documentElement).getPropertyValue('--page-top').trim();
  return mixColor(floor && floor.height && floor.top <= 0 ? THEME.floor : wall, THEME.dark, dim);
}

/** Writes only on change: the header calls this on every scroll frame. */
export function setThemeColor(color: string) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && meta.content !== color) meta.content = color;
}
