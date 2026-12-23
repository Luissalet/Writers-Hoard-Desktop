// The marks of the prose reading, in the text: a line under the words and, when
// the change needs no judgement, what would go in struck through and written
// after them. Decorations only, like the proposals: nothing is in the document
// until the author keeps it, and each mark follows its words while they type.

import type { Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface ProseSpot { id: string; from: number; to: number; strong: boolean; fix?: { from: number; to: number; text: string } }
interface Marks { spots: ProseSpot[]; active: string | null }
/** On what a kept mark writes, so nobody mistakes it for typing. */
export const PROSE_WRITE = 'whProseWrite';
export const proseMarksKey = new PluginKey<Marks>('whProseMarks');

function added(text: string, id: string): HTMLElement {
  const host = document.createElement('ins');
  host.className = 'wh-prop-ins is-active';
  host.dataset.proseMark = id;
  host.contentEditable = 'false';
  host.textContent = text;
  return host;
}

export function createProseMarks(onSelect: (id: string) => void): Plugin<Marks> {
  return new Plugin<Marks>({
    key: proseMarksKey,
    state: {
      init: () => ({ spots: [], active: null }),
      apply(tr, value) {
        const update = tr.getMeta(proseMarksKey) as Partial<Marks> | undefined;
        if (!update && (!tr.docChanged || !value.spots.length)) return value;
        const move = (spot: ProseSpot): ProseSpot[] => {
          const from = tr.mapping.map(spot.from, 1), to = tr.mapping.map(spot.to, -1);
          // Words the author has touched are read again; until then they carry no mark.
          let touched = to <= from || to - from !== spot.to - spot.from;
          tr.mapping.maps.forEach(map => map.forEach((start, end) => { if (start < spot.to && end > spot.from) touched = true; }));
          return touched ? [] : [{ ...spot, from, to, ...(spot.fix ? { fix: { ...spot.fix, from: tr.mapping.map(spot.fix.from, 1), to: tr.mapping.map(spot.fix.to, -1) } } : {}) }];
        };
        return { spots: update?.spots ?? (tr.docChanged ? value.spots.flatMap(move) : value.spots), active: update && 'active' in update ? update.active ?? null : value.active };
      },
    },
    props: {
      decorations(state) {
        const value = proseMarksKey.getState(state);
        if (!value?.spots.length) return DecorationSet.empty;
        const out: Decoration[] = [];
        for (const spot of value.spots) {
          if (spot.to > state.doc.content.size) continue;
          const on = spot.id === value.active;
          out.push(Decoration.inline(spot.from, spot.to, { class: `wh-prose${spot.strong ? ' is-strong' : ''}${on ? ' is-active' : ''}`, 'data-prose-mark': spot.id }));
          if (!on || !spot.fix) continue;
          if (spot.fix.to > spot.fix.from) out.push(Decoration.inline(spot.fix.from, spot.fix.to, { nodeName: 'del', class: 'wh-prop-del is-active', 'data-prose-mark': spot.id }));
          if (spot.fix.text) { const text = spot.fix.text; out.push(Decoration.widget(spot.fix.to, () => added(text, spot.id), { side: 1, key: `${spot.id}:${text}`, ignoreSelection: true, marks: [] })); }
        }
        return DecorationSet.create(state.doc, out);
      },
      handleClick(_view, _pos, event) {
        const id = (event.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-prose-mark]')?.dataset.proseMark;
        if (id) onSelect(id);
        return false;
      },
    },
  });
}

export function showProse(editor: Editor, update: Partial<Marks>): void {
  if (!editor.isDestroyed && proseMarksKey.getState(editor.state)) editor.view.dispatch(editor.state.tr.setMeta(proseMarksKey, update).setMeta('addToHistory', false));
}
