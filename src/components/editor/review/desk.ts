// What waits for the author in the text on screen: proposals, orders and the
// reading of the prose. One component works it out per page and the line over
// it, the card at a passage and the panels beside it read the same.

import { useCallback, useSyncExternalStore, type RefObject } from 'react';
import type { MarginOrders } from '../orders/useMarginOrders';
import type { Review } from '../proposals/useReview';
import type { ProseReview } from '../prose/useProse';

export type Surface = RefObject<HTMLDivElement | null>;
export interface Desk {
  review: Review;
  orders: MarginOrders;
  prose: ProseReview | null;
  /** The order whose card is open. */
  order: string | null;
  openOrder: (id: string | null) => void;
}

const desks = new WeakMap<Surface, Desk>();
const watching = new WeakMap<Surface, Set<() => void>>();

export function layDesk(surface: Surface, desk: Desk | null): void {
  if (desk) desks.set(surface, desk); else desks.delete(surface);
  for (const changed of [...watching.get(surface) ?? []]) changed();
}

function useWatched<T>(surface: Surface, read: (desk: Desk | undefined) => T): T {
  const subscribe = useCallback((changed: () => void) => {
    const all = watching.get(surface) ?? new Set();
    watching.set(surface, all);
    all.add(changed);
    return () => { all.delete(changed); };
  }, [surface]);
  return useSyncExternalStore(subscribe, () => read(desks.get(surface)));
}
const whole = (desk: Desk | undefined): Desk | null => desk ?? null;
export const useDesk = (surface: Surface): Desk | null => useWatched(surface, whole);

const canAsk = (desk: Desk | undefined): boolean => !!desk?.orders.available;
/** The same for whoever is outside the page, like the search: opens the request over the open chapter. */
export const canAskForChange = (surface: Surface): boolean => canAsk(desks.get(surface));
export const askForChangeAt = (surface: Surface): void => desks.get(surface)?.orders.start();
/** Asks for a change where the selection is; undefined where nobody can answer. */
export function useAskForChange(surface: Surface): (() => void) | undefined {
  const available = useWatched(surface, canAsk);
  const ask = useCallback(() => desks.get(surface)?.orders.start(), [surface]);
  return available ? ask : undefined;
}
