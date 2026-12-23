import { useEffect, useRef } from 'react';
import type { FamilyThing } from './install';

type Opener = (id: string, thing: FamilyThing) => boolean | void;
const openers = new Map<symbol, { kinds: readonly string[]; open: Opener }>();

/** What the shared gestures do when asked to open one of this app's things: the page in front answers first. */
export function openLibraryThing(thing: FamilyThing): boolean {
  if (thing.app !== 'writer') return false;
  for (const { kinds, open } of [...openers.values()].reverse()) if (kinds.includes(thing.kind) && open(decodeURIComponent(thing.id), thing) !== false) return true;
  return false;
}

export function useLibraryGestures({ kinds, open }: { kinds: readonly string[]; open: Opener }): void {
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  const key = kinds.join(',');
  useEffect(() => {
    const id = Symbol(key);
    openers.set(id, { kinds: key.split(','), open: (thingId, thing) => latest.current(thingId, thing) });
    return () => { openers.delete(id); };
  }, [key]);
}
