// Marks the sentence that is sounding, and the ones to look at, on the text
// itself. Decorations only: the document is never touched.
import type { Editor } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { DialogueAnchor } from '@/engines/writings/voice/dialogue';
import { mapManuscript, rangeIn } from '@/engines/writings/voice/navigation';
import './reading.css';

export interface FollowMarks { now: DialogueAnchor | null; notes: ReadonlyArray<DialogueAnchor & { title: string }> }
interface FollowState { marks: FollowMarks; set: DecorationSet }

export const followKey = new PluginKey<FollowState>('reading-follow');

export function createFollowPlugin(): Plugin<FollowState> {
  return new Plugin<FollowState>({
    key: followKey,
    state: {
      init: () => ({ marks: { now: null, notes: [] }, set: DecorationSet.empty }),
      apply(tr, value, _old, state) {
        const marks = tr.getMeta(followKey) as FollowMarks | undefined;
        if (!marks) return tr.docChanged ? { marks: value.marks, set: value.set.map(tr.mapping, tr.doc) } : value;
        const map = mapManuscript(state.doc), list: Decoration[] = [];
        for (const note of marks.notes) {
          const range = rangeIn(map, note);
          if (range) list.push(Decoration.inline(range.from, range.to, { class: 'wh-reading-note', title: note.title }));
        }
        const now = marks.now && rangeIn(map, marks.now);
        if (now) list.push(Decoration.inline(now.from, now.to, { class: 'wh-reading-now' }));
        return { marks, set: DecorationSet.create(state.doc, list) };
      },
    },
    props: { decorations: (state) => followKey.getState(state)?.set },
  });
}

export function showFollow(editor: Editor, marks: FollowMarks): void {
  if (editor.isDestroyed || !followKey.getState(editor.state)) return;
  editor.view.dispatch(editor.state.tr.setMeta(followKey, marks).setMeta('addToHistory', false));
}

/** Bring a sentence into view without moving the caret, only when it is outside it. */
export function revealFollow(editor: Editor): void {
  if (editor.isDestroyed) return;
  const element = editor.view.dom.querySelector<HTMLElement>('.wh-reading-now');
  if (!element) return;
  const box = element.getBoundingClientRect();
  if (box.top < 96 || box.bottom > window.innerHeight - 140) element.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
