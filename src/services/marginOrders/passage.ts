// The paragraphs an order is about, as the chapter reads now: numbered for the
// model, and with the words that find each one again.

import { resolveTextRangeAnchor } from '@/engines/_shared/anchoring/anchorResolver';
import type { AnnotationAnchor } from '@/engines/annotations/types';
import { readEmphasis } from '@/engines/writings/proposals/emphasis';
import { diffText } from '@/engines/writings/proposals/diff';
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

/** `mine`, worked out from `before`, over what the author has written there meanwhile; null when both change the same words. */
export function overMeanwhile(before: string, mine: string, theirs: string): string | null {
  if (before === theirs) return mine;
  const own = diffText(before, mine), other = diffText(before, theirs);
  if (own.some(a => other.some(b => a.start <= b.end && b.start <= a.end))) return null;
  return [...own, ...other].sort((a, b) => b.start - a.start).reduce((text, hunk) => text.slice(0, hunk.start) + hunk.text + text.slice(hunk.end), before);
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
    const gone = !next && passage.all.length > 1, last = index === passage.all.length - 1;
    let quote = '', after = '', from = index;
    do {
      const ahead = passage.all.slice(from, index).map(piece => piece + PARAGRAPH_BREAK).join('');
      // An emptied paragraph takes a break with it: the one after, or the one before if it is the last.
      if (!gone) { quote = ahead + now; after = ahead + next; }
      else if (!last) { quote = ahead + now + PARAGRAPH_BREAK; after = ahead; }
      else { quote = ahead ? ahead + now : PARAGRAPH_BREAK + now; after = ahead.slice(0, -PARAGRAPH_BREAK.length); }
      from -= 1;
    } while (from >= 0 && (!quote || chapter.split(quote).length > 2));
    if (!quote) return [];
    return [{ path: 'text' as const, quote, after, reason: why.trim().slice(0, 400), split: false as const }];
  });
}
