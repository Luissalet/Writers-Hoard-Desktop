// Somebody's file: the whole of what is sent when it is their turn. What the
// author changes here is what the character knows from the next turn on.
import { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import type { VoiceIdea } from '@/engines/writings/rehearsal/engine';
import type { Memory, Role } from '@/engines/writings/rehearsal/types';
import { editRehearsal } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';
import { field, heading, iconQuiet, label, overline, quiet, small } from '../ui';

export default function RoleFile({ open, roleId, held, copy, act, onClose }: { open: OpenRehearsal; roleId: string; /** Sentences of the card this character is not told. */ held: readonly string[]; copy: RehearsalCopy; act: (work: () => Promise<unknown>) => void; onClose: () => void }) {
  const { rehearsal, live, session } = open, role = rehearsal.setup.roles.find(({ id }) => id === roleId), [ideas, setIdeas] = useState<VoiceIdea[]>([]), [fact, setFact] = useState('');
  if (!role) return null;
  const change = (patch: Partial<Role>) => void editRehearsal(rehearsal.id, (row) => ({ setup: { ...row.setup, ...(patch.saw !== undefined ? { read: true } : {}), roles: row.setup.roles.map((other) => other.id === roleId ? { ...other, ...patch } : other) } }));
  const speech = (patch: Partial<Role['speech']>) => change({ speech: { ...role.speech, ...patch } });
  // Put right in other rehearsals, and in this one.
  const before = role.speech.corrected ?? [], here = rehearsal.corrections?.[roleId] ?? [];
  const how = (row: Memory) => [row.where, row.how === 'told' && row.by ? copy.told(row.by) : row.how === 'said' ? copy.saidIt : ''].filter(Boolean).join(', ');
  const text = (name: string, value: string, save: (value: string) => void, rows = 3) => (
    <label className={label} key={`${roleId}:${name}`}>{name}<textarea className={field} rows={rows} defaultValue={value} onBlur={(event) => { if (event.target.value !== value) save(event.target.value); }} /></label>
  );
  return (
    <div className="space-y-3 p-3 text-[11px] text-text-muted" data-testid="rehearsal-file">
      <header className="flex items-center gap-1"><button type="button" className={iconQuiet} aria-label={copy.close} title={copy.close} onClick={onClose}><ArrowLeft size={15} aria-hidden="true" /></button><b className={heading}>{role.name}</b></header>
      {text(copy.self, role.self, (self) => change({ self }), 6)}
      {held.length > 0 && <details><summary className="cursor-pointer text-text-dim">{copy.heldBack}: {held.length}</summary><ul className="mt-1 space-y-1">{held.map((row) => <li key={row}>{row}</li>)}</ul></details>}
      {text(copy.speech, role.speech.description, (description) => speech({ description }))}
      <section>
        <h3 className={overline}>{copy.samples}</h3>
        {role.speech.samples.length ? <ul className="mt-1 space-y-1">{role.speech.samples.map((line, index) => <li key={`${index}:${line}`} className="flex items-start gap-1"><span className="min-w-0 flex-1 font-serif text-xs text-text-primary">{line}</span><Out copy={copy} onClick={() => speech({ samples: role.speech.samples.filter((_, at) => at !== index) })} /></li>)}</ul> : <p>{copy.noSamples}</p>}
        {role.speech.exchange?.length ? <details><summary className="cursor-pointer text-text-dim">{copy.exchange}</summary><ul className="mt-1 space-y-1">{role.speech.exchange.map(({ by, text: said }, index) => <li key={index} className="font-serif text-xs text-text-primary"><span><i className="font-sans text-[11px] not-italic text-text-dim">{by ?? role.name}</i> —{said}</span></li>)}</ul><button type="button" className={quiet} onClick={() => speech({ exchange: undefined })}>{copy.remove2}</button></details> : null}
        {!role.speech.samples.length && <button type="button" className={small} disabled={live.phase !== 'idle'} onClick={() => act(async () => setIdeas(await session.voices(roleId)))}>{live.phase === 'preparing' ? <span className="animate-pulse">{copy.findVoice}</span> : copy.findVoice}</button>}
        {ideas.map((idea) => <div key={idea.name} className="mt-2 space-y-1 rounded-md border border-border p-2"><b className="text-text-primary">{idea.name}</b><p>{idea.how}</p>{idea.lines.slice(0, 3).map((line) => <p key={line} className="font-serif text-xs text-text-primary">—{line}</p>)}<button type="button" className={small} onClick={() => { speech({ description: idea.how, samples: idea.lines }); setIdeas([]); }}>{copy.useVoice}</button></div>)}
      </section>
      {(before.length > 0 || here.length > 0) && <section>
        <h3 className={overline}>{copy.corrected}</h3>
        <ul className="mt-1 space-y-1">
          {before.map((row, index) => <li key={`b${index}`} className="flex items-start gap-1"><span className="min-w-0 flex-1 font-serif text-xs text-text-primary">{row.to}<small className="block font-sans text-[10px] text-text-dim">{copy.wasSaid(row.from)}</small></span><Out copy={copy} onClick={() => speech({ corrected: before.filter((_, at) => at !== index) })} /></li>)}
          {here.map((row, index) => <li key={`h${index}`} className="flex items-start gap-1"><span className="min-w-0 flex-1 font-serif text-xs text-text-primary">{row.to}<small className="block font-sans text-[10px] text-text-dim">{copy.wasSaid(row.from)}</small></span><Out copy={copy} onClick={() => void editRehearsal(rehearsal.id, (now) => ({ corrections: { ...now.corrections, [roleId]: (now.corrections?.[roleId] ?? []).filter(({ from, to }) => from !== row.from || to !== row.to) } }))} /></li>)}
        </ul>
      </section>}
      {rehearsal.setup.roles.filter(({ id }) => id !== roleId).map((other) => text(`${copy.regards}: ${other.name}`, role.regards[other.id] ?? '', (value) => change({ regards: { ...role.regards, [other.id]: value } }), 2))}
      <section>
        <h3 className={overline}>{copy.memory}</h3>
        <ul className="mt-1 space-y-1">{role.memory.map((row, index) => <li key={`${index}:${row.text}`} className="flex items-start gap-1"><span className="min-w-0 flex-1 text-text-primary">{row.text}{how(row) && <small className="block text-[10px] text-text-dim">{how(row)}</small>}</span><Out copy={copy} onClick={() => change({ memory: role.memory.filter((_, at) => at !== index) })} /></li>)}</ul>
        <form className="mt-1" onSubmit={(event) => { event.preventDefault(); if (!fact.trim()) return; change({ memory: [...role.memory, { text: fact.trim(), how: 'learnt' }] }); setFact(''); }}><input className={field} value={fact} placeholder={copy.memoryAdd} aria-label={copy.memoryAdd} onChange={(event) => setFact(event.target.value)} /></form>
      </section>
      {text(copy.saw, role.saw, (saw) => change({ saw }), 5)}
    </div>
  );
}

const Out = ({ copy, onClick }: { copy: RehearsalCopy; onClick: () => void }) => <button type="button" className={iconQuiet} aria-label={copy.remove2} title={copy.remove2} onClick={onClick}><X size={13} aria-hidden="true" /></button>;
