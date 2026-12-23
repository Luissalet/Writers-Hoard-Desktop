// ============================================================================
// Putting a changed text back into a formatted document
// ============================================================================
//
// The proposal's text is plain; the chapter is not. Only the words that differ
// are touched, each new word takes the formatting of the words it replaces, and
// footnote marks or pictures inside a replaced sentence stay where they were.
// Everything goes in one transaction, so one undo takes it back and the caret,
// mapped through it, stays with the author's words.

import { Fragment, Slice, type Mark, type MarkType, type Node as PmNode } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { diffText } from './diff';
import { readEmphasis, type Emphasis } from './emphasis';
import { richTextOf } from './richText';
import { blockAt, PARAGRAPH_BREAK, positionAt, rangesOf, textMapOf, type TextMap } from './textMap';

const TRACKED = new Set(['whRevisionInsertion', 'whRevisionDeletion']);

/** The formatting new words inherit at `offset`: that of the text they replace, or of the text just before. */
function marksFor(doc: PmNode, map: TextMap, start: number, end: number): readonly Mark[] {
  const inside = end > start ? rangesOf(map, start, end)[0] : undefined;
  const position = inside ? inside.from : positionAt(map, start, 'end');
  const resolved = doc.resolve(position);
  const node = inside ? resolved.nodeAfter : resolved.nodeBefore ?? resolved.nodeAfter;
  return (node?.marks ?? []).filter(mark => !TRACKED.has(mark.type.name) && !(end === start && mark.type.name === 'link'));
}

function inlineOf(doc: PmNode, line: string, marks: readonly Mark[]): PmNode[] {
  const { schema } = doc.type;
  const out: PmNode[] = [];
  line.split('\n').forEach((piece, index) => {
    if (index && schema.nodes.hardBreak) out.push(schema.nodes.hardBreak.create());
    if (piece) out.push(schema.text(piece, marks));
  });
  return out;
}

/**
 * A transaction that leaves the text of `range` reading `next`, or null when it
 * already does. The document text afterwards is exactly `next`, except that
 * *italics* and **bold** written in it become formatting. In a 'plain' text the
 * emphasis nobody mentions stays; a 'rich' one (richText.ts) says all of it.
 */
export function applyTextChange(state: EditorState, next: string, range?: { from: number; to: number }, how: 'plain' | 'rich' = 'plain'): Transaction | null {
  const map = textMapOf(state.doc, range);
  const { text: target, marks: emphasis } = readEmphasis(next.replace(/\r\n?/g, '\n'), map.text);
  const hunks = diffText(map.text, target);
  if (!hunks.length && (how === 'rich' ? richTextOf(state.doc, range).text === next : !emphasis.length)) return null;
  const tr = closeHistory(state.tr);
  for (const hunk of [...hunks].reverse()) {
    const marks = marksFor(state.doc, map, hunk.start, hunk.end);
    const first = blockAt(map, hunk.start), last = blockAt(map, hunk.end);
    const paragraphs = hunk.text.split(PARAGRAPH_BREAK);
    if (first && first === last && paragraphs.length === 1) {
      const at = positionAt(map, hunk.start, hunk.end > hunk.start ? 'start' : 'end');
      // Delete run by run, last first: what lies between two runs is not text and stays.
      for (const piece of rangesOf(map, hunk.start, hunk.end).reverse()) tr.delete(piece.from, piece.to);
      if (hunk.text) tr.insert(at, inlineOf(state.doc, hunk.text, marks));
      continue;
    }
    if (!map.blocks.length) {
      const { schema } = state.doc.type;
      const at = range?.to ?? state.doc.content.size;
      const nodes = paragraphs.map(line => schema.nodes.paragraph.create(null, inlineOf(state.doc, line, [])));
      const only = state.doc.childCount === 1 && state.doc.firstChild?.isTextblock && !state.doc.firstChild.content.size;
      if (only) tr.replaceWith(0, state.doc.content.size, nodes); else tr.insert(at, nodes);
      continue;
    }
    // Across paragraphs: the ends keep their own block (a heading stays a heading), the middle is ordinary paragraphs.
    const from = positionAt(map, hunk.start, 'end'), to = positionAt(map, hunk.end, 'start');
    const kept: PmNode[] = [];
    state.doc.nodesBetween(from, to, node => {
      if (node.isBlock && !node.isTextblock && (node.isLeaf || node.isAtom)) throw new Error('This change crosses a picture or another block; propose the paragraphs separately.');
      if (node.isInline && !node.isText && node.type.name !== 'hardBreak') kept.push(node);
      return true;
    });
    const paragraph = state.doc.type.schema.nodes.paragraph;
    const own = state.doc.resolve(from).parent;
    const attrs = own.type === paragraph ? { ...own.attrs, whRevisionBreak: null } : null;
    const lines = paragraphs.map(line => inlineOf(state.doc, line, marks));
    lines[lines.length - 1].push(...kept);
    const content = Fragment.fromArray(lines.map(line => paragraph.create(attrs, line)));
    tr.replace(from, to, lines.length === 1 ? new Slice(Fragment.fromArray(lines[0]), 0, 0) : new Slice(content, 1, 1));
  }
  if (emphasis.length || how === 'rich') {
    const now = richTextOf(tr.doc, range && { from: range.from, to: tr.mapping.map(range.to) }), after = now.map;
    const paint = (marks: readonly Emphasis[], act: (from: number, to: number, type: MarkType) => void) => {
      for (const { start, end, mark } of marks) { const type = state.schema.marks[mark]; if (type) for (const piece of rangesOf(after, start, end)) act(piece.from, piece.to, type); }
    };
    if (how === 'rich') {
      const wanted = new Set(emphasis.map(mark => JSON.stringify([mark.start, mark.end, mark.mark])));
      paint(now.marks.filter(mark => !wanted.has(JSON.stringify([mark.start, mark.end, mark.mark]))), (from, to, type) => tr.removeMark(from, to, type));
    }
    paint(emphasis, (from, to, type) => tr.addMark(from, to, type.create()));
  }
  return tr;
}
