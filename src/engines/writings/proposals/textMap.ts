// ============================================================================
// A chapter as plain text, with the way back to the document
// ============================================================================
//
// Proposals, exports and other apps speak plain text; the editor speaks
// ProseMirror positions. `textMapOf` reads a document (or one chapter of the
// whole-book editor) as paragraphs separated by a blank line and keeps, for
// every character, where it lives in the document. Text struck out by a
// recorded change is not part of the text: it is what the author already
// decided to lose. Objects inside a line (a footnote mark, an inline picture)
// have no character of their own, so nobody can propose them away by accident.

import type { Node as PmNode } from '@tiptap/pm/model';

/** Between two paragraphs. */
export const PARAGRAPH_BREAK = '\n\n';
const STRUCK = 'whRevisionDeletion';

export interface TextRun { start: number; end: number; from: number }
export interface TextBlock { start: number; end: number; /** First position inside the block. */ from: number; /** Last position inside the block. */ to: number }
export interface TextMap { text: string; runs: TextRun[]; blocks: TextBlock[] }

export function textMapOf(doc: PmNode, range: { from: number; to: number } = { from: 0, to: doc.content.size }): TextMap {
  let text = '';
  const runs: TextRun[] = [], blocks: TextBlock[] = [];
  doc.nodesBetween(range.from, range.to, (node, pos) => {
    if (!node.isTextblock) return true;
    if (pos < range.from || pos + node.nodeSize > range.to) return false;
    if (blocks.length) text += PARAGRAPH_BREAK;
    const start = text.length;
    node.forEach((child, offset) => {
      const at = pos + 1 + offset;
      if (child.isText && !child.marks.some(mark => mark.type.name === STRUCK)) {
        const last = runs[runs.length - 1];
        if (last && last.end === text.length && last.from + (last.end - last.start) === at) last.end += child.text!.length;
        else runs.push({ start: text.length, end: text.length + child.text!.length, from: at });
        text += child.text;
      } else if (child.type.name === 'hardBreak') {
        runs.push({ start: text.length, end: text.length + 1, from: at });
        text += '\n';
      }
    });
    blocks.push({ start, end: text.length, from: pos + 1, to: pos + 1 + node.content.size });
    return false;
  });
  return { text, runs, blocks };
}

export function blockAt(map: TextMap, offset: number): TextBlock | undefined {
  return map.blocks.find(block => offset >= block.start && offset <= block.end);
}

/**
 * The document position of a character offset. `side` decides at a seam: 'start'
 * is where the character AT the offset begins, 'end' where the one before it ends.
 */
export function positionAt(map: TextMap, offset: number, side: 'start' | 'end' = 'start'): number {
  const block = blockAt(map, offset) ?? map.blocks[map.blocks.length - 1];
  if (!block) return 0;
  let before: TextRun | undefined, after: TextRun | undefined;
  for (const run of map.runs) {
    if (run.start < block.start || run.end > block.end) continue;
    if (run.start <= offset && offset < run.end) after = run;
    if (run.start < offset && offset <= run.end) before = run;
  }
  const chosen = side === 'start' ? after ?? before : before ?? after;
  return chosen ? chosen.from + (offset - chosen.start) : block.from;
}

/** The character offset of a document position (the nearest one the text has). */
export function offsetAt(map: TextMap, position: number): number {
  let best = 0;
  for (const run of map.runs) {
    if (position < run.from) break;
    best = Math.min(run.end, run.start + (position - run.from));
  }
  for (const block of map.blocks) if (position >= block.from && position <= block.to && best < block.start) best = block.start;
  return best;
}

/** The document ranges that hold the characters `[start, end)`, one per run: what to paint or to delete. */
export function rangesOf(map: TextMap, start: number, end: number): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = [];
  for (const run of map.runs) {
    const a = Math.max(start, run.start), b = Math.min(end, run.end);
    if (b > a) out.push({ from: run.from + a - run.start, to: run.from + b - run.start });
  }
  return out;
}
