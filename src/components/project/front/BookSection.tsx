// The book at the end of the project's overview: the last page written, open at
// its last lines, and the chapters laid side by side, each as wide as it is long.
import { useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PenLine } from 'lucide-react';
import { db } from '@/db';
import { getAnchorAdapter } from '@/engines/_shared/anchoring';
import { useEnginePane } from '@/engines/_shared/EnginePaneContext';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { manuscriptMetadata, writingManuscriptId } from '@/engines/writings/manuscripts';
import { lastLines } from '@/components/dashboard/lastLines';
import { useProject } from '@/hooks/useProjects';
import { useTranslation } from '@/i18n/useTranslation';
import { useEraNavigate } from '@/services/worldEras/navigation';
import type { Writing, WritingStatus } from '@/types';
import { ago, counted } from './words';

/** The colours the chapter list gives to each state. */
const STATES: readonly [WritingStatus, string][] = [['finished', '#4a9e6d'], ['draft', '#4a7ec4'], ['idea', '#d4a843']];
const COLORS = Object.fromEntries(STATES) as Record<WritingStatus, string>;

export default function BookSection({ projectId }: { projectId: string }) {
  const { t, locale } = useTranslation(), { project } = useProject(projectId), navigate = useEraNavigate(), pane = useEnginePane();
  const writings = useLiveQuery(() => db.writings.where('projectId').equals(projectId).toArray(), [projectId]);
  const last = useMemo(() => writings?.filter(row => row.content && row.wordCount > 0).sort((a, b) => b.updatedAt - a.updatedAt)[0], [writings]);
  const books = useMemo(() => {
    const out = new Map<string, Writing[]>();
    for (const row of writings ?? []) { const id = writingManuscriptId(row); out.set(id, [...out.get(id) ?? [], row]); }
    return [...out].map(([id, rows]) => [id, rows.sort(compareManuscriptOrder)] as const);
  }, [writings]);
  if (!project || !writings?.length || !project.enabledEngines.includes('writings')) return null;
  const lines = last ? lastLines(last.content) : [];
  const open = (id: string) => getAnchorAdapter('writings')?.navigateToEntity(id, projectId, path => pane?.projectId === projectId && pane.navigate ? pane.navigate(path) : navigate(path));
  return (
    <section aria-label={t('front.book')} className="rounded-xl border border-border bg-surface" data-testid="project-book">
      <h3 className="border-b border-border px-5 py-4 font-serif font-semibold text-text-primary">{t('front.book')}</h3>
      {last && lines.length > 0 && <div className="flex flex-wrap items-end gap-x-6 gap-y-4 border-b border-border px-5 py-4" data-testid="last-page">
        <div className="min-w-0 flex-1 basis-72">
          <p className="mb-2 text-xs text-text-dim">{t('front.lastPage')} · {last.title} · {ago(last.updatedAt, locale)}</p>
          <div className="space-y-2 font-serif text-sm leading-relaxed text-text-primary">{lines.map((line, index) => <p key={index} className="break-words">{line}</p>)}</div>
        </div>
        <button type="button" onClick={() => open(last.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm text-text-primary transition hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"><PenLine size={14} className="text-accent-gold" aria-hidden="true" />{t('dashboard.goOn')}</button>
      </div>}
      <div className="space-y-5 px-5 py-4">
        {books.map(([id, rows]) => <Strip key={id} title={books.length > 1 ? manuscriptMetadata(project, id).title : undefined} rows={rows} here={last?.id} onOpen={open} />)}
      </div>
    </section>
  );
}

function Strip({ title, rows, here, onOpen }: { title?: string; rows: readonly Writing[]; here?: string; onOpen: (id: string) => void }) {
  const { t, locale } = useTranslation(), strip = useRef<HTMLOListElement>(null);
  // One stop for the keyboard, on the chapter in hand; the arrows walk the rest.
  const stop = rows.some(row => row.id === here) ? here : rows[0].id;
  const step = (event: React.KeyboardEvent) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'Home' ? -Infinity : event.key === 'End' ? Infinity : 0;
    if (!by || !strip.current) return;
    event.preventDefault();
    const keys = [...strip.current.querySelectorAll('button')], at = keys.indexOf(document.activeElement as HTMLButtonElement);
    keys[Math.min(keys.length - 1, Math.max(0, at + by))]?.focus();
  };
  // Nothing written yet still takes a sliver: a chapter is there before its words.
  const least = Math.max(1, rows.reduce((sum, row) => sum + row.wordCount, 0) * 0.012);
  return (
    <div data-testid="book-strip">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
        {title && <span className="font-medium text-text-primary">{title}</span>}
        {STATES.map(([state, color]) => { const n = rows.filter(row => row.status === state).length; return n > 0 && <span key={state} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />{counted(t, locale, `front.state.${state}`, n)}</span>; })}
      </div>
      <ol ref={strip} onKeyDown={step} className="flex gap-0.5">
        {rows.map(row => {
          const name = [row.chapter === undefined ? '' : `${row.chapter}.`, row.title].filter(Boolean).join(' '), words = counted(t, locale, 'front.words', row.wordCount);
          return (
            <li key={row.id} className="min-w-1.5" style={{ flex: `${Math.max(row.wordCount, least)} 1 0` }}>
              <button type="button" onClick={() => onOpen(row.id)} aria-current={row.id === here ? 'true' : undefined} tabIndex={row.id === stop ? 0 : -1} title={`${name} · ${words}`} aria-label={`${name}, ${words}`} className="group block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold">
                <span className="block h-7 rounded opacity-80 transition group-hover:opacity-100" style={{ backgroundColor: COLORS[row.status] }} />
                <span className={`mt-1 block truncate text-[11px] ${row.id === here ? 'text-accent-gold' : 'text-text-dim group-hover:text-text-primary'}`}>{name}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
