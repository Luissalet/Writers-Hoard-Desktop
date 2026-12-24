// The chapter that is open, for whoever has something to do with it from
// outside its view: the search, for one. With two side by side, the last one
// the writer has been in.
import type { ChapterContext } from './components/extras/types';

type Read = () => ChapterContext;
const open: Read[] = [];

export function registerOpenChapter(read: Read): { touch: () => void; release: () => void } {
  const release = () => { const at = open.indexOf(read); if (at >= 0) open.splice(at, 1); };
  const touch = () => { release(); open.push(read); };
  touch();
  return { touch, release };
}

export function openChapter(projectId: string | undefined): ChapterContext | null {
  return open.map(read => read()).filter(chapter => chapter.projectId === projectId).at(-1) ?? null;
}

const watching = new Set<(id: string) => void>();

/** Hears each time an editor saves what was typed in a chapter: the same one may be open in the panel beside it. */
export function onChapterSaved(listener: (id: string) => void): () => void {
  watching.add(listener);
  return () => { watching.delete(listener); };
}

export function chapterSaved(id: string): void {
  for (const listener of watching) listener(id);
}
