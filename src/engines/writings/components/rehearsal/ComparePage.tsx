// Two takes read side by side from where they part. A turn of either can be
// picked up here and put after another one back in the scene.
import { keptBeats, markOf, pathTo } from '@/engines/writings/rehearsal/tree';
import type { Beat, Take } from '@/engines/writings/rehearsal/types';
import { happening, lineAsWritten } from '@/engines/writings/rehearsal/wall';
import { chooseTake } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';
import { heading, small } from '../ui';

interface Props { open: OpenRehearsal; against: string; copy: RehearsalCopy; picked: readonly string[]; onPick: (ids: readonly string[]) => void; onClose: () => void }

export default function ComparePage({ open, against, copy, picked, onPick, onClose }: Props) {
  const { rehearsal, beats, take, names } = open, other = rehearsal.takes.find(({ id }) => id === against);
  if (!other) return null;
  // Told as they would go to the chapter, and held against each other by what is said and done: a turn put in from another take is the same turn.
  const read = (row: Take) => keptBeats(pathTo(beats, row.head), row), mine = read(take), theirs = read(other);
  let same = 0;
  while (same < mine.length && same < theirs.length && markOf([mine[same]]) === markOf([theirs[same]])) same++;
  const line = (beat: Beat) => beat.kind !== 'turn'
    ? <li key={beat.id} className="px-2 py-1 font-serif text-sm text-text-primary"><p>{beat.text ? happening(beat.text) : beat.kind === 'enter' ? copy.enters(names[beat.role ?? ''] ?? '') : copy.leaves(names[beat.role ?? ''] ?? '')}</p></li>
    : <li key={beat.id}><button type="button" className={`block w-full rounded-md px-2 py-1.5 text-left font-serif text-sm text-text-primary transition hover:bg-elevated ${picked.includes(beat.id) ? 'bg-elevated' : ''}`} aria-pressed={picked.includes(beat.id)} title={picked.includes(beat.id) ? copy.putDown : copy.pickUp} onClick={() => onPick(picked.includes(beat.id) ? picked.filter((id) => id !== beat.id) : [...picked, beat.id])}>
      <b className="block font-sans text-[11px] font-semibold text-text-dim">{names[beat.role ?? '']}</b>
      {beat.does && <span className="block text-text-muted first-letter:uppercase">{beat.does}</span>}
      {beat.says && <span className="block">{/^[—–-]/.test(beat.says.trim()) ? '' : '—'}{lineAsWritten(beat)}</span>}
      {!beat.says && !beat.does && <span className="block text-text-muted">{copy.silent}</span>}
      {picked.includes(beat.id) && <small className="block font-sans text-[10px] font-semibold text-accent-gold">{copy.picked}</small>}
    </button></li>;
  return (
    <article className="grid gap-x-6 gap-y-4 p-4 @xl:grid-cols-2 @xl:p-6" data-testid="rehearsal-compare" aria-label={copy.compare}>
      {same > 0 && <div className="border-b border-border pb-3 @xl:col-span-2"><p className="text-[11px] text-text-dim">{copy.shared(mine.slice(0, same).filter(({ kind }) => kind === 'turn').length)}</p><ol>{line(mine[same - 1])}</ol></div>}
      {[{ row: take, rows: mine }, { row: other, rows: theirs }].map(({ row, rows }) => (
        <section key={row.id} aria-label={row.name}>
          <header className="mb-2 flex items-center justify-between gap-2"><b className={heading}>{row.name}</b><button type="button" className={small} onClick={() => { void chooseTake(rehearsal.id, row.id); onClose(); }}>{copy.keepTake}</button></header>
          {rows.length > same ? <ol>{rows.slice(same).map(line)}</ol> : <p className="text-[11px] text-text-dim">{copy.nothingMore}</p>}
        </section>
      ))}
    </article>
  );
}
