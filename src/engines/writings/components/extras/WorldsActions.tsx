// From a chapter to the game and to its translation.
import { ChevronDown, DoorOpen, Languages } from 'lucide-react';
import { Menu } from '@/engines/translation/components/bits';
import { useTranslation } from '@/i18n/useTranslation';
import type { ChapterContext } from './types';

const button = 'inline-flex items-center gap-1.5 rounded-lg bg-accent-gold/10 px-3 py-1.5 text-xs text-accent-gold transition hover:bg-accent-gold/20';

/** To the two engines, from the chapter: each one is there only in a project that has its engine. */
export default function WorldsActions({ chapter }: { chapter: ChapterContext }) {
  const { t } = useTranslation();
  const { projectId, eraId, project, writing } = chapter, base = `/project/${encodeURIComponent(projectId)}`, id = encodeURIComponent(writing.id);
  // Both read the shared base of the project, not one of its eras.
  if (eraId) return null;
  const on = project?.enabledEngines ?? [];
  const play = on.includes('play') ? { id: 'chapter-play', label: t('play.fromChapter'), icon: DoorOpen, to: `${base}/play?after=${id}` } : null;
  const translation = on.includes('translation') ? { id: 'chapter-translation', label: t('translation.fromChapter'), icon: Languages, to: `${base}/translation?writing=${id}` } : null;
  // Both at once would crowd the row: they wait under one button.
  if (play && translation) return <Menu label={t('common.more')} className={button} items={[play, translation].map(({ label, to }) => ({ label, onSelect: () => chapter.navigate(to) }))}>{t('common.more')}<ChevronDown size={13} aria-hidden="true" /></Menu>;
  const one = play ?? translation;
  if (!one) return null;
  const Icon = one.icon;
  return <button type="button" data-testid={one.id} onClick={() => chapter.navigate(one.to)} className={button}><Icon size={13} aria-hidden="true" />{one.label}</button>;
}
