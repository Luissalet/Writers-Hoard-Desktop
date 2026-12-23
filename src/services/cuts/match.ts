// How alike two sentences are, and what one loses on the way to the other. Pure.
import { COMMON, tokensOf } from './text';

/** Longest common subsequence of two word lists: for each word of `a`, whether it survives in `b`. */
export function kept(a: readonly string[], b: readonly string[]): Uint8Array {
  const out = new Uint8Array(a.length);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) out[head++] = 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) { tail += 1; out[a.length - tail] = 1; }
  const n = a.length - head - tail, m = b.length - head - tail;
  if (!n || !m) return out;
  const width = m + 1, table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    table[i * width + j] = a[head + i] === b[head + j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  }
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[head + i] === b[head + j]) { out[head + i] = 1; i++; j++; }
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++; else j++;
  }
  return out;
}
const sum = (list: Uint8Array): number => { let total = 0; for (const value of list) total += value; return total; };

export interface Likeness { /** Share of `a` that is in `b`. */ a: number; /** Share of `b` that comes from `a`. */ b: number; /** Both at once. */ both: number; common: number }
export function likeness(a: readonly string[], b: readonly string[]): Likeness {
  const common = a.length && b.length ? sum(kept(a, b)) : 0;
  return { a: a.length ? common / a.length : 0, b: b.length ? common / b.length : 0, both: a.length + b.length ? 2 * common / (a.length + b.length) : 0, common };
}

/** Whether two sentences are the same one, before and after somebody worked on it. */
export function sameSentence(a: readonly string[], b: readonly string[]): number {
  const small = Math.min(a.length, b.length);
  if (!small) return 0;
  const bag = new Set(b);
  let shared = 0;
  for (const token of a) if (bag.has(token)) shared += 1;
  // Cheap refusal first: without a third of the words in common there is nothing to align.
  if (shared < Math.max(1, small * 0.34)) return 0;
  const like = likeness(a, b);
  if (small < 4) return like.both >= 0.66 ? like.both : like.common === small && small >= 2 ? 0.6 : 0;
  if (like.both >= 0.5) return like.both;
  if (like.a >= 0.7 || like.b >= 0.8) return Math.max(like.a, like.b) * 0.8;
  return 0;
}

export interface Lost { text: string; from: number; to: number; words: number }
const WORDS = /[\p{L}\p{N}]+/gu;

/** The stretches of `before` of at least `least` words in a row that are not in `after`. */
export function lostRuns(before: string, after: string, least: number): Lost[] {
  const words = [...before.matchAll(WORDS)].map(found => ({ from: found.index, to: found.index + found[0].length, token: tokensOf(found[0]).join('') }));
  const stays = kept(words.map(word => word.token), tokensOf(after));
  // «y», «en», «de la»: small words that happen to be on both sides do not make one cut into three.
  for (let i = 0; i < words.length;) {
    if (!stays[i]) { i++; continue; }
    let j = i;
    while (j < words.length && stays[j]) j++;
    if (i > 0 && j < words.length && j - i <= 2 && words.slice(i, j).every(word => COMMON.has(word.token))) stays.fill(0, i, j);
    i = j;
  }
  const out: Lost[] = [];
  for (let i = 0; i < words.length;) {
    if (stays[i]) { i++; continue; }
    let j = i;
    while (j < words.length && !stays[j]) j++;
    if (j - i >= least) out.push({ text: before.slice(words[i].from, words[j - 1].to), from: words[i].from, to: words[j - 1].to, words: j - i });
    i = j;
  }
  return out;
}

function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = row;
  }
  return previous[b.length];
}

/** A slip corrected (a letter, a doubled word), not a choice of words. */
export function onlyTypos(before: string, after: string): boolean {
  const a = tokensOf(before), b = tokensOf(after);
  if (a.join('') === b.join('')) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail), y = b.slice(head, b.length - tail);
  if (x.length > 1 || y.length > 1) return false;
  if (!x.length || !y.length) return (x[0] ?? y[0] ?? '') === (a[head - 1] ?? '');
  const limit = Math.min(x[0].length, y[0].length) >= 5 ? 2 : 1;
  return Math.min(x[0].length, y[0].length) >= 3 && distance(x[0], y[0], limit) <= limit;
}
