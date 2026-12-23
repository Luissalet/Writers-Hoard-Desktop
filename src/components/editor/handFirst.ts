// What the person does in the page goes before anything the app is about to do to it.
//
// The browser puts the caret where the person clicks at once, but says so in an event of its own that may
// take fifty milliseconds. Whatever writes the editor's own selection on the page in between (the names of
// the cards arriving, a plugin being added, a focus asked for a moment ago, the editor's own check after
// taking the focus) puts the caret back where it was, which in a chapter just opened is its first letter,
// and the words typed next land there. So the page is read before each of those writes, and as soon as the
// click or the key is over.

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

/** The part of the view that knows which selection it last wrote or read. */
interface Observed {
  docView: unknown;
  domSelectionRange(): { focusNode: Node | null };
  domObserver: { currentSelection: { eq(selection: unknown): boolean }; pendingRecords(): unknown[]; flush(): void };
}
interface Hand { moved: boolean; reading: number }

const hands = new WeakMap<EditorView, Hand>();
const touched = new WeakSet<EditorView>();
const observed = (view: EditorView) => view as unknown as Observed;

/** Whether the person has clicked or typed in this page since it was opened. */
export const handTouched = (view: EditorView): boolean => touched.has(view);

/** The person has moved the caret and the editor has not been told yet. */
function pending(view: EditorView): boolean {
  const hand = hands.get(view);
  if (!hand?.moved || hand.reading || view.isDestroyed || view.composing || !view.hasFocus()) return false;
  const { domObserver } = observed(view), range = observed(view).domSelectionRange();
  return !!range.focusNode && view.dom.contains(range.focusNode) && !domObserver.currentSelection.eq(range);
}

/** Reads the caret from the page now. True when it was somewhere else. */
export function readHand(view: EditorView): boolean {
  if (!pending(view)) return false;
  const before = view.state.selection;
  observed(view).domObserver.flush();
  hands.get(view)!.moved = false;
  return !view.state.selection.eq(before);
}

function attend(view: EditorView): void {
  if (hands.has(view)) return;
  const hand: Hand = { moved: false, reading: 0 };
  hands.set(view, hand);
  const { domObserver } = observed(view), flush = domObserver.flush.bind(domObserver);
  domObserver.flush = () => { hand.reading += 1; try { flush(); } finally { hand.reading -= 1; } };
  const updateState = view.updateState.bind(view), focus = view.focus.bind(view);
  // A plugin put or taken away brings a state made before the caret was read.
  view.updateState = (next: EditorState) => {
    const now = view.state;
    if (next !== now && next.doc === now.doc && next.selection.eq(now.selection) && readHand(view) && view.state.doc === next.doc) next = next.apply(next.tr.setSelection(view.state.selection));
    updateState(next);
  };
  view.focus = () => { readHand(view); focus(); };
}

/** The person's hand is on the page: what it moves is read when the browser has moved it. */
const onHand = (view: EditorView): false => {
  readHand(view);
  touched.add(view);
  const hand = hands.get(view);
  if (hand) hand.moved = true;
  window.setTimeout(() => { if (!view.isDestroyed) readHand(view); }, 0);
  return false;
};

export const HandFirst = Extension.create({
  name: 'handFirst',
  priority: 10_000,
  dispatchTransaction({ transaction, next }) {
    const view = this.editor.view;
    // A letter still to be read would make this change one for another text: the editor sorts that out itself.
    if (pending(view) && !observed(view).domObserver.pendingRecords().length && readHand(view)) transaction.setSelection(view.state.selection.map(transaction.doc, transaction.mapping));
    next(transaction);
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey('handFirst'),
      view: view => { attend(view); return {}; },
      props: { handleDOMEvents: { mousedown: onHand, mouseup: onHand, keydown: (view, event) => event.isComposing || event.keyCode === 229 ? false : onHand(view), beforeinput: view => { touched.add(view); readHand(view); return false; }, paste: view => { readHand(view); return false; } } },
    })];
  },
});
