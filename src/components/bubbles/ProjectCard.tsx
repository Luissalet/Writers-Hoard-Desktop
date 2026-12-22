// A project on Home: one line with what says whether it is alive, the chapter
// to go on with, and under a saga, its books.

import { useRef, useState } from 'react';
import { BookOpen, Copy, FileText, Library, Lightbulb, Layers, MoreHorizontal, Palette, Pin, Trash2 } from 'lucide-react';
import { InlineIconPicker } from '@/components/common/IconPicker';
import { ProjectIcon } from '@/components/common/ProjectIcon';
import { useTranslation } from '@/i18n/useTranslation';
import type { Project } from '@/types';

const typeIcons = { saga: Library, standalone: BookOpen, collection: Layers, idea: Lightbulb };

interface ProjectCardProps {
  project: Project;
  onClick: () => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onExportMarkdown?: () => void;
  onColorChange?: (color: string) => void;
  onIconChange?: (icon: string) => void;
  onPin?: () => Promise<void>;
  index: number;
  /** Words across every writing in the project. */
  totalWords?: number;
  /** Whole local calendar days since the last writing was saved; null when none. */
  daysSinceEdit?: number | null;
  /** A saga's books, listed under it (each opens on its own). */
  books?: { id: string; title: string; words: number; daysSinceEdit: number | null }[];
  onOpenBook?: (id: string) => void;
  /** What "continue" would open: a chapter title, or an engine name. */
  resumeLabel?: string;
  /** Opens `resumeLabel`. Omitted when there is nothing to resume. */
  onResume?: () => void;
}

export default function ProjectCard({ project, onClick, onDelete, onDuplicate, onExportMarkdown, onColorChange, onIconChange, onPin, totalWords = 0, daysSinceEdit = null, resumeLabel, onResume, books, onOpenBook }: ProjectCardProps) {
  const { t, locale } = useTranslation(), es = locale === 'es';
  const colorInputRef = useRef<HTMLInputElement>(null), menu = useRef<HTMLDetailsElement>(null);
  const [pinBusy, setPinBusy] = useState(false), [pinError, setPinError] = useState(false);
  const pinLabel = es ? (project.pinned ? 'Desfijar proyecto' : 'Fijar al principio') : (project.pinned ? 'Unpin project' : 'Pin to front');
  // Calendar days, already counted locally by the caller, so a chapter saved
  // last night reads as "yesterday", not "0 days ago".
  const editedLabel = daysSinceEdit === null ? null : daysSinceEdit <= 0 ? t('projectCard.editedToday') : daysSinceEdit === 1 ? t('projectCard.editedYesterday') : t('projectCard.editedDaysAgo').replace('{n}', String(daysSinceEdit));
  const act = (run: () => void) => (event: React.MouseEvent) => { event.stopPropagation(); if (menu.current) menu.current.open = false; run(); };
  const kind = [t(`project.type.${project.type}`), t(`project.status.${project.status}`)].join(', ');

  return (
    <article className="wh-project" data-hoard-thing={`hoard://writer/project/${encodeURIComponent(project.id)}`} data-hoard-type="document" data-hoard-title={project.title} onClick={onClick}>
      <div className="wh-project-row">
        <span className="wh-project-face"><ProjectIcon name={project.icon} fallback={typeIcons[project.type] ?? BookOpen} size={20} style={{ color: project.color }} /></span>
        <div className="min-w-0">
          <h3><button type="button" onClick={event => { event.stopPropagation(); onClick(); }}>{project.title}</button></h3>
          <p className="wh-project-about" title={project.description || undefined}>{project.description || kind}</p>
        </div>
        {onResume && resumeLabel ? <button type="button" className="h-btn h-btn-0 h-btn-s wh-project-go" title={t('projectCard.continue').replace('{name}', resumeLabel)} aria-label={t('projectCard.continue').replace('{name}', resumeLabel)} onClick={event => { event.stopPropagation(); onResume(); }}>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1v8l7-4z" fill="currentColor" /></svg><span>{resumeLabel}</span>
        </button> : <span className="wh-project-go" />}
        <span className="wh-project-num is-end" title={kind}>{totalWords > 0 ? `${totalWords.toLocaleString(locale)} ${t('projectCard.wordsShort')}` : ''}</span>
        <span className="wh-project-num">{editedLabel ?? t(`project.status.${project.status}`)}</span>
        <div className="wh-project-acts" onClick={event => event.stopPropagation()}>
          {onPin && <button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={pinLabel} title={pinLabel} aria-pressed={project.pinned ?? false} disabled={pinBusy} onClick={() => { setPinBusy(true); setPinError(false); void onPin().catch(() => setPinError(true)).finally(() => setPinBusy(false)); }}><Pin size={15} aria-hidden="true" className={project.pinned ? 'fill-current' : ''} /></button>}
          <details ref={menu} className="wh-menu" data-testid="project-menu" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null) && event.relatedTarget) event.currentTarget.open = false; }}>
            <summary className="h-btn h-btn-0 h-btn-i" aria-label={t('projectCard.more')} title={t('projectCard.more')}><MoreHorizontal size={16} aria-hidden="true" /></summary>
            <div className="wh-menu-body h-suelto">
              {onIconChange && <div className="wh-menu-line"><InlineIconPicker value={project.icon} onChange={onIconChange} color={project.color} /><span>{t('projectCard.changeIcon')}</span></div>}
              {onColorChange && <button type="button" className="h-btn h-btn-0" onClick={event => { event.stopPropagation(); colorInputRef.current?.click(); }}><Palette size={15} aria-hidden="true" />{t('projectCard.changeColor')}</button>}
              {onColorChange && <input ref={colorInputRef} type="color" value={project.color} onChange={event => onColorChange(event.target.value)} className="pointer-events-none absolute h-0 w-0 opacity-0" tabIndex={-1} aria-hidden="true" />}
              {onDuplicate && <button type="button" className="h-btn h-btn-0" aria-label={es ? 'Duplicar proyecto' : 'Duplicate project'} onClick={act(onDuplicate)}><Copy size={15} aria-hidden="true" />{es ? 'Duplicar' : 'Duplicate'}</button>}
              {onExportMarkdown && <button type="button" className="h-btn h-btn-0" data-testid="project-export-markdown" aria-label={es ? 'Exportar como Markdown' : 'Export as Markdown'} title={es ? 'Exportar como Markdown' : 'Export as Markdown'} onClick={act(onExportMarkdown)}><FileText size={15} aria-hidden="true" />{es ? 'Exportar como Markdown' : 'Export as Markdown'}</button>}
              <button type="button" className="h-btn h-btn-0 h-btn-x" aria-label={t('common.delete')} onClick={act(onDelete)}><Trash2 size={15} aria-hidden="true" />{t('common.delete')}</button>
            </div>
          </details>
        </div>
      </div>
      {books && books.length > 0 && <div data-testid="project-card-books" className="wh-project-books" aria-label={t('projectCard.books').replace('{count}', String(books.length))} onClick={event => event.stopPropagation()}>
        <p>{t('projectCard.books').replace('{count}', String(books.length))}</p>
        {books.map(book => <button key={book.id} type="button" data-testid={`project-card-book-${book.id}`} data-hoard-thing={`hoard://writer/project/${encodeURIComponent(book.id)}`} data-hoard-type="document" data-hoard-title={book.title} onClick={() => onOpenBook?.(book.id)}>
          <span>{book.title}</span>
          <span>{book.words.toLocaleString(locale)} {t('projectCard.wordsShort')}{book.daysSinceEdit !== null ? `, ${book.daysSinceEdit === 0 ? t('projectCard.today') : t('projectCard.daysAgo').replace('{n}', String(book.daysSinceEdit))}` : ''}</span>
        </button>)}
      </div>}
      {pinError && <p role="alert" className="px-2 pb-2 text-xs text-danger">{es ? 'No se ha cambiado la chincheta. Actualiza el proyecto e inténtalo de nuevo.' : 'The pin was not changed. Refresh the project and try again.'}</p>}
    </article>
  );
}
