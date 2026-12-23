// The parts of the chapter's own group, in the places of extras/types.ts.
import { Archive, ScanText } from 'lucide-react';
import { useLocaleStore } from '@/stores/localeStore';
import { useDesk } from '@/components/editor/review/desk';
import { OrdersPanel, ProposalsPanel, ProsePanel } from '@/components/editor/review/ReviewPanels';
import { PROSE_COPY } from '@/components/editor/prose/copy';
import { useWritingPlace } from '../../useWritingPlace';
import { ChapterDesk, DeskCards, DeskLine } from '../ChapterDesk';
import { asLang, CUTS_COPY } from '../cuts/copy';
import AuthorVoicePanel from '../voice/AuthorVoicePanel';
import type { ChapterContext } from './types';

type Beside = { chapter: ChapterContext };

export function DeskAbove({ chapter }: Beside) {
  useWritingPlace(chapter.eraId ? undefined : chapter.writing.id, chapter.editor);
  return <><ChapterDesk chapter={chapter} /><DeskLine surface={chapter.surface} editor={chapter.editor} locale={chapter.locale} /></>;
}
export const DeskBelow = ({ chapter }: Beside) => <DeskCards surface={chapter.surface} editor={chapter.editor} projectId={chapter.projectId} locale={chapter.locale} />;

export function DeskPanels({ chapter }: Beside) {
  const desk = useDesk(chapter.surface), { locale } = chapter;
  return <>
    {desk && <><ProposalsPanel desk={desk} locale={locale} /><OrdersPanel desk={desk} editor={chapter.editor} locale={locale} /><ProsePanel desk={desk} locale={locale} /></>}
    <AuthorVoicePanel project={chapter.project} writings={chapter.writings} writingId={chapter.writing.id} content={chapter.content} locale={locale} />
  </>;
}

export function ProseButton({ chapter }: Beside) {
  const prose = useDesk(chapter.surface)?.prose, copy = PROSE_COPY[chapter.locale];
  if (!prose || chapter.eraId) return null;
  return <button type="button" aria-pressed={prose.on} onClick={prose.toggle} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-accent-gold/10 text-accent-gold hover:bg-accent-gold/20 transition"><ScanText size={13} aria-hidden="true" />{prose.on ? copy.close : copy.name}</button>;
}

export function DrawerButton({ openPage }: { openPage: (param: string, value?: string) => void }) {
  const copy = CUTS_COPY[asLang(useLocaleStore(state => state.locale))];
  return <button type="button" onClick={() => openPage('drawer')} className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition"><Archive size={16} aria-hidden="true" />{copy.drawerTitle}</button>;
}
