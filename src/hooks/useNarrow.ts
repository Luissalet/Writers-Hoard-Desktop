import { useSyncExternalStore } from 'react';

const query = () => window.matchMedia('(max-width: 760px)');

/** A phone, or a window as thin as one. */
export const useNarrow = (): boolean => useSyncExternalStore(
  changed => { const media = query(); media.addEventListener('change', changed); return () => media.removeEventListener('change', changed); },
  () => query().matches,
  () => false,
);
