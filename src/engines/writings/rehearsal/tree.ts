// The way through the tree of beats, and what is true at the end of it.
import { hash } from './text';
import type { Beat, Rehearsal, Setup, Take } from './types';

/** From the first beat to `head`, in order. */
export function pathTo(beats: ReadonlyMap<string, Beat> | readonly Beat[], head: string | null): Beat[] {
  const byId = beats instanceof Map ? beats : new Map((beats as readonly Beat[]).map((beat) => [beat.id, beat]));
  const out: Beat[] = [];
  const seen = new Set<string>();
  for (let id = head; id && !seen.has(id);) {
    const beat = byId.get(id);
    if (!beat) break;
    seen.add(id);
    out.push(beat);
    id = beat.parent;
  }
  return out.reverse();
}

export const childrenOf = (beats: readonly Beat[], parent: string | null): Beat[] =>
  beats.filter((beat) => beat.parent === parent).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

/** The other ways this same moment was played, oldest first, this one included. */
export const siblingsOf = (beats: readonly Beat[], beat: Beat): Beat[] => childrenOf(beats, beat.parent);

/** The end of the branch a beat belongs to, following the newest child each time. */
export function tipFrom(beats: readonly Beat[], id: string): string {
  let at = id;
  for (let guard = 0; guard <= beats.length; guard++) {
    const next = childrenOf(beats, at).at(-1);
    if (!next) return at;
    at = next.id;
  }
  return at;
}

export function takeOf(rehearsal: Pick<Rehearsal, 'takes' | 'active'>, id = rehearsal.active): Take {
  return rehearsal.takes.find((take) => take.id === id) ?? rehearsal.takes[0];
}

/** Where two takes part ways: the last beat they share, and how many each has from there. */
export function forkOf(beats: readonly Beat[], a: string | null, b: string | null): { shared: string | null; index: number; left: number; right: number } {
  const x = pathTo(beats, a), y = pathTo(beats, b);
  let n = 0;
  while (n < x.length && n < y.length && x[n].id === y[n].id) n++;
  return { shared: n ? x[n - 1].id : null, index: n, left: x.length - n, right: y.length - n };
}

/** Whoever says “I” in the author's words, by name. */
export const selfOf = ({ teller, roles }: Pick<Setup, 'teller' | 'roles'>): string | undefined => teller.person === 'first' ? roles.find(({ id }) => id === teller.roleId)?.name : undefined;

export interface Stage {
  /** Who is in the room, by role id. */
  present: Set<string>;
  wants: Record<string, string>;
  hides: Record<string, string>;
  /** What the author has told each one, still in force. */
  notes: Record<string, string[]>;
  /** Where each one is and what they hold, as last seen. */
  room: Record<string, string>;
  tension: number;
  /** Cards waiting for each one. */
  push: Record<string, string>;
  /** Turns played, silences included. */
  turns: number;
  cut: Beat | null;
}

export function stageAt(setup: Setup, path: readonly Beat[]): Stage {
  const stage: Stage = {
    present: new Set(setup.roles.filter((role) => !role.away).map((role) => role.id)),
    wants: Object.fromEntries(setup.roles.map((role) => [role.id, role.wants])),
    hides: Object.fromEntries(setup.roles.map((role) => [role.id, role.hides])),
    notes: Object.fromEntries(setup.roles.map((role) => [role.id, []])),
    room: Object.fromEntries(setup.roles.flatMap((role) => role.at ? [[role.id, role.at]] : [])),
    tension: 2, push: {}, turns: 0, cut: null,
  };
  for (const beat of path) {
    const { role } = beat;
    if (beat.kind === 'turn') { stage.turns++; if (role) delete stage.push[role]; }
    if (beat.kind === 'enter' && role) stage.present.add(role);
    if (beat.kind === 'exit' && role) { stage.present.delete(role); delete stage.room[role]; }
    if (beat.kind === 'note' && beat.text) for (const id of role ? [role] : Object.keys(stage.notes)) stage.notes[id] = [...stage.notes[id], beat.text];
    if (beat.kind === 'goal' && role) {
      if (beat.wants !== undefined) stage.wants[role] = beat.wants;
      if (beat.hides !== undefined) stage.hides[role] = beat.hides;
    }
    if (beat.tension !== undefined) stage.tension = beat.tension;
    if (beat.room) stage.room = { ...stage.room, ...beat.room };
    if (beat.push) stage.push = { ...stage.push, ...beat.push };
    stage.cut = beat.kind === 'cut' ? beat : stage.cut;
  }
  return stage;
}

/** Who was in the room at each beat of the way, before it happened. */
export function presenceAlong(setup: Setup, path: readonly Beat[]): Array<Set<string>> {
  const here = new Set(setup.roles.filter((role) => !role.away).map((role) => role.id));
  return path.map((beat) => {
    const now = new Set(here);
    if (beat.kind === 'enter' && beat.role) { here.add(beat.role); now.add(beat.role); }
    if (beat.kind === 'exit' && beat.role) here.delete(beat.role);
    return now;
  });
}

/**
 * Turns of any take put right after one of this way. What came next is copied
 * behind them, so whichever take they were in keeps its own. `same` says which
 * beat each copy stands for.
 */
export function spliced(path: readonly Beat[], after: string, picked: readonly Beat[], fresh: () => string, now: number): { beats: Beat[]; same: Map<string, string> } {
  const at = path.findIndex(({ id }) => id === after), same = new Map<string, string>(), out: Beat[] = [];
  const add = (beat: Beat) => { const id = fresh(); out.push({ ...beat, id, parent: out.at(-1)?.id ?? after, at: now + out.length }); return id; };
  if (at < 0) return { beats: out, same };
  // Where everybody was, the tension and what a reader said of it belong to the place they come from.
  for (const beat of picked) {
    const turn = { ...beat };
    for (const key of ['room', 'push', 'tension', 'remark', 'spare'] as const) delete turn[key];
    add(turn);
  }
  const last = out.at(-1)?.id;
  for (const beat of path.slice(at + 1)) same.set(beat.id, add(beat.kind === 'cut' && beat.keep ? { ...beat, keep: beat.keep === after && last ? last : same.get(beat.keep) ?? beat.keep } : beat));
  return { beats: out, same };
}

export const isTurn = (beat: Beat): boolean => beat.kind === 'turn';
export const turnsOf = (path: readonly Beat[]): Beat[] => path.filter(isTurn);

/** The beats of a take that go to the chapter: up to where it was cut, without the ones left out. */
export function keptBeats(path: readonly Beat[], take?: Pick<Take, 'out'>): Beat[] {
  const cut = path.find((beat) => beat.kind === 'cut');
  const until = cut?.keep ? path.findIndex((beat) => beat.id === cut.keep) + 1 : cut ? path.indexOf(cut) : path.length;
  const out = new Set(take?.out ?? []);
  return path.slice(0, until || path.length).filter((beat) => beat.kind !== 'cut' && beat.kind !== 'note' && beat.kind !== 'goal' && !out.has(beat.id));
}

/** What a set of turns says and does, to know later whether it is still the same. */
export const markOf = (kept: readonly Beat[]): string => String(hash(kept.map(({ role, says, does, unsaid, text, others }) => [role, says, does, unsaid, text, ...Object.values(others ?? {}).map((row) => row.does)].join('|')).join('\n')));
