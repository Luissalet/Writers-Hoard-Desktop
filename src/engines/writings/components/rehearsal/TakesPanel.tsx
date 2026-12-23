// The takes of a scene, where each one parts from the others and how it came out.
import { useMemo, useState } from 'react';
import { Columns2, X } from 'lucide-react';
import { toast } from '@/components/common/toast';
import { apart, figuresOf } from '@/engines/writings/rehearsal/measure';
import { forkOf, pathTo, turnsOf } from '@/engines/writings/rehearsal/tree';
import type { Beat } from '@/engines/writings/rehearsal/types';
import { chooseTake, dropTake, editRehearsal, renameTake } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';
import { field, iconQuiet, label, overline, quiet } from '../ui';

const pct = (share: number): string => `${Math.round(share * 100)} %`;

export default function TakesPanel({ open, copy, act, against, onAgainst, onChoose }: { open: OpenRehearsal; copy: RehearsalCopy; /** The take being read beside this one. */ against: string | null; onAgainst: (take: string | null) => void; act: (work: () => Promise<unknown>) => void; onChoose: (beat: string) => void }) {
  const { rehearsal, beats, path, take, live, session } = open, turns = turnsOf(path), remarks = turns.flatMap(({ id, role, remark }, index) => remark ? [{ id, n: index + 1, name: open.names[role ?? ''] ?? '', remark }] : []), [naming, setNaming] = useState<string | null>(null);
  const figures = useMemo(() => figuresOf(rehearsal.setup, path), [rehearsal.setup, path]);
  const rows = useMemo(() => rehearsal.takes.map((row, index) => {
    // Each take is told against the earlier one it shares most with.
    const near = rehearsal.takes.slice(0, index).map((other) => ({ other, fork: forkOf(beats, row.head, other.head) })).sort((a, b) => b.fork.index - a.fork.index)[0];
    const own = pathTo(beats, row.head), from = near ? turnsOf(own.slice(0, near.fork.index)).length + 1 : 0, far = near ? apart(beats, row.head, near.other.head) : null;
    return { row, turns: turnsOf(own).length, cut: own.some(({ kind }) => kind === 'cut'), near: near?.other.name, from, far };
  }), [beats, rehearsal.takes]);
  const drop = (id: string, name: string) => {
    const before = { takes: rehearsal.takes, active: rehearsal.active };
    void dropTake(rehearsal.id, id).then(() => toast.withAction('info', copy.dropped(name), { label: copy.undo, onAction: async () => { await editRehearsal(rehearsal.id, () => before); } }));
  };
  const measures: Array<[string, string]> = [
    [copy.measures.blind, figures.blind ? pct(figures.blind.accuracy) : copy.measures.few], [copy.measures.leaks, String(figures.leaks.length)], [copy.measures.repeated, pct(figures.repeated)],
    ...(figures.answered !== null ? [[copy.measures.answered, pct(figures.answered)] as [string, string]] : []), [copy.measures.silent, String(turnsOf(path).filter(({ says }) => !says).length)], [copy.measures.cuts, String(figures.cutIns)], [copy.measures.returned, String(figures.returned)],
  ];
  return (
    <div className="space-y-4 p-3" data-testid="rehearsal-takes">
      <ul className="space-y-1">
        {rows.map(({ row, turns, cut, near, from, far }) => (
          <li key={row.id} className="flex flex-wrap items-center gap-1">
            {naming === row.id ? <input className={`${field} flex-1`} autoFocus defaultValue={row.name} aria-label={copy.rename} onBlur={(event) => { void renameTake(rehearsal.id, row.id, event.target.value); setNaming(null); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.stopPropagation(); setNaming(null); } }} />
              : <button type="button" className={`flex min-w-0 flex-1 items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition hover:bg-elevated ${row.id === take.id ? 'bg-elevated font-semibold text-accent-gold' : 'text-text-primary'}`} aria-pressed={row.id === take.id} title={copy.rename} onClick={() => void chooseTake(rehearsal.id, row.id)} onDoubleClick={() => setNaming(row.id)}><span className="truncate">{row.name}</span><small className="shrink-0 text-[10px] font-normal text-text-dim">{copy.turns(turns)}{cut ? `, ${copy.cutAt}` : ''}</small></button>}
            {row.id !== take.id && <button type="button" className={iconQuiet} aria-pressed={against === row.id} aria-label={`${copy.compare}: ${row.name}`} title={copy.compare} onClick={() => onAgainst(against === row.id ? null : row.id)}><Columns2 size={14} aria-hidden="true" /></button>}
            {rows.length > 1 && <button type="button" className={iconQuiet} aria-label={copy.drop} title={copy.drop} onClick={() => drop(row.id, row.name)}><X size={13} aria-hidden="true" /></button>}
            {near && row.id === take.id && <p className="basis-full px-2 text-[10px] text-text-dim">{copy.since(from, near)}{far !== null && `. ${copy.same(Math.round(far * 100), near)}`}</p>}
          </li>
        ))}
      </ul>
      {(turns.length > 3 || live.reading) && <section className="space-y-1">
        <h3 className={overline}>{copy.faultsTitle}</h3>
        {remarks.map(({ id, n, name, remark }) => <button key={id} type="button" className="block w-full rounded-md px-2 py-1 text-left text-[11px] text-text-muted hover:bg-elevated hover:text-text-primary" onClick={() => onChoose(id)}><b className="text-text-primary">{n}. {name}</b> {remark}</button>)}
        {live.reading ? <p role="status" className="text-[11px] text-text-dim"><span className="animate-pulse">{copy.rereading}</span></p> : <button type="button" className={quiet} disabled={live.phase !== 'idle'} onClick={() => act(() => session.reread())}>{copy.reread}</button>}
      </section>}
      {turns.length > 1 && <section className="space-y-1">
        <h3 className={overline}>{copy.figures}</h3>
        <dl className="rounded-lg bg-deep p-2 text-[11px]">{measures.map(([name, value]) => <div key={name} className="flex justify-between gap-3 py-0.5"><dt className="text-text-dim">{name}</dt><dd className="text-right text-text-primary">{value}</dd></div>)}</dl>
        <Tension path={path} title={copy.tension} />
      </section>}
      <label className={label}><span>{copy.banned}</span>
        <textarea key={rehearsal.id} className={field} rows={2} placeholder={copy.bannedHint} defaultValue={(rehearsal.banned ?? []).join(', ')} onBlur={(event) => { const banned = event.target.value.split(/[,;\n]/).map((word) => word.trim()).filter(Boolean); void editRehearsal(rehearsal.id, () => ({ banned })); }} />
      </label>
    </div>
  );
}

/** How tight the scene is turn by turn, as the director reads it. */
function Tension({ path, title }: { path: readonly Beat[]; title: string }) {
  const points = path.flatMap((beat, index) => beat.tension !== undefined ? [{ x: index, y: beat.tension }] : []);
  if (points.length < 2) return null;
  const from = points[0].x, width = Math.max(1, points[points.length - 1].x - from), at = ({ x, y }: { x: number; y: number }) => `${((x - from) / width * 100).toFixed(1)},${(38 - y * 3.6).toFixed(1)}`;
  return <figure className="pt-1"><figcaption className="text-[11px] text-text-dim">{title}</figcaption><svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" className="mt-1 h-11 w-full border-b border-border text-accent-gold" aria-label={`${title}: ${points.map(({ y }) => y).join(', ')}`}><polyline fill="none" stroke="currentColor" strokeWidth={1.5} points={points.map(at).join(' ')} vectorEffect="non-scaling-stroke" /></svg></figure>;
}
