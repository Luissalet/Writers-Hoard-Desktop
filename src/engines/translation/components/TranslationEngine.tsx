// The screen of a translation: the letter it is made under, the two texts,
// the words with a decision and what the rules see.
import '../i18n';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronLeft, ChevronRight, FileDown, Languages, Plus, Trash2 } from 'lucide-react';
import { toast } from '@/components/common/toast';
import type { EngineComponentProps } from '@/engines/_types';
import { ConfirmDialog, EngineSpinner } from '@/engines/_shared';
import { progressOf, sumProgress, type Book, type BookChapter, type Progress } from '@/services/translation/book';
import { languageName } from '@/services/translation/languages';
import { runner, type RunState } from '@/services/translation/runner';
import { unitsOf } from '@/services/translation/source';
import { listTranslations, removeTranslation, restoreTranslation } from '@/services/translation/store';
import type { Translation } from '@/services/translation/types';
import { Menu, type MenuItem } from './bits';
import BaseOnlyNote from '@/services/worldEras/BaseOnlyNote';
import Checks from './Checks';
import ExportDialog from './ExportDialog';
import Letter from './Letter';
import ParallelText, { type GoTo, type Told } from './ParallelText';
import { capital, errorText, pendingOf, useBook, useSay, type Pending } from './shared';
import Start from './Start';
import Words from './Words';
import { button, field, iconButton, primary, small } from './ui';

const TABS = ['text', 'letter', 'words', 'checks'] as const;
type Tab = (typeof TABS)[number];
interface Row { chapter: BookChapter; progress: Progress; pending: Pending[] }

export default function TranslationEngine({ projectId }: EngineComponentProps) {
  return <div className="space-y-4"><BaseOnlyNote projectId={projectId} /><Translations projectId={projectId} /></div>;
}

function Translations({ projectId }: { projectId: string }) {
  const [params, setParams] = useSearchParams(), [adding, setAdding] = useState(false);
  const list = useLiveQuery(() => listTranslations(projectId), [projectId]);
  if (!list) return <EngineSpinner />;
  const current = list.find((t) => t.id === params.get('translation')) ?? list.at(-1);
  const open = (id: string, tab: Tab = 'text') => { setAdding(false); setParams({ translation: id, ...(tab === 'text' ? {} : { tab }) }); };
  if (!current || adding) return <Start projectId={projectId} taken={list.map((t) => t.target)} onDone={(id) => open(id, 'letter')} onCancel={list.length ? () => setAdding(false) : undefined} />;
  return <Workbench key={current.id} translation={current} list={list} onOpen={open} onAdd={() => setAdding(true)} />;
}

function Workbench({ translation, list, onOpen, onAdd }: { translation: Translation; list: readonly Translation[]; onOpen: (id: string) => void; onAdd: () => void }) {
  const { say, locale, number } = useSay();
  const { book, findings, error, retry } = useBook(translation.id), run = useSyncExternalStore(runner.subscribe, runner.snapshot);
  const [params, setParams] = useSearchParams();
  const [jump, setJump] = useState<GoTo | null>(null), [exporting, setExporting] = useState(false), [removing, setRemoving] = useState(false);
  const [told, setTold] = useState<Told | null>(null);
  useEffect(() => { if (!told) return; const timer = setTimeout(() => setTold(null), 7000); return () => clearTimeout(timer); }, [told]);
  const area = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0);
  const tab = TABS.find((t) => t === params.get('tab')) ?? 'text';
  const rows = useMemo(() => (book?.chapters ?? []).map((chapter): Row => ({ chapter, progress: progressOf(chapter.cells), pending: pendingOf(chapter, findings.get(chapter.writing.id) ?? []) })), [book, findings]);
  const total = useMemo(() => sumProgress(rows.map((r) => r.progress)), [rows]);
  // The chapter it opened on stays, also once it is finished.
  const [opened, setOpened] = useState('');
  const here = rows.find((r) => r.chapter.writing.id === params.get('writing')) ?? rows.find((r) => r.chapter.writing.id === opened) ?? rows.find((r) => r.progress.empty) ?? rows[0];
  const hereId = here?.chapter.writing.id;
  if (hereId && hereId !== opened) setOpened(hereId);

  // A link can name a sentence by its id or by its place.
  const asked = params.get('sentence'), askedKey = useMemo(() => { const cell = asked ? here?.chapter.cells.find((c) => c.segment?.id === asked) : undefined; return cell ? `${cell.block}:${cell.at}` : asked; }, [asked, here]);
  const goTo = useMemo(() => jump ?? (askedKey ? { key: askedKey, turn: 0 } : null), [jump, askedKey]);
  const go = (writingId: string, key?: string) => {
    setJump(key ? { key, turn: (jump?.turn ?? 0) + 1 } : null);
    setParams((old) => { const next = new URLSearchParams(old); next.set('translation', translation.id); next.set('writing', writingId); next.delete('tab'); next.delete('sentence'); return next; }, { replace: true });
  };
  const setTab = (next: Tab) => setParams((old) => { const to = new URLSearchParams(old); to.set('translation', translation.id); if (next === 'text') to.delete('tab'); else to.set('tab', next); return to; }, { replace: true });

  useEffect(() => {
    const node = area.current;
    if (!node) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(node);
    return () => watch.disconnect();
  }, [book !== null, tab]); // eslint-disable-line react-hooks/exhaustive-deps -- the area is there once the book is, and only in this tab

  /** The first sentence from here on, going round the book, that has what is asked. */
  const next = (wanted: (item: Pending) => boolean, step: 1 | -1 = 1, from = 0): boolean => {
    const at = rows.findIndex((r) => r.chapter.writing.id === hereId);
    for (let i = from; i <= rows.length; i++) {
      const row = rows[(at + step * i + rows.length * 2) % rows.length], found = (step === 1 ? row.pending : [...row.pending].reverse()).find(wanted);
      if (found) { go(row.chapter.writing.id, found.key); return true; }
    }
    return false;
  };
  const start = (request: Omit<Parameters<typeof runner.start>[0], 'translationId'>) => { setTab('text'); void runner.start({ translationId: translation.id, ...request }).catch((e: unknown) => toast.error(errorText(e))); };
  const mine = run.translationId === translation.id, language = capital(languageName(translation.target, locale));

  const main: { label: string; go: () => void } | null = !here ? null
    : here.progress.empty ? { label: say('tr.run.chapter'), go: () => start({ writingIds: [hereId!] }) }
    : here.progress.waiting ? { label: say('tr.run.refresh'), go: () => start({ writingIds: [hereId!], kind: 'refresh' }) }
    : total.empty ? { label: say('tr.run.bookRest'), go: () => start({}) }
    : total.waiting ? { label: say('tr.run.refresh'), go: () => start({ kind: 'refresh' }) } : null;
  const what: MenuItem[] = [
    { label: say('tr.run.chapter'), disabled: !here?.progress.empty, onSelect: () => start({ writingIds: [hereId!] }) },
    { label: say('tr.run.draft'), disabled: !here?.progress.empty, onSelect: () => start({ writingIds: [hereId!], draftOnly: true }) },
    { label: say(total.total > total.empty ? 'tr.run.bookRest' : 'tr.run.book'), detail: total.empty ? say('tr.run.left', { count: number(total.empty) }) : undefined, disabled: !total.empty, onSelect: () => start({}) },
    { label: say('tr.run.refresh'), detail: total.waiting ? number(total.waiting) : undefined, disabled: !total.waiting, onSelect: () => start({ kind: 'refresh' }) },
  ];
  const checks = rows.reduce((n, r) => n + r.pending.reduce((sum, p) => sum + p.findings.length, 0), 0), undecided = translation.terms.filter((t) => !t.target).length;
  const badge: Record<Tab, number> = { text: 0, letter: 0, words: undecided, checks };

  if (error) return <div role="alert" className="space-y-3 text-sm text-text-primary"><p>{say('tr.loadError')} {error}</p><button type="button" className={button} onClick={retry}>{say('tr.retry')}</button></div>;
  if (!book) return <EngineSpinner />;
  const at = rows.findIndex((r) => r.chapter.writing.id === hereId);
  const runNow = main && <button type="button" className={`${primary} rounded-r-none`} disabled={run.running} onClick={main.go}>{main.label}</button>;
  return (
    <div className="@container space-y-4" data-testid="translation">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-text-primary"><Languages size={15} className="text-accent-gold" aria-hidden="true" />{say('engines.translation.name')}</h2>
        <select className={field} aria-label={say('tr.which')} value={translation.id} onChange={(e) => onOpen(e.target.value)}>{list.map((t) => <option key={t.id} value={t.id}>{capital(languageName(t.target, locale))}</option>)}</select>
        <button type="button" className={iconButton} title={say('tr.newOne')} aria-label={say('tr.newOne')} onClick={onAdd}><Plus size={16} aria-hidden="true" /></button>
        <button type="button" className="rounded-lg p-1.5 text-text-dim transition hover:bg-danger/10 hover:text-danger" title={say('tr.remove')} aria-label={say('tr.remove')} onClick={() => setRemoving(true)}><Trash2 size={14} aria-hidden="true" /></button>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <button type="button" className={button} disabled={total.total === total.empty} onClick={() => setExporting(true)}><FileDown size={14} aria-hidden="true" />{say('tr.export.open')}</button>
          {run.running && mine ? <button type="button" className={button} onClick={() => runner.stop()}>{say('tr.run.stop')}</button>
            : <span className="inline-flex">{runNow}<Menu label={say('tr.run.more')} items={what} className={runNow ? `${primary} rounded-l-none border-l border-deep/30 !px-2` : button}>{!runNow && say('tr.run.more')}<ChevronDown size={14} aria-hidden="true" /></Menu></span>}
        </div>
      </div>
      <div role="tablist" aria-label={language} className="flex flex-wrap gap-1 border-b border-border" data-testid="tr-tabs">{TABS.map((t) => (
        <button type="button" key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-3 py-2 text-sm transition ${tab === t ? 'border-accent-gold text-accent-gold' : 'border-transparent text-text-dim hover:text-text-primary'}`}>{say(`tr.tab.${t}`)}{badge[t] > 0 && ` (${number(badge[t])})`}</button>
      ))}</div>
      {!rows.length ? <p className="py-10 text-center text-sm text-text-dim">{say('tr.start.empty')}</p> : (
        <div role="tabpanel" className="space-y-4">
          {tab === 'text' && here && <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={iconButton} disabled={at <= 0} title={say('tr.previous')} aria-label={say('tr.previous')} onClick={() => go(rows[at - 1].chapter.writing.id)}><ChevronLeft size={16} aria-hidden="true" /></button>
            <select className={`${field} min-w-0 max-w-full flex-1 sm:max-w-md`} aria-label={say('tr.chapter')} value={hereId} onChange={(e) => go(e.target.value)}>{rows.map(({ chapter, progress, pending }) => { const done = Math.round((progress.total - progress.empty) / Math.max(1, progress.total) * 100); return <option key={chapter.writing.id} value={chapter.writing.id}>{[chapter.writing.title, `${done} %`, pending.length > 0 && say('tr.count.pending', { count: pending.length })].filter(Boolean).join(' · ')}</option>; })}</select>
            <button type="button" className={iconButton} disabled={at >= rows.length - 1} title={say('tr.following')} aria-label={say('tr.following')} onClick={() => go(rows[at + 1].chapter.writing.id)}><ChevronRight size={16} aria-hidden="true" /></button>
          </div>}
          <Status run={run} mine={mine} book={book} total={total} checks={checks} told={told} onNext={next} />
          {tab === 'text' ? here && <div key={hereId} ref={area}><ParallelText book={book} chapter={here.chapter} pending={here.pending} goTo={goTo} wide={width >= 900} working={mine && run.running && run.writingId === hereId ? run.unit : undefined}
            onGo={go} onTold={setTold} onBeyond={(step) => next(() => true, step, 1)} /></div>
            : tab === 'letter' ? <Letter book={book} onGo={go} /> : tab === 'words' ? <Words book={book} onGo={go} /> : <Checks book={book} rows={rows} onGo={go} />}
        </div>
      )}
      <ExportDialog open={exporting} onClose={() => setExporting(false)} book={book} chapter={here?.chapter} />
      <ConfirmDialog open={removing} destructive title={say('tr.remove.title', { language: languageName(translation.target, locale) })} message={say('tr.remove.body', { count: number(total.total - total.empty) })} confirmLabel={say('tr.remove.go')} cancelLabel={say('tr.cancel')} onCancel={() => setRemoving(false)}
        onConfirm={async () => {
          setRemoving(false);
          try {
            if (mine) runner.stop();
            const gone = await removeTranslation(translation.id);
            toast.withAction('success', say('tr.removed'), { label: say('tr.undo'), onAction: () => restoreTranslation(gone) });
          } catch (e) { toast.error(errorText(e)); }
        }} />
    </div>
  );
}

function Status({ run, mine, book, total, checks, told, onNext }: { run: RunState; mine: boolean; book: Book; total: Progress; checks: number; told: Told | null; onNext: (wanted: (item: Pending) => boolean) => boolean }) {
  const { say, number } = useSay();
  if (run.running) {
    const chapter = mine ? book.chapters.find((c) => c.writing.id === run.writingId) : undefined, pieces = chapter ? unitsOf(chapter.blocks) : [];
    return (
      <div className="space-y-2 rounded-xl border border-border bg-surface/50 p-4 text-sm" data-testid="tr-status" data-running="" role="status">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="text-text-primary">{run.step ? say(`tr.step.${run.step}`) : say('tr.step.draft')}</span>
          <span className="min-w-0 flex-1 text-xs text-text-dim">{chapter ? say('tr.run.now', { chapter: chapter.writing.title, piece: pieces.findIndex((u) => u.n === run.unit) + 1, pieces: pieces.length }) : say('tr.run.other')}</span>
          <span className="text-xs tabular-nums text-text-dim">{number(run.done)}/{number(run.total)}</span>
          {!mine && <button type="button" className={small} onClick={() => runner.stop()}>{say('tr.run.stop')}</button>}</div>
        <div className="h-2 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done} aria-label={say('tr.run.progress')}><div className="h-full bg-accent-gold transition-[width] duration-500" style={{ width: `${run.total ? run.done / run.total * 100 : 0}%` }} /></div>
      </div>
    );
  }
  const count = (key: string, n: number, wanted: (item: Pending) => boolean) => n > 0 && <button type="button" className="text-accent-gold hover:underline" onClick={() => onNext(wanted)}>{n === 1 ? say(`tr.count.${key}.one`) : say(`tr.count.${key}`, { count: number(n) })}</button>;
  return (
    <div className="sticky -top-6 z-10 flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 bg-deep py-1 text-xs text-text-dim" data-testid="tr-status">
      <span>{say('tr.count.sentences', { done: number(total.total - total.empty), total: number(total.total) })}</span>
      {count('offers', total.offers, (p) => Boolean(p.offer))}{count('old', total.waiting, (p) => p.stale && p.offer?.source === undefined)}{count('doubts', total.doubts, (p) => p.doubts.length > 0)}{count('checks', checks, (p) => p.findings.length > 0)}
      {told ? <span role="status" className="flex items-center gap-2 text-text-primary sm:ml-auto" data-testid="tr-told">{told.text}{told.undo && <button type="button" className={small} onClick={told.undo}>{say('tr.undo')}</button>}</span>
        : mine && run.error ? <span role="alert" className="flex items-center gap-2 text-danger sm:ml-auto">{say('tr.run.stopped', { error: run.error })}<button type="button" className={small} onClick={() => void runner.resume()}>{say('tr.run.resume')}</button></span>
        : mine && run.total > 0 && run.done === run.total && run.kind === 'translate' ? <span className="sm:ml-auto">{say('tr.run.done', { contrast: number(run.contrast), reading: number(run.reading) })}</span> : null}
    </div>
  );
}
