// ============================================================================
// The life of a scene: its drafts, side by side, and how a sentence got here
// ============================================================================
// Pure: drafts come in as HTML or blocks and nothing is written.

import { hashOf, plain, readBlocks, sentencesOf, tokensOf, wordCount, type Block } from './text';
import { kept, likeness, sameSentence } from './match';
import type { Turn } from './engine';

export interface Paragraph extends Block { /** Its place in the chapter, breaks included. */ i: number; words: number; hashes: string[] }
export interface Scene { n: number; paragraphs: Paragraph[]; words: number }
export interface Version { key: string; at: number; words: number; scenes: Scene[]; name?: string; title: string; now?: true }

/** The scenes of a chapter, as its author divided them. */
export function scenesOf(source: string | readonly Block[]): Scene[] {
  const blocks = typeof source === 'string' ? readBlocks(source) : source, out: Scene[] = [];
  let current: Paragraph[] = [];
  const close = () => { if (current.length) out.push({ n: out.length, paragraphs: current, words: current.reduce((sum, paragraph) => sum + paragraph.words, 0) }); current = []; };
  blocks.forEach((block, i) => {
    if (block.k === 'sep') { close(); return; }
    current.push({ ...block, i, words: wordCount(block.t), hashes: sentencesOf(block.t).map(sentence => hashOf(sentence.t)) });
  });
  close();
  return out;
}

const bag = (scene: Scene) => new Set(scene.paragraphs.flatMap(paragraph => paragraph.hashes));
function shared(scene: Scene, target: ReadonlySet<string>): number {
  let words = 0;
  for (const paragraph of scene.paragraphs) { const hits = paragraph.hashes.filter(hash => target.has(hash)).length; if (hits) words += paragraph.words * hits / paragraph.hashes.length; }
  return words;
}
const wordsBag = (scene: Scene) => { const out = new Set<string>(); for (const paragraph of scene.paragraphs) for (const token of tokensOf(paragraph.t)) if (token.length > 4) out.add(token); return out; };
function flavour(a: Scene, b: Scene): number {
  const x = wordsBag(a), y = wordsBag(b);
  let both = 0; for (const token of x) if (y.has(token)) both++;
  return x.size && y.size ? both / Math.min(x.size, y.size) : 0;
}

/** The same scene in another version of the chapter: whole, split in two, or part of a longer one. Null when it was not written yet. */
export function sameScene(scene: Scene, others: readonly Scene[]): Scene | null {
  const target = bag(scene);
  const picked = others.filter(other => { const words = shared(other, target); return words >= other.words * 0.35 || words >= scene.words * 0.35; });
  if (!picked.length) {
    // Rewritten from end to end: the same people, the same things, in other sentences.
    const best = others.map(other => ({ other, like: flavour(scene, other) })).sort((a, b) => b.like - a.like)[0];
    return best && best.like >= 0.4 && (others.length === 1 || best.other.n === scene.n || best.like >= 0.55) ? best.other : null;
  }
  return { n: picked[0].n, paragraphs: picked.flatMap(other => other.paragraphs), words: picked.reduce((sum, other) => sum + other.words, 0) };
}

export interface Change { added: number; lost: number; moved: boolean; opening: boolean; ending: boolean; /** Whole paragraphs gone and new. */ out: number; in: number }
export function changeBetween(before: Scene, after: Scene): Change {
  const old = before.paragraphs.flatMap(p => p.hashes), now = after.paragraphs.flatMap(p => p.hashes);
  const oldSet = new Set(old), nowSet = new Set(now);
  const a = tokensOf(before.paragraphs.filter(p => p.hashes.some(h => !nowSet.has(h))).map(p => p.t).join(' ')), b = tokensOf(after.paragraphs.filter(p => p.hashes.some(h => !oldSet.has(h))).map(p => p.t).join(' '));
  let common = 0;
  if (a.length * b.length <= 9_000_000) for (const value of kept(a, b)) common += value;
  const stay = old.filter(h => nowSet.has(h)), order = now.filter(h => oldSet.has(h));
  let still = 0; for (const value of kept(stay, order)) still += value;
  return {
    added: b.length - common, lost: a.length - common, moved: stay.length - still >= 2,
    opening: !!old.length && !!now.length && !nowSet.has(old[0]) && !oldSet.has(now[0]), ending: !!old.length && !!now.length && !nowSet.has(old[old.length - 1]) && !oldSet.has(now[now.length - 1]),
    out: before.paragraphs.filter(p => p.words >= 8 && !after.paragraphs.some(q => alike(p, q) >= 0.4)).length,
    in: after.paragraphs.filter(p => p.words >= 8 && !before.paragraphs.some(q => alike(p, q) >= 0.4)).length,
  };
}
function alike(a: Paragraph, b: Paragraph): number {
  if (a.t === b.t) return 1;
  const same = a.hashes.filter(hash => b.hashes.includes(hash)).length;
  if (same) return Math.max(0.5, 2 * same / (a.hashes.length + b.hashes.length));
  return sameSentence(tokensOf(a.t), tokensOf(b.t));
}

export interface Life { scene: Scene; version: Version; change?: Change }
/**
 * A scene through the drafts, newest first. It follows the scene back step by
 * step and leaves out the drafts in which nothing that matters happened to it.
 */
export function lifeOf(scene: Scene, now: Version, drafts: readonly Version[]): Life[] {
  const out: Life[] = [{ scene, version: now }];
  let last = scene;
  for (const version of [...drafts].sort((a, b) => b.at - a.at)) {
    const then = sameScene(last, version.scenes);
    if (!then) { if (version.scenes.some(other => other.words > 40)) break; continue; }
    const change = changeBetween(then, last), least = Math.max(15, last.words * 0.04);
    if (!version.name && change.added + change.lost < least && !change.opening && !change.ending && !change.out && !change.moved) continue;
    out[out.length - 1].change = change;
    out.push({ scene: then, version });
    last = then;
  }
  return out;
}

/** A scene as plain text, the way the comparison and the proposals read it. */
export const textOfScene = (scene: Scene): string => scene.paragraphs.map(paragraph => paragraph.t).join('\n\n');

export interface Reading { text: string; /** When it began to read like this. */ at: number; until?: number; by?: string; /** Draft it was read in, when no closer record exists. */ draft?: string }
/**
 * How a sentence came to be what it is, newest first. The changes of words seen
 * while writing tell it exactly; further back, the drafts.
 */
export function pastOf(sentence: string, turns: readonly Turn[], drafts: readonly Version[]): Reading[] {
  const out: Reading[] = [{ text: sentence, at: 0 }], byEnd = new Map<string, Turn[]>();
  for (const turn of turns) { const list = byEnd.get(turn.toHash); if (list) list.push(turn); else byEnd.set(turn.toHash, [turn]); }
  let hash = hashOf(sentence), before = Infinity;
  for (;;) {
    // Always further back, so a sentence that came and went does not send this round in circles.
    const turn = (byEnd.get(hash) ?? []).filter(row => row.at < before).sort((a, b) => b.at - a.at)[0];
    if (!turn) break;
    const now = out[out.length - 1];
    hash = turn.fromHash; before = turn.at;
    // A slip, made or put right, is not a reading of its own.
    if (turn.slip || plain(turn.from) === plain(now.text)) continue;
    now.at = turn.at; if (turn.by !== 'author') now.by = turn.by;
    out.push({ text: turn.from, at: 0, until: turn.at });
  }
  let last = tokensOf(out[out.length - 1].text), near = last.length;
  for (const version of [...drafts].sort((a, b) => b.at - a.at)) {
    if (version.at >= before) continue;
    let best = '', top = 0.5;
    for (const scene of version.scenes) for (const paragraph of scene.paragraphs) {
      if (paragraph.hashes.includes(hash)) { best = ''; top = 2; break; }
      for (const { t } of sentencesOf(paragraph.t)) {
        const words = tokensOf(t);
        if (words.length < near * 0.35 || words.length > near * 3) continue;
        const like = likeness(last, words), score = like.common >= 3 ? Math.max(like.both, like.a * 0.75, like.b * 0.75) : 0;
        if (score > top) { top = score; best = t; }
      }
    }
    if (top === 2) { out[out.length - 1].at = version.at; continue; }
    if (!best) continue;
    out[out.length - 1].at ||= version.at;
    out.push({ text: best, at: version.at, until: version.at, draft: version.key });
    hash = hashOf(best); last = tokensOf(best); near = last.length;
  }
  return out;
}
