// The chapters on screen right now. A decision taken here, in the Hub or by an
// agent writes into the open document, so the caret, the undo history and what
// is not saved yet stay as they are; a chapter nobody has open is written in
// the library instead.

import type { Editor } from '@tiptap/core';

export interface LiveChapter {
  editor: Editor;
  /** The chapter's part of the document, in the whole-book editor. */
  range?: () => { from: number; to: number } | null;
  /** Writes what the page holds to the library now. */
  save?: () => Promise<unknown>;
}
export interface LiveTitle { read: () => string; write: (title: string) => void }

const chapters = new Map<string, LiveChapter[]>();
const titles = new Map<string, LiveTitle>();

export function registerLiveChapter(writingId: string, chapter: LiveChapter): () => void {
  chapters.set(writingId, [...(chapters.get(writingId) ?? []), chapter]);
  return () => {
    const rest = (chapters.get(writingId) ?? []).filter(item => item !== chapter);
    if (rest.length) chapters.set(writingId, rest); else chapters.delete(writingId);
  };
}

export function liveChapter(writingId: string): LiveChapter | null {
  return [...(chapters.get(writingId) ?? [])].reverse().find(item => !item.editor.isDestroyed && item.editor.isEditable && (!item.range || item.range())) ?? null;
}

export function registerLiveTitle(writingId: string, title: LiveTitle): () => void {
  titles.set(writingId, title);
  return () => { if (titles.get(writingId) === title) titles.delete(writingId); };
}
export const liveTitle = (writingId: string): LiveTitle | null => titles.get(writingId) ?? null;
