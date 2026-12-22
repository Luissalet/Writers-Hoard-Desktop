import { Users } from 'lucide-react';
import { useRoomWords } from '@/services/readers/words';
import type { ChapterReaders } from './useChapterReaders';

/** In the chapter's bar once somebody has read it: their notes beside the text, all of them or one reader's. */
export default function ReadersToggle({ readers }: { readers: ChapterReaders }) {
  const words = useRoomWords();
  if (!readers.available) return null;
  return <>
    {readers.on && readers.readers.length > 1 && <select className="h-campo wh-readers-pick" aria-label={words.filter} value={readers.only} onChange={(event) => readers.setOnly(event.target.value)}><option value="">{words.everybody}</option>{readers.readers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select>}
    <button type="button" className="h-btn h-btn-0 h-btn-i" data-testid="chapter-readers" aria-pressed={readers.on} onClick={() => readers.setOn(!readers.on)} title={words.inChapter} aria-label={words.inChapter}><Users size={15} aria-hidden="true" /></button>
  </>;
}
