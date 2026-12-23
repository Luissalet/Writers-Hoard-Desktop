// A rehearsal as the rest of the family sees it: one more thing of this app,
// with a line that says how it stands, and the scene as anybody in the stalls
// would tell it. What the characters keep to themselves stays here.
import { db } from '@/db';
import { pathTo, keptBeats, takeOf, turnsOf } from '@/engines/writings/rehearsal/tree';
import type { Beat, Rehearsal } from '@/engines/writings/rehearsal/types';
import { deed, happening, lineAsWritten, namesOf } from '@/engines/writings/rehearsal/wall';
import { beatsOf } from './store';

export interface RehearsalCard { row: Rehearsal; line: string; turns: number }

export async function rehearsalCard(row: Rehearsal): Promise<RehearsalCard> {
  const turns = turnsOf(pathTo(await beatsOf(row.id), takeOf(row).head)).length, es = row.setup.lang === 'es', takes = row.takes.length;
  const line = [
    turns ? es ? `${turns} ${turns === 1 ? 'turno' : 'turnos'}` : `${turns} ${turns === 1 ? 'turn' : 'turns'}` : es ? 'sin empezar' : 'not begun',
    takes > 1 ? es ? `${takes} tomas` : `${takes} takes` : '', row.setup.place.replace(/[.\s]+$/, ''),
  ].filter(Boolean).join(', ');
  return { row, line, turns };
}

/** The take on show: the author's opening, then who does and says what. */
export async function rehearsalMarkdown(id: string): Promise<{ title: string; text: string; scene: string } | null> {
  const row = await db.rehearsals.get(id);
  if (!row) return null;
  const take = takeOf(row), names = namesOf(row.setup), es = row.setup.lang === 'es', dash = (line: string) => es ? `—${line}` : `“${line}”`;
  const told = (beat: Beat): string => {
    const name = names[beat.role ?? ''] ?? '';
    if (beat.kind !== 'turn') return `*${beat.text ? happening(beat.text) : beat.kind === 'enter' ? es ? `${name} entra.` : `${name} comes in.` : es ? `${name} sale.` : `${name} leaves.`}*`;
    const meanwhile = Object.entries(beat.others ?? {}).flatMap(([other, { does }]) => does ? [deed(names[other], does)] : []);
    return [`**${name}.**`, beat.does && `*${deed(name, beat.does)}*`, beat.says ? dash(lineAsWritten(beat)) : beat.does ? '' : `*${es ? 'No dice nada.' : 'Says nothing.'}*`, meanwhile.length && `*${meanwhile.join(' ')}*`].filter(Boolean).join(' ');
  };
  const scene = keptBeats(pathTo(await beatsOf(id), take.head), take).map(told).join('\n\n');
  return { title: row.title, scene, text: `# ${row.title}\n\n${[row.setup.opening.split(/\n+/).join('\n\n'), scene].filter((part) => part.trim()).join('\n\n')}\n` };
}
