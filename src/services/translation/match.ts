// What the author changed since a chapter was translated, sentence by sentence.
// Whatever still reads the same keeps its translation, wherever it moved to
// within its place in the order; only the sentence that was touched is old.
import { marksOf, plainOf } from './markup';
import type { SourceBlock, SourceSentence } from './source';
import type { Segment } from './types';

export type CellState = 'empty' | 'done' | 'stale' | 'gone';
export interface Cell {
  state: CellState;
  /** Paragraph it belongs to; for a sentence that is gone, the one it was next to. */
  block: number;
  /** Place among the paragraph's sentences; -1 when it is gone. */
  at: number;
  sentence?: SourceSentence;
  segment?: Segment;
}

const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
export const sourceKey = (marked: string): string => `${squash(plainOf(marked))}\u0000${marksOf(marked).tags.join()}`;

const wordsOf = (text: string) => plainOf(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** 0..1, how much of two sentences is the same, in the same order. */
export function likeness(a: string, b: string): number {
  const x = wordsOf(a), y = wordsOf(b);
  if (!x.length || !y.length) return 0;
  let row = new Array<number>(y.length + 1).fill(0);
  for (const word of x) { const next = [0]; for (let j = 1; j <= y.length; j++) next[j] = word === y[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]); row = next; }
  return (2 * row[y.length]) / (x.length + y.length);
}

/** Pairs of equal items in order, as many as there are. */
function commonPairs(a: readonly string[], b: readonly string[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) { out.push([head, head]); head++; }
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail, m = b.length - head - tail;
  if (n && m) {
    const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i][j] = a[head + i] === b[head + j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[head + i] === b[head + j]) { out.push([head + i, head + j]); i++; j++; }
      else if (table[i + 1][j] >= table[i][j + 1]) i++; else j++;
    }
  }
  for (let k = tail; k > 0; k--) out.push([a.length - k, b.length - k]);
  return out;
}

const LIKE = 0.34;
/** Pairs inside a stretch where nothing is equal: the same number of sentences are taken one by one; otherwise the closest ones, in order. */
function closestPairs(a: readonly string[], b: readonly string[]): Array<[number, number]> {
  if (a.length === b.length) return a.map((_, i) => [i, i]);
  const score = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  const like = a.map((x) => b.map((y) => { const v = likeness(x, y); return v >= LIKE ? v : 0; }));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) score[i][j] = Math.max(score[i + 1][j], score[i][j + 1], like[i][j] ? like[i][j] + score[i + 1][j + 1] : 0);
  const out: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (like[i][j] && score[i][j] === like[i][j] + score[i + 1][j + 1]) { out.push([i, j]); i++; j++; }
    else if (score[i][j] === score[i + 1][j]) i++; else j++;
  }
  return out;
}

const groupOf = (item: { role: string; note?: string }) => `${item.role}|${item.note ?? ''}`;

/** The chapter as it is now, each sentence with what it has in the other language. */
export function lineUp(blocks: readonly SourceBlock[], segments: readonly Segment[]): Cell[] {
  const stored = new Map<string, Segment[]>();
  for (const segment of segments) stored.set(groupOf(segment), [...(stored.get(groupOf(segment)) ?? []), segment]);
  const groups = new Map<string, Array<{ block: SourceBlock; at: number }>>();
  for (const block of blocks) groups.set(groupOf(block), [...(groups.get(groupOf(block)) ?? []), ...block.sentences.map((_, at) => ({ block, at }))]);
  const out: Cell[] = [];
  for (const [key, now] of groups) {
    const old = stored.get(key) ?? [];
    stored.delete(key);
    const a = old.map((s) => sourceKey(s.source)), b = now.map(({ block, at }) => sourceKey(block.sentences[at].text));
    const pairs = new Map<number, number>(), equal = commonPairs(a, b);
    for (const [i, j] of equal) pairs.set(j, i);
    let i0 = 0, j0 = 0;
    for (const [i, j] of [...equal, [a.length, b.length] as [number, number]]) {
      if (i > i0 && j > j0) for (const [x, y] of closestPairs(old.slice(i0, i).map((s) => s.source), now.slice(j0, j).map(({ block, at }) => block.sentences[at].text))) pairs.set(j0 + y, i0 + x);
      i0 = i + 1; j0 = j + 1;
    }
    let next = 0;
    const gone = (until: number, block: number) => { for (; next < until; next++) if (old[next].target || old[next].joined) out.push({ state: 'gone', block, at: -1, segment: old[next] }); };
    now.forEach(({ block, at }, j) => {
      const i = pairs.get(j), sentence = block.sentences[at];
      if (i === undefined) { out.push({ state: 'empty', block: block.index, at, sentence }); return; }
      gone(i, at ? block.index : Math.max(blocks[0].index, block.index - 1));
      next = i + 1;
      const segment = old[i], done = segment.target || segment.joined;
      out.push({ state: !done ? 'empty' : a[i] === b[j] ? 'done' : 'stale', block: block.index, at, sentence, segment });
    });
    gone(old.length, now.at(-1)?.block.index ?? 0);
  }
  return out;
}

/** The rows a chapter keeps for what it says now: every sentence once, in order. Old text stays where it was made from. */
export function segmentsFor(blocks: readonly SourceBlock[], segments: readonly Segment[], newId: () => string): Segment[] {
  return lineUp(blocks, segments).flatMap((cell): Segment[] => {
    if (cell.state === 'gone') return [cell.segment!];
    const block = blocks[cell.block];
    if (cell.segment) return [cell.state === 'empty' ? { ...cell.segment, source: cell.sentence!.text } : cell.segment];
    return [{ id: newId(), role: block.role, ...(block.note !== undefined ? { note: block.note } : {}), source: cell.sentence!.text, target: '' }];
  });
}
