import { ownerAt } from './simulate';
import type { TerritoryRaster } from './territory';
import type { HistoryEvent, HistoryInput, WorldHistory } from './types';

export type PlaceSnapshot =
  | { state: 'held'; realm: string }
  | { state: 'unfounded' | 'ruined' | 'independent'; realm: null };

/** Endpoint differences only. A round trip between identical endpoints is still in the chronicle. */
export function comparePlaces(input: HistoryInput, history: WorldHistory, fromYear: number, toYear: number) {
  function snapshot(key: string, year: number): PlaceSnapshot {
    const realm = ownerAt(history, key, year);
    if (realm) return { state: 'held', realm };
    if (realm === '') return { state: 'independent', realm: null };
    return { state: year < (history.founded[key] ?? history.startYear) ? 'unfounded' : 'ruined', realm: null };
  }

  // Events in (earlier, later] explain how the earlier snapshot became the later one.
  const byPlace = new Map<string, HistoryEvent[]>();
  for (const event of history.events) {
    if (event.year <= Math.min(fromYear, toYear) || event.year > Math.max(fromYear, toYear)) continue;
    for (const key of new Set([event.place, event.toPlace])) {
      if (!key) continue;
      const list = byPlace.get(key) ?? [];
      list.push(event);
      byPlace.set(key, list);
    }
  }
  return [...input.places, ...input.ruins].flatMap(({ key, name, x, y }) => {
    const before = snapshot(key, fromYear), after = snapshot(key, toYear);
    if (before.realm === after.realm && before.state === after.state) return [];
    return [{ key, name, x, y, before, after, events: byPlace.get(key) ?? [] }];
  });
}

/** Raster indices are local to each year. Equality is by polity key, including loss of control. */
export function compareTerritories(from: TerritoryRaster, to: TerritoryRaster) {
  const mask = new Uint8Array(to.owner.length);
  let changedCells = 0;
  for (let i = 0; i < mask.length; i++) {
    if (from.polities[from.owner[i]] !== to.polities[to.owner[i]]) {
      mask[i] = 1;
      changedCells++;
    }
  }
  return { mask, changedCells };
}
