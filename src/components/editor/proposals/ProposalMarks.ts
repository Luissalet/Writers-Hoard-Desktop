// ============================================================================
// Proposed changes, drawn in the text they would change
// ============================================================================
//
// Decorations only: what the agent would take out is struck through where it
// stands and what it would put in is shown right after it, but neither is in
// the document. Nothing here can leak into a save, an export or a word count,
// and typing goes on as if they were not there. A change is placed by its words
// and their surroundings, so it follows the sentence when the text around it
// moves; when the author edits the sentence itself, its mark goes away and the
// margin says why.

import type { Editor } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { diffText, type TextHunk } from '@/engines/writings/proposals/diff';
import { readEmphasis, type Emphasis } from '@/engines/writings/proposals/emphasis';
import { richTextOf, type RichText } from '@/engines/writings/proposals/richText';
import { PARAGRAPH_BREAK, positionAt, rangesOf } from '@/engines/writings/proposals/textMap';
import type { ProposalChange } from '@/services/proposals/protocol';
import { locate } from '@/services/proposals/locate';
import { PROPOSAL_WRITE } from './meta';

export interface PlacedChange { change: ProposalChange; from: number; to: number }
interface Marks { changes: ProposalChange[]; active: string | null; placed: PlacedChange[]; decorations: DecorationSet; fresh: Array<{ from: number; to: number }>; written: boolean }
interface Update { changes?: ProposalChange[]; active?: string | null; settle?: boolean }

export const proposalMarksKey = new PluginKey<Marks>('whProposalMarks');
const FRESH_MS = 600;
/** Two sentences that share less than this are shown whole: a word-by-word patchwork would not read. */
const SHARED = 0.4;

/** What differs inside one passage: word by word when the sentence survives, whole when it does not. */
export function passageHunks(before: string, after: string): TextHunk[] {
  const hunks = diffText(before, after);
  const gone = hunks.reduce((sum, hunk) => sum + hunk.end - hunk.start, 0), put = hunks.reduce((sum, hunk) => sum + hunk.text.length, 0);
  const long = Math.max(before.length, after.length);
  return !long || 1 - Math.max(gone, put) / long >= SHARED || hunks.length <= 1 ? hunks : [{ start: 0, end: before.length, text: after }];
}

/** The proposed words, with their italics and bold (`marks`, in characters of `text`) and one line per new paragraph. */
function insertedNode(text: string, marks: readonly Emphasis[], active: boolean, id: string): HTMLElement {
  const host = document.createElement('ins');
  host.className = `wh-prop-ins${active ? ' is-active' : ''}`;
  host.dataset.proposalChange = id;
  host.contentEditable = 'false';
  let from = 0;
  text.split(PARAGRAPH_BREAK).forEach((line, index) => {
    const target = index ? document.createElement('span') : host, to = from + line.length;
    if (index) { target.className = 'wh-prop-line'; host.append(target); }
    let at = from;
    for (const mark of marks) {
      const start = Math.max(at, mark.start), end = Math.min(to, mark.end);
      if (end <= start) continue;
      target.append(text.slice(at, start));
      const piece = document.createElement(mark.mark === 'bold' ? 'strong' : 'em');
      piece.textContent = text.slice(start, end);
      target.append(piece);
      at = end;
    }
    target.append(text.slice(at, to));
    from = to + PARAGRAPH_BREAK.length;
  });
  return host;
}

function place(rich: RichText, changes: readonly ProposalChange[], active: string | null, range?: { from: number; to: number }): { placed: PlacedChange[]; decorations: Decoration[] } {
  const { map } = rich;
  const placed: PlacedChange[] = [], decorations: Decoration[] = [];
  const taken: Array<{ start: number; end: number }> = [];
  for (const change of changes) {
    if (change.status !== 'pending' || change.path !== 'text' || change.op !== 'set' || typeof change.after !== 'string') continue;
    const found = change.anchor ? locate(rich.text, change.anchor) : String(change.before ?? '') === rich.text ? { start: 0, end: rich.text.length } : null;
    if (!found || 'why' in found) continue;
    const spot = { start: rich.toPlain(found.start), end: rich.toPlain(found.end) };
    if (taken.some(other => other.start < spot.end && spot.start < other.end)) continue;
    if (spot.end > spot.start) taken.push(spot);
    const on = change.id === active, empty = !map.blocks.length;
    const from = empty ? range?.from ?? 0 : positionAt(map, spot.start), to = empty ? from : positionAt(map, spot.end, 'end');
    placed.push({ change, from, to: Math.max(from, to) });
    for (const piece of rangesOf(map, spot.start, spot.end)) decorations.push(Decoration.inline(piece.from, piece.to, { class: `wh-prop${on ? ' is-active' : ''}`, 'data-proposal-change': change.id }));
    const before = map.text.slice(spot.start, spot.end), after = readEmphasis(change.after, map.text), words = passageHunks(before, after.text);
    // The same words with other emphasis: the whole passage, as it would read.
    const hunks = words.length || change.after === rich.text.slice(found.start, found.end) ? words : [{ start: 0, end: before.length, text: after.text }];
    let grown = 0;
    for (const hunk of hunks) {
      for (const piece of rangesOf(map, spot.start + hunk.start, spot.start + hunk.end)) decorations.push(Decoration.inline(piece.from, piece.to, { nodeName: 'del', class: `wh-prop-del${on ? ' is-active' : ''}`, 'data-proposal-change': change.id }));
      const start = hunk.start + grown;
      grown += hunk.text.length - (hunk.end - hunk.start);
      if (!hunk.text) continue;
      const at = empty ? from : positionAt(map, spot.start + hunk.end, 'end');
      const marks = after.marks.map(mark => ({ ...mark, start: Math.max(0, mark.start - start), end: Math.min(hunk.text.length, mark.end - start) })).filter(mark => mark.end > mark.start);
      decorations.push(Decoration.widget(at, () => insertedNode(hunk.text, marks, on, change.id), { side: 1, key: `${change.id}:${hunk.start}:${on}:${hunk.text}:${marks.length}`, ignoreSelection: true, marks: [] }));
    }
  }
  return { placed, decorations };
}

export interface ProposalMarksOptions {
  /** A chapter's part of the document, when it holds more than one; null when it is not in it. */
  range: ((state: EditorState, uri: string) => { from: number; to: number } | null) | null;
  onSelect: (id: string) => void;
  /** Ctrl+Z right after a decision takes the decision back. True: handled. */
  onUndo: () => boolean;
}

/**
 * Registered on a live editor, like the find bar's: a proposal that arrives never
 * rebuilds the document. It goes before the editor's own plugins, so that Ctrl+Z
 * right after a decision reaches it first.
 */
export function createProposalMarks(options: ProposalMarksOptions): Plugin<Marks> {
    const draw = (state: EditorState, value: Pick<Marks, 'changes' | 'active' | 'fresh' | 'written'>): Marks => {
      if (!value.changes.length && !value.fresh.length) return { ...value, placed: [], decorations: DecorationSet.empty };
      const placed: PlacedChange[] = [], decorations: Decoration[] = [];
      for (const uri of new Set(value.changes.map(change => change.uri))) {
        const range = options.range ? options.range(state, uri) : undefined;
        if (range === null) continue;
        const own = place(richTextOf(state.doc, range), value.changes.filter(change => change.uri === uri), value.active, range);
        placed.push(...own.placed);
        decorations.push(...own.decorations);
      }
      for (const piece of value.fresh) if (piece.to > piece.from && piece.to <= state.doc.content.size) decorations.push(Decoration.inline(piece.from, piece.to, { class: 'wh-prop-fresh' }));
      return { ...value, placed, decorations: DecorationSet.create(state.doc, decorations) };
    };
    return new Plugin<Marks>({
      key: proposalMarksKey,
      state: {
        init: (_config, state) => draw(state, { changes: [], active: null, fresh: [], written: false }),
        apply(tr, value, _old, state) {
          const update = tr.getMeta(proposalMarksKey) as Update | undefined, wrote = tr.getMeta(PROPOSAL_WRITE) === true;
          if (!update && !tr.docChanged) return value;
          let fresh = update?.settle ? [] : value.fresh.map(piece => ({ from: tr.mapping.map(piece.from), to: tr.mapping.map(piece.to) }));
          if (wrote && tr.docChanged) {
            fresh = [];
            tr.mapping.maps.forEach((map, index) => map.forEach((_from, _to, from, to) => { if (to > from) { const rest = tr.mapping.slice(index + 1); fresh.push({ from: rest.map(from, 1), to: rest.map(to, -1) }); } }));
          }
          return draw(state, { changes: update?.changes ?? value.changes, active: update && 'active' in update ? update.active ?? null : value.active, fresh, written: wrote || (value.written && !tr.docChanged) });
        },
      },
      props: {
        decorations: state => proposalMarksKey.getState(state)?.decorations,
        handleClick(view, _pos, event) {
          const id = (event.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-proposal-change]')?.dataset.proposalChange;
          if (id) options.onSelect(id);
          void view;
          return false;
        },
        handleKeyDown(view, event) {
          if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || !proposalMarksKey.getState(view.state)?.written) return false;
          return options.onUndo();
        },
      },
      view(view) {
        let timer = 0;
        return {
          update(_view, before) {
            const now = proposalMarksKey.getState(view.state);
            if (!now?.fresh.length || now.fresh === proposalMarksKey.getState(before)?.fresh) return;
            window.clearTimeout(timer);
            timer = window.setTimeout(() => { if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(proposalMarksKey, { settle: true }).setMeta('addToHistory', false)); }, FRESH_MS);
          },
          destroy: () => window.clearTimeout(timer),
        };
      },
    });
}

export function showProposals(editor: Editor, update: Update): void {
  if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(proposalMarksKey, update).setMeta('addToHistory', false));
}
/** Where each pending change is in the text now, top to bottom. */
export function placedProposals(editor: Editor): PlacedChange[] {
  return editor.isDestroyed ? [] : [...(proposalMarksKey.getState(editor.state)?.placed ?? [])].sort((a, b) => a.from - b.from || a.change.n - b.change.n);
}
