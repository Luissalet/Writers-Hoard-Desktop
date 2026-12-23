import { writingsExtras } from './index';
import type { ChapterContext } from './types';

/** Draws one place of the chapter: whatever each feature has for it, in order. */
export default function Slot({ at, chapter }: { at: 'Actions' | 'Above' | 'Below' | 'Panel'; chapter: ChapterContext }) {
  return writingsExtras.map((extra) => { const Part = extra[at]; return Part ? <Part key={`${extra.id}:${chapter.writing.id}`} chapter={chapter} /> : null; });
}
