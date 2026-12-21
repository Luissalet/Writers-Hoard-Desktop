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
import { readEmphasis } from '@/engines/writings/proposals/emphasis';
import { PARAGRAPH_BREAK, positionAt, rangesOf, textMapOf, type TextMap } from '@/engines/writings/proposals/textMap';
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

/** The proposed words, with their italics and bold and one line per new paragraph. */
function insertedNode(text: string, active: boolean, id: string): HTMLElement {
  const host = document.createElement('ins');
  host.className = `wh-prop-ins${active ? ' is-active' : ''}`;
  host.dataset.proposalChange = id;
  host.contentEditable = 'false';
  text.split(PARAGRAPH_BREAK).forEach((line, index) => {
    const target = index ? document.createElement('span') : host;
    if (index) { target.className = 'wh-prop-line'; host.append(target); }
    const { text: plain, marks } = readEmphasis(line);
    let at = 0;
    for (const mark of marks) {
      target.append(plain.slice(at, mark.start));
      const piece = document.createElement(mark.mark === 'bold' ? 'strong' : 'em');
      piece.textContent = plain.slice(mark.start, mark.end);
      target.append(piece);
      at = mark.end;
    }
    target.append(plain.slice(at));
  });
  return host;
}

function place(map: TextMap, changes: readonly ProposalChange[], active: string | null, range?: { from: number; to: number }): { placed: PlacedChange[]; decorations: Decoration[] } {
  const placed: PlacedChange[] = [], decorations: Decoration[] = [];
  const taken: Array<{ start: number; end: number }> = [];
  for (const change of changes) {
    if (change.status !== 'pending' || change.path !== 'text' || change.op !== 'set' || typeof change.after !== 'string') continue;
    const spot = change.anchor ? locate(map.text, change.anchor) : String(change.before ?? '') === map.text ? { start: 0, end: map.text.length } : null;
    if (!spot || 'why' in spot || taken.some(other => other.start < spot.end && spot.start < other.end)) continue;
    if (spot.end > spot.start) taken.push(spot);
    const on = change.id === active, empty = !map.blocks.length;
    const from = empty ? range?.from ?? 0 : positionAt(map, spot.start), to = empty ? from : positionAt(map, spot.end, 'end');
    placed.push({ change, from, to: Math.max(from, to) });
    for (const piece of rangesOf(map, spot.start, spot.end)) decorations.push(Decoration.inline(piece.from, piece.to, { class: `wh-prop${on ? ' is-active' : ''}`, 'data-proposal-change': change.id }));
    const before = map.text.slice(spot.start, spot.end);
    for (const hunk of passageHunks(before, change.after)) {
      for (const piece of rangesOf(map, spot.start + hunk.start, spot.start + hunk.end)) decorations.push(Decoration.inline(piece.from, piece.to, { nodeName: 'del', class: `wh-prop-del${on ? ' is-active' : ''}`, 'data-proposal-change': change.id }));
      if (!hunk.text) continue;
      const at = empty ? from : positionAt(map, spot.start + hunk.end, 'end');
      decorations.push(Decoration.widget(at, () => insertedNode(hunk.text, on, change.id), { side: 1, key: `${change.id}:${hunk.start}:${on}:${hunk.text}`, ignoreSelection: true, marks: [] }));
    }
  }
  return { placed, decorations };
}

export interface ProposalMarksOptions {
  /** The chapter's part of the document, when it holds more than one. */
  range: ((state: EditorState) => { from: number; to: number } | null) | null;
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
      const range = options.range?.(state) ?? undefined;
      if (!value.changes.length && !value.fresh.length) return { ...value, placed: [], decorations: DecorationSet.empty };
      const { placed, decorations } = place(textMapOf(state.doc, range), value.changes, value.active, range);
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
