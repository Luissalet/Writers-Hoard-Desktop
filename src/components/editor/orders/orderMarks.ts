// Where each order of the margin is in the text. Decorations and mapped
// positions only: the passage in hand is shaded, and nothing is in the document.

import type { Editor } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { resolveTextRangeAnchor } from '@/engines/_shared/anchoring/anchorResolver';
import type { AnnotationAnchor } from '@/engines/annotations/types';

export interface OrderSpot { id: string; from: number; to: number; /** Its words have been taken out or the page has been laid again: it has to be looked for. */ lost?: true }
interface Spots { spots: OrderSpot[]; active: string | null }
export const orderMarksKey = new PluginKey<Spots>('whOrderMarks');
const CONTEXT = 40;

export function createOrderMarks(): Plugin<Spots> {
  return new Plugin<Spots>({
    key: orderMarksKey,
    state: {
      init: () => ({ spots: [], active: null }),
      apply(tr, value) {
        const update = tr.getMeta(orderMarksKey) as Partial<Spots> | undefined;
        if (!update && (!tr.docChanged || !value.spots.length)) return value;
        const spots = update?.spots ?? value.spots.map(spot => { const from = tr.mapping.map(spot.from, 1), to = tr.mapping.map(spot.to, -1); return { ...spot, from, to, ...(to <= from && spot.to > spot.from ? { lost: true as const } : {}) }; });
        return { spots, active: update && 'active' in update ? update.active ?? null : value.active };
      },
    },
    props: {
      decorations(state) {
        const value = orderMarksKey.getState(state), spot = value?.spots.find(item => item.id === value.active);
        return spot && spot.to > spot.from && spot.to <= state.doc.content.size ? DecorationSet.create(state.doc, [Decoration.inline(spot.from, spot.to, { class: 'wh-order-range' })]) : DecorationSet.empty;
      },
    },
  });
}

/** A chapter's part of a document that holds more than one. */
export interface Part { from: number; to: number }
const all = (doc: PmNode): Part => ({ from: 0, to: doc.content.size });
/** The text an anchor is measured in: one line per block, one character per object. */
const anchorText = (doc: PmNode, part: Part): string => doc.textBetween(part.from, part.to, '\n', '\n');

export function anchorAt(doc: PmNode, from: number, to: number, part: Part = all(doc)): AnnotationAnchor {
  const start = doc.textBetween(part.from, from, '\n', '\n').length, selectedText = doc.textBetween(from, to, '\n', '\n'), body = anchorText(doc, part);
  // `from` can sit at the end of a block, where the break is not counted yet.
  const at = body.indexOf(selectedText, Math.max(0, start - 1)), begin = at >= 0 && at <= start + 2 ? at : start;
  return { type: 'text_range', start: begin, end: begin + selectedText.length, selectedText, contextBefore: body.slice(Math.max(0, begin - CONTEXT), begin), contextAfter: body.slice(begin + selectedText.length, begin + selectedText.length + CONTEXT) };
}

/** Where the words of an anchor are now; the start of the page for a whole chapter. */
export function spotOf(doc: PmNode, anchor: AnnotationAnchor, part: Part = all(doc)): { from: number; to: number } | null {
  if (anchor.type === 'entity') { const start = Math.min(part.from + 1, part.to); return { from: start, to: start }; }
  const found = resolveTextRangeAnchor(anchor, anchorText(doc, part));
  if (!found.ok) return null;
  const { start, end } = found.anchor;
  let at = 0, from = -1, to = -1, first = true;
  doc.nodesBetween(part.from, part.to, (node, pos) => {
    const text = node.isText ? node.text! : node.isLeaf ? '\n' : '';
    if (node.isBlock && ((node.isLeaf && text) || node.isTextblock)) { if (first) first = false; else at += 1; }
    if (text) {
      if (from < 0 && start < at + text.length) from = pos + Math.max(0, start - at);
      if (to < 0 && end <= at + text.length) to = pos + Math.max(0, end - at);
      at += text.length;
    }
    return to < 0;
  });
  return from < 0 ? null : { from, to: Math.max(from, to) };
}

/** What an order without a selection is about: the paragraph of the caret, or the one before it when it is empty. */
export function passageRange(editor: Editor, part: Part = all(editor.state.doc)): { from: number; to: number } | null {
  const { from, to, empty, $from } = editor.state.selection;
  if (!empty) return { from: Math.max(from, part.from), to: Math.min(to, part.to) };
  let found: { from: number; to: number } | null = null;
  editor.state.doc.nodesBetween(part.from, Math.max(part.from, Math.min($from.end(), part.to)), (node, pos) => {
    if (node.isTextblock && node.content.size) found = { from: pos + 1, to: pos + 1 + node.content.size };
    return !node.isTextblock;
  });
  return found;
}

export function showOrders(editor: Editor, update: Partial<Spots>): void {
  if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(orderMarksKey, update).setMeta('addToHistory', false));
}
