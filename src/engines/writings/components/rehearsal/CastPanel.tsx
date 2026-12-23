// Who is in the scene, what each one is after and what they keep quiet. The
// others never see this; the author does, and can change it as the scene goes.
import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import type { Beat, Role } from '@/engines/writings/rehearsal/types';
import { editRehearsal } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';
import { field, iconQuiet, quiet } from '../ui';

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
  const { rehearsal, path, stage, live, session } = open, started = path.some(({ kind }) => kind === 'turn'), [menu, setMenu] = useState<string | null>(null);
  const change = (role: Role, patch: { wants?: string; hides?: string }) => started
    ? session.interject({ kind: 'goal', role: role.id, ...patch })
    : editRehearsal(rehearsal.id, (row) => ({ setup: { ...row.setup, roles: row.setup.roles.map((other) => other.id === role.id ? { ...other, ...patch } : other) } }));
  return (
    <ul className="divide-y divide-border" data-testid="rehearsal-cast">
      {rehearsal.setup.roles.map((role) => {
        const here = stage.present.has(role.id), thinking = live.asking.includes(role.id) && !(role.id in live.ready), inner = lastInner(path, role.id);
        const pick = (run: () => void) => () => { setMenu(null); run(); };
        return (
          <li key={role.id} data-testid={`rehearsal-role-${role.id}`} className="space-y-1 p-3 text-[11px]">
            <div className="flex items-center gap-2">
              <button type="button" className={`min-w-0 truncate text-left text-xs font-semibold hover:text-accent-gold ${here ? 'text-text-primary' : 'text-text-dim'}`} onClick={() => onFile(role.id)}>{role.name}</button>
              {thinking ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-gold" role="status" aria-label={copy.thinking(role.name)} /> : !here ? <small className="text-[10px] text-text-dim">{path.length ? copy.out : copy.later2}</small> : null}
              <button type="button" className={`${iconQuiet} ml-auto`} aria-label={`${role.name}: ${copy.edit}`} aria-expanded={menu === role.id} onClick={() => setMenu(menu === role.id ? null : role.id)}><MoreHorizontal size={14} aria-hidden="true" /></button>
            </div>
            {menu === role.id && (
              <div className="flex flex-wrap gap-1 rounded-md bg-deep p-1">
                {here && <button type="button" className={quiet} disabled={live.phase === 'playing'} onClick={pick(() => act(() => session.play({ turns: 1, order: { roleId: role.id } })))}>{copy.floor}</button>}
                <button type="button" className={quiet} onClick={pick(() => onNote(role.id))}>{copy.modes.note}</button>
                <button type="button" className={quiet} onClick={pick(() => void session.interject({ kind: here ? 'exit' : 'enter', role: role.id }))}>{here ? copy.modes.exit : copy.modes.enter}</button>
                <button type="button" className={quiet} onClick={pick(() => onFile(role.id))}>{copy.file}</button>
              </div>
            )}
            <Line label={copy.wants} hint={copy.wantsHint} none={copy.noWant} value={stage.wants[role.id]} onSave={(wants) => void change(role, { wants })} copy={copy} />
            <Line label={copy.hides} hint={copy.hidesHint} none={copy.noSecret} value={stage.hides[role.id]} onSave={(hides) => void change(role, { hides })} copy={copy} />
            {here && stage.room[role.id] && <p className="px-1.5 text-text-muted"><span className="text-text-dim">{copy.at}</span> {stage.room[role.id]}</p>}
            {inner?.kept && <p className="px-1.5 text-text-muted"><span className="text-text-dim">{copy.kept}</span> {inner.kept}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** One line that turns into a field when it is pressed. */
function Line({ label: name, value, hint, none, onSave, copy }: { label: string; value: string; hint: string; /** Said when there is nothing. */ none: string; onSave: (value: string) => void; copy: RehearsalCopy }) {
  const [text, setText] = useState<string | null>(null);
  const save = () => { if (text !== null && text.trim() !== value) onSave(text.trim()); setText(null); };
  if (text !== null) return (
    <label className="block space-y-1 px-1.5 text-text-dim">
      <span>{name}</span>
      <textarea className={field} rows={2} autoFocus value={text} placeholder={hint} onChange={(event) => setText(event.target.value)} onBlur={save}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); save(); } if (event.key === 'Escape') { event.stopPropagation(); setText(null); } }} />
    </label>
  );
  return <button type="button" className="block w-full rounded px-1.5 py-0.5 text-left hover:bg-elevated" title={copy.edit} onClick={() => setText(value)}><span className="text-text-dim">{name}</span> <span className={value ? 'text-text-primary' : 'text-text-dim'}>{value || none}</span></button>;
}
