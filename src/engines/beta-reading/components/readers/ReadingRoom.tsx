// The book read by the group: the two lines on top, what happened to them on the
// left and the text with their notes.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePaneNavigate } from '@/engines/_shared/usePaneNavigate';
import type { Finding, Place } from '@/services/readers/findings';
import { dismissFinding, type ReadersView } from '@/services/readers/store';
import type { RunState } from '@/services/readers/session';
import BookPages, { type PagesHandle } from './BookPages';
import CurveStrip, { type Measure } from './CurveStrip';
import FindingList from './FindingList';
import { isPerson } from '@/services/readers/people';
import type { MarginNote } from '@/services/readers/marginNotes';
import ReaderHead from './ReaderHead';
import { useRoomWords } from '@/services/readers/words';
import { buttonClass, cardClass, smallClass } from './ui';

const NONE: ReadonlySet<string> = new Set();

export default function ReadingRoom({ view, readerId, measures, narrow, run, linked, asked }: { view: ReadersView; readerId: string; measures: readonly Measure[]; narrow: boolean; run: RunState | undefined; linked: string | null; asked: string | null }) {
  const words = useRoomWords(), navigate = usePaneNavigate(), pages = useRef<PagesHandle>(null);
  const [at, setAt] = useState<string | null>(null), [selected, setSelected] = useState<string | null>(null), [focus, setFocus] = useState<ReadonlySet<string>>(NONE);
  const [head, setHead] = useState<{ readerId: string; sceneId: string; toAsk?: boolean } | null>(null), [away, setAway] = useState<Finding | null>(null), [ve, setVe] = useState<'pages' | 'list'>('pages');
  const finding = useMemo(() => [...view.findings, ...view.away].find(({ id }) => id === selected) ?? null, [view, selected]);
  const go = useCallback((place: Pick<Place, 'sceneId' | 'paragraph'>) => { setVe('pages'); requestAnimationFrame(() => pages.current?.go(place)); }, []);
  const toScene = useCallback((sceneId: string) => go({ sceneId, paragraph: view.book.scenes.find(({ id }) => id === sceneId)!.paragraphs[0].index }), [go, view]);
  const select = useCallback((next: Finding | null) => { setSelected(next?.id ?? null); setFocus(NONE); if (next) go(next.place); }, [go]);
  const note = useCallback((row: MarginNote, sceneId: string) => { setFocus(new Set([row.id])); setSelected(null); setHead(isPerson(row.readerId) ? null : { readerId: row.readerId, sceneId }); }, []);
  const mark = useCallback((ids: string[]) => { setFocus(new Set(ids)); setSelected(null); }, []);
  const place = useCallback((target: Place) => { setSelected((now) => now); go(target); }, [go]);
  const openChapter = useCallback((writingId: string) => navigate(`/project/${encodeURIComponent(view.projectId)}/writings?writing=${encodeURIComponent(writingId)}`), [navigate, view.projectId]);
  const target = linked ? view.book.scenes.find(({ id, writingId }) => id === linked || writingId === linked) : undefined, place0 = target?.id ?? '', first = target?.paragraphs[0]?.index ?? 0;
  useEffect(() => { if (place0) pages.current?.go({ sceneId: place0, paragraph: first }, false); }, [place0, first]);
  // The link may also be to somebody: what they had in mind there, and a place to ask them.
  const who = asked && place0 ? `${asked} ${place0}` : '', [met, setMet] = useState('');
  if (who !== met) { setMet(who); if (who) setHead({ readerId: asked!, sceneId: place0, toAsk: true }); }
  const dismiss = useCallback((row: Finding, why: string | null) => { void dismissFinding(view, row.id, why); setSelected(null); setAway(why === null ? null : row); }, [view]);
  useEffect(() => { if (!away) return; const id = window.setTimeout(() => setAway(null), 8_000); return () => window.clearTimeout(id); }, [away]);
  // J and K go through what happened; Escape lets go.
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === 'Escape' && (selected || focus.size || head)) { setSelected(null); setFocus(NONE); setHead(null); return; }
      const by = event.code === 'KeyJ' ? 1 : event.code === 'KeyK' ? -1 : 0, list = view.findings;
      if (!by || !list.length) return;
      event.preventDefault();
      const now = list.findIndex(({ id }) => id === selected);
      select(list[now < 0 ? (by > 0 ? 0 : list.length - 1) : (now + by + list.length) % list.length]);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [view.findings, selected, focus, head, select]);
  // While they read, the page follows nobody: it stays where the author left it.
  const reading = run?.status === 'reading';
  const some = view.group.some(({ steps }) => steps.some(({ entry }) => entry));
  if (!some && !reading) return <div className={`${cardClass} space-y-1 p-4`} data-testid="readers-unread"><h3 className="text-base font-semibold text-text-primary">{words.unread.title}</h3><p className="text-sm text-text-dim">{words.unread.body(words.and(view.group.map(({ reader }) => reader.name)))}</p></div>;
  return <div className={`${cardClass} overflow-hidden`}>
    <CurveStrip view={view} measures={measures} readerId={readerId} at={at} selected={selected} changes={view.changes} onScene={toScene} onFinding={select} />
    {narrow && !head && <div className="border-b border-border px-3 py-2"><button type="button" className={smallClass} aria-pressed={ve === 'list'} onClick={() => { setVe(ve === 'list' ? 'pages' : 'list'); setHead(null); }}>{ve === 'list' ? words.pages : `${words.findings} ${view.findings.length || ''}`}</button></div>}
    <div className="grid h-[70vh] grid-rows-[minmax(0,1fr)]" style={{ gridTemplateColumns: narrow ? 'minmax(0,1fr)' : '264px minmax(0,1fr)' }}>
      {narrow && !head && ve === 'pages' ? null : head ? <ReaderHead key={`${head.readerId}${head.sceneId}`} view={view} {...head} onClose={() => { setHead(null); setFocus(NONE); }} onPlace={place} /> : <FindingList view={view} selected={selected} onSelect={select} onPlace={place} onDismiss={dismiss} />}
      <div className={narrow && (head || ve === 'list') ? 'hidden' : 'flex min-h-0 min-w-0 flex-col border-border [&>*]:flex-1'} style={narrow ? undefined : { borderLeftWidth: 1 }}><BookPages handle={pages} view={view} readerId={readerId} narrow={narrow} finding={finding} focus={focus} onNote={note} onMark={mark} onAt={setAt} onOpenChapter={openChapter} /></div>
    </div>
    {away && <div role="status" className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-sm text-text-primary shadow-lg">{words.putAway}<button type="button" className={buttonClass} data-testid="readers-undo-dismiss" onClick={() => { void dismissFinding(view, away.id, null); setAway(null); }}>{words.undo}</button></div>}
  </div>;
}
