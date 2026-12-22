// Somebody's file: the whole of what is sent when it is their turn. What the
// author changes here is what the character knows from the next turn on.
import { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import type { VoiceIdea } from '@/engines/writings/rehearsal/engine';
import type { Memory, Role } from '@/engines/writings/rehearsal/types';
import { editRehearsal } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';

export default function RoleFile({ open, roleId, held, copy, act, onClose }: { open: OpenRehearsal; roleId: string; /** Sentences of the card this character is not told. */ held: readonly string[]; copy: RehearsalCopy; act: (work: () => Promise<unknown>) => void; onClose: () => void }) {
  const { rehearsal, live, session } = open, role = rehearsal.setup.roles.find(({ id }) => id === roleId), [ideas, setIdeas] = useState<VoiceIdea[]>([]), [fact, setFact] = useState('');
  if (!role) return null;
  const change = (patch: Partial<Role>) => void editRehearsal(rehearsal.id, (row) => ({ setup: { ...row.setup, ...(patch.saw !== undefined ? { read: true } : {}), roles: row.setup.roles.map((other) => other.id === roleId ? { ...other, ...patch } : other) } }));
  const speech = (patch: Partial<Role['speech']>) => change({ speech: { ...role.speech, ...patch } });
  // Put right in other rehearsals, and in this one.
  const before = role.speech.corrected ?? [], here = rehearsal.corrections?.[roleId] ?? [];
  const how = (row: Memory) => [row.where, row.how === 'told' && row.by ? copy.told(row.by) : row.how === 'said' ? copy.saidIt : ''].filter(Boolean).join(', ');
  const text = (label: string, value: string, save: (value: string) => void, rows = 3) => (
    <label className="wh-label" key={`${roleId}:${label}`}>{label}<textarea className="h-campo" rows={rows} defaultValue={value} onBlur={(event) => { if (event.target.value !== value) save(event.target.value); }} /></label>
  );
  return (
    <div className="wh-reh-file" data-testid="rehearsal-file">
      <header><button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={copy.close} title={copy.close} onClick={onClose}><ArrowLeft size={15} aria-hidden="true" /></button><b>{role.name}</b></header>
      {text(copy.self, role.self, (self) => change({ self }), 6)}
      {held.length > 0 && <details><summary>{copy.heldBack}: {held.length}</summary><ul>{held.map((row) => <li key={row}>{row}</li>)}</ul></details>}
      {text(copy.speech, role.speech.description, (description) => speech({ description }))}
      <section>
        <h3>{copy.samples}</h3>
        {role.speech.samples.length ? <ul>{role.speech.samples.map((line, index) => <li key={`${index}:${line}`}><span data-look="content">{line}</span><Out copy={copy} onClick={() => speech({ samples: role.speech.samples.filter((_, at) => at !== index) })} /></li>)}</ul> : <p>{copy.noSamples}</p>}
        {role.speech.exchange?.length ? <details><summary>{copy.exchange}</summary><ul>{role.speech.exchange.map(({ by, text: said }, index) => <li key={index}><span data-look="content"><i>{by ?? role.name}</i> —{said}</span></li>)}</ul><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => speech({ exchange: undefined })}>{copy.remove2}</button></details> : null}
        {!role.speech.samples.length && <button type="button" className="h-btn h-btn-s" disabled={live.phase !== 'idle'} onClick={() => act(async () => setIdeas(await session.voices(roleId)))}>{live.phase === 'preparing' ? <span className="h-carga">{copy.findVoice}</span> : copy.findVoice}</button>}
        {ideas.map((idea) => <div key={idea.name} className="wh-reh-idea"><b>{idea.name}</b><p>{idea.how}</p>{idea.lines.slice(0, 3).map((line) => <p key={line} data-look="content">—{line}</p>)}<button type="button" className="h-btn h-btn-s" onClick={() => { speech({ description: idea.how, samples: idea.lines }); setIdeas([]); }}>{copy.useVoice}</button></div>)}
      </section>
      {(before.length > 0 || here.length > 0) && <section>
        <h3>{copy.corrected}</h3>
        <ul>
          {before.map((row, index) => <li key={`b${index}`}><span data-look="content">{row.to}<small>{copy.wasSaid(row.from)}</small></span><Out copy={copy} onClick={() => speech({ corrected: before.filter((_, at) => at !== index) })} /></li>)}
          {here.map((row, index) => <li key={`h${index}`}><span data-look="content">{row.to}<small>{copy.wasSaid(row.from)}</small></span><Out copy={copy} onClick={() => void editRehearsal(rehearsal.id, (now) => ({ corrections: { ...now.corrections, [roleId]: (now.corrections?.[roleId] ?? []).filter(({ from, to }) => from !== row.from || to !== row.to) } }))} /></li>)}
        </ul>
      </section>}
      {rehearsal.setup.roles.filter(({ id }) => id !== roleId).map((other) => text(`${copy.regards}: ${other.name}`, role.regards[other.id] ?? '', (value) => change({ regards: { ...role.regards, [other.id]: value } }), 2))}
      <section>
        <h3>{copy.memory}</h3>
        <ul>{role.memory.map((row, index) => <li key={`${index}:${row.text}`}><span>{row.text}{how(row) && <small>{how(row)}</small>}</span><Out copy={copy} onClick={() => change({ memory: role.memory.filter((_, at) => at !== index) })} /></li>)}</ul>
        <form onSubmit={(event) => { event.preventDefault(); if (!fact.trim()) return; change({ memory: [...role.memory, { text: fact.trim(), how: 'learnt' }] }); setFact(''); }}><input className="h-campo" value={fact} placeholder={copy.memoryAdd} aria-label={copy.memoryAdd} onChange={(event) => setFact(event.target.value)} /></form>
      </section>
      {text(copy.saw, role.saw, (saw) => change({ saw }), 5)}
    </div>
  );
}

const Out = ({ copy, onClick }: { copy: RehearsalCopy; onClick: () => void }) => <button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={copy.remove2} title={copy.remove2} onClick={onClick}><X size={13} aria-hidden="true" /></button>;
