// From a chapter to the game and to its translation.
import { DoorOpen, Languages } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { ChapterContext } from './types';

/** To the two engines, from the chapter: each button is there only in a project that has its engine. */
export default function WorldsActions({ chapter }: { chapter: ChapterContext }) {
  const { t } = useTranslation();
  const { projectId, eraId, project, writing } = chapter, base = `/project/${encodeURIComponent(projectId)}`, id = encodeURIComponent(writing.id);
  // Both read the shared base of the project, not one of its eras.
  if (eraId) return null;
  const on = project?.enabledEngines ?? [];
  return <>
    {on.includes('play') && <button type="button" data-testid="chapter-play" onClick={() => chapter.navigate(`${base}/play?after=${id}`)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent-gold/10 px-3 py-1.5 text-xs text-accent-gold transition hover:bg-accent-gold/20"><DoorOpen size={13} aria-hidden="true" />{t('play.fromChapter')}</button>}
    {on.includes('translation') && <button type="button" data-testid="chapter-translation" onClick={() => chapter.navigate(`${base}/translation?writing=${id}`)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/10 px-3 py-1.5 text-xs text-blue-400 transition hover:bg-blue-500/20"><Languages size={13} aria-hidden="true" />{t('translation.fromChapter')}</button>}
  </>;
}
