// The outline as a tree, with no screen in sight: who hangs from whom, in what
// order it reads, and what changes when a line goes one step in or out.

import type { OutlineBeat } from './types';

type Level = OutlineBeat['level'];
export type BeatRow = Pick<OutlineBeat, 'id' | 'parentId' | 'order' | 'level'>;
export interface BeatMove { id: string; changes: { parentId?: string | undefined; level?: Level } }

export const LEVELS: readonly Level[] = ['act', 'chapter', 'scene', 'beat'];
const step = (level: Level, by: number): Level => LEVELS[Math.min(LEVELS.length - 1, Math.max(0, LEVELS.indexOf(level) + by))];
/** The level of what hangs from a beat of this one. */
export const levelInside = (level: Level): Level => step(level, 1);

/** Whom a beat hangs from. One whose parent is gone stands at the top: it is still in the plan. */
const parentOf = (beats: readonly BeatRow[], beat: BeatRow): string | undefined => beat.parentId && beat.parentId !== beat.id && beats.some(row => row.id === beat.parentId) ? beat.parentId : undefined;

export function childrenOf<T extends BeatRow>(beats: readonly T[], parentId?: string): T[] {
  return beats.filter(beat => parentOf(beats, beat) === parentId).sort((a, b) => a.order - b.order);
}

/** The lines as they read from top to bottom, without what is folded away. */
export function readingOrder<T extends BeatRow>(beats: readonly T[], folded: ReadonlySet<string> = new Set()): { beat: T; depth: number; inside: number }[] {
  const out: { beat: T; depth: number; inside: number }[] = [], seen = new Set<string>();
  const walk = (parentId: string | undefined, depth: number) => {
    for (const beat of childrenOf(beats, parentId)) {
      if (seen.has(beat.id)) continue;
      seen.add(beat.id);
      const row = { beat, depth, inside: childrenOf(beats, beat.id).length };
      out.push(row);
      if (!folded.has(beat.id)) walk(beat.id, depth + 1);
    }
  };
  walk(undefined, 0);
  // Two beats that hang from each other hang from nothing; they are shown rather than lost.
  if (!folded.size) for (const beat of beats) if (!seen.has(beat.id)) out.push({ beat, depth: 0, inside: 0 });
  return out;
}

const ids = (beats: readonly BeatRow[]): string[] => readingOrder(beats).map(row => row.beat.id);

/** The whole order with a new line right under `id`, as its first child or after all that hangs from it. */
export function orderWithNew(beats: readonly BeatRow[], id: string, newId: string, inside: boolean): string[] {
  const rows = readingOrder(beats.filter(beat => beat.id !== newId)), at = rows.findIndex(row => row.beat.id === id), order = rows.map(row => row.beat.id);
  if (at < 0) return [...order, newId];
  let end = at + 1;
  if (!inside) while (end < rows.length && rows[end].depth > rows[at].depth) end++;
  return [...order.slice(0, end), newId, ...order.slice(end)];
}

/** The whole order once `id` takes the place of `overId`; what hangs from it goes along. Null when nothing changes. */
export function orderMoved(beats: readonly BeatRow[], id: string, overId: string): string[] | null {
  const moved = beats.find(beat => beat.id === id);
  if (!moved) return null;
  const group = childrenOf(beats, parentOf(beats, moved)).map(beat => beat.id);
  // Dropped on a line that hangs from a neighbour: it is the neighbour that counts.
  let over = beats.find(beat => beat.id === overId);
  for (let guard = beats.length; over && !group.includes(over.id) && guard > 0; guard--) { const up = parentOf(beats, over); over = beats.find(beat => beat.id === up); }
  if (!over || !group.includes(over.id) || over.id === id) return null;
  const order = [...group];
  order.splice(group.indexOf(over.id), 0, ...order.splice(group.indexOf(id), 1));
  return ids(beats.map(beat => order.includes(beat.id) ? { ...beat, order: order.indexOf(beat.id) } : beat));
}

const depthOf = (beats: readonly BeatRow[], id: string): number => readingOrder(beats).find(row => row.beat.id === id)?.depth ?? 0;

/** The beat and all under it, each one level in or out. */
function relevel(beats: readonly BeatRow[], root: BeatRow, by: number): BeatMove[] {
  const out: BeatMove[] = [], walk = (beat: BeatRow, guard: number) => {
    const level = step(beat.level, by);
    if (level !== beat.level) out.push({ id: beat.id, changes: { level } });
    if (guard > 0) for (const child of childrenOf(beats, beat.id)) walk(child, guard - 1);
  };
  walk(root, LEVELS.length * 4);
  return out;
}
/** What hangs from `id` is a level below it. A plain beat something is hung from stops being one: it takes the
    level of where it stands (a part at the top, a chapter under it), so a plan written straight down gets its
    parts by putting lines inside others. */
export function levelsInside(beats: readonly BeatRow[], id: string): { own: Level; inside: Level } {
  const beat = beats.find(row => row.id === id), own = beat && beat.level !== 'beat' ? beat.level : LEVELS[Math.min(depthOf(beats, id), LEVELS.length - 1)];
  return { own, inside: levelInside(own) };
}

/** What changes in each beat, and how the whole plan reads afterwards. */
export interface Step { moves: BeatMove[]; order: string[] }
const hang = (beats: readonly BeatRow[], beat: BeatRow, by: number, parentId: string | undefined, order: number): Step => {
  const leveled = by ? relevel(beats, beat, by) : [], own = leveled.find(move => move.id === beat.id);
  const moves = [{ id: beat.id, changes: { ...own?.changes, parentId } }, ...leveled.filter(move => move.id !== beat.id)];
  return { moves, order: ids(beats.map(row => row.id === beat.id ? { ...row, parentId, order } : row)) };
};

/** One step in: it hangs from the line above of its own group, after what hangs there. Null for the first of a group. */
export function stepIn(beats: readonly BeatRow[], id: string): Step | null {
  const beat = beats.find(row => row.id === id);
  if (!beat) return null;
  const group = childrenOf(beats, parentOf(beats, beat)), above = group[group.findIndex(row => row.id === id) - 1];
  if (!above) return null;
  const { own, inside } = levelsInside(beats, above.id);
  const step = hang(beats, beat, LEVELS.indexOf(inside) - LEVELS.indexOf(beat.level), above.id, Math.max(-1, ...childrenOf(beats, above.id).map(row => row.order)) + 1);
  return own === above.level ? step : { ...step, moves: [...step.moves, { id: above.id, changes: { level: own } }] };
}

/** One step out: it goes right after what it hung from. Null at the top. */
export function stepOut(beats: readonly BeatRow[], id: string): Step | null {
  const beat = beats.find(row => row.id === id), parentId = beat && parentOf(beats, beat), parent = beats.find(row => row.id === parentId);
  if (!beat || !parent) return null;
  return hang(beats, beat, LEVELS.indexOf(parent.level) - LEVELS.indexOf(beat.level), parentOf(beats, parent), parent.order + .5);
}

/** Hung from another line, or at the top without one, at a place among what is already there (0 is the first;
    none, the last). All that hangs from it goes along. 'loop' when it would end up hanging from itself. */
export function stepUnder(beats: readonly BeatRow[], id: string, parentId?: string, place?: number): Step | 'loop' | null {
  // Its own numbers may repeat or skip: they are dealt again so that there is a gap to go into.
  const read = ids(beats), rows = beats.map(row => ({ ...row, order: read.indexOf(row.id) }));
  const beat = rows.find(row => row.id === id);
  if (!beat || (parentId !== undefined && !rows.some(row => row.id === parentId))) return null;
  for (let up = parentId, guard = rows.length; up && guard >= 0; guard--) { if (up === id) return 'loop'; up = parentOf(rows, rows.find(row => row.id === up)!); }
  const there = childrenOf(rows, parentId).filter(row => row.id !== id), at = Math.min(there.length, Math.max(0, place ?? there.length));
  const order = at ? there[at - 1].order + .5 : (there[0]?.order ?? beat.order) - .5;
  if (parentOf(rows, beat) === parentId) return hang(rows, beat, 0, parentId, order);
  if (parentId === undefined) return hang(rows, beat, LEVELS.indexOf(there[0]?.level ?? 'act') - LEVELS.indexOf(beat.level), undefined, order);
  const { own, inside } = levelsInside(rows, parentId), step = hang(rows, beat, LEVELS.indexOf(inside) - LEVELS.indexOf(beat.level), parentId, order);
  return own === rows.find(row => row.id === parentId)!.level ? step : { ...step, moves: [...step.moves, { id: parentId, changes: { level: own } }] };
}
