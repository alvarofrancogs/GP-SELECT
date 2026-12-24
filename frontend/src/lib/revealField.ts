/** Brings a whole form field into view, label included, between its scroll margins and the page's scroll padding
    (header above, floating button below). A field taller than that room, as on a phone lying down, shows its
    start: `nearest` would align its end and leave the label under the header. */
export function revealField(input: Element | null) {
  const field = input?.closest<HTMLElement>('.contact-field');
  if (!field) return;
  const px = (value: string) => parseFloat(value) || 0;
  const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(field);
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement);
  const taken = [scrollMarginTop, scrollMarginBottom, scrollPaddingTop, scrollPaddingBottom].reduce((sum, value) => sum + px(value), 0);
  // jsdom has no scrollIntoView.
  field.scrollIntoView?.({ block: field.offsetHeight > window.innerHeight - taken ? 'start' : 'nearest', behavior: 'instant' });
}

/** Focus and reveal together: iOS does not scroll to a date field, or to a list, on focus(). */
export function focusField(id: string) {
  const input = document.getElementById(id);
  input?.focus({ preventScroll: true });
  revealField(input);
}
