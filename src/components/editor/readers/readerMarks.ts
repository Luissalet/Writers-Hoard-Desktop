// The words the readers left a note at, on the chapter being written.
// Decorations only: they follow what is typed and nothing is in the document.
import type { Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { NoteKind } from '@/services/readers/marginNotes';
import './readers.css';

export interface ReaderMark { id: string; from: number; to: number; kind: NoteKind }
interface Marks { marks: ReaderMark[]; active: string | null }
export const readerMarksKey = new PluginKey<Marks>('whReaderMarks');

export function createReaderMarks(onPick: (id: string) => void): Plugin<Marks> {
  return new Plugin<Marks>({
    key: readerMarksKey,
    state: {
      init: () => ({ marks: [], active: null }),
      apply(tr, value) {
        const update = tr.getMeta(readerMarksKey) as Partial<Marks> | undefined;
        if (!update && (!tr.docChanged || !value.marks.length)) return value;
        const marks = update?.marks ?? value.marks.map((mark) => ({ ...mark, from: tr.mapping.map(mark.from, 1), to: tr.mapping.map(mark.to, -1) }));
        return { marks, active: update && 'active' in update ? update.active ?? null : value.active };
      },
    },
    props: {
      decorations(state) {
        const { marks, active } = readerMarksKey.getState(state)!;
        return DecorationSet.create(state.doc, marks.filter(({ from, to }) => to > from && to <= state.doc.content.size).map(({ id, from, to, kind }) => Decoration.inline(from, to, { class: 'wh-reader-mark', 'data-kind': kind, ...(id === active ? { 'data-on': 'true' } : {}) })));
      },
      handleClick(view, position) {
        const found = readerMarksKey.getState(view.state)!.marks.filter(({ from, to }) => position >= from && position < to).sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];
        if (found) onPick(found.id);
        return false;
      },
    },
  });
}
export function showReaderMarks(editor: Editor, update: Partial<Marks>): void {
  if (!editor.isDestroyed && readerMarksKey.getState(editor.state)) editor.view.dispatch(editor.state.tr.setMeta(readerMarksKey, update).setMeta('addToHistory', false));
}
