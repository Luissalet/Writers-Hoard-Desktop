// Who is in the scene, what each one is after and what they keep quiet. The
// others never see this; the author does, and can change it as the scene goes.
import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import type { Beat, Role } from '@/engines/writings/rehearsal/types';
import { editRehearsal } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';

interface Props { open: OpenRehearsal; copy: RehearsalCopy; act: (work: () => Promise<unknown>) => void; onFile: (roleId: string) => void; onNote: (roleId: string) => void }

/** What went through somebody in the last turn they lived. */
function lastInner(path: readonly Beat[], roleId: string): { noticed?: string; kept?: string } | null {
  for (let index = path.length - 1; index >= 0; index--) {
    const beat = path[index], row = beat.role === roleId ? beat.inner : beat.others?.[roleId];
    if (row?.kept || row?.noticed) return row;
  }
  return null;
}

export default function CastPanel({ open, copy, act, onFile, onNote }: Props) {
  const { rehearsal, path, stage, live, session } = open, started = path.some(({ kind }) => kind === 'turn');
  const change = (role: Role, patch: { wants?: string; hides?: string }) => started
    ? session.interject({ kind: 'goal', role: role.id, ...patch })
    : editRehearsal(rehearsal.id, (row) => ({ setup: { ...row.setup, roles: row.setup.roles.map((other) => other.id === role.id ? { ...other, ...patch } : other) } }));
  return (
    <ul className="wh-reh-cast">
      {rehearsal.setup.roles.map((role) => {
        const here = stage.present.has(role.id), thinking = live.asking.includes(role.id) && !(role.id in live.ready), urge = live.ready[role.id], inner = lastInner(path, role.id);
        return (
          <li key={role.id} data-out={!here || undefined} data-testid={`rehearsal-role-${role.id}`}>
            <header>
              <button type="button" className="wh-reh-name" onClick={() => onFile(role.id)}>{role.name}</button>
              {thinking ? <span className="h-carga" aria-label={copy.thinking(role.name)} /> : urge !== undefined && live.phase === 'playing' ? <span className="wh-reh-urge" aria-hidden="true" style={{ ['--v' as string]: urge / 10 }} /> : !here ? <small>{path.length ? copy.out : copy.later2}</small> : null}
              <RoleMenu role={role} here={here} {...{ open, copy, act, onFile, onNote }} />
            </header>
            <Line label={copy.wants} hint={copy.wantsHint} none={copy.noWant} value={stage.wants[role.id]} onSave={(wants) => void change(role, { wants })} copy={copy} />
            <Line label={copy.hides} hint={copy.hidesHint} none={copy.noSecret} value={stage.hides[role.id]} onSave={(hides) => void change(role, { hides })} copy={copy} />
            {here && stage.room[role.id] && <p><i>{copy.at}</i> {stage.room[role.id]}</p>}
            {inner?.kept && <p><i>{copy.kept}</i> {inner.kept}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** One line that turns into a field when it is pressed. */
export function Line({ label, value, hint, none, onSave, copy }: { label: string; value: string; hint: string; /** Said when there is nothing. */ none: string; onSave: (value: string) => void; copy: RehearsalCopy }) {
  const [text, setText] = useState<string | null>(null);
  const save = () => { if (text !== null && text.trim() !== value) onSave(text.trim()); setText(null); };
  if (text !== null) return (
    <label className="wh-reh-line">
      <i>{label}</i>
      <textarea className="h-campo" rows={2} autoFocus value={text} placeholder={hint} onChange={(event) => setText(event.target.value)} onBlur={save}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); save(); } if (event.key === 'Escape') { event.stopPropagation(); setText(null); } }} />
    </label>
  );
  return <button type="button" className="wh-reh-line" title={copy.edit} onClick={() => setText(value)}><i>{label}</i> <span data-empty={!value || undefined}>{value || none}</span></button>;
}

function RoleMenu({ role, here, open, copy, act, onFile, onNote }: { role: Role; here: boolean } & Props) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null), { session, live } = open;
  const pick = (run: () => void) => () => { setAt(null); run(); };
  return <>
    <button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={`${role.name}: ${copy.edit}`} aria-haspopup="menu" aria-expanded={at !== null} onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(); setAt(at ? null : { x: Math.min(box.left, window.innerWidth - 216), y: box.bottom + 4 }); }}><MoreHorizontal size={15} aria-hidden="true" /></button>
    {at && <>
      <div className="wh-reh-shade" onClick={() => setAt(null)} />
      <div className="h-menu h-suelto" role="menu" style={{ left: at.x, top: at.y }} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setAt(null); } }}>
        {here && <button type="button" role="menuitem" autoFocus className="h-fila" disabled={live.phase === 'playing'} onClick={pick(() => act(() => session.play({ turns: 1, order: { roleId: role.id } })))}>{copy.floor}</button>}
        <button type="button" role="menuitem" className="h-fila" onClick={pick(() => onNote(role.id))}>{copy.modes.note}</button>
        <button type="button" role="menuitem" className="h-fila" onClick={pick(() => void session.interject({ kind: here ? 'exit' : 'enter', role: role.id }))}>{here ? copy.modes.exit : copy.modes.enter}</button>
        <button type="button" role="menuitem" className="h-fila" onClick={pick(() => onFile(role.id))}>{copy.file}</button>
      </div>
    </>}
  </>;
}
