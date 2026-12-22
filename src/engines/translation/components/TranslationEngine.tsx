// The screen of a translation: the letter it is made under, the two texts,
// the words with a decision and what the rules see.
import '../i18n';
import './translation.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Ellipsis } from 'lucide-react';
import { toast } from '@/components/common/toast';
import type { EngineComponentProps } from '@/engines/_types';
import { ConfirmDialog, EngineSpinner } from '@/engines/_shared';
import { usePaperTone } from '@/engines/writings/components/chapterPage';
import { progressOf, sumProgress, type Book, type BookChapter, type Progress } from '@/services/translation/book';
import { languageName } from '@/services/translation/languages';
import { runner, type RunState } from '@/services/translation/runner';
import { unitsOf } from '@/services/translation/source';
import { listTranslations, removeTranslation, restoreTranslation } from '@/services/translation/store';
import type { Translation } from '@/services/translation/types';
import { Menu, type MenuItem } from './bits';
import Checks from './Checks';
import ExportDialog from './ExportDialog';
import Letter from './Letter';
import ParallelText, { type GoTo, type Told } from './ParallelText';
import { capital, errorText, pendingOf, useBook, useSay, type Pending } from './shared';
import Start from './Start';
import Words from './Words';

const TABS = ['text', 'letter', 'words', 'checks'] as const;
type Tab = (typeof TABS)[number];
interface Row { chapter: BookChapter; progress: Progress; pending: Pending[] }

export default function TranslationEngine({ projectId }: EngineComponentProps) {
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
  const [params, setParams] = useSearchParams(), [paper] = usePaperTone();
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

  if (error) return <div className="h-vacio" role="alert"><b>{say('tr.loadError')}</b><span>{error}</span><button type="button" className="h-btn" onClick={retry}>{say('tr.retry')}</button></div>;
  if (!book) return <EngineSpinner />;
  const paint = tab === 'text' ? here && (
    <div className="wh-tr-body" data-list>
      <nav className="wh-tr-chapters" aria-label={say('tr.chapters')}>{rows.map(({ chapter, progress, pending }) => {
        const { id, title } = chapter.writing, done = Math.round((progress.total - progress.empty) / Math.max(1, progress.total) * 100);
        return <button type="button" key={id} className="h-fila" aria-current={id === hereId || undefined} onClick={() => go(id)}><span className="h-crece">{title}</span>{pending.length > 0 && <span className="h-ins h-ins-on" title={say('tr.count.pending', { count: pending.length })}>{pending.length}</span>}<small>{done ? `${done} %` : ''}</small></button>;
      })}</nav>
      <div className="wh-tr-main" key={hereId} ref={area}>
        <ParallelText book={book} chapter={here.chapter} pending={here.pending} goTo={goTo} wide={width >= 900} working={mine && run.running && run.writingId === hereId ? run.unit : undefined}
          onGo={go} onTold={setTold} onBeyond={(step) => next(() => true, step, 1)} />
      </div>
    </div>
  ) : <div className="wh-tr-body"><div className="wh-tr-main">{tab === 'letter' ? <Letter book={book} onGo={go} /> : tab === 'words' ? <Words book={book} onGo={go} /> : <Checks book={book} rows={rows} onGo={go} />}</div></div>;

  return (
    <div className="wh-tr" data-wh-paper={paper}>
      <header className="wh-tr-bar">
        {list.length > 1 ? <select className="h-sel wh-tr-language" aria-label={say('tr.which')} value={translation.id} onChange={(e) => onOpen(e.target.value)}>{list.map((t) => <option key={t.id} value={t.id}>{capital(languageName(t.target, locale))}</option>)}</select> : <b className="wh-tr-language">{language}</b>}
        <div className="h-tabs wh-tr-tabs" role="tablist" aria-label={language}>{TABS.map((t) => <button type="button" key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{say(`tr.tab.${t}`)}{badge[t] > 0 && <small>{number(badge[t])}</small>}</button>)}</div>
        <span className="h-crece" />
        {tab === 'text' && rows.length > 0 && <select className="h-sel wh-tr-pick" aria-label={say('tr.chapter')} value={hereId} onChange={(e) => go(e.target.value)}>{rows.map(({ chapter, pending }) => <option key={chapter.writing.id} value={chapter.writing.id}>{chapter.writing.title}{pending.length ? ` (${pending.length})` : ''}</option>)}</select>}
        {run.running && mine ? <button type="button" className="h-btn wh-tr-next" onClick={() => runner.stop()}>{say('tr.run.stop')}</button>
          : <span className="wh-tr-split wh-tr-next">{main && <button type="button" className="h-btn h-btn-1" disabled={run.running} onClick={main.go}>{main.label}</button>}<Menu label={say('tr.run.more')} items={what} className={main ? 'h-btn h-btn-1 h-btn-i' : 'h-btn'}>{main ? <ChevronDown size={14} aria-hidden="true" /> : <>{say('tr.run.more')}<ChevronDown size={14} aria-hidden="true" /></>}</Menu></span>}
        <button type="button" className="h-btn" disabled={total.total === total.empty} onClick={() => setExporting(true)}>{say('tr.export.open')}</button>
        <Menu label={say('tr.more')} items={[{ label: say('tr.newOne'), onSelect: onAdd }, null, { label: say('tr.remove'), danger: true, onSelect: () => setRemoving(true) }]}><Ellipsis size={16} aria-hidden="true" /></Menu>
      </header>
      {rows.length ? paint : <div className="h-vacio"><b>{say('tr.start.empty')}</b></div>}
      <Status run={run} mine={mine} book={book} total={total} checks={checks} told={told} onNext={next} />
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
      <footer className="wh-tr-status" data-running role="status">
        <b>{run.step ? say(`tr.step.${run.step}`) : say('tr.step.draft')}</b>
        <span className="wh-tr-now">{chapter ? say('tr.run.now', { chapter: chapter.writing.title, piece: pieces.findIndex((u) => u.n === run.unit) + 1, pieces: pieces.length }) : say('tr.run.other')}</span>
        <span className="h-prog" style={{ '--v': run.total ? run.done / run.total : 0 } as React.CSSProperties} role="progressbar" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done} aria-label={say('tr.run.progress')} />
        <span>{number(run.done)}/{number(run.total)}</span>
        {!mine && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => runner.stop()}>{say('tr.run.stop')}</button>}
      </footer>
    );
  }
  const count = (key: string, n: number, wanted: (item: Pending) => boolean) => n > 0 && <button type="button" onClick={() => onNext(wanted)}>{n === 1 ? say(`tr.count.${key}.one`) : say(`tr.count.${key}`, { count: number(n) })}</button>;
  return (
    <footer className="wh-tr-status">
      {told ? <span role="status" className="wh-tr-told">{told.text}{told.undo && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={told.undo}>{say('tr.undo')}<kbd className="h-tecl">Z</kbd></button>}</span>
        : mine && run.error ? <span role="alert" className="wh-tr-error">{say('tr.run.stopped', { error: run.error })} <button type="button" className="h-btn h-btn-s" onClick={() => void runner.resume()}>{say('tr.run.resume')}</button></span>
        : mine && run.total > 0 && run.done === run.total && run.kind === 'translate' ? <span>{say('tr.run.done', { contrast: number(run.contrast), reading: number(run.reading) })}</span> : null}
      <span className="h-crece" />
      {count('offers', total.offers, (p) => Boolean(p.offer))}{count('old', total.waiting, (p) => p.stale && p.offer?.source === undefined)}{count('doubts', total.doubts, (p) => p.doubts.length > 0)}{count('checks', checks, (p) => p.findings.length > 0)}
      <span>{say('tr.count.sentences', { done: number(total.total - total.empty), total: number(total.total) })}</span>
    </footer>
  );
}
