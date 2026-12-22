// ============================================================================
// The drawer: leafing through what was taken out of the book
// ============================================================================

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Star, X } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { toast } from '@/components/common/toast';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { onCuts } from '@/services/cuts/client';
import { TONES, type Manner, type Tone } from '@/services/cuts/colour';
import { collectPast, pastOfBook, type Past } from '@/services/cuts/collect';
import { beginWith, bringBack, dropCut, fits, noteCut, readDrawer, searchDrawer, starCut, type BookNames, type CutFilter, type Leaf } from '@/services/cuts/ops';
import { learnSenses } from '@/services/cuts/senses';
import { settleNow } from '@/services/cuts/watch';
import { asLang, CUTS_COPY, longDate, monthOf, shortDate, type CutsCopy } from './copy';
import './cuts.css';

const PAGE = 60, LONG = 620;
interface DrawerProps { projectId: string; onClose: () => void; /** Open a chapter in the editor. */ onOpen: (writingId: string) => void; /** Stands in the page instead of over it. */ inline?: boolean }

function useDrawer(projectId: string) {
  const [state, setState] = useState<{ leaves: Leaf[]; names: BookNames } | null>(null);
  const load = useCallback(() => { void readDrawer(projectId).then(setState).catch(error => { console.warn('[cuts]', error); setState({ leaves: [], names: { names: new Map(), finder: { find: () => [] } } }); }); }, [projectId]);
  useEffect(() => {
    load();
    // What was taken out a moment ago is here too, without waiting to see if it comes back.
    void settleNow(projectId).then(load).catch(error => console.debug('[cuts]', error));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onCuts(news => { if (news.projectId === projectId) { clearTimeout(timer); timer = setTimeout(load, 120); } });
    void learnSenses(projectId).catch(() => 0);
    return () => { off(); clearTimeout(timer); };
  }, [load, projectId]);
  return { ...state, ready: !!state, load };
}

const paint = (leaf: Leaf) => leaf.paragraphs.map((paragraph, index) => <p key={index}>{paragraph.t}</p>);

function Filters({ leaves, names, filter, set, copy, chapters }: { leaves: Leaf[]; names: BookNames; filter: CutFilter; set: (filter: CutFilter) => void; copy: CutsCopy; chapters: Map<string, string> }) {
  const counts = useMemo(() => {
    const live = leaves.filter(leaf => !leaf.dropped), tally = <T extends string>(of: (leaf: Leaf) => readonly T[]) => { const map = new Map<T, number>(); for (const leaf of live) for (const key of of(leaf)) map.set(key, (map.get(key) ?? 0) + 1); return [...map].sort((a, b) => b[1] - a[1]); };
    return { all: live.length, starred: live.filter(leaf => leaf.star).length, dropped: leaves.length - live.length, returned: live.filter(leaf => leaf.returned).length, people: tally(leaf => leaf.people), places: tally(leaf => leaf.places), tones: new Map(tally(leaf => (leaf.tone ? [leaf.tone] : []))), manners: new Map(tally(leaf => [leaf.manner])), chapters: tally(leaf => [leaf.writingId]) };
  }, [leaves]);
  const row = (key: string, label: string, n: number, on: boolean, press: () => void) => <button key={key} type="button" className="wh-cuts-row" aria-pressed={on} onClick={press}><span>{label}</span><small>{n.toLocaleString()}</small></button>;
  const flip = <K extends keyof CutFilter>(key: K, value: CutFilter[K]) => set({ ...filter, dropped: undefined, [key]: filter[key] === value ? undefined : value });
  const blank = Object.entries(filter).every(([, value]) => value === undefined);
  return <nav className="wh-cuts-side" aria-label={copy.drawerTitle}>
    {row('all', copy.all, counts.all, blank, () => set({}))}
    {counts.starred > 0 && row('star', copy.starred, counts.starred, !!filter.starred, () => flip('starred', true))}
    {counts.returned > 0 && row('back', copy.returned, counts.returned, filter.returned === true, () => flip('returned', true))}
    {counts.people.length > 0 && <><h3>{copy.people}</h3>{counts.people.slice(0, 24).map(([id, n]) => row(id, names.names.get(id)?.name ?? id, n, filter.person === id, () => flip('person', id)))}</>}
    {counts.places.length > 0 && <><h3>{copy.places}</h3>{counts.places.slice(0, 24).map(([id, n]) => row(id, names.names.get(id)?.name ?? id, n, filter.place === id, () => flip('place', id)))}</>}
    {counts.tones.size > 0 && <><h3>{copy.tone}</h3>{TONES.filter(tone => counts.tones.has(tone)).map((tone: Tone) => row(tone, copy.tones[tone], counts.tones.get(tone)!, filter.tone === tone, () => flip('tone', tone)))}</>}
    {counts.all > 0 && <><h3>{copy.manner}</h3>{(['dialogue', 'narration', 'description'] as Manner[]).filter(manner => counts.manners.has(manner)).map(manner => row(manner, copy.manners[manner], counts.manners.get(manner)!, filter.manner === manner, () => flip('manner', manner)))}</>}
    {counts.chapters.length > 1 && <><h3>{copy.chapters}</h3>{counts.chapters.map(([id, n]) => row(id, chapters.get(id) ?? leaves.find(leaf => leaf.writingId === id)?.chapter ?? id, n, filter.writingId === id, () => flip('writingId', id)))}</>}
    {counts.dropped > 0 && <><h3> </h3>{row('dropped', copy.dropped, counts.dropped, !!filter.dropped, () => set(filter.dropped ? {} : { dropped: true }))}</>}
  </nav>;
}

/** What Writer already kept from before: offered, counted, and read only when asked. */
function Collect({ projectId, copy, lang }: { projectId: string; copy: CutsCopy; lang: 'es' | 'en' }) {
  const [past, setPast] = useState<Past | null>(null), [progress, setProgress] = useState<{ done: number; total: number; chapter: string } | null>(null), [result, setResult] = useState('');
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const go = async () => {
    const control = stop.current = new AbortController();
    setProgress({ done: 0, total: past!.versions, chapter: '' });
    try { const found = await collectPast(projectId, { signal: control.signal, onProgress: (done, total, chapter) => setProgress({ done, total, chapter }) }); setResult(copy.collected(found.cuts, found.drafts)); }
    catch (error) { console.warn('[cuts]', error); toast.error(copy.failed); }
    finally { setProgress(null); setPast(null); }
  };
  if (progress) return <div role="status" style={{ width: 'min(360px, 100%)' }}><div className="wh-cuts-prog"><i style={{ width: `${progress.total ? progress.done / progress.total * 100 : 0}%` }} /></div><p style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 0' }}><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{progress.chapter || copy.collecting}</span><small>{progress.done.toLocaleString()} / {progress.total.toLocaleString()}</small><button type="button" className="wh-cuts-btn" data-plain onClick={() => stop.current?.abort()}>{copy.stop}</button></p></div>;
  if (result) return <p role="status">{result}</p>;
  if (!past) return <button type="button" className="wh-cuts-btn" onClick={() => { void pastOfBook(projectId).then(setPast).catch(error => { console.warn('[cuts]', error); toast.error(copy.failed); }); }}>{copy.collect}</button>;
  if (!past.versions) return <p>{copy.collectNothing}</p>;
  return <div><p>{copy.collectAsk(past.versions, past.chapters.length, longDate(past.since!, lang))}{past.done === past.chapters.length ? ` ${copy.collectAgain}` : ''}</p><div className="wh-cuts-acts"><button type="button" className="wh-cuts-btn" data-main onClick={() => void go()}>{copy.collectGo}</button><button type="button" className="wh-cuts-btn" data-plain onClick={() => setPast(null)}>{copy.close}</button></div></div>;
}

export default function Drawer({ projectId, onClose, onOpen, inline }: DrawerProps) {
  const { locale } = useTranslation(), lang = asLang(locale), copy = CUTS_COPY[lang];
  const { leaves, names, ready } = useDrawer(projectId);
  const [filter, setFilter] = useState<CutFilter>({}), [text, setText] = useState(''), query = useDeferredValue(text.trim()), [found, setFound] = useState<{ query: string; ids: string[] } | null>(null);
  const [current, setCurrent] = useState<string | null>(null), [chosen, setChosen] = useState<ReadonlySet<string>>(new Set()), [shown, setShown] = useState(PAGE), [busy, setBusy] = useState(false);
  const book = useRef<HTMLDivElement>(null), more = useRef<HTMLDivElement>(null);
  const titles = useLiveQuery(async () => { const map = new Map<string, string>(); await db.writings.where('projectId').equals(projectId).each(row => { map.set(row.id, row.title); }); return map; }, [projectId]);

  useEffect(() => {
    if (!query) return;
    let live = true;
    const timer = setTimeout(() => { void searchDrawer(projectId, query).then(({ ids }) => { if (live) setFound({ query, ids }); }).catch(() => { if (live) setFound({ query, ids: [] }); }); }, 180);
    return () => { live = false; clearTimeout(timer); };
  }, [query, projectId]);
  const list = useMemo(() => {
    const base = (leaves ?? []).filter(leaf => fits(leaf, filter));
    if (!query || !found) return base;
    const rank = new Map(found.ids.map((id, index) => [id, index]));
    return base.filter(leaf => rank.has(leaf.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  }, [leaves, filter, query, found]);
  const change = (next: CutFilter) => { setFilter(next); setShown(PAGE); book.current?.parentElement?.scrollTo({ top: 0 }); };
  useEffect(() => {
    const mark = more.current;
    if (!mark) return;
    const watch = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setShown(n => n + PAGE); }, { rootMargin: '600px' });
    watch.observe(mark);
    return () => watch.disconnect();
  }, [list.length, shown]);

  const leaf = list.find(item => item.id === current) ?? list[0], words = useMemo(() => list.reduce((sum, item) => sum + item.words, 0), [list]);
  const attempt = async (work: () => Promise<void>) => { if (busy) return; setBusy(true); try { await work(); } catch (error) { console.warn('[cuts]', error); toast.error(copy.failed); } finally { setBusy(false); } };
  const star = (item: Leaf) => void attempt(async () => { await starCut(projectId, item.id, !item.star); });
  const drop = (item: Leaf) => void attempt(async () => {
    const index = list.indexOf(item);
    await dropCut(projectId, item.id, !item.dropped);
    setCurrent(list[index + 1]?.id ?? list[index - 1]?.id ?? null);
    if (!item.dropped) toast.withAction('success', copy.droppedNow, { label: copy.undo, onAction: async () => { await dropCut(projectId, item.id, false); } });
  });
  const bring = (item: Leaf) => void attempt(async () => {
    const done = await bringBack(projectId, item.id);
    toast.withAction('success', done.as === 'proposal' ? copy.brought : done.as === 'draft' ? copy.broughtDraft(done.name) : copy.already, { label: copy.open, onAction: () => onOpen(done.writingId) });
  });
  const begin = (ids: readonly string[]) => void attempt(async () => { const writing = await beginWith(projectId, ids); setChosen(new Set()); toast.success(copy.begun(writing.title)); onOpen(writing.id); });
  const step = (by: 1 | -1) => {
    const index = leaf ? list.indexOf(leaf) : -1, next = list[Math.max(0, Math.min(list.length - 1, index + by))];
    if (!next) return;
    setCurrent(next.id); if (list.indexOf(next) >= shown - 5) setShown(n => n + PAGE);
    requestAnimationFrame(() => book.current?.querySelector(`[data-cut="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: 'nearest' }));
  };
  const flip = (id: string) => setChosen(before => { const next = new Set(before); if (!next.delete(id)) next.add(id); return next; });
  const press = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const field = (event.target as HTMLElement).closest('input, textarea, [contenteditable="true"]');
    if (event.key === 'Escape') { event.stopPropagation(); if (field && text) setText(''); else if (chosen.size) setChosen(new Set()); else onClose(); return; }
    if (field) return;
    const keys: Record<string, () => void> = { j: () => step(1), k: () => step(-1), ArrowDown: () => step(1), ArrowUp: () => step(-1), b: () => leaf && star(leaf), t: () => leaf && !leaf.returned && titles?.has(leaf.writingId) && bring(leaf), Delete: () => leaf && drop(leaf) };
    const act = keys[event.key];
    if (act) { event.preventDefault(); act(); }
  };

  let month = '';
  return <section className="wh-cuts wh-cuts-screen" data-inline={inline || undefined} data-testid="cuts-drawer" aria-label={copy.drawerTitle} onKeyDown={press}>
    <header className="wh-cuts-bar">
      <button type="button" className="wh-cuts-btn" data-plain onClick={onClose}><ArrowLeft size={15} aria-hidden="true" />{copy.back}</button>
      <h2>{copy.drawer}</h2>
      <input type="search" className="wh-cuts-field grow" style={{ maxWidth: 420 }} value={text} placeholder={copy.search} aria-label={copy.search} onChange={event => { setText(event.target.value); setShown(PAGE); }} />
      <span className="grow" />
      {ready && <small>{copy.count(list.length, words)}</small>}
    </header>
    {ready && names ? <Filters leaves={leaves!} names={names} filter={filter} set={change} copy={copy} chapters={titles ?? new Map()} /> : <nav className="wh-cuts-side" />}
    <div className="wh-cuts-main" tabIndex={-1}>
      {!ready ? <div className="wh-cuts-empty" role="status">{copy.loading}</div>
        : !leaves!.length ? <div className="wh-cuts-empty"><b>{copy.empty}</b><span>{copy.emptyHint}</span><Collect projectId={projectId} copy={copy} lang={lang} /></div>
        : !list.length ? <div className="wh-cuts-empty"><b>{copy.none}</b><button type="button" className="wh-cuts-btn" onClick={() => { setText(''); change({}); }}>{copy.clear}</button></div>
        : <div className="wh-cuts-book" ref={book} role="listbox" aria-label={copy.drawerTitle}>
          {list.slice(0, shown).map(item => {
            const name = monthOf(item.at, lang), head = !query && name !== month;
            month = name;
            return <div key={item.id} role="presentation">
              {head && <div className="wh-cuts-month">{name}</div>}
              <article className="wh-cuts-leaf" data-cut={item.id} role="option" aria-selected={item === leaf || chosen.has(item.id)} tabIndex={item === leaf ? 0 : -1}
                onClick={event => { setCurrent(item.id); if (event.ctrlKey || event.metaKey) flip(item.id); }}>
                <div className="date"><b>{shortDate(item.at, lang)}</b><span>{titles?.get(item.writingId) ?? item.chapter}</span></div>
                <div className="text" data-long={(item.text.length > LONG && item !== leaf) || undefined}>{paint(item)}</div>
                <button type="button" className="wh-cuts-star" aria-pressed={!!item.star} aria-label={item.star ? copy.unstar : copy.star} title={`${item.star ? copy.unstar : copy.star} (B)`} onClick={event => { event.stopPropagation(); star(item); }}><Star size={15} aria-hidden="true" /></button>
              </article>
            </div>;
          })}
          {shown < list.length && <div ref={more} style={{ height: 1 }} />}
        </div>}
      {chosen.size > 0 && <div className="wh-cuts-flot" role="toolbar"><b>{copy.chosen(chosen.size)}</b><button type="button" className="wh-cuts-btn" disabled={busy} onClick={() => begin(list.filter(item => chosen.has(item.id)).map(item => item.id).reverse())}>{copy.begin}</button><button type="button" className="wh-cuts-btn" data-plain data-icon aria-label={copy.close} onClick={() => setChosen(new Set())}><X size={15} aria-hidden="true" /></button></div>}
    </div>
    <aside className="wh-cuts-about" aria-live="polite">
      {leaf && <About key={leaf.id} leaf={leaf} names={names!} copy={copy} lang={lang} busy={busy} alive={titles?.has(leaf.writingId) ?? true} title={titles?.get(leaf.writingId) ?? leaf.chapter} projectId={projectId} onBring={() => bring(leaf)} onBegin={() => begin([leaf.id])} onDrop={() => drop(leaf)} onOpen={onOpen} />}
      {ready && leaves!.length > 0 && <><h3> </h3><Collect projectId={projectId} copy={copy} lang={lang} /></>}
    </aside>
  </section>;
}

function About({ leaf, names, copy, lang, busy, alive, title, projectId, onBring, onBegin, onDrop, onOpen }: { leaf: Leaf; names: BookNames; copy: CutsCopy; lang: 'es' | 'en'; busy: boolean; alive: boolean; title: string; projectId: string; onBring: () => void; onBegin: () => void; onDrop: () => void; onOpen: (writingId: string) => void }) {
  const [note, setNote] = useState(leaf.note ?? '');
  const people = [...leaf.people, ...leaf.places].map(id => names.names.get(id)?.name).filter(Boolean);
  return <>
    <p><b>{copy.kind[leaf.kind]}</b>, {longDate(leaf.at, lang)}</p>
    <p><button type="button" disabled={!alive} onClick={() => onOpen(leaf.writingId)} style={{ padding: 0, border: 0, background: 'none', textAlign: 'left', color: 'var(--c-ink2)', textDecoration: alive ? 'underline' : 'none', textUnderlineOffset: 3 }}>{title}</button></p>
    {[leaf.tone ? copy.tones[leaf.tone] : '', people.join(', ')].filter(Boolean).map(line => <p key={line} style={{ color: 'var(--c-ink2)' }}>{line}</p>)}
    {copy.by[leaf.by] && <p style={{ color: 'var(--c-ink3)' }}>{copy.by[leaf.by]}</p>}
    {leaf.times > 1 && <p style={{ color: 'var(--c-ink3)' }}>{copy.times(leaf.times)}</p>}
    {leaf.returned && <p style={{ color: 'var(--c-ink2)' }}>{copy.backIn} <button type="button" className="wh-cuts-btn" data-plain style={{ height: 22 }} onClick={() => onOpen(leaf.returned!.writingId)}>{copy.open}</button></p>}
    {!alive && !leaf.returned && <p style={{ color: 'var(--c-ink3)' }}>{copy.gone}</p>}
    <div className="wh-cuts-acts">
      {alive && !leaf.returned && <button type="button" className="wh-cuts-btn" data-main disabled={busy} onClick={onBring}>{busy ? copy.bringing : copy.bring}</button>}
      <button type="button" className="wh-cuts-btn" disabled={busy} onClick={onBegin}>{copy.begin}</button>
      <button type="button" className="wh-cuts-btn" data-plain disabled={busy} onClick={onDrop}>{leaf.dropped ? copy.undrop : copy.drop}</button>
    </div>
    {leaf.before && <><h3>{copy.before}</h3><p className="quote">{leaf.before}</p></>}
    {leaf.instead && <><h3>{copy.instead}</h3><p className="quote">{leaf.instead}</p></>}
    {leaf.after && <><h3>{copy.after}</h3><p className="quote">{leaf.after}</p></>}
    <h3><label htmlFor={`cut-note-${leaf.id}`}>{copy.note}</label></h3>
    <textarea id={`cut-note-${leaf.id}`} className="wh-cuts-field" value={note} placeholder={copy.notePlaceholder} onChange={event => setNote(event.target.value)} onBlur={() => { if (note.trim() !== (leaf.note ?? '')) void noteCut(projectId, leaf.id, note); }} />
  </>;
}
