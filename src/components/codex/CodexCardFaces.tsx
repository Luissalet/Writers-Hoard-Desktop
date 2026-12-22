// The faces of a card: what it is (fields, text, images, connections), the
// stat blocks and sheets made for it, and the notes about it — one tab each,
// showing only the faces the card has.
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CodexEntry, Project } from '@/types';
import { sheetPaper } from '@/engines/character-sheets/paper';
import { useTranslation } from '@/i18n/useTranslation';

/** A face another part of the app brings, after the first one. `badge` is a count that asks for something. */
export interface ExtraFace { id: string; label: string; badge?: number; content: ReactNode }

export default function CodexCardFaces({ entry, project, about, notes, extra = [] }: { entry: CodexEntry; project: Pick<Project, 'id' | 'characterSheets'> | null | undefined; about: ReactNode; notes: ReactNode; extra?: ExtraFace[] }) {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const [face, setFace] = useState('about');
  const sheets = (project?.characterSheets ?? []).filter(sheet => sheet.linkedEntryId === entry.id);
  const statBlocks = sheets.filter(sheet => sheet.preset === '5e-stat-block'), playSheets = sheets.filter(sheet => sheet.preset !== '5e-stat-block');
  const faces = ['about', ...extra.map(item => item.id), ...(statBlocks.length ? ['statblock'] : []), ...(playSheets.length ? ['sheet'] : []), 'notes'];
  const own = extra.find(item => item.id === face);
  const shown = faces.includes(face) ? face : 'about';
  const papers = (list: typeof sheets) => list.map(sheet => {
    const paper = sheetPaper(sheet, locale === 'es' ? 'es' : 'en');
    return <figure key={sheet.id} className="space-y-2" data-testid={`codex-face-paper-${sheet.id}`}>
      <figcaption className="flex items-center justify-between gap-2 text-sm text-text-muted"><span>{sheet.title}</span>
        <button type="button" className="text-xs text-accent-gold underline underline-offset-2" onClick={() => navigate(`/project/${encodeURIComponent(entry.projectId)}/character-sheets?entity=${encodeURIComponent(sheet.id)}`)}>{t('codex.faces.openSheet')}</button></figcaption>
      {/* The paper is drawn by the sheet engine from the sheet's own values, every text escaped. */}
      <div className="overflow-hidden rounded-lg border border-border bg-white" dangerouslySetInnerHTML={{ __html: paper.svg }} />
    </figure>;
  });
  return <div className="space-y-4" data-testid="codex-card-faces">
    <div role="tablist" aria-label={t('codex.faces.label')} className="flex flex-wrap gap-1 border-b border-border">
      {faces.map(item => <button key={item} type="button" role="tab" aria-selected={shown === item} data-testid={`codex-face-${item}`} onClick={() => setFace(item)}
        className={`-mb-px rounded-t-lg border px-3 py-1.5 text-sm ${shown === item ? 'border-border border-b-transparent bg-surface text-accent-gold' : 'border-transparent text-text-muted hover:text-text-primary'}`}>
        {extra.find(row => row.id === item)?.label ?? t(`codex.faces.${item}`)}{extra.find(row => row.id === item)?.badge ? <span className="ml-1.5 rounded bg-accent-gold/20 px-1 text-xs tabular-nums text-accent-gold">{extra.find(row => row.id === item)!.badge}</span> : null}{item === 'statblock' && statBlocks.length > 1 ? ` (${statBlocks.length})` : item === 'sheet' && playSheets.length > 1 ? ` (${playSheets.length})` : ''}
      </button>)}
    </div>
    <div role="tabpanel" className="space-y-4">
      {shown === 'about' && about}
      {own && shown === own.id && own.content}
      {shown === 'statblock' && papers(statBlocks)}
      {shown === 'sheet' && papers(playSheets)}
      {shown === 'notes' && notes}
    </div>
  </div>;
}
