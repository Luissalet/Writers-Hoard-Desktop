// Where the book stands beside a chapter: its page, its button and its panel.
import { lazy, useEffect, useRef, type ComponentProps } from 'react';
import { BookCopy } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { writingManuscriptId } from '../../manuscripts';
import { registerOpenChapter } from '../../openChapter';
import PressPanel from './PressPanel';
import type { ChapterContext, WritingsExtra, WritingsPageProps } from '../extras/types';

const PressView = lazy(() => import('./PressView'));

export function PressPage({ projectId, eraId, manuscriptId, value, writingId, onClose, onOpenPassage }: WritingsPageProps) {
  // Opened from a chapter it goes to its paragraph; from the list, or from a link, it starts at the cover.
  const scope = { projectId, eraId, manuscriptId };
  return <PressView scope={scope} startAt={value === '1' ? writingId : value} onClose={() => onClose()} onOpenPassage={onOpenPassage} />;
}

export function PressButton({ writings, openPage }: ComponentProps<NonNullable<WritingsExtra['ListActions']>>) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => openPage('press')}
      disabled={writings.length === 0}
      title={t('press.openHint')}
      className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition disabled:opacity-40 disabled:hover:text-text-muted disabled:hover:border-border"
    >
      <BookCopy size={16} />
      {t('press.open')}
    </button>
  );
}

export function PrintedPanel({ chapter }: { chapter: ChapterContext }) {
  return <PressPanel scope={{ projectId: chapter.projectId, eraId: chapter.eraId, manuscriptId: writingManuscriptId(chapter.writing) }} writing={chapter.writing} content={chapter.content} title={chapter.title} editor={chapter.editor}
    onOpenBook={block => chapter.openPage('press', block ?? '1')} onOpenPassage={chapter.openPassage} />;
}

/** Draws nothing: it says which chapter is open, for the actions of the search. */
export function OpenChapter({ chapter }: { chapter: ChapterContext }) {
  const latest = useRef(chapter), { editor } = chapter;
  useEffect(() => { latest.current = chapter; });
  useEffect(() => {
    const { touch, release } = registerOpenChapter(() => latest.current);
    editor?.on('focus', touch);
    return () => { release(); editor?.off('focus', touch); };
  }, [editor]);
  return null;
}
