// What stands beside a chapter for whoever reads it: the reading with a cast, the rehearsals and the readers' notes.
import { useEffect } from 'react';
import { AudioLines, Drama } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import ReadingBar from '../reading/ReadingBar';
import { chapterOpened, openChapter, useReadingWithCast } from '../reading/openChapters';
import '../reading/copy';
import RehearsalPanel from '../rehearsal/RehearsalPanel';
import { useCopy } from '../rehearsal/useRehearsal';
import type { ChapterContext } from '../extras/types';
import ReaderNotesPanel from './ReaderNotesPanel';

const action = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed';

function rehearse(chapter: ChapterContext, id: string) {
  const at = id === 'new' ? chapter.cursorParagraph() : undefined;
  chapter.openPage('rehearsal', id, at === undefined ? undefined : { at: String(at) });
}

export function ReadersActions({ chapter }: { chapter: ChapterContext }) {
  const { t } = useTranslation(), { copy } = useCopy(), reading = useReadingWithCast(), id = chapter.writing.id, on = reading.writingId === id;
  const empty = !(chapter.editor && !chapter.editor.isDestroyed ? chapter.editor.getText() : chapter.content).trim();
  return <>
    <button type="button" data-testid="reading-open" disabled={empty} aria-pressed={on} onClick={() => reading.toggle(id)} className={`${action} bg-accent-gold/10 text-accent-gold hover:bg-accent-gold/20`}><AudioLines size={13} aria-hidden="true" />{t('reading.withCast')}</button>
    <button type="button" data-testid="rehearsal-open" disabled={empty} onClick={() => rehearse(chapter, 'new')} className={`${action} bg-blue-500/10 text-blue-400 hover:bg-blue-500/20`}><Drama size={13} aria-hidden="true" />{copy.open}</button>
  </>;
}

/** The bar of the reading, under the text it follows. */
export function ReadersBelow({ chapter }: { chapter: ChapterContext }) {
  const reading = useReadingWithCast(), id = chapter.writing.id, { cursorParagraph, openPassage } = chapter;
  useEffect(() => chapterOpened(id, { cursorParagraph, openPassage }), [id, cursorParagraph, openPassage]);
  // Leaving the chapter ends its reading; going in and out of focus mode, which draws the page again, does not.
  useEffect(() => () => { window.setTimeout(() => { if (!openChapter(id) && useReadingWithCast.getState().writingId === id) useReadingWithCast.getState().close(); }); }, [id]);
  if (reading.writingId !== id) return null;
  return <ReadingBar projectId={chapter.projectId} writingId={id} title={chapter.title} content={chapter.content} editor={chapter.editor} raised={chapter.focusMode} onClose={reading.close} onOpen={openPassage} />;
}

export const ReadersPanels = ({ chapter }: { chapter: ChapterContext }) => <>
  {/* What was read is the text of the shared base. */}
  {!chapter.eraId && <ReaderNotesPanel chapter={chapter} />}
  <RehearsalPanel projectId={chapter.projectId} writingId={chapter.writing.id} onOpen={(id) => rehearse(chapter, id)} />
</>;
