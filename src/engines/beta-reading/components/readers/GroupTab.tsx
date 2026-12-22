// The group: who reads, how, and what each one has read.
import { useEffect, useRef, useState } from 'react';
import type { Reader } from '@/services/readers/types';
import { addReaders, proposeFor, removeReader, restoreReader, updateReader, type GoneReader, type ReaderChanges, type ReadersView } from '@/services/readers/store';
import { smooth } from './smooth';
import { useRoomWords } from '@/services/readers/words';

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
  return <div className="rd-group" data-testid="readers-group">
    <div>
      {view.readers.map((row) => { const left = view.left[row.id], scene = left ? view.book.scenes.find(({ id }) => id === left) : undefined; return <button key={row.id} type="button" className="rd-row" data-testid="readers-row" data-resting={row.resting || undefined} aria-current={reader?.id === row.id || undefined} onClick={() => setPicked(row.id)}>
        <b>{row.name}</b><OwnLine view={view} readerId={row.id} />
        <span data-look="content">{row.about}</span>
        <small>{line(row)}</small>
        {(scene || progress(row.id)?.outdated) && <small style={{ gridColumn: '1 / -1' }}>{[scene && say.leaves(scene.title || words.untitled), progress(row.id)?.outdated && say.outdated].filter(Boolean).join('. ')}</small>}
      </button>; })}
      <div style={{ display: 'flex', gap: 8, padding: 14 }}>
        <button type="button" className="rd-btn" data-testid="readers-add" onClick={() => void add()}>{say.add}</button>
        <button type="button" className="rd-btn" data-plain data-testid="readers-propose-more" onClick={() => void propose()}>{say.propose}</button>
      </div>
    </div>
    {reader ? <ReaderForm key={reader.id} reader={reader} outdated={Boolean(progress(reader.id)?.outdated)} busy={busy} onAgain={() => onAgain(reader.id)} onRemove={() => void remove(reader)} /> : <div className="rd-empty"><p>{say.pick}</p></div>}
    {gone && <div className="rd-toast" role="status">{say.removed(gone.reader.name)}<button type="button" className="rd-btn" data-plain data-small data-testid="readers-undo-remove" onClick={() => { void restoreReader(gone); setPicked(gone.reader.id); setGone(null); }}>{words.undo}</button></div>}
  </div>;
}

/** How the book pulled at this one, from the first page to the last they read. */
function OwnLine({ view, readerId }: { view: ReadersView; readerId: string }) {
  const total = Math.max(1, view.curves.reduce((sum, { words }) => sum + words, 0));
  const points = view.curves.flatMap((curve): Array<[number, number]> => { const value = curve.interest?.by[readerId]; return value === undefined ? [] : [[4 + ((curve.start + curve.words / 2) / total) * 182, 34 - value * 30]]; });
  return points.length ? <svg viewBox="0 0 190 38" aria-hidden="true" data-look="data"><path d="M4 19H186" stroke="var(--rd-linea)" /><path d={smooth(points)} fill="none" stroke="var(--rd-tinta-2)" strokeWidth={1.5} strokeLinecap="round" /></svg> : null;
}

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
  const text = (key: 'about' | 'likes' | 'dislikes' | 'voice', rows: number) => <label><span>{say[key]}</span><textarea className="rd-field" rows={rows} value={draft[key]} data-testid={`readers-${key}`} onChange={(event) => write(key, event.target.value)} onBlur={() => flush.current()} /></label>;
  return <div className="rd-form" data-testid="readers-form">
    <label><span>{say.name}</span><input className="rd-field" value={draft.name} maxLength={60} data-testid="readers-name" onChange={(event) => write('name', event.target.value)} onBlur={() => flush.current()} /></label>
    {text('about', 3)}{text('likes', 2)}{text('dislikes', 2)}
    {SCALES.map((key) => <label key={key}><span>{say[key]}<i>{say.levels[key][reader[key]]}</i></span><input type="range" min={1} max={5} step={1} value={reader[key]} data-testid={`readers-${key}`} aria-valuetext={say.levels[key][reader[key]]} onChange={(event) => void updateReader(reader.id, { [key]: Number(event.target.value) as Reader['patience'] })} /></label>)}
    <label className="rd-check"><input type="checkbox" checked={reader.mixesNames} data-testid="readers-mixes" onChange={(event) => void updateReader(reader.id, { mixesNames: event.target.checked })} />{say.mixes}</label>
    {text('voice', 3)}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
      {outdated && <button type="button" className="rd-btn" data-testid="readers-again" disabled={busy} onClick={onAgain}>{words.group.again}</button>}
      <button type="button" className="rd-btn" data-testid="readers-rest" onClick={() => void updateReader(reader.id, { resting: !reader.resting })}>{reader.resting ? words.group.back : words.group.rest}</button>
      <button type="button" className="rd-btn" data-plain data-testid="readers-remove" onClick={onRemove}>{words.group.remove}</button>
    </div>
  </div>;
}
