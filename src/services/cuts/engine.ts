// ============================================================================
// What a chapter loses, told apart from what is merely being typed
// ============================================================================
//
// The engine watches one chapter through the texts that reach the disk. It keeps
// every sentence that is alive and, in its place among them, the ones that have
// just gone. A sentence that has gone waits a moment: if it comes back (undo,
// paste), or returns with other words, nothing was thrown away. Only what stays
// out becomes a cut, together with whatever went beside it: a clause, a sentence,
// a paragraph, a scene. Typing, slips and moving things about are never cuts.
//
// Pure: no clock, no database. The caller says what time it is.

import { clipSpans, contentWords, fingerprint, hashOf, plain, sentencesOf, tokensOf, wordCount, type Block, type BlockKind, type Span } from './text';
import { kept, likeness, lostRuns, onlyTypos, sameSentence } from './match';

export type Hand = 'author' | 'agent' | 'replace' | 'restore' | 'import';
export type CutKind = 'clause' | 'sentence' | 'paragraph' | 'scene';

interface Item {
  h: string; t: string; /** Words. */ n: number; k: BlockKind; m?: Span[];
  /** Paragraph it belongs to: the same number for as long as the paragraph lives. */
  p: number;
  /** First sentence of its paragraph. */
  f?: 1;
  born: number;
  /** When it left the chapter. Alive while this is missing. */
  gone?: number; by?: Hand; /** The agent's tool, when it was one. */ tool?: string;
  /** When it began to read as it does now. */
  since: number;
  /** Fuller readings of this sentence since somebody started working on it, oldest first. */
  old?: string[]; touched?: number;
  /** How it read when it was last at rest. */
  was?: string;
}
export interface DraftMark { /** Sentence fingerprints and their words, in order. */ s: Array<[string, number]>; at: number; words: number; /** Words lost since this draft was kept, while it still stood for the text. */ lost: number; id: string }
export interface Watch {
  v: 1; items: Item[]; next: number;
  /** Last time the text changed. */
  at: number; since: number; words: number; draft?: DraftMark;
}
export interface FoundCut {
  id: string; kind: CutKind; paragraphs: Array<{ t: string; k: BlockKind; m?: Span[] }>; words: number; hashes: string[];
  born: number; at: number; by: Hand; tool?: string; before: string; after: string; instead?: string; scene: number; place: number;
  /** It was a paragraph by itself, however short: it goes back as one. */
  own?: 1;
}
export interface Turn { from: string; to: string; fromHash: string; toHash: string; at: number; by: Hand; slip?: 1 }
/** A state of the chapter worth keeping whole. `replaces` is the draft that this one contains entirely. */
export interface FoundDraft { id: string; at: number; words: number; replaces?: string; why: 'session' | 'big-cut' | 'manual' }
export interface Found { cuts: FoundCut[]; turns: Turn[]; draft?: FoundDraft; /** Sentences that were not in the chapter a moment ago. */ fresh: string[] }

/** A sentence is left alone this long before anything is said about it. */
export const SETTLE_MS = 45_000;
/** Away from the chapter this long, the next change opens another sitting. */
export const SITTING_MS = 30 * 60_000;
const CLAUSE_WORDS = 5, CUT_WORDS = 5, SCENE_WORDS = 250, CONTEXT = 240;

export const emptyWatch = (at: number): Watch => ({ v: 1, items: [], next: 1, at, since: at, words: 0 });
const none = (): Found => ({ cuts: [], turns: [], fresh: [] });
const alive = (item: Item) => item.gone === undefined;

/** Paragraphs already read. Between one save and the next nearly all of them are the same. */
const known = new Map<string, Array<{ t: string; h: string; s: number; e: number; n: number }>>();
function sentences(text: string) {
  let list = known.get(text);
  if (!list) {
    list = sentencesOf(text).map(({ t, s, e }) => ({ t, h: hashOf(t), s, e, n: wordCount(t) }));
    if (known.size > 6000) known.clear();
    known.set(text, list);
  }
  return list;
}

function read(blocks: readonly Block[], at: number, first: number): Item[] {
  const out: Item[] = [];
  blocks.forEach((block, index) => {
    if (block.k === 'sep') { out.push({ h: '—', t: '', k: 'sep', p: first + index, n: 0, f: 1, born: at, since: at }); return; }
    sentences(block.t).forEach((sentence, n) => {
      const m = clipSpans(block.m, sentence.s, sentence.e);
      out.push({ h: sentence.h, t: sentence.t, n: sentence.n, k: block.k, ...(m ? { m } : {}), p: first + index, ...(n ? {} : { f: 1 as const }), born: at, since: at });
    });
  });
  return out;
}

/** Which old sentence each new one is. `-1` for the ones nobody had seen. */
function align(before: readonly Item[], after: readonly Item[]): { from: Int32Array; reworked: Set<number>; merged: Map<number, number> } {
  const from = new Int32Array(after.length).fill(-1), used = new Uint8Array(before.length), reworked = new Set<number>(), merged = new Map<number, number>();
  const same = (i: number, j: number) => before[i].h === after[j].h && before[i].k !== 'sep' === (after[j].k !== 'sep');
  const pair = (i: number, j: number) => { from[j] = i; used[i] = 1; };
  let head = 0;
  while (head < before.length && head < after.length && same(head, head)) { pair(head, head); head++; }
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && same(before.length - 1 - tail, after.length - 1 - tail)) { pair(before.length - 1 - tail, after.length - 1 - tail); tail++; }
  const oldEnd = before.length - tail, newEnd = after.length - tail;
  // The same words elsewhere: moved, not lost.
  const places = new Map<string, number[]>();
  for (let j = head; j < newEnd; j++) { const list = places.get(after[j].h); if (list) list.push(j); else places.set(after[j].h, [j]); }
  for (let i = head; i < oldEnd; i++) { const list = places.get(before[i].h); if (list?.length) pair(i, list.shift()!); }
  const oldLeft: number[] = [], newLeft: number[] = [];
  for (let i = head; i < oldEnd; i++) if (!used[i] && before[i].k !== 'sep') oldLeft.push(i);
  for (let j = head; j < newEnd; j++) if (from[j] < 0 && after[j].k !== 'sep') newLeft.push(j);
  if (!oldLeft.length || !newLeft.length) return { from, reworked, merged };
  const oldWords = new Map(oldLeft.map(i => [i, tokensOf(before[i].t)])), newWords = new Map(newLeft.map(j => [j, tokensOf(after[j].t)]));
  const options: Array<{ i: number; j: number; score: number }> = [];
  const span = Math.max(1, oldEnd - head), reach = Math.max(1, newEnd - head);
  for (const i of oldLeft) for (const j of newLeft) {
    const like = sameSentence(oldWords.get(i)!, newWords.get(j)!);
    if (!like) continue;
    const near = 1 - Math.abs((i - head) / span - (j - head) / reach);
    options.push({ i, j, score: like + near * 0.2 });
  }
  options.sort((a, b) => b.score - a.score);
  for (const { i, j } of options) if (!used[i] && from[j] < 0) { pair(i, j); reworked.add(j); }
  // Two sentences made into one: the second is inside the new one, not lost.
  for (const { i, j } of options) if (!used[i]) {
    const words = oldWords.get(i)!, stays = kept(words, newWords.get(j)!);
    let count = 0; for (const value of stays) count += value;
    if (count >= words.length * 0.7) { used[i] = 1; merged.set(i, j); }
  }
  return { from, reworked, merged };
}

const say = (items: readonly Item[], index: number, step: 1 | -1, hidden: (item: Item) => boolean): string => {
  let out = '';
  for (let i = index; i >= 0 && i < items.length && out.length < CONTEXT; i += step) {
    const item = items[i];
    if (item.k === 'sep') break;
    if (!alive(item) || hidden(item)) continue;
    const paragraph = step < 0 ? item.f : items.slice(i + 1).find(alive)?.f;
    out = step < 0 ? `${paragraph && out ? '\n' : ''}${item.t}${out ? ' ' : ''}${out}` : `${out}${out ? ' ' : ''}${item.t}`;
    if (step < 0 && paragraph) out = `\n${out}`;
  }
  out = out.trim();
  if (out.length <= CONTEXT) return out;
  return step < 0 ? `…${out.slice(-CONTEXT).replace(/^\S*\s/, '')}` : `${out.slice(0, CONTEXT).replace(/\s\S*$/, '')}…`;
};

/** Is this worth a place in the drawer, or was it only typing? */
function worth(texts: readonly string[], words: number, lived: number): boolean {
  if (words < CUT_WORDS) return false;
  if (contentWords(tokensOf(texts.join(' '))) < 2) return false;
  const finished = /[.!?…»”"]["'»”’)\]—–]*$/u.test(texts[texts.length - 1]);
  if (lived >= 20_000) return true;
  return finished ? words >= 7 : words >= 14;
}

/**
 * Say what stays out for good. `elsewhere` tells whether a sentence lives now in
 * another chapter of the book: then it was moved there.
 */
export function settle(watch: Watch, at: number, options: { force?: boolean; elsewhere?: (hash: string) => boolean } = {}): Found {
  const found = none(), { items } = watch;
  const due = (time: number) => options.force || at - time >= SETTLE_MS;
  // The whole text is only put together when something asks for it: most of the time nothing does.
  let whole: string | undefined;
  const says = (text: string) => { const flat = plain(text); whole ??= ` ${items.filter(alive).map(item => plain(item.t)).join(' ')} `; return !!flat && whole.includes(` ${flat} `); };
  const scenes: number[] = []; let scene = 0;
  for (const item of items) { if (item.k === 'sep' && alive(item)) scene++; scenes.push(scene); }

  items.forEach((item, index) => {
    if (!alive(item) || item.touched === undefined || !due(item.touched)) return;
    const olds = item.was !== undefined && !item.old?.includes(item.was) ? [item.was, ...item.old ?? []] : item.old ?? [], by = item.by ?? 'author';
    // While the end of a sentence is being deleted it runs into the next one: that is no reading of the next one.
    if (item.was !== undefined && plain(item.was) !== plain(item.t) && sameSentence(tokensOf(item.was), tokensOf(item.t))) {
      found.turns.push({ from: item.was, to: item.t, fromHash: hashOf(item.was), toHash: item.h, at: item.touched, by, ...(onlyTypos(item.was, item.t) ? { slip: 1 as const } : {}) });
    }
    // What the sentence says now may have spilled over to its neighbours.
    const beside = [items[index - 1], item, items[index + 1], items[index + 2]].filter(other => other && alive(other)), around = beside.map(other => other.t).join(' ');
    const seen: string[][] = [];
    for (const old of olds) for (const run of beside.some(other => sameSentence(tokensOf(old), tokensOf(other.t))) ? lostRuns(old, around, CLAUSE_WORDS) : [{ text: old, from: 0, to: old.length, words: wordCount(old) }]) {
      const tokens = tokensOf(run.text), all = run.words >= wordCount(old) * 0.85, text = all ? old : run.text;
      // The halves of what has just been filed are not another cut.
      if (run.words < CLAUSE_WORDS || contentWords(tokens) < 3 || says(run.text) || seen.some(other => likeness(tokens, other).a >= 0.8)) continue;
      seen.push(tokens);
      const near = all ? { before: say(items, index - 1, -1, () => false), after: say(items, index, 1, () => false) } : { before: old.slice(0, run.from).trim(), after: old.slice(run.to).trim(), instead: item.t };
      found.cuts.push({
        id: fingerprint(hashOf(text)), kind: all ? 'sentence' : 'clause', paragraphs: [{ t: text, k: item.k }], words: run.words, hashes: [hashOf(text)], born: item.born, at: item.touched, by, ...near, scene: scenes[index], place: items.length ? index / items.length : 0,
      });
    }
    delete item.old; delete item.touched; delete item.by; delete item.was;
  });

  const rest: Item[] = [];
  for (let i = 0; i < items.length;) {
    if (alive(items[i])) { rest.push(items[i++]); continue; }
    let j = i;
    while (j < items.length && !alive(items[j])) j++;
    const run = items.slice(i, j), last = Math.max(...run.map(item => item.gone!)), first = Math.min(...run.map(item => item.gone!));
    // Somebody still deleting: let them finish, so a paragraph taken out word by word is one cut and not nine.
    if (!due(last) && at - first < SETTLE_MS * 12) { rest.push(...run); i = j; continue; }
    const mine = run.filter(item => !options.elsewhere?.(item.h));
    for (const part of splitScenes(mine)) {
      const cut = passage(watch, part, i, j, scenes[Math.max(0, i - 1)] ?? 0);
      if (cut) found.cuts.push(cut);
    }
    i = j;
  }
  watch.items = rest;
  return found;
}

function splitScenes(run: readonly Item[]): Item[][] {
  const out: Item[][] = [[]];
  let hand = '';
  for (const item of run) {
    // What the author took out and what an agent took out beside it are two things.
    const mine = item.by === 'agent' ? 'agent' : 'author';
    if (item.k === 'sep' || (hand && mine !== hand)) out.push([]);
    hand = mine;
    if (item.k !== 'sep') out[out.length - 1].push(item);
  }
  return out.filter(part => part.length);
}

function passage(watch: Watch, part: readonly Item[], from: number, to: number, scene: number): FoundCut | null {
  const paragraphs: FoundCut['paragraphs'] = [];
  let current = -1;
  for (const item of part) {
    // A sentence being deleted word by word is remembered as it was when it was whole.
    const full = item.old?.find(old => old.length > item.t.length), text = full ?? item.t, m = full ? undefined : item.m;
    const last = paragraphs[paragraphs.length - 1];
    if (last && item.p === current && last.k === item.k) {
      const shift = last.t.length + 1;
      last.t += ` ${text}`;
      if (m) last.m = [...last.m ?? [], ...m.map(span => ({ ...span, s: span.s + shift, e: span.e + shift }))];
    } else paragraphs.push({ t: text, k: item.k, ...(m ? { m: [...m] } : {}) });
    current = item.p;
  }
  const words = paragraphs.reduce((sum, paragraph) => sum + wordCount(paragraph.t), 0);
  const gone = Math.max(...part.map(item => item.gone!)), born = Math.min(...part.map(item => item.born));
  if (!worth(paragraphs.map(paragraph => paragraph.t), words, gone - Math.max(...part.map(item => item.born)))) return null;
  const { items } = watch, pieces = new Set(part.map(item => item.p));
  const whole = part.some(item => item.f) && !items.some(item => alive(item) && pieces.has(item.p));
  const kind: CutKind = words >= SCENE_WORDS ? 'scene' : paragraphs.length > 1 || (whole && (part.length > 1 || words >= 25)) ? 'paragraph' : 'sentence';
  const fresh = (item: Item) => item.born >= gone - 1;
  // What was written in its place, if anything was.
  let instead = '';
  for (let k = to; k < items.length && alive(items[k]) && fresh(items[k]) && instead.length < CONTEXT; k++) instead += `${instead ? ' ' : ''}${items[k].t}`;
  if (!instead) for (let k = from - 1; k >= 0 && alive(items[k]) && fresh(items[k]) && instead.length < CONTEXT; k--) instead = `${items[k].t}${instead ? ' ' : ''}${instead}`;
  const hashes = part.map(item => item.h);
  const votes = part.map(item => item.by ?? 'author'), tool = part.find(item => item.tool)?.tool;
  return {
    id: fingerprint(hashes.join(' ')), kind, paragraphs, words, hashes, born, at: gone, by: votes.find(by => by !== 'author') ?? 'author', ...(tool ? { tool } : {}),
    before: say(items, from - 1, -1, fresh), after: say(items, to, 1, fresh), ...(instead ? { instead: instead.slice(0, CONTEXT) } : {}), scene, place: items.length ? from / items.length : 0, ...(whole && kind === 'sentence' ? { own: 1 as const } : {}),
  };
}

/** Look at the chapter again. Whatever was already settled comes out first. */
export function observe(watch: Watch, blocks: readonly Block[], at: number, options: { by?: Hand; tool?: string; elsewhere?: (hash: string) => boolean } = {}): Found {
  const found = settle(watch, at, options), by = options.by ?? 'author';
  const before = watch.items.filter(alive), after = read(blocks, at, watch.next);
  if (before.length === after.length && before.every((item, i) => item.t === after[i].t && item.k === after[i].k)) return found;
  const words = after.reduce((sum, item) => sum + item.n, 0);
  watch.next += blocks.length;

  const { from, reworked, merged } = align(before, after);
  const stays = new Set<number>([...from].filter(i => i >= 0));
  const lost = before.reduce((sum, item, i) => sum + (stays.has(i) || merged.has(i) ? 0 : item.n), 0);

  // The state the chapter was in, before this change moves it on.
  const sitting = at - watch.at >= SITTING_MS, big = lost >= Math.max(80, watch.words * 0.25);
  if (before.length && (sitting || big)) { const draft = considerDraft(watch, big ? 'big-cut' : 'session'); if (draft) found.draft = draft; }
  if (sitting) watch.since = at;

  // Paragraphs keep their number while one of their sentences lives.
  const numbers = new Map<number, number>(), taken = new Set<number>();
  after.forEach((item, j) => {
    if (numbers.has(item.p)) return;
    const block = after.slice(j).findIndex(other => other.p !== item.p), end = block < 0 ? after.length : j + block;
    for (let k = j; k < end; k++) { const old = from[k] >= 0 ? before[from[k]].p : -1; if (old >= 0 && !taken.has(old)) { numbers.set(item.p, old); taken.add(old); return; } }
    numbers.set(item.p, item.p);
  });

  const gone = watch.items.filter(item => !alive(item));
  const back = new Set<Item>();
  after.forEach((item, j) => {
    item.p = numbers.get(item.p)!;
    const old = from[j] >= 0 ? before[from[j]] : undefined;
    if (old) {
      item.born = old.born;
      if (old.old) item.old = old.old;
      if (old.touched !== undefined) item.touched = old.touched;
      if (old.by) item.by = old.by;
      if (old.was !== undefined) item.was = old.was;
      if (old.h === item.h) item.since = old.since;
      else if (reworked.has(j)) work(item, [old], at, by);
      return;
    }
    if (item.k === 'sep') return;
    // It had gone and it is here again, as it was or in other words.
    const same = gone.find(other => !back.has(other) && other.h === item.h);
    if (same) { back.add(same); item.born = same.born; item.since = same.since; if (same.old || same.was !== undefined) { if (same.old) item.old = same.old; if (same.was !== undefined) item.was = same.was; item.touched = at; } return; }
    const mine = tokensOf(item.t);
    let best: Item | undefined, top = 0.55;
    for (const other of gone) { if (back.has(other) || other.k === 'sep') continue; const like = sameSentence(tokensOf(other.t), mine); if (like > top) { top = like; best = other; } }
    if (best) { back.add(best); item.born = best.born; if (best.old) item.old = best.old; if (best.was !== undefined) item.was = best.was; work(item, [best], at, by); }
    else found.fresh.push(item.h);
  });
  for (const [i, j] of merged) work(after[j], [before[i]], at, by);

  // Put what has just gone, and what was already waiting, back in its place among the living.
  const position = new Map<Item, number>();
  from.forEach((i, j) => { if (i >= 0) position.set(before[i], j); });
  const waiting = new Map<number, Item[]>();
  let anchor = -1;
  for (const item of watch.items) {
    const now = position.get(item);
    if (now !== undefined) { anchor = now; continue; }
    if (back.has(item)) continue;
    if (alive(item)) { const index = before.indexOf(item); if (merged.has(index)) continue; item.gone = at; item.by = by; if (options.tool) item.tool = options.tool; delete item.touched; }
    const list = waiting.get(anchor); if (list) list.push(item); else waiting.set(anchor, [item]);
  }
  watch.items = [...waiting.get(-1) ?? [], ...after.flatMap((item, j) => [item, ...waiting.get(j) ?? []])];
  watch.at = at; watch.words = words;
  return found;
}

/** Remember how a sentence read before somebody started on it. */
function work(item: Item, before: readonly Item[], at: number, by: Hand): void {
  const olds = [...item.old ?? []];
  for (const { t: text, since } of before) {
    // Only a sentence at rest has a past: the halves of one being typed are not readings of it.
    if (item.was === undefined && at - since >= SETTLE_MS) item.was = text;
    // Going on with a sentence, or finishing it, loses nothing.
    if (!lostRuns(text, item.t, 1).length && olds.length === 0) continue;
    if (olds.some(old => plain(old) === plain(text) || (olds.length && !lostRuns(text, old, 1).length))) continue;
    if (olds.length < 4) olds.push(text);
  }
  if (olds.length) item.old = olds;
  if (olds.length || item.was !== undefined) { item.touched = at; if (by !== 'author') item.by = by; }
}

/** Is the text as it stands a draft of its own? Only if the last one kept holds something this one has lost. */
export function considerDraft(watch: Watch, why: FoundDraft['why']): FoundDraft | null {
  const now = watch.items.filter(item => alive(item) && item.k !== 'sep'), words = watch.words, last = watch.draft;
  if (words < 40) return null;
  const marks = now.map(item => [item.h, item.n] as [string, number]);
  const id = fingerprint(marks.map(([h]) => h).join(' '));
  if (last?.id === id) return null;
  const mark: DraftMark = { s: marks, at: watch.at, words, lost: 0, id };
  if (!last) { watch.draft = mark; return { id, at: watch.at, words, why }; }
  const changed = lostBetween(last.s, marks);
  const total = last.lost + changed;
  if (why !== 'manual' && total < Math.max(40, last.words * 0.06)) {
    // It has only grown: the new one says all the old one said.
    watch.draft = { ...mark, lost: total };
    return { id, at: watch.at, words, why, replaces: last.id };
  }
  watch.draft = mark;
  return { id, at: watch.at, words, why };
}

/** Words of `a` that `b` no longer says, or says in another order. */
export function lostBetween(a: ReadonlyArray<[string, number]>, b: ReadonlyArray<[string, number]>): number {
  const here = new Map<string, number>();
  for (const [h] of b) here.set(h, (here.get(h) ?? 0) + 1);
  let lost = 0;
  const stay: string[] = [];
  for (const [h, n] of a) { const count = here.get(h) ?? 0; if (count) { here.set(h, count - 1); stay.push(h); } else lost += n; }
  if (stay.length < 2 || stay.length > 3000) return lost;
  const wanted = new Set(stay), order = b.map(([h]) => h).filter(h => wanted.has(h)), sizes = new Map(a);
  const still = kept(stay, order);
  stay.forEach((h, i) => { if (!still[i]) lost += (sizes.get(h) ?? 0) / 2; });
  return lost;
}

/** Sentences alive now: what tells whether a passage of another chapter was moved here. */
export const livingHashes = (watch: Watch): string[] => watch.items.filter(item => alive(item) && item.k !== 'sep').map(item => item.h);
/** When something is still waiting to be decided, the moment it will be. */
export function nextDue(watch: Watch): number | undefined {
  let due: number | undefined;
  for (const item of watch.items) { const time = item.gone ?? item.touched; if (time !== undefined) due = Math.max(due ?? 0, time + SETTLE_MS); }
  return due;
}
