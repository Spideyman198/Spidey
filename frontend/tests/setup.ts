import '@testing-library/jest-dom/vitest';

// jsdom implements no `matchMedia`, and the theme layer queries it for the OS
// colour scheme. Install an inert default (light, no-op listeners) so any
// component render works; a test that exercises OS-follow behaviour installs
// its own stub over this one.
window.matchMedia = (query: string): MediaQueryList => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
});
