// What the author wrote between a chapter being read for a decision and the decision being written into it.
//
// The bridge works a decision out from the text it has just read and sends back the whole new text. An author who is
// typing has gone on meanwhile: laid over the page, that text takes away the letters in between, and they are not in
// the undo history either. So every reading of an open chapter is remembered with the edits made since, the change is
// made on the page as it was read, and it is carried over those edits.

import type { Editor } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { EditorState, type Transaction } from '@tiptap/pm/state';
import { Mapping, type StepMap } from '@tiptap/pm/transform';
import { applyTextChange } from './applyText';
import { diffText } from './diff';

interface Range { from: number; to: number }
interface Reading { id: string; doc: PmNode; text: string; range?: Range; since: StepMap[]; at: number }

const KEPT = 8;
const LASTS_MS = 120_000;
const readings = new WeakMap<Editor, Reading[]>();

/** The author's words and the change are in each other's way: nothing is written. */
export class MeanwhileError extends Error {}

/** `text` is what has just been read of the chapter `id`, open in `editor`. */
export function rememberReading(id: string, editor: Editor, text: string, range?: Range): void {
  let kept = readings.get(editor);
  if (!kept) {
    const all: Reading[] = kept = [];
    readings.set(editor, all);
    editor.on('transaction', ({ transaction }) => { if (transaction.docChanged) for (const reading of all) reading.since.push(...transaction.mapping.maps); });
  }
  const now = Date.now(), same = kept.find(reading => reading.id === id && !reading.since.length);
  if (same) { same.at = now; return; }
  const rest = kept.filter(reading => now - reading.at < LASTS_MS).slice(1 - KEPT);
  kept.splice(0, kept.length, ...rest, { id, doc: editor.state.doc, text, range, since: [], at: now });
}

/** What was read of a chapter before a change was written into it says nothing about the next one: undoing leads back to the old words, not to the old page. */
export function forgetReadings(id: string, editor: Editor): void {
  const kept = readings.get(editor);
  if (kept) kept.splice(0, kept.length, ...kept.filter(reading => reading.id !== id));
}

const distance = (from: string, to: string): number => from === to ? 0 : diffText(from, to).reduce((sum, hunk) => sum + hunk.end - hunk.start + hunk.text.length, 0);

/** The reading a new text was made from: the one it changes least. */
export function nearestReading<T extends { text: string }>(list: readonly T[], next: string): T | undefined {
  let best: T | undefined, least = Infinity;
  for (const reading of list) { const far = distance(reading.text, next); if (far <= least) { best = reading; least = far; } }
  return best;
}

/** Like applyTextChange on what is open now, for a text that was worked out from an earlier reading of it. */
export function applyOverMeanwhile(id: string, editor: Editor, next: string, range?: Range): Transaction | null {
  const mine = (readings.get(editor) ?? []).filter(reading => reading.id === id && Date.now() - reading.at < LASTS_MS);
  const read = mine.some(reading => reading.since.length) ? nearestReading(mine, next) : undefined;
  if (!read?.since.length) return applyTextChange(editor.state, next, range, 'rich');
  const then = applyTextChange(EditorState.create({ doc: read.doc }), next, read.range, 'rich');
  if (!then) return null;
  // Back over the change itself, forward over what the author did, and each step again where it falls now.
  const way = new Mapping(), tr = editor.state.tr;
  for (let i = then.steps.length - 1; i >= 0; i -= 1) way.appendMap(then.mapping.maps[i].invert());
  for (const map of read.since) way.appendMap(map);
  then.steps.forEach((step, i) => {
    const from = then.steps.length - i, moved = step.map(way.slice(from));
    const size = (one: typeof step): number => { const { from: a, to: b } = one as unknown as Range; return (b ?? 0) - (a ?? 0); };
    // More between its ends than there was: the author has written inside what it takes out.
    if (!moved || size(moved) > size(step) || tr.maybeStep(moved).failed) throw new MeanwhileError('The author is writing in that same place.');
    way.appendMap(moved.getMap(), from - 1);
  });
  return tr;
}
