// The paragraphs an order is about, as the chapter reads now: numbered for the
// model, and with the words that find each one again.

import { resolveTextRangeAnchor } from '@/engines/_shared/anchoring/anchorResolver';
import type { AnnotationAnchor } from '@/engines/annotations/types';
import { readEmphasis } from '@/engines/writings/proposals/emphasis';
import { PARAGRAPH_BREAK } from '@/engines/writings/proposals/textMap';

export interface Passage {
  /** The paragraphs of the order, with their *italics* and **bold**. */
  pieces: string[];
  /** Where the first of them is among the chapter's paragraphs. */
  first: number;
  /** Every paragraph of the chapter. */
  all: string[];
  /** The author's exact words, when they are only part of one paragraph. */
  words: string | null;
  /** The order is about the whole chapter. */
  whole: boolean;
}

/** An answer: the paragraph's number (from 1), what it should say and why. */
export interface PieceChange { n: number; text: string; why: string }

/** The passage of an order, or null when the author has rewritten it since. */
export function passageAt(chapter: string, anchor: AnnotationAnchor): Passage | null {
  const all = chapter.split(PARAGRAPH_BREAK);
  if (anchor.type === 'entity') return { pieces: all, first: 0, all, words: null, whole: true };
  const plain = all.map(piece => readEmphasis(piece).text), body = plain.join('\n');
  const found = resolveTextRangeAnchor(anchor, body);
  if (!found.ok) return null;
  const { start, end } = found.anchor;
  let at = 0, first = -1, last = -1;
  plain.forEach((piece, index) => {
    const from = at, to = at + piece.length;
    if (to >= start && from <= end && (piece || first < 0 || index === last + 1)) { if (first < 0 && to > start) first = index; if (first >= 0 && from < end) last = index; }
    at = to + 1;
  });
  if (first < 0) return null;
  last = Math.max(first, last);
  const said = body.slice(start, end).trim();
  return { pieces: all.slice(first, last + 1), first, all, words: first === last && said !== plain[first].trim() ? said : null, whole: false };
}

/** The chapter around the passage, as much of it as fits in so many characters. */
export function around(passage: Passage, before: number, after: number): { before: string; after: string } {
  const ahead = passage.all.slice(0, passage.first).join(PARAGRAPH_BREAK), rest = passage.all.slice(passage.first + passage.pieces.length).join(PARAGRAPH_BREAK);
  const cut = ahead.length > before ? ahead.slice(ahead.indexOf(' ', ahead.length - before) + 1) : ahead;
  return { before: cut, after: rest.length > after ? rest.slice(0, Math.max(0, rest.lastIndexOf(' ', after))) : rest };
}

/** The answer as changes of the chapter's text: each one quotes its paragraph, longer when another says the same. */
export function changesOf(passage: Passage, answer: readonly PieceChange[]): Array<{ path: 'text'; quote: string; after: string; reason: string; split: false }> {
  const chapter = passage.all.join(PARAGRAPH_BREAK), seen = new Set<number>();
  return [...answer].sort((a, b) => a.n - b.n).flatMap(({ n, text, why }) => {
    const index = passage.first + n - 1, now = passage.pieces[n - 1], next = text.replace(/\r\n?/g, '\n').trim();
    if (now === undefined || seen.has(n) || next === now.trim()) return [];
    seen.add(n);
    // An emptied paragraph takes its break with it.
    const gone = !next && passage.all.length > 1, tail = gone && index < passage.all.length - 1 ? PARAGRAPH_BREAK : '', head = gone && !tail ? PARAGRAPH_BREAK : '';
    let quote = head + now + tail, after = next, back = index - 1;
    const many = (part: string) => part ? chapter.split(part).length > 2 : true;
    while (many(quote) && back >= 0) { quote = `${passage.all[back]}${PARAGRAPH_BREAK}${quote}`; after = `${passage.all[back]}${after || !gone ? PARAGRAPH_BREAK : ''}${after}`; back -= 1; }
    if (!quote) return [];
    return [{ path: 'text' as const, quote, after, reason: why.trim().slice(0, 400), split: false as const }];
  });
}
