// The group: who reads, how, and what each one has read.
import { useEffect, useRef, useState } from 'react';
import type { Reader } from '@/services/readers/types';
import { addReaders, proposeFor, removeReader, restoreReader, updateReader, type GoneReader, type ReaderChanges, type ReadersView } from '@/services/readers/store';
import { smooth } from './smooth';
import { useRoomWords } from '@/services/readers/words';
import { buttonClass, cardClass, fieldClass, INK, rowClass, smallClass } from './ui';

const BLANK = { about: '', likes: '', dislikes: '', patience: 3, memory: 3, suspicion: 3, experience: 3, mixesNames: false, voice: [] as string[] } as const;
const SCALES = ['patience', 'memory', 'suspicion', 'experience'] as const;

export default function GroupTab({ view, busy, onAgain }: { view: ReadersView; busy: boolean; onAgain: (readerId: string) => void }) {
  const words = useRoomWords(), say = words.group;
  const [picked, setPicked] = useState(''), [gone, setGone] = useState<GoneReader | null>(null);
  const reader = view.readers.find(({ id }) => id === picked) ?? view.readers[0];
  const progress = (id: string) => view.group.find((row) => row.reader.id === id);
  const line = (row: Reader): string => {
    if (row.resting) return say.resting;
    const mine = progress(row.id), read = mine?.steps.filter(({ entry }) => entry).length ?? 0;
    return say.read(read, view.book.scenes.length);
  };
  const add = async () => { const [made] = await addReaders(view, [{ ...structuredClone(BLANK), voice: [], name: `${words.tabs.readers.replace(/e?s$/, '')} ${view.readers.length + 1}` }]); setPicked(made.id); };
  const propose = async () => { const made = await addReaders(view, await proposeFor(view, 3)); if (made[0]) setPicked(made[0].id); };
  const remove = async (row: Reader) => { const receipt = await removeReader(row.id); setGone(receipt); setPicked(''); };
  useEffect(() => { if (!gone) return; const id = window.setTimeout(() => setGone(null), 10_000); return () => window.clearTimeout(id); }, [gone]);
  return <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]" data-testid="readers-group">
    <div className={`${cardClass} divide-y divide-border overflow-hidden`}>
      {view.readers.map((row) => { const left = view.left[row.id], scene = left ? view.book.scenes.find(({ id }) => id === left) : undefined; return <button key={row.id} type="button" className={`${rowClass(reader?.id === row.id)} grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 ${row.resting ? 'opacity-60' : ''}`} data-testid="readers-row" data-resting={row.resting || undefined} aria-current={reader?.id === row.id || undefined} onClick={() => setPicked(row.id)}>
        <b className="text-sm font-semibold text-text-primary">{row.name}</b><OwnLine view={view} readerId={row.id} />
        <span className="col-start-1 line-clamp-2 text-xs text-text-muted">{row.about}</span>
        <small className="col-start-1 text-xs text-text-dim">{line(row)}</small>
        {(scene || progress(row.id)?.outdated) && <small className="col-span-2 text-xs text-text-dim">{[scene && say.leaves(scene.title || words.untitled), progress(row.id)?.outdated && say.outdated].filter(Boolean).join('. ')}</small>}
      </button>; })}
      <div className="flex flex-wrap gap-2 p-3">
        <button type="button" className={buttonClass} data-testid="readers-add" onClick={() => void add()}>{say.add}</button>
        <button type="button" className={buttonClass} data-testid="readers-propose-more" onClick={() => void propose()}>{say.propose}</button>
      </div>
    </div>
    {reader ? <ReaderForm key={reader.id} reader={reader} outdated={Boolean(progress(reader.id)?.outdated)} busy={busy} onAgain={() => onAgain(reader.id)} onRemove={() => void remove(reader)} /> : <p className="p-4 text-sm text-text-dim">{say.pick}</p>}
    {gone && <div role="status" className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-sm text-text-primary shadow-lg">{say.removed(gone.reader.name)}<button type="button" className={buttonClass} data-testid="readers-undo-remove" onClick={() => { void restoreReader(gone); setPicked(gone.reader.id); setGone(null); }}>{words.undo}</button></div>}
  </div>;
}

/** How the book pulled at this one, from the first page to the last they read. */
function OwnLine({ view, readerId }: { view: ReadersView; readerId: string }) {
  const total = Math.max(1, view.curves.reduce((sum, { words }) => sum + words, 0));
  const points = view.curves.flatMap((curve): Array<[number, number]> => { const value = curve.interest?.by[readerId]; return value === undefined ? [] : [[4 + ((curve.start + curve.words / 2) / total) * 182, 34 - value * 30]]; });
  return points.length ? <svg viewBox="0 0 190 38" aria-hidden="true" className="col-start-2 row-span-2 row-start-1 h-9 w-24 self-center @xl:w-40"><path d="M4 19H186" stroke="var(--color-border)" /><path d={smooth(points)} fill="none" stroke={INK.interest} strokeWidth={1.5} strokeLinecap="round" /></svg> : null;
}

const box = 'block space-y-1 text-xs text-text-dim';
/** Saved as it is written, like everything else in the app. */
function ReaderForm({ reader, outdated, busy, onAgain, onRemove }: { reader: Reader; outdated: boolean; busy: boolean; onAgain: () => void; onRemove: () => void }) {
  const words = useRoomWords(), say = words.form;
  const [draft, setDraft] = useState(() => ({ name: reader.name, about: reader.about, likes: reader.likes, dislikes: reader.dislikes, voice: reader.voice.join('\n') }));
  const pending = useRef<ReaderChanges>({}), timer = useRef(0);
  const flush = useRef(() => {});
  useEffect(() => {
    flush.current = () => { window.clearTimeout(timer.current); const changes = pending.current; pending.current = {}; if (Object.keys(changes).length) void updateReader(reader.id, changes).catch(() => undefined); };
  });
  useEffect(() => () => flush.current(), []);
  const write = (key: keyof typeof draft, value: string) => {
    setDraft((before) => ({ ...before, [key]: value }));
    if (key === 'name' && !value.trim()) return;
    pending.current = { ...pending.current, ...(key === 'voice' ? { voice: value.split('\n').map((row) => row.trim()).filter(Boolean).slice(0, 6) } : { [key]: value }) };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush.current(), 500);
  };
  const text = (key: 'about' | 'likes' | 'dislikes' | 'voice', rows: number) => <label className={box}><span>{say[key]}</span><textarea className={`${fieldClass} w-full`} rows={rows} value={draft[key]} data-testid={`readers-${key}`} onChange={(event) => write(key, event.target.value)} onBlur={() => flush.current()} /></label>;
  return <div className={`${cardClass} space-y-3 p-4`} data-testid="readers-form">
    <label className={box}><span>{say.name}</span><input className={`${fieldClass} w-full`} value={draft.name} maxLength={60} data-testid="readers-name" onChange={(event) => write('name', event.target.value)} onBlur={() => flush.current()} /></label>
    {text('about', 3)}{text('likes', 2)}{text('dislikes', 2)}
    {SCALES.map((key) => <label key={key} className={box}><span className="flex justify-between gap-3">{say[key]}<i className="not-italic text-text-muted">{say.levels[key][reader[key]]}</i></span><input type="range" className="w-full accent-accent-gold" min={1} max={5} step={1} value={reader[key]} data-testid={`readers-${key}`} aria-valuetext={say.levels[key][reader[key]]} onChange={(event) => void updateReader(reader.id, { [key]: Number(event.target.value) as Reader['patience'] })} /></label>)}
    <label className="flex items-center gap-2 text-sm text-text-primary"><input type="checkbox" checked={reader.mixesNames} data-testid="readers-mixes" onChange={(event) => void updateReader(reader.id, { mixesNames: event.target.checked })} />{say.mixes}</label>
    {text('voice', 3)}
    <div className="flex flex-wrap gap-2">
      {outdated && <button type="button" className={smallClass} data-testid="readers-again" disabled={busy} onClick={onAgain}>{words.group.again}</button>}
      <button type="button" className={smallClass} data-testid="readers-rest" onClick={() => void updateReader(reader.id, { resting: !reader.resting })}>{reader.resting ? words.group.back : words.group.rest}</button>
      <button type="button" className={smallClass} data-testid="readers-remove" onClick={onRemove}>{words.group.remove}</button>
    </div>
  </div>;
}
