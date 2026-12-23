import { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { trackPlace } from '@/services/familyGestures/place';
import { deriveWritingHeadings } from './navigation/index';

/** A spot of the text that survives edits made meanwhile: the position and the words just before it. */
export interface WritingSpot { from: number; to: number; near: string }

const NEAR = 60;

/** The chapter as plain text that keeps its headings and open boxes, which is where what is left to do shows. */
export function chapterOutlineText(doc: ProseMirrorNode): string {
  const lines: string[] = [];
  doc.descendants((node, _pos, parent) => {
    if (!node.isTextblock) return true;
    const level = node.type.name === 'heading' ? Math.min(4, Math.max(1, Number(node.attrs.level) || 1)) : 0;
    const box = parent?.type.name === 'taskItem' && parent.firstChild === node ? (parent.attrs.checked ? '- [x] ' : '- [ ] ') : '';
    lines.push((level ? `${'#'.repeat(level)} ` : box) + node.textBetween(0, node.content.size, '', ' '));
    return false;
  });
  return lines.join('\n');
}

export function writingSpot(editor: Pick<Editor, 'state'>): WritingSpot {
  const { from, to } = editor.state.selection;
  const at = editor.state.doc.resolve(from);
  const start = at.parent.isTextblock ? at.start() : from;
  return { from, to, near: editor.state.doc.textBetween(Math.max(start, from - NEAR), from, '', '\ufffc') };
}

/** Where that spot is now: the same words, nearest to where they were; without them, the same position. */
export function findWritingSpot(doc: ProseMirrorNode, spot: WritingSpot): { from: number; to: number } {
  const end = Math.max(1, doc.content.size - 1);
  const clamp = (n: number) => Math.min(Math.max(1, Math.round(n)), end);
  let from: number | null = null;
  if (spot.near) doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = node.textBetween(0, node.content.size, '', '\ufffc');
    if (text.length !== node.content.size) return false;
    for (let at = text.indexOf(spot.near); at >= 0; at = text.indexOf(spot.near, at + 1)) {
      const place = pos + 1 + at + spot.near.length;
      if (from === null || Math.abs(place - spot.from) < Math.abs(from - spot.from)) from = place;
    }
    return false;
  });
  const start = clamp(from ?? spot.from);
  return { from: start, to: clamp(start + Math.max(0, spot.to - spot.from)) };
}

const isSpot = (value: unknown): value is WritingSpot => {
  const spot = value as Partial<WritingSpot> | null;
  return !!spot && typeof spot === 'object' && Number.isFinite(spot.from) && Number.isFinite(spot.to) && typeof spot.near === 'string';
};

/**
 * Tells the family where a chapter is left: the last sentence, the open boxes,
 * the heading one was under and the cursor. On opening it again the cursor goes
 * back there, unless a search, a note or a finding has already placed it.
 */
export function useWritingPlace(id: string | undefined, title: string, editor: Editor | null): void {
  const named = useRef(title);
  useEffect(() => { named.current = title; }, [title]);
  useEffect(() => {
    if (!id || !editor || editor.isDestroyed) return;
    const live = () => !editor.isDestroyed;
    const began = editor.state.selection.from;
    const placed = began > 2 && began < editor.state.doc.content.size - 2;
    return trackPlace(`hoard://writer/writing/${encodeURIComponent(id)}`, {
      title: () => named.current,
      text: () => (live() ? chapterOutlineText(editor.state.doc) : undefined),
      where: () => {
        if (!live()) return undefined;
        const from = editor.state.selection.from;
        return deriveWritingHeadings(editor.state.doc).filter(heading => heading.from <= from).at(-1)?.text || undefined;
      },
      view: () => (live() ? writingSpot(editor) : undefined),
      restore: (view, _found, asked) => {
        if (!live() || !isSpot(view) || (!asked && (placed || editor.state.selection.from !== began))) return;
        const spot = findWritingSpot(editor.state.doc, view);
        // Ready to go on writing, unless the author is already somewhere else in the window.
        const free = asked || document.activeElement === document.body || document.activeElement === null;
        (free ? editor.chain().focus(null, { scrollIntoView: false }) : editor.chain()).setTextSelection(spot).run();
        // The editor scrolls to its selection only while it has the focus; the place is shown in any case.
        const { node } = editor.view.domAtPos(spot.from);
        (node instanceof Element ? node : node.parentElement)?.scrollIntoView({ block: 'center' });
      },
    });
  }, [editor, id]);
}
