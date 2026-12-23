// The chapter on screen, for the panels beside it that are not given all of it:
// where the cursor is, and how to go to a passage without leaving the page.
import { create } from 'zustand';
import type { ChapterContext } from '../extras/types';

type Here = Pick<ChapterContext, 'cursorParagraph' | 'openPassage'>;
const chapters = new Map<string, Here>();

/** Says a chapter is open; what comes back takes it away. */
export function chapterOpened(writingId: string, here: Here): () => void {
  chapters.set(writingId, here);
  return () => { if (chapters.get(writingId) === here) chapters.delete(writingId); };
}
export const openChapter = (writingId: string): Here | undefined => chapters.get(writingId);

/** The chapter being read aloud with a cast: its button and its bar are apart on the page. */
export const useReadingWithCast = create<{ writingId: string | null; toggle: (writingId: string) => void; close: () => void }>((set) => ({
  writingId: null,
  toggle: (writingId) => set((now) => ({ writingId: now.writingId === writingId ? null : writingId })),
  close: () => set({ writingId: null }),
}));
