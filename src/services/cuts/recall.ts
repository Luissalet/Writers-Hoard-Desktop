// «This is like something you took out in March»: finding, among everything that
// was cut, the one passage that is about what is being written now. By its words,
// always; by its sense, when the family's encoder answers. Silence is the usual
// answer: a wrong guess at the margin costs more than a right one gives.

import { COMMON, tokensOf } from './text';

/** The part of a word that stays when it is declined or conjugated, roughly, in Spanish and English. */
export function stem(token: string): string {
  if (token.length < 4) return token;
  const bare = token.replace(/(?:mente|ing|ed|ly)$/, '').replace(/s$/, '').replace(/[aeiou]+$/, '');
  return (bare.length >= 3 ? bare : token).slice(0, 5);
}
export const stemsOf = (text: string): string[] => tokensOf(text).filter(token => token.length > 2 && !COMMON.has(token)).map(stem);

export interface Entry { id: string; writingId: string; at: number; words: number; open: boolean; stems: Map<string, number>; length: number }
export interface Match { id: string; score: number; /** Words in common, and how many of them are rare in the drawer. */ words: number; rare?: number; sense?: number }

const MIN_SHARED = 3;

/** An index of the passages of a book, small enough to be made again whenever one changes. */
export class Recall {
  private readonly entries = new Map<string, Entry>();
  private readonly counts = new Map<string, number>();
  private readonly posts = new Map<string, Set<string>>();
  private readonly vectors = new Map<string, Int8Array>();
  private floor: { size: number; value: number } | undefined;
  model = '';

  get size(): number { return this.entries.size; }
  get senses(): number { return this.vectors.size; }

  add(id: string, text: string, about: { writingId: string; at: number; words: number; open: boolean }): void {
    this.remove(id);
    const stems = new Map<string, number>();
    for (const word of stemsOf(text)) stems.set(word, (stems.get(word) ?? 0) + 1);
    for (const word of stems.keys()) { this.counts.set(word, (this.counts.get(word) ?? 0) + 1); let post = this.posts.get(word); if (!post) this.posts.set(word, post = new Set()); post.add(id); }
    this.entries.set(id, { id, ...about, stems, length: 0 });
  }
  remove(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    for (const word of entry.stems.keys()) { const left = (this.counts.get(word) ?? 1) - 1; if (left > 0) this.counts.set(word, left); else this.counts.delete(word); this.posts.get(word)?.delete(id); }
    this.entries.delete(id); this.vectors.delete(id); this.floor = undefined;
  }
  sense(id: string, vector: Int8Array): void { if (this.entries.has(id)) { this.vectors.set(id, vector); this.floor = undefined; } }

  private weight(word: string): number { return Math.log(1 + (this.entries.size + 1) / ((this.counts.get(word) ?? 0) + 0.5)); }

  /** Cosine over weighted words. A long passage is not better for being long. */
  byWords(text: string, only?: (entry: Entry) => boolean): Match[] {
    const query = new Map<string, number>();
    for (const word of stemsOf(text)) query.set(word, (query.get(word) ?? 0) + 1);
    const shared = new Map<string, { dot: number; n: number; rare: number }>(), few = Math.max(1, this.entries.size * 0.01);
    let norm = 0;
    for (const [word, n] of query) {
      const weight = this.weight(word) * (1 + Math.log(n));
      norm += weight * weight;
      for (const id of this.posts.get(word) ?? []) {
        const now = shared.get(id) ?? { dot: 0, n: 0, rare: 0 }, times = this.entries.get(id)!.stems.get(word)!;
        now.dot += weight * this.weight(word) * (1 + Math.log(times)); now.n += 1; if (this.counts.get(word)! <= few) now.rare += 1; shared.set(id, now);
      }
    }
    const out: Match[] = [];
    for (const [id, { dot, n, rare }] of shared) {
      const entry = this.entries.get(id)!;
      if (only && !only(entry)) continue;
      let size = 0;
      for (const [word, times] of entry.stems) { const weight = this.weight(word) * (1 + Math.log(times)); size += weight * weight; }
      out.push({ id, score: dot / Math.sqrt(norm * size || 1), words: n, rare });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /** How alike two passages of this book are when they have nothing to do with each other: what a likeness has to beat. */
  senseFloor(): number {
    if (this.floor && Math.abs(this.floor.size - this.vectors.size) < this.floor.size * 0.1) return this.floor.value;
    const list = [...this.vectors.values()], samples: number[] = [];
    for (let k = 1; k <= 2000 && list.length > 3; k++) { const i = (k * 7919) % list.length, j = (k * 104729 + 1) % list.length; if (i !== j) samples.push(cosine(list[i], list[j])); }
    samples.sort((a, b) => a - b);
    const value = samples.length >= 50 ? samples[Math.floor(samples.length * 0.985)] : 0.72;
    this.floor = { size: this.vectors.size, value };
    return value;
  }
  bySense(vector: Int8Array | readonly number[], only?: (entry: Entry) => boolean): Match[] {
    const out: Match[] = [];
    for (const [id, mine] of this.vectors) { const entry = this.entries.get(id)!; if (!only || only(entry)) { const like = cosine(vector, mine); out.push({ id, score: like, words: 0, sense: like }); } }
    return out.sort((a, b) => b.score - a.score);
  }

  /** The one passage worth interrupting for, or nothing. */
  best(text: string, vector: Int8Array | undefined, only: (entry: Entry) => boolean): Match | null {
    const words = this.byWords(text, only), top = words[0], next = words[1];
    // Three words in common, or two that are hardly ever used: a violin and a move of house are already a coincidence.
    const strong = top && (!next || top.score >= next.score * 1.15 || top.score >= 0.5)
      && ((top.words >= MIN_SHARED && top.score >= 0.34) || (top.rare! >= 2 && top.score >= 0.26 && (!next || top.score >= next.score * 1.6))) ? top : null;
    if (!vector || this.vectors.size < 8) return strong;
    const sense = this.bySense(vector, only), floor = this.senseFloor(), by = new Map(words.map(match => [match.id, match]));
    let best: Match | null = null;
    for (const match of sense.slice(0, 8)) {
      const said = by.get(match.id), above = (match.score - floor) / Math.max(0.05, 1 - floor);
      if (above <= 0) break;
      const score = above + (said?.score ?? 0);
      if (score >= 0.3 && (!best || score > best.score)) best = { id: match.id, score, words: said?.words ?? 0, sense: match.score };
    }
    if (strong && (!best || strong.id === best.id || strong.score >= 0.5)) return { ...strong, sense: sense.find(match => match.id === strong.id)?.score };
    return best;
  }

  /** For the drawer's search: everything that has to do with it, the closest first. */
  search(text: string, vector: Int8Array | undefined, limit = 60): Match[] {
    const out = new Map<string, Match>();
    this.byWords(text).slice(0, 200).forEach((match, rank) => out.set(match.id, { ...match, score: match.score + 1 / (rank + 8) }));
    if (vector && this.vectors.size) {
      const floor = this.senseFloor();
      this.bySense(vector).slice(0, limit).forEach((match, rank) => {
        const old = out.get(match.id);
        if (!old && match.score < floor && rank >= 5) return;
        out.set(match.id, { id: match.id, words: old?.words ?? 0, sense: match.score, score: (old?.score ?? 0) + Math.max(0, match.score - floor) + 1 / (rank + 8) });
      });
    }
    return [...out.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0, x = 0, y = 0;
  const size = Math.min(a.length, b.length);
  for (let i = 0; i < size; i++) { dot += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return dot / (Math.sqrt(x * y) || 1);
}
/** One byte a number is plenty to compare, and a tenth of the room. */
export function small(vector: readonly number[]): Int8Array {
  let top = 0;
  for (const value of vector) top = Math.max(top, Math.abs(value));
  return Int8Array.from(vector, value => Math.round(value / (top || 1) * 127));
}
