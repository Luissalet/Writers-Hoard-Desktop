// ============================================================================
// A chapter's text with its italics and bold written out
// ============================================================================
//
// Agents read a chapter as Markdown, so the text a proposal quotes and rewrites
// is the plain text with *italics* and **bold** in it. `richTextOf` gives that
// text and the way from each of its characters to the plain one. Emphasis that
// cannot be written so (a run with a star in it) stays out of the text, and out
// of what a proposal can change.

import type { Node as PmNode } from '@tiptap/pm/model';
import { readEmphasis, type Emphasis } from './emphasis';
import { PARAGRAPH_BREAK, textMapOf, type TextMap } from './textMap';

export interface RichText {
  text: string;
  map: TextMap;
  /** The emphasis the text shows, in characters of `map.text`. */
  marks: Emphasis[];
  /** The character of the plain text for one of this text. */
  toPlain: (offset: number) => number;
}

const starOf = (node: PmNode): Emphasis['mark'] | null => {
  const names = node.marks.map(mark => mark.type.name);
  return names.includes('bold') ? 'bold' : names.includes('italic') ? 'italic' : null;
};
const same = (a: readonly Emphasis[], b: readonly Emphasis[]) => a.length === b.length && a.every((mark, index) => mark.start === b[index].start && mark.end === b[index].end && mark.mark === b[index].mark);

export function richTextOf(doc: PmNode, range?: { from: number; to: number }): RichText {
  const map = textMapOf(doc, range), marks: Emphasis[] = [], stars: Array<{ at: number; length: number }> = [];
  let text = '';
  map.blocks.forEach((block, index) => {
    if (index) text += PARAGRAPH_BREAK;
    const line = map.text.slice(block.start, block.end), found: Emphasis[] = [];
    for (const run of map.runs) {
      if (run.start < block.start || run.end > block.end) continue;
      let at = run.start;
      doc.nodesBetween(run.from, run.from + run.end - run.start, node => {
        if (!node.isText) return true;
        // A run is several text nodes side by side; the first one can start before it.
        const size = Math.min(node.text!.length, run.end - at), mark = starOf(node), last = found[found.length - 1];
        if (mark) { if (last && last.mark === mark && last.end === at) last.end += size; else found.push({ start: at, end: at + size, mark }); }
        at += size;
        return false;
      });
    }
    const own = found.map(mark => {
      const inside = map.text.slice(mark.start, mark.end), lead = inside.length - inside.trimStart().length;
      return { ...mark, start: mark.start + lead, end: mark.end - (inside.length - inside.trimEnd().length) };
    }).filter(mark => mark.end > mark.start && !/[*\n]/.test(map.text.slice(mark.start, mark.end)));
    let rich = '', from = block.start;
    const placed: Array<{ at: number; length: number }> = [];
    for (const mark of own) {
      const star = mark.mark === 'bold' ? '**' : '*';
      rich += map.text.slice(from, mark.start);
      placed.push({ at: rich.length, length: star.length });
      rich += star + map.text.slice(mark.start, mark.end);
      placed.push({ at: rich.length, length: star.length });
      rich += star;
      from = mark.end;
    }
    rich += map.text.slice(from, block.end);
    const back = readEmphasis(rich, map.text);
    if (own.length && back.text === line && same(back.marks, own.map(mark => ({ ...mark, start: mark.start - block.start, end: mark.end - block.start })))) {
      stars.push(...placed.map(star => ({ ...star, at: star.at + text.length })));
      marks.push(...own);
      text += rich;
    } else text += line;
  });
  return { text, map, marks, toPlain: offset => stars.reduce((plain, star) => plain - Math.max(0, Math.min(star.length, offset - star.at)), offset) };
}
