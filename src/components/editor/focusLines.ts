// The paragraph and the sentence the caret is in, marked so focus mode can
// leave the rest of the page in a lower tone. Decorations: nothing is written.

import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const focusLinesKey = new PluginKey<DecorationSet>('whFocusLines');
const SENTENCE_END = /[.!?…]+["»”’)\]]*(?=\s|$)/g;

function lines(state: EditorState): DecorationSet {
  const { $head } = state.selection;
  let depth = $head.depth;
  while (depth > 0 && !$head.node(depth).isTextblock) depth -= 1;
  const block = depth ? $head.node(depth) : null;
  if (!block) return DecorationSet.empty;
  const start = $head.start(depth), text = block.textBetween(0, block.content.size, '', ' '), caret = $head.parentOffset;
  let from = 0, to = text.length;
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = match.index + match[0].length;
    if (end < caret) from = end; else { to = end; break; }
  }
  while (from < to && /\s/.test(text[from])) from += 1;
  const marks = [Decoration.node(start - 1, start + block.content.size + 1, { class: 'wh-focus-paragraph' })];
  if (to > from) marks.push(Decoration.inline(start + from, start + to, { class: 'wh-focus-sentence' }));
  return DecorationSet.create(state.doc, marks);
}

export function createFocusLines(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: focusLinesKey,
    state: { init: (_config, state) => lines(state), apply: (tr, value, _old, state) => tr.docChanged || tr.selectionSet ? lines(state) : value },
    props: { decorations: state => focusLinesKey.getState(state) },
  });
}
