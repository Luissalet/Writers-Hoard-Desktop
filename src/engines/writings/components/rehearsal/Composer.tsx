// The author's side of the scene: let it run, stop it, and throw things in.
import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { writtenTurn } from '@/engines/writings/rehearsal/parse';
import type { Interjection } from '@/services/rehearsal/session';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';
import { button, field, primary } from '../ui';

type Mode = Interjection['kind'];
const MODES: readonly Mode[] = ['event', 'turn', 'note', 'goal', 'enter', 'exit'];

export default function Composer({ open, copy, act, note }: { open: OpenRehearsal; copy: RehearsalCopy; act: (work: () => Promise<unknown>) => void; /** Somebody's ear, asked for from the cast. */ note: { role: string; n: number } | null }) {
  const { rehearsal, stage, live, session, path } = open, line = useRef<HTMLInputElement>(null);
  const [picked, setMode] = useState<Mode>('event'), [role, setRole] = useState(''), [text, setText] = useState('');
  const [answered, setAnswered] = useState(note);
  if (note && note !== answered) { setAnswered(note); setMode('note'); setRole(note.role); }
  useEffect(() => { if (note) line.current?.focus(); }, [note]);
  // Nobody can come in when everybody is in, nor leave or speak when the room is empty.
  const inside = rehearsal.setup.roles.filter(({ id }) => stage.present.has(id)).length, modes = MODES.filter((id) => id === 'enter' ? inside < rehearsal.setup.roles.length : id === 'exit' || id === 'turn' ? inside > 0 : true), mode = modes.includes(picked) ? picked : 'event';
  const roles = rehearsal.setup.roles.filter(({ id }) => mode === 'enter' ? !stage.present.has(id) : mode === 'exit' || mode === 'turn' ? stage.present.has(id) : true);
  const forAll = mode === 'event' || mode === 'note', who = roles.some(({ id }) => id === role) ? role : forAll ? '' : roles[0]?.id ?? '';
  const playing = live.phase === 'playing', busy = live.phase !== 'idle' && !playing;
  const ready = mode === 'enter' || mode === 'exit' ? Boolean(who) : text.trim() && (forAll || who);
  const send = () => {
    if (!ready) return;
    const said = text.trim();
    void session.interject(mode === 'event' ? { kind: mode, text: said, ...(who ? { heard: [who] } : {}) } : mode === 'turn' ? { kind: mode, role: who, ...writtenTurn(said, roles.find(({ id }) => id === who)?.name) } : mode === 'goal' ? { kind: mode, role: who, wants: said } : { kind: mode, ...(who ? { role: who } : {}), ...(said ? { text: said } : {}) });
    setText('');
    if (mode === 'enter' || mode === 'exit') setRole('');
  };
  const go = () => playing ? void session.stop() : act(() => session.play());
  return (
    <div className="z-10 flex flex-wrap items-center gap-2 border-t border-border bg-surface px-3 py-2.5 @xl:sticky @xl:-bottom-6" data-testid="rehearsal-composer" onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); if (text.trim()) send(); go(); } }}>
      <span className="flex gap-2">
        <button type="button" className={playing ? button : primary} disabled={busy} title="Ctrl+Enter" onClick={go}>{playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}{playing ? copy.pause : path.some(({ kind }) => kind === 'turn') ? copy.go : copy.start}</button>
        <button type="button" className={button} disabled={busy || playing} onClick={() => act(() => session.play({ turns: 1 }))}>{copy.one}</button>
      </span>
      <form className="flex min-w-0 flex-[1_1_18rem] flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <select className={`${field} max-w-[8rem]`} aria-label={copy.modes[mode]} value={mode} onChange={(event) => { setMode(event.target.value as Mode); setRole(''); line.current?.focus(); }}>
          {modes.map((id) => <option key={id} value={id}>{copy.modes[id]}</option>)}
        </select>
        {(!forAll || roles.length > 1) && <select className={`${field} max-w-[8rem]`} aria-label={copy.cast} value={who} onChange={(event) => setRole(event.target.value)}>
          {forAll && <option value="">{mode === 'event' ? copy.everybody : copy.all}</option>}
          {roles.map(({ id, name }) => <option key={id} value={id}>{mode === 'event' ? copy.only(name) : name}</option>)}
        </select>}
        <input ref={line} className={`${field} flex-[1_1_7rem]`} value={text} placeholder={copy.hints[mode]} aria-label={copy.modes[mode]} onChange={(event) => setText(event.target.value)} />
        <button type="submit" className={button} disabled={!ready}>{copy.send}</button>
      </form>
    </div>
  );
}
