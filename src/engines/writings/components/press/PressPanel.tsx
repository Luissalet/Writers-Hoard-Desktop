import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Editor } from '@tiptap/react';
import { BookCopy, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { wordsOf } from '@/engines/writings/press/manuscript';
import { projectWritingHtml } from '@/engines/writings/revisionProjection';
import type { Writing } from '@/types';
import { buildBook, loadManuscript, type PressScope } from '@/services/press/book';
import { drawPage } from './pdf';
import { button, fill, iconButton, markOf, nameOf, quiet } from './strings';
import { usePress } from './usePress';

interface Props {
  scope: PressScope;
  writing: Writing;
  content: string;
  title: string;
  editor: Editor | null;
  onOpenBook: (block?: string) => void;
  onOpenPassage: (writingId: string, quote: string) => void;
}

/** Folded beside the manuscript; the pages are set only while it is open. */
export default function PressPanel(props: Props) {
  const { t } = useTranslation(), [open, setOpen] = useState(false);
  return (
    <section aria-label={t('press.panel.title')} data-testid="press-panel" className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg shadow-black/10">
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} className="flex w-full items-center gap-2 border-b border-border px-3 py-2.5 text-left">
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        <BookCopy size={15} className="text-accent-gold" aria-hidden="true" />
        <h2 className="flex-1 text-xs font-bold text-text-primary">{t('press.panel.title')}</h2>
      </button>
      {open && <PrintedPage {...props} />}
    </section>
  );
}

/**
 * The printed page beside the text: the chapter as it will be in the book, on the
 * page where the cursor is, set again as the writer types.
 */
function PrintedPage({ scope, writing, content, title, editor, onOpenBook, onOpenPassage }: Props) {
  const { t } = useTranslation();
  const [cursor, setCursor] = useState(0), [turned, setTurned] = useState<number | null>(null);
  const { projectId, eraId, manuscriptId } = scope;
  const manuscript = useLiveQuery(() => loadManuscript({ projectId, eraId, manuscriptId }), [projectId, eraId, manuscriptId]);
  const book = useMemo(() => {
    if (!manuscript || !content.replace(/<[^>]+>/g, '').trim()) return null;
    const whole = buildBook({ ...manuscript, map: undefined, rows: [{ ...writing, content, title }] });
    return { ...whole, front: { 'half-title': false, 'title-page': false, contents: 'none' as const }, dedication: undefined, epigraph: undefined, colophon: undefined, cover: undefined, options: { ...whole.options, open: 'any' } };
  }, [manuscript, writing, content, title]);
  const press = usePress(book, 'panel', 350);

  // The block of the cursor is the n-th of the chapter, as the pages count them.
  useEffect(() => {
    if (!editor) return;
    const follow = () => { setCursor(editor.state.selection.$from.index(0)); setTurned(null); };
    follow();
    editor.on('selectionUpdate', follow);
    return () => { editor.off('selectionUpdate', follow); };
  }, [editor]);

  const places = press.result?.info?.places, pages = press.result?.pages ?? 0, geometry = press.result?.info?.geometry;
  const here = useMemo(() => {
    const own = (places ?? []).filter(([id]) => id.includes(':')).map(([id, , page]) => [Number.parseInt(id.slice(id.lastIndexOf(':') + 1), 10), page] as const);
    return own.filter(([index]) => index <= cursor).at(-1)?.[1] ?? 1;
  }, [places, cursor]);
  const page = Math.min(Math.max(1, turned ?? here), Math.max(1, pages));
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (press.pdf && canvas.current) void drawPage(press.pdf, page, canvas.current, canvas.current.clientWidth || 290); }, [press.pdf, page]);

  const pick = (y: number) => {
    const block = places?.filter(([id, , p, , top]) => id.includes(':') && !id.endsWith('^') && (p < page || (p === page && top <= y + 8))).at(-1)?.[0];
    const found = block && wordsOf(projectWritingHtml(content), writing.id).find(item => item.block === block || item.block.startsWith(`${block}.`));
    if (found) onOpenPassage(writing.id, found.text.trim().slice(0, 180));
  };
  if (!book) return manuscript ? <p className="p-3 text-[10px] text-text-dim">{t('press.panel.none')}</p> : null;
  if (press.error && !press.result) return <div className="space-y-2 p-3 text-xs text-text-muted"><p role="alert">{press.error.code === 'unavailable' ? t('press.unavailable') : press.error.text}</p><button type="button" className={button} onClick={press.again}>{t('press.retry')}</button></div>;
  const marks = (press.result?.findings ?? []).filter(f => f.page === page && f.from && f.to);
  return (
    <div className="space-y-3 p-3">
      <div className="relative bg-white shadow-md shadow-black/50" style={{ aspectRatio: geometry ? `${geometry.width} / ${geometry.height}` : '135 / 210' }}>
        <canvas ref={canvas} className="block h-full w-full" data-press-panel-page={page} role="img" aria-label={fill(t('press.page'), { n: page })} />
        <button type="button" className="absolute inset-0 cursor-text" aria-label={t('press.pick')} title={t('press.pick')} onClick={event => { const box = event.currentTarget.getBoundingClientRect(); if (geometry) pick((event.clientY - box.top) / box.height * geometry.height); }} />
        {geometry && marks.map((mark, index) => <span key={index} className={`pointer-events-none absolute rounded-sm ${markOf(mark.weight)}`} title={nameOf(t, mark)} style={{ left: `${(mark.from!.x - 2) / geometry.width * 100}%`, top: `${(mark.from!.y - geometry.leading * 0.74) / geometry.height * 100}%`, width: `${(mark.to!.x - mark.from!.x + 4) / geometry.width * 100}%`, height: `${(mark.to!.y - mark.from!.y + geometry.leading) / geometry.height * 100}%` }} />)}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className={iconButton} disabled={page <= 1} onClick={() => setTurned(page - 1)} aria-label={t('press.previous')} title={t('press.previous')}><ChevronLeft size={14} aria-hidden="true" /></button>
        <button type="button" className={`${quiet} tabular-nums`} disabled={turned === null} onClick={() => setTurned(null)} title={t('press.panel.back')}>{pages ? `${page} / ${pages}` : '…'}</button>
        <button type="button" className={iconButton} disabled={page >= pages} onClick={() => setTurned(page + 1)} aria-label={t('press.next')} title={t('press.next')}><ChevronRight size={14} aria-hidden="true" /></button>
        <span className="flex-1">{press.busy && <LoaderCircle size={13} className="animate-spin text-text-muted" role="status" aria-label={t('press.setting')} />}</span>
        <button type="button" className={button} onClick={() => onOpenBook(places?.filter(([id, , p]) => id.includes(':') && p <= page).at(-1)?.[0])}>{t('press.panel.whole')}</button>
      </div>
    </div>
  );
}
