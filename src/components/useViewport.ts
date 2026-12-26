import { useSyncExternalStore } from 'react';

export type Viewport = 'phone' | 'tablet' | 'desktop';

// Phones (and iPad slide-over) are narrow; iPads are tablet width in either
// orientation; anything wider is desktop.
const PHONE = '(max-width: 699px)';
const TABLET = '(min-width: 700px) and (max-width: 1199px)';

function read(): Viewport {
  if (typeof window === 'undefined' || !window.matchMedia) return 'desktop';
  if (window.matchMedia(PHONE).matches) return 'phone';
  if (window.matchMedia(TABLET).matches) return 'tablet';
  return 'desktop';
}

function subscribe(onChange: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const queries = [PHONE, TABLET].map((q) => window.matchMedia(q));
  queries.forEach((q) => q.addEventListener?.('change', onChange));
  window.addEventListener('resize', onChange);
  return () => {
    queries.forEach((q) => q.removeEventListener?.('change', onChange));
    window.removeEventListener('resize', onChange);
  };
}

export function useViewport(): Viewport {
  return useSyncExternalStore(subscribe, read, () => 'desktop');
}

/** True on touch screens (iPhone, iPad without a trackpad). */
export function isCoarsePointer() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
}
