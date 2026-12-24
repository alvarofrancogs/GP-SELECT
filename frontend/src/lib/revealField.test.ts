import { afterEach, expect, it, vi } from 'vitest';
import { focusField } from './revealField';

afterEach(() => {
  document.body.innerHTML = '';
  delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

function field(height: number) {
  document.body.innerHTML = '<div class="contact-field" style="scroll-margin-top: 100px; scroll-margin-bottom: 24px"><label for="car">Car</label><button id="car"></button></div>';
  const element = document.querySelector<HTMLElement>('.contact-field')!;
  Object.defineProperty(element, 'offsetHeight', { value: height });
  const reveal = vi.fn();
  HTMLElement.prototype.scrollIntoView = reveal;
  focusField('car');
  return reveal;
}

it('brings the whole field into view when it fits', () => {
  expect(field(120)).toHaveBeenCalledWith({ block: 'nearest', behavior: 'instant' });
  expect(document.activeElement?.id).toBe('car');
});

it('starts at the label when the field is taller than the room under the header', () => {
  expect(field(window.innerHeight)).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
});
