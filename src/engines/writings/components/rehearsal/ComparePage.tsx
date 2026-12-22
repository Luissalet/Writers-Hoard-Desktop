// Two takes read side by side from where they part. A turn of either can be
// picked up here and put after another one back in the scene.
import { useLayoutEffect, useRef } from 'react';
import { keptBeats, markOf, pathTo } from '@/engines/writings/rehearsal/tree';
import type { Beat, Take } from '@/engines/writings/rehearsal/types';
import { happening, lineAsWritten } from '@/engines/writings/rehearsal/wall';
import { chooseTake } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';

interface Props { open: OpenRehearsal; against: string; copy: RehearsalCopy; picked: readonly string[]; onPick: (ids: readonly string[]) => void; onClose: () => void }

export default function ComparePage({ open, against, copy, picked, onPick, onClose }: Props) {
  const { rehearsal, beats, take, names } = open, page = useRef<HTMLElement>(null), other = rehearsal.takes.find(({ id }) => id === against);
  // From the top, wherever the scene had been left.
  useLayoutEffect(() => { const box = page.current?.closest('.wh-reh-scroll'); if (box) box.scrollTop = 0; }, [against]);
  if (!other) return null;
  // Told as they would go to the chapter, and held against each other by what is said and done: a turn put in from another take is the same turn.
  const read = (row: Take) => keptBeats(pathTo(beats, row.head), row), mine = read(take), theirs = read(other);
  let same = 0;
  while (same < mine.length && same < theirs.length && markOf([mine[same]]) === markOf([theirs[same]])) same++;
  const line = (beat: Beat) => beat.kind !== 'turn'
    ? <li key={beat.id} className="wh-reh-event"><p>{beat.text ? happening(beat.text) : beat.kind === 'enter' ? copy.enters(names[beat.role ?? ''] ?? '') : copy.leaves(names[beat.role ?? ''] ?? '')}</p></li>
    : <li key={beat.id}><button type="button" className="wh-reh-text" aria-pressed={picked.includes(beat.id)} title={picked.includes(beat.id) ? copy.putDown : copy.pickUp} onClick={() => onPick(picked.includes(beat.id) ? picked.filter((id) => id !== beat.id) : [...picked, beat.id])}>
      <b>{names[beat.role ?? '']}</b>
      {beat.does && <span className="wh-reh-does">{beat.does}</span>}
      {beat.says && <span className="wh-reh-says">{/^[—–-]/.test(beat.says.trim()) ? '' : '—'}{lineAsWritten(beat)}</span>}
      {!beat.says && !beat.does && <span className="wh-reh-does">{copy.silent}</span>}
      {picked.includes(beat.id) && <small className="wh-reh-mark">{copy.picked}</small>}
    </button></li>;
  return (
    <div className="wh-reh-page"><article ref={page} className="wh-reh-paper wh-reh-two" data-testid="rehearsal-compare" aria-label={copy.compare}>
      {same > 0 && <div className="wh-reh-shared"><p>{copy.shared(mine.slice(0, same).filter(({ kind }) => kind === 'turn').length)}</p><ol>{line(mine[same - 1])}</ol></div>}
      {[{ row: take, rows: mine }, { row: other, rows: theirs }].map(({ row, rows }) => (
        <section key={row.id} aria-label={row.name}>
          <header><b>{row.name}</b><button type="button" className="h-btn h-btn-s" onClick={() => { void chooseTake(rehearsal.id, row.id); onClose(); }}>{copy.keepTake}</button></header>
          {rows.length > same ? <ol>{rows.slice(same).map(line)}</ol> : <p>{copy.nothingMore}</p>}
        </section>
      ))}
    </article></div>
  );
}
