// Rehearsals in the project's database: one row each, and one per beat. A beat
// is only ever added or mended, so going back never loses a way already played.
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { forkOf, pathTo, spliced, takeOf, turnsOf } from '@/engines/writings/rehearsal/tree';
import type { Beat, Rehearsal, Setup, Spot, Take } from '@/engines/writings/rehearsal/types';
import { generateId } from '@/utils/idGenerator';

export interface BeatRow extends Beat { rehearsalId: string; projectId: string }
export interface RehearsalBundle { rehearsal: Rehearsal; beats: BeatRow[] }

export class RehearsalMissing extends Error {
  constructor(id: string) { super(`No rehearsal ${id}.`); this.name = 'RehearsalMissing'; }
}

const changed = (row: Pick<Rehearsal, 'id' | 'projectId'>) => notifyDataChanged({ source: 'other', projectId: row.projectId, table: 'rehearsals', entityId: row.id });
const spanish = (row: Pick<Rehearsal, 'setup'>) => row.setup.lang === 'es';
export const beatId = (): string => generateId('rbeat');

export interface NewRehearsal { projectId: string; writingId: string; eraId?: string; title: string; setup: Setup; spot: Spot }

export async function createRehearsal({ projectId, writingId, eraId, title, setup, spot }: NewRehearsal): Promise<Rehearsal> {
  const now = Date.now(), take: Take = { id: generateId('take'), name: spanish({ setup }) ? 'Toma 1' : 'Take 1', head: null, at: now };
  const row: Rehearsal = { id: generateId('reh'), projectId, writingId, ...(eraId ? { eraId } : {}), title: title.trim(), setup, takes: [take], active: take.id, spot, createdAt: now, updatedAt: now };
  await db.rehearsals.add(row);
  changed(row);
  return row;
}

export const findRehearsal = (id: string): Promise<Rehearsal | undefined> => db.rehearsals.get(id);
export async function getRehearsal(id: string): Promise<Rehearsal> {
  const row = await db.rehearsals.get(id);
  if (!row) throw new RehearsalMissing(id);
  return row;
}
export const beatsOf = async (id: string): Promise<Beat[]> => (await db.rehearsalBeats.where('rehearsalId').equals(id).toArray()).sort((a, b) => a.at - b.at);

/** The active take, or another one, from its first beat to its last. */
export async function readTake(id: string, takeId?: string): Promise<{ rehearsal: Rehearsal; beats: Beat[]; take: Take; path: Beat[] }> {
  const [rehearsal, beats] = await Promise.all([getRehearsal(id), beatsOf(id)]), take = takeOf(rehearsal, takeId);
  return { rehearsal, beats, take, path: pathTo(beats, take.head) };
}

export interface RehearsalSummary { id: string; title: string; writingId: string; cast: string[]; turns: number; takes: number; updatedAt: number; eraId?: string }
export async function listRehearsals(projectId: string, writingId?: string): Promise<RehearsalSummary[]> {
  const rows = (await db.rehearsals.where('projectId').equals(projectId).toArray()).filter((row) => !writingId || row.writingId === writingId).sort((a, b) => b.updatedAt - a.updatedAt);
  return Promise.all(rows.map(async (row) => ({
    id: row.id, title: row.title, writingId: row.writingId, cast: row.setup.roles.map(({ name }) => name), takes: row.takes.length, updatedAt: row.updatedAt, ...(row.eraId ? { eraId: row.eraId } : {}),
    turns: turnsOf(pathTo(await beatsOf(row.id), takeOf(row).head)).length,
  })));
}

/** Change the row in one go, on top of whatever it says now. */
export async function editRehearsal(id: string, change: (row: Rehearsal) => Partial<Rehearsal>): Promise<Rehearsal> {
  const next = await db.transaction('rw', db.rehearsals, async () => {
    const row = await getRehearsal(id), merged = { ...row, ...change(row), updatedAt: Date.now() };
    await db.rehearsals.put(merged);
    return merged;
  });
  changed(next);
  return next;
}

/** Put beats at the end of a take. The first one hangs from the take's head unless it says otherwise. */
export async function addBeats(id: string, beats: readonly Beat[], takeId?: string): Promise<Rehearsal> {
  if (!beats.length) return getRehearsal(id);
  const next = await db.transaction('rw', db.rehearsals, db.rehearsalBeats, async () => {
    const row = await getRehearsal(id), take = takeOf(row, takeId);
    await db.rehearsalBeats.bulkPut(beats.map((beat) => ({ ...beat, rehearsalId: id, projectId: row.projectId })));
    const merged = { ...row, takes: row.takes.map((other) => other.id === take.id ? { ...other, head: beats.at(-1)!.id } : other), updatedAt: Date.now() };
    await db.rehearsals.put(merged);
    return merged;
  });
  changed(next);
  return next;
}

/** Keep ways of playing a moment without moving the take. */
export async function keepWays(id: string, beats: readonly Beat[]): Promise<void> {
  const row = await getRehearsal(id);
  await db.rehearsalBeats.bulkPut(beats.map((beat) => ({ ...beat, rehearsalId: id, projectId: row.projectId })));
  await editRehearsal(id, () => ({}));
}

export async function mendBeat(id: string, beat: string, patch: Partial<Beat>): Promise<Beat> {
  const next = await db.transaction('rw', db.rehearsalBeats, async () => {
    const row = await db.rehearsalBeats.get(beat);
    if (!row || row.rehearsalId !== id) throw new RehearsalMissing(beat);
    const merged: BeatRow = { ...row, ...patch };
    for (const key of Object.keys(patch) as Array<keyof Beat>) if (patch[key] === undefined) delete merged[key];
    await db.rehearsalBeats.put(merged);
    return merged;
  });
  await editRehearsal(id, () => ({}));
  return next;
}

/**
 * Take the scene to another beat. Leaving one turn behind is the same take
 * trying again; leaving more keeps them as they were and opens a new take.
 */
export async function moveTo(id: string, head: string | null, beats?: readonly Beat[]): Promise<Rehearsal> {
  const all = beats ?? await beatsOf(id);
  return editRehearsal(id, (row) => {
    const take = takeOf(row), { left } = forkOf(all, take.head, head);
    const path = pathTo(all, take.head), lost = turnsOf(path.slice(path.length - left)).length;
    if (head === take.head) return {};
    if (lost <= 1) return { takes: row.takes.map((other) => other.id === take.id ? { ...other, head } : other) };
    const next: Take = { id: generateId('take'), name: nextName(row), head, at: Date.now() };
    return { takes: [...row.takes, next], active: next.id };
  });
}

function nextName(row: Rehearsal): string {
  const word = spanish(row) ? 'Toma' : 'Take', used = new Set(row.takes.map(({ name }) => name));
  let n = row.takes.length + 1;
  while (used.has(`${word} ${n}`)) n++;
  return `${word} ${n}`;
}
export async function openTake(id: string, head: string | null): Promise<Rehearsal> {
  return editRehearsal(id, (row) => { const take: Take = { id: generateId('take'), name: nextName(row), head, at: Date.now() }; return { takes: [...row.takes, take], active: take.id }; });
}
export const chooseTake = (id: string, takeId: string): Promise<Rehearsal> => editRehearsal(id, (row) => row.takes.some((take) => take.id === takeId) ? { active: takeId } : {});
export const renameTake = (id: string, takeId: string, name: string): Promise<Rehearsal> => editRehearsal(id, (row) => ({ takes: row.takes.map((take) => take.id === takeId ? { ...take, name: name.trim() || take.name } : take) }));
/** Put turns of any take after one of the active take, in the order given. Every other take stays as it was. */
export async function bringTurns(id: string, after: string, turns: readonly string[]): Promise<Beat[]> {
  const beats = await beatsOf(id), picked = turns.flatMap((turn) => beats.find((beat) => beat.id === turn && beat.kind === 'turn') ?? []);
  const { path } = await readTake(id), made = spliced(path, after, picked, beatId, Date.now());
  if (!picked.length || !made.beats.length) return [];
  await keepWays(id, made.beats);
  await editRehearsal(id, (row) => ({ takes: row.takes.map((take) => take.id === row.active ? { ...take, head: made.beats.at(-1)!.id, ...(take.out ? { out: [...take.out, ...take.out.flatMap((beat) => made.same.get(beat) ?? [])] } : {}) } : take) }));
  return made.beats.slice(0, picked.length);
}

/** Take a take off the list. Its beats stay where they are, so putting it back is putting back the row. */
export const dropTake = (id: string, takeId: string): Promise<Rehearsal> => editRehearsal(id, (row) => {
  if (row.takes.length < 2) return {};
  const takes = row.takes.filter((take) => take.id !== takeId);
  return { takes, active: row.active === takeId ? takes.at(-1)!.id : row.active };
});
/** Leave a beat of a take out of the chapter, or put it back in. */
export const leaveOut = (id: string, takeId: string, beat: string, out: boolean): Promise<Rehearsal> => editRehearsal(id, (row) => ({
  takes: row.takes.map((take) => take.id === takeId ? { ...take, out: out ? [...new Set([...(take.out ?? []), beat])] : (take.out ?? []).filter((other) => other !== beat) } : take),
}));

export async function removeRehearsal(id: string): Promise<RehearsalBundle> {
  const bundle = await db.transaction('rw', db.rehearsals, db.rehearsalBeats, async () => {
    const rehearsal = await getRehearsal(id), beats = await db.rehearsalBeats.where('rehearsalId').equals(id).toArray();
    await db.rehearsalBeats.where('rehearsalId').equals(id).delete();
    await db.rehearsals.delete(id);
    return { rehearsal, beats };
  });
  changed(bundle.rehearsal);
  return bundle;
}
export async function restoreRehearsal({ rehearsal, beats }: RehearsalBundle): Promise<void> {
  await db.transaction('rw', db.rehearsals, db.rehearsalBeats, async () => { await db.rehearsals.put(rehearsal); await db.rehearsalBeats.bulkPut(beats); });
  changed(rehearsal);
}

/** How a change made through the bridge goes back. What was played meanwhile is not lost: it stays as another way. */
export type RehearsalUndo =
  | { kind: 'created'; id: string }
  | { kind: 'removed'; bundle: RehearsalBundle }
  | { kind: 'row'; row: Rehearsal; beats: BeatRow[]; after: number };
export class RehearsalMoved extends Error { constructor() { super('The rehearsal has gone on since.'); this.name = 'RehearsalMoved'; } }

export async function undoRehearsal(undo: RehearsalUndo): Promise<string> {
  if (undo.kind === 'created') { await removeRehearsal(undo.id); return undo.id; }
  if (undo.kind === 'removed') { await restoreRehearsal(undo.bundle); return undo.bundle.rehearsal.id; }
  await db.transaction('rw', db.rehearsals, db.rehearsalBeats, async () => {
    if ((await getRehearsal(undo.row.id)).updatedAt !== undo.after) throw new RehearsalMoved();
    await db.rehearsals.put({ ...undo.row, updatedAt: Date.now() });
    if (undo.beats.length) await db.rehearsalBeats.bulkPut(undo.beats);
  });
  changed(undo.row);
  return undo.row.id;
}
