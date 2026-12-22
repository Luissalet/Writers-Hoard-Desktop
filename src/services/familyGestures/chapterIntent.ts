// Something to do in a chapter as soon as it is on screen, asked for from a
// list or from Ctrl K: write without distractions, or ask for a change.

export type ChapterIntent = 'focus' | 'order';
const EVENT = 'wh:chapter-intent';
let waiting: { id: string; what: ChapterIntent } | null = null;

export function askChapter(id: string, what: ChapterIntent): void {
  waiting = { id, what };
  window.dispatchEvent(new Event(EVENT));
}
/** The chapter on screen takes what was asked for it, once. */
export function takeChapterIntent(id: string): ChapterIntent | null {
  if (waiting?.id !== id) return null;
  const { what } = waiting;
  waiting = null;
  return what;
}
export function onChapterIntent(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
