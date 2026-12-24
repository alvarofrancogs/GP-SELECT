import { expect, it } from 'vitest';

const sources = import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

// Imported by a page, they end up in a stylesheet of their own that the build may load after the page's: their general
// rules then win, and once cropped the catalogue's photographs.
it.each(['interiors.css', 'select.css'])('loads %s from the entry only, before every page stylesheet', (name) => {
  const importers = Object.keys(sources).filter((path) => new RegExp(`import '[^']*/${name.replace('.', '\\.')}'`).test(sources[path]!));
  expect(importers).toEqual(['../main.tsx']);
});
