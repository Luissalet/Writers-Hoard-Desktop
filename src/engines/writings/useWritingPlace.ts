import { useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { handTouched, readHand } from '@/components/editor/handFirst';

/** A spot of the text that survives edits made meanwhile: the position, the words just before it and, at the start of a paragraph, the ones it begins with. */
export interface WritingSpot { from: number; to: number; near: string; next?: string }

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
  const near = editor.state.doc.textBetween(Math.max(start, from - NEAR), from, '', '\ufffc');
  const next = near || !at.parent.isTextblock ? '' : editor.state.doc.textBetween(from, Math.min(at.end(), from + NEAR), '', '\ufffc');
  return { from, to, near, ...(next ? { next } : {}) };
}

/** Where that spot is now: the same words, nearest to where they were; without them, the same position. */
export function findWritingSpot(doc: ProseMirrorNode, spot: WritingSpot): { from: number; to: number } {
  const end = Math.max(1, doc.content.size - 1);
  const clamp = (n: number) => Math.min(Math.max(1, Math.round(n)), end);
  let from: number | null = null;
  if (!spot.near && spot.next) doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.textBetween(0, Math.min(node.content.size, NEAR), '', '\ufffc').startsWith(spot.next!) && (from === null || Math.abs(pos + 1 - spot.from) < Math.abs(from - spot.from))) from = pos + 1;
    return false;
  });
  else if (spot.near) doc.descendants((node, pos) => {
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

const PLACES = 'writers-hoard:writing:places', MOST = 400, SETTLE_MS = 600;

/** The spots of this browser, the last ones left at the end. A blocked store only forgets them. */
function readSpots(): Record<string, unknown> {
  try { const read: unknown = JSON.parse(window.localStorage.getItem(PLACES) ?? '{}'); return read && typeof read === 'object' && !Array.isArray(read) ? read as Record<string, unknown> : {}; } catch { return {}; }
}
export function keepWritingSpot(id: string, spot: WritingSpot): void {
  const { [id]: before, ...rest } = readSpots(), now = Object.entries(rest).slice(-(MOST - 1));
  void before;
  try { window.localStorage.setItem(PLACES, JSON.stringify({ ...Object.fromEntries(now), [id]: spot })); } catch { /* not kept */ }
}
export function keptWritingSpot(id: string): WritingSpot | null {
  const spot = readSpots()[id];
  return isSpot(spot) ? spot : null;
}

/**
 * Notes where the cursor of a chapter is left, and puts it back there when the
 * chapter opens again, unless a search, a note or a finding has placed it or
 * the author is already in the page.
 */
export function useWritingPlace(id: string | undefined, editor: Editor | null): void {
  useEffect(() => {
    if (!id || !editor || editor.isDestroyed) return;
    readHand(editor.view);
    const began = editor.state.selection.from, spot = keptWritingSpot(id);
    let left: WritingSpot | null = null, timer = 0, frame = 0;
    const keep = () => {
      window.clearTimeout(timer);
      timer = 0;
      if (left) keepWritingSpot(id, left);
      left = null;
    };
    const later = () => { left = writingSpot(editor); if (!timer) timer = window.setTimeout(keep, SETTLE_MS); };
    if (spot && !handTouched(editor.view) && spot.from > 2 && (began <= 2 || began >= editor.state.doc.content.size - 2)) {
      const place = findWritingSpot(editor.state.doc, spot);
      // Ready to go on writing, unless the author is already somewhere else in the window.
      const free = () => document.activeElement === document.body || document.activeElement === null;
      editor.commands.setTextSelection(place);
      frame = requestAnimationFrame(() => {
        // Something else has taken the cursor in the meantime.
        if (editor.isDestroyed || handTouched(editor.view) || editor.state.selection.from !== place.from) return;
        if (free()) editor.view.focus();
        const { node } = editor.view.domAtPos(place.from), line = node instanceof Element ? node : node.parentElement, box = line?.getBoundingClientRect();
        if (line && box && (box.top < 80 || box.bottom > window.innerHeight - 80)) line.scrollIntoView({ block: 'center' });
      });
    }
    editor.on('selectionUpdate', later);
    editor.on('update', later);
    window.addEventListener('pagehide', keep);
    return () => { cancelAnimationFrame(frame); keep(); editor.off('selectionUpdate', later); editor.off('update', later); window.removeEventListener('pagehide', keep); };
  }, [editor, id]);
}
