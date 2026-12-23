import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import BaseOnlyNote from '@/services/worldEras/BaseOnlyNote';
import '@/components/editor/changeMarks.css';
import type { WritingsPageProps } from '../extras/types';
import { asLang, CUTS_COPY } from './copy';
import Drawer from './Drawer';
import SceneDrafts from './SceneDrafts';

/** `?drawer=1`: what was cut. `?drawer=drafts`: the drafts of a scene. */
export default function DrawerPage({ projectId, eraId, writings, value, writingId, onClose, onGo }: WritingsPageProps) {
  const { locale } = useTranslation(), copy = CUTS_COPY[asLang(locale)], drafts = value === 'drafts', [chapter, setChapter] = useState(writingId);
  const tab = (on: boolean) => `flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm transition ${on ? 'border-accent-gold/30 bg-accent-gold/10 font-semibold text-accent-gold' : 'border-transparent text-text-muted hover:bg-elevated hover:text-text-primary'}`;
  const go = (drawer: string) => onGo({ ...(chapter ? { writing: chapter } : {}), drawer });
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => onClose()} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-text-muted transition hover:bg-elevated hover:text-text-primary"><ArrowLeft size={16} aria-hidden="true" />{copy.back}</button>
      <h1 className="font-serif text-xl font-bold text-text-primary">{copy.drawerTitle}</h1>
    </div>
    <div role="tablist" className="flex flex-wrap gap-2">
      <button type="button" role="tab" aria-selected={!drafts} className={tab(!drafts)} onClick={() => go('1')}>{copy.passages}</button>
      <button type="button" role="tab" aria-selected={drafts} className={tab(drafts)} onClick={() => go('drafts')}>{copy.life}</button>
    </div>
    {drafts ? <SceneDrafts projectId={projectId} eraId={eraId} writings={writings} writingId={chapter} onChapter={setChapter} onOpen={onClose} /> : <><BaseOnlyNote projectId={projectId} /><Drawer projectId={projectId} onOpen={onClose} /></>}
  </div>;
}
