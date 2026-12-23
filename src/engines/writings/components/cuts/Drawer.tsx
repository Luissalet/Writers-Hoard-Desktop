// What was taken out of the book: to look through, mark, annotate and bring
// back to its chapter, where it waits as a proposal.

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, Star } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { toast } from '@/components/common/toast';
import { act, bar, field, plain } from '@/components/editor/review/ui';
import { db } from '@/db';
import { onCuts } from '@/services/cuts/client';
import { collectPast, pastOfBook, type Past } from '@/services/cuts/collect';
import { TONES, type Manner, type Tone } from '@/services/cuts/colour';
import { beginWith, bringBack, dropCut, fits, noteCut, readDrawer, searchDrawer, starCut, type BookNames, type CutFilter, type Leaf } from '@/services/cuts/ops';
import { learnSenses } from '@/services/cuts/senses';
import { settleNow } from '@/services/cuts/watch';
import { asLang, CUTS_COPY, longDate, shortDate, type CutsCopy } from './copy';

const PAGE = 40;
const problem = (copy: CutsCopy) => (error: unknown) => { console.warn('[cuts]', error); toast.error(copy.failed); };

function useDrawer(projectId: string) {
  const [state, setState] = useState<{ leaves: Leaf[]; names: BookNames } | null>(null);
  const load = useCallback(() => readDrawer(projectId).then(setState, error => { console.warn('[cuts]', error); setState({ leaves: [], names: { names: new Map(), finder: { find: () => [] } } }); }), [projectId]);
  useEffect(() => {
    void load();
    // What was taken out a moment ago is here too, without waiting to see if it comes back.
    void settleNow(projectId).then(load).catch(error => console.debug('[cuts]', error));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onCuts(news => { if (news.projectId === projectId) { clearTimeout(timer); timer = setTimeout(() => void load(), 120); } });
    void learnSenses(projectId).catch(() => 0);
    return () => { off(); clearTimeout(timer); };
  }, [load, projectId]);
  return state;
}

/** Every way of narrowing the list that has something in it. */
function Filters({ leaves, names, filter, set, copy, chapters }: { leaves: Leaf[]; names: BookNames; filter: CutFilter; set: (filter: CutFilter) => void; copy: CutsCopy; chapters: Map<string, string> }) {
  const counts = useMemo(() => {
    const live = leaves.filter(leaf => !leaf.dropped), tally = (of: (leaf: Leaf) => readonly string[]) => { const map = new Map<string, number>(); for (const leaf of live) for (const key of of(leaf)) map.set(key, (map.get(key) ?? 0) + 1); return map; };
    return { all: live.length, starred: live.filter(leaf => leaf.star).length, dropped: leaves.length - live.length, returned: live.filter(leaf => leaf.returned).length, people: tally(leaf => leaf.people), places: tally(leaf => leaf.places), tones: tally(leaf => leaf.tone ? [leaf.tone] : []), manners: tally(leaf => [leaf.manner]), chapters: tally(leaf => [leaf.writingId]) };
  }, [leaves]);
  const blank = !filter.starred && !filter.returned && !filter.dropped;
  const state = (key: string, label: string, n: number, on: boolean, next: CutFilter) => <button key={key} type="button" aria-pressed={on} onClick={() => set(next)} className={`rounded-lg px-2.5 py-1.5 text-xs transition ${on ? 'bg-accent-gold/20 text-accent-gold' : 'text-text-muted hover:bg-elevated hover:text-text-primary'}`}>{label} ({n.toLocaleString()})</button>;
  const rest: CutFilter = { ...filter, starred: undefined, returned: undefined, dropped: undefined };
  const pick = (key: 'person' | 'place' | 'tone' | 'manner' | 'writingId', label: string, count: Map<string, number>, nameOf: (id: string) => string, least = 1) => {
    const options = [...count].sort((a, b) => b[1] - a[1]);
    if (options.length < least) return null;
    return <select key={key} aria-label={label} value={filter[key] ?? ''} onChange={event => set({ ...filter, [key]: event.target.value || undefined })} className="max-w-[13rem] rounded-lg border border-border bg-elevated px-2 py-1.5 text-xs text-text-primary outline-none transition focus:border-accent-gold">
      <option value="">{label}</option>{options.map(([id, n]) => <option key={id} value={id}>{nameOf(id)} ({n})</option>)}
    </select>;
  };
  const known = (id: string) => names.names.get(id)?.name ?? id;
  return <div className="flex flex-wrap items-center gap-2">
    <div className="flex flex-wrap gap-1">
      {state('all', copy.all, counts.all, blank, rest)}
      {(counts.starred > 0 || filter.starred) && state('star', copy.starred, counts.starred, !!filter.starred, { ...rest, starred: true })}
      {(counts.returned > 0 || filter.returned) && state('back', copy.returned, counts.returned, !!filter.returned, { ...rest, returned: true })}
      {(counts.dropped > 0 || filter.dropped) && state('dropped', copy.dropped, counts.dropped, !!filter.dropped, { ...rest, dropped: true })}
    </div>
    {pick('writingId', copy.chapters, counts.chapters, id => chapters.get(id) ?? leaves.find(leaf => leaf.writingId === id)?.chapter ?? id, 2)}
    {pick('person', copy.people, counts.people, known)}
    {pick('place', copy.places, counts.places, known)}
    {pick('tone', copy.tone, new Map(TONES.filter(tone => counts.tones.has(tone)).map(tone => [tone, counts.tones.get(tone)!])), id => copy.tones[id as Tone])}
    {pick('manner', copy.manner, counts.manners, id => copy.manners[id as Manner], 2)}
  </div>;
}

/** What Writer already kept from before: offered, counted, and read only when asked. */
function Collect({ projectId, copy, lang }: { projectId: string; copy: CutsCopy; lang: 'es' | 'en' }) {
  const [past, setPast] = useState<Past | null>(null), [progress, setProgress] = useState<{ done: number; total: number; chapter: string } | null>(null), [result, setResult] = useState('');
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const go = async (versions: number) => {
    const control = stop.current = new AbortController();
    setProgress({ done: 0, total: versions, chapter: '' });
    try { const found = await collectPast(projectId, { signal: control.signal, onProgress: (done, total, chapter) => setProgress({ done, total, chapter }) }); setResult(copy.collected(found.cuts, found.drafts)); }
    catch (error) { problem(copy)(error); }
    finally { setProgress(null); setPast(null); }
  };
  if (progress) return <div role="status" className={bar}><progress className="h-1.5 w-32 accent-accent-gold" max={progress.total || 1} value={progress.done} /><span className="min-w-0 flex-1 truncate">{progress.chapter || copy.collecting}</span><span>{progress.done.toLocaleString()} / {progress.total.toLocaleString()}</span><button type="button" className={plain} onClick={() => stop.current?.abort()}>{copy.stop}</button></div>;
  if (result) return <p role="status" className="text-xs text-text-muted">{result}</p>;
  if (!past) return <button type="button" className={plain} onClick={() => void pastOfBook(projectId).then(setPast, problem(copy))}>{copy.collect}</button>;
  if (!past.versions) return <p className="text-xs text-text-muted">{copy.collectNothing}</p>;
  return <div className={bar}><span className="min-w-0 flex-1 basis-48">{copy.collectAsk(past.versions, past.chapters.length, longDate(past.since!, lang))}{past.done === past.chapters.length ? ` ${copy.collectAgain}` : ''}</span><button type="button" className={act} onClick={() => void go(past.versions)}>{copy.collectGo}</button><button type="button" className={plain} onClick={() => setPast(null)}>{copy.close}</button></div>;
}

function LeafMore({ leaf, names, copy, lang, busy, alive, chosen, onChoose, onBring, onBegin, onDrop, onOpen, projectId }: { leaf: Leaf; names: BookNames; copy: CutsCopy; lang: 'es' | 'en'; busy: boolean; alive: boolean; chosen: boolean; onChoose: () => void; onBring: () => void; onBegin: () => void; onDrop: () => void; onOpen: (writingId: string) => void; projectId: string }) {
  const [note, setNote] = useState(leaf.note ?? '');
  const about = [`${copy.kind[leaf.kind]}, ${longDate(leaf.at, lang)}`, leaf.tone ? copy.tones[leaf.tone] : '', [...leaf.people, ...leaf.places].map(id => names.names.get(id)?.name).filter(Boolean).join(', '), copy.by[leaf.by], leaf.times > 1 ? copy.times(leaf.times) : ''].filter(Boolean);
  const around = [[copy.before, leaf.before], [copy.instead, leaf.instead], [copy.after, leaf.after]].filter(([, text]) => text);
  return <div className="mt-3 space-y-3 border-t border-border pt-3">
    <p className="text-xs text-text-muted">{about.join(' · ')}</p>
    {leaf.returned && <p className="text-xs text-text-muted">{copy.backIn}</p>}
    {!alive && !leaf.returned && <p className="text-xs text-accent-amber">{copy.gone}</p>}
    {around.length > 0 && <dl className="grid gap-2 sm:grid-cols-2">{around.map(([label, text]) => <div key={label} className="rounded-lg bg-elevated p-2.5"><dt className="mb-0.5 text-[10px] text-text-dim">{label}</dt><dd className="break-words text-xs text-text-muted">{text}</dd></div>)}</dl>}
    <label className="block space-y-1 text-xs text-text-muted">{copy.note}<textarea rows={2} value={note} placeholder={copy.notePlaceholder} onChange={event => setNote(event.target.value)} onBlur={() => { if (note.trim() !== (leaf.note ?? '')) void noteCut(projectId, leaf.id, note); }} className={`${field} resize-none`} /></label>
    <div className="flex flex-wrap gap-1.5">
      {alive && !leaf.returned && <button type="button" className={act} disabled={busy} onClick={onBring}>{busy ? copy.bringing : copy.bring}</button>}
      <button type="button" className={plain} disabled={busy} onClick={onBegin}>{copy.begin}</button>
      <button type="button" className={plain} aria-pressed={chosen} onClick={onChoose}>{chosen ? copy.unchoose : copy.choose}</button>
      {(alive || leaf.returned) && <button type="button" className={plain} onClick={() => onOpen(leaf.returned?.writingId ?? leaf.writingId)}>{copy.open}</button>}
      <button type="button" className={plain} disabled={busy} onClick={onDrop}>{leaf.dropped ? copy.undrop : copy.drop}</button>
    </div>
  </div>;
}

export default function Drawer({ projectId, onOpen }: { projectId: string; /** Open a chapter in the editor. */ onOpen: (writingId: string) => void }) {
  const { locale } = useTranslation(), lang = asLang(locale), copy = CUTS_COPY[lang], state = useDrawer(projectId);
  const [filter, setFilter] = useState<CutFilter>({}), [text, setText] = useState(''), query = useDeferredValue(text.trim()), [found, setFound] = useState<{ query: string; ids: string[] } | null>(null);
  const [current, setCurrent] = useState<string | null>(null), [shown, setShown] = useState(PAGE), [chosen, setChosen] = useState<ReadonlySet<string>>(new Set()), [busy, setBusy] = useState(false);
  const titles = useLiveQuery(async () => { const map = new Map<string, string>(); await db.writings.where('projectId').equals(projectId).each(row => { map.set(row.id, row.title); }); return map; }, [projectId]);
  useEffect(() => {
    if (!query) return;
    let live = true;
    const timer = setTimeout(() => { void searchDrawer(projectId, query).then(({ ids }) => { if (live) setFound({ query, ids }); }, () => { if (live) setFound({ query, ids: [] }); }); }, 180);
    return () => { live = false; clearTimeout(timer); };
  }, [query, projectId]);
  const leaves = state?.leaves, list = useMemo(() => {
    const base = (leaves ?? []).filter(leaf => fits(leaf, filter));
    if (!query || !found) return base;
    const rank = new Map(found.ids.map((id, index) => [id, index]));
    return base.filter(leaf => rank.has(leaf.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  }, [leaves, filter, query, found]);
  const words = list.reduce((sum, item) => sum + item.words, 0);
  const attempt = async (work: () => Promise<void>) => { if (busy) return; setBusy(true); try { await work(); } catch (error) { problem(copy)(error); } finally { setBusy(false); } };
  const drop = (item: Leaf) => void attempt(async () => {
    await dropCut(projectId, item.id, !item.dropped);
    if (!item.dropped) toast.withAction('success', copy.droppedNow, { label: copy.undo, onAction: async () => { await dropCut(projectId, item.id, false); } });
  });
  const bring = (item: Leaf) => void attempt(async () => {
    const done = await bringBack(projectId, item.id);
    toast.withAction('success', done.as === 'proposal' ? copy.brought : done.as === 'draft' ? copy.broughtDraft(done.name) : copy.already, { label: copy.open, onAction: () => onOpen(done.writingId) });
  });
  const begin = (ids: readonly string[]) => void attempt(async () => { const writing = await beginWith(projectId, ids); toast.success(copy.begun(writing.title)); onOpen(writing.id); });

  if (!state || !titles) return <p role="status" className="py-8 text-center text-sm text-text-muted">{copy.loading}</p>;
  if (!state.leaves.length) return <div data-testid="cuts-drawer" className="flex flex-col items-center gap-3 py-12 text-center"><p className="font-serif text-lg text-text-primary">{copy.empty}</p><p className="text-sm text-text-muted">{copy.emptyHint}</p><Collect projectId={projectId} copy={copy} lang={lang} /></div>;
  return <section data-testid="cuts-drawer" aria-label={copy.drawerTitle} className="space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-[200px] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" aria-hidden="true" /><input type="search" value={text} placeholder={copy.search} aria-label={copy.search} onChange={event => { setText(event.target.value); setShown(PAGE); }} className="w-full rounded-lg border border-border bg-elevated py-2 pl-9 pr-4 text-sm text-text-primary outline-none transition focus:border-accent-gold" /></div>
      <span className="text-xs text-text-muted">{copy.count(list.length, words)}</span>
    </div>
    <Filters leaves={state.leaves} names={state.names} filter={filter} set={next => { setFilter(next); setShown(PAGE); }} copy={copy} chapters={titles} />
    {chosen.size > 0 && <div className={bar} role="toolbar"><span className="min-w-0 flex-1 font-semibold text-text-primary">{copy.chosen(chosen.size)}</span><button type="button" className={act} disabled={busy} onClick={() => begin(state.leaves.filter(item => chosen.has(item.id)).map(item => item.id).reverse())}>{copy.begin}</button><button type="button" className={plain} onClick={() => setChosen(new Set())}>{copy.close}</button></div>}
    {!list.length ? <div className="flex flex-col items-center gap-3 py-10"><p className="text-sm text-text-muted">{copy.none}</p><button type="button" className={plain} onClick={() => { setText(''); setFilter({}); }}>{copy.clear}</button></div> : <ul className="space-y-2">
      {list.slice(0, shown).map(item => {
        const open = item.id === current;
        return <li key={item.id} data-cut={item.id} data-testid="cut-leaf" className={`rounded-xl border bg-surface p-4 transition ${open ? 'border-accent-gold/40' : 'border-border hover:border-accent-gold/40'}`}>
          <div className="flex items-start gap-2">
            <button type="button" aria-expanded={open} onClick={() => setCurrent(open ? null : item.id)} className="min-w-0 flex-1 text-left">
              <span className="block text-xs text-text-muted">{shortDate(item.at, lang)} · {titles.get(item.writingId) ?? item.chapter}</span>
              <span className={`mt-1.5 block space-y-1.5 break-words font-serif text-sm text-text-primary ${open ? '' : 'line-clamp-3'}`}>{item.paragraphs.map((paragraph, index) => <span key={index} className="block">{paragraph.t}</span>)}</span>
              {!open && item.note && <span className="mt-1.5 block truncate text-xs text-text-muted">{item.note}</span>}
            </button>
            <button type="button" aria-pressed={!!item.star} aria-label={item.star ? copy.unstar : copy.star} title={item.star ? copy.unstar : copy.star} onClick={() => void attempt(async () => { await starCut(projectId, item.id, !item.star); })} className={`rounded p-1 transition hover:bg-elevated ${item.star ? 'text-accent-gold' : 'text-text-dim hover:text-text-primary'}`}><Star size={15} fill={item.star ? 'currentColor' : 'none'} aria-hidden="true" /></button>
          </div>
          {open && <LeafMore leaf={item} names={state.names} copy={copy} lang={lang} busy={busy} alive={titles.has(item.writingId)} chosen={chosen.has(item.id)} onChoose={() => setChosen(before => { const next = new Set(before); if (!next.delete(item.id)) next.add(item.id); return next; })} projectId={projectId} onBring={() => bring(item)} onBegin={() => begin([item.id])} onDrop={() => drop(item)} onOpen={onOpen} />}
        </li>;
      })}
    </ul>}
    <div className="flex flex-wrap items-center gap-2">
      {shown < list.length && <button type="button" className={plain} onClick={() => setShown(n => n + PAGE)}>{copy.showMore}</button>}
      <Collect projectId={projectId} copy={copy} lang={lang} />
    </div>
  </section>;
}
