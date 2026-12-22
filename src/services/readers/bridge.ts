// The readers for whoever works with the app from outside: the same group, the
// same reading and the same answers as on the screen.
import { db } from '@/db';
import { assertRowInScope, BridgeError, optBoolean, optEnum, optNumber, optString, optStringArray, requireString, resolveProjectForEngine, resolveProjectId, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { useLocaleStore } from '@/stores/localeStore';
import { FINDING_KINDS } from './findings';
import type { ReadScope } from './plan';
import { changeRow, curveRows, findingRow, nameIn } from './report';
import { readingUri } from './share';
import { ModelDown } from './run';
import { askAReader, minutesFor, runKey, startReading, stopReading, useReadersRun } from './session';
import { addReaders, dismissFinding, mainBook, proposeFor, readersView, removeReader, restoreReader, updateReader, type BookRef, type GoneReader, type ReaderChanges, type ReadersView } from './store';
import type { Level, Reader, ReaderTraits, SceneNote } from './types';
import { ROOM_WORDS } from './words';

const ENGINE = 'beta-reading';
const wordsNow = () => ROOM_WORDS[useLocaleStore.getState().locale === 'en' ? 'en' : 'es'];

/** The book a call is about; a job names one too. */
function bookFor(args: ToolArgs, projectId: string): BookRef {
  const job = optString(args, 'job'), at = job?.lastIndexOf(':') ?? -1;
  return job && at > 0 ? { projectId: job.slice(0, at), manuscriptId: job.slice(at + 1) } : mainBook(projectId, optString(args, 'manuscriptId'));
}
async function open(args: ToolArgs, writes = false): Promise<BookRef> {
  const job = optString(args, 'job'), asked = job ? { ...args, projectId: job.slice(0, job.lastIndexOf(':')) } : args;
  assertRowInScope(args, asked.projectId as string | undefined);
  return bookFor(args, writes ? await resolveProjectForEngine(asked, ENGINE) : resolveProjectId(asked));
}
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
function pick(readers: readonly Reader[], who: string): Reader {
  const found = readers.find(({ id }) => id === who) ?? readers.find(({ name }) => fold(name) === fold(who));
  if (!found) throw new BridgeError('not-found', readers.length ? `No reader "${who}". There are ${readers.map(({ name }) => name).join(', ')}.` : 'This book has no readers yet: wh_beta_readers_propose adds some.');
  return found;
}
const PROBLEMS: Record<string, [code: 'bad-args' | 'not-found', text: string]> = {
  already_reading: ['bad-args', 'They are already reading: wh_beta_read_status says how it goes, wh_beta_read_stop stops it.'], no_readers: ['bad-args', 'Nobody is reading this book: add readers with wh_beta_readers_propose, or bring back the ones who rest.'],
  no_chapters: ['bad-args', 'The book has no numbered chapters to read.'], story_point_missing: ['not-found', 'That chapter is not in this book.'], reader_missing: ['not-found', 'That reader is not in the group.'], scene_not_read: ['bad-args', 'That reader has not read that scene yet.'],
  reader_needs_name: ['bad-args', 'A reader needs a name.'],
};
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); } catch (error) {
    if (error instanceof ModelDown) throw new BridgeError('unavailable', error.code === 'no-connection' ? 'No text model has been chosen for this project.' : `The text model does not answer: ${error.message}`);
    const known = error instanceof Error ? PROBLEMS[error.message] : undefined;
    if (known) throw new BridgeError(...known);
    throw error;
  }
}

function sceneAt(view: ReadersView, args: ToolArgs): string | undefined {
  const sceneId = optString(args, 'sceneId'), writingId = optString(args, 'writingId'), n = optNumber(args, 'scene');
  if (!sceneId && !writingId) return undefined;
  const mine = view.book.scenes.filter((scene) => (sceneId ? scene.id === sceneId : scene.writingId === writingId)), found = sceneId ? mine[0] : n ? mine.find((scene) => scene.n === n - 1) : mine.at(-1);
  if (!found) throw new BridgeError('not-found', mine.length ? `That chapter has ${mine.length} scene(s).` : 'That scene is not in this book. Ideas and chapters without a number are not read.');
  return found.id;
}

const LEVELS = ['patience', 'memory', 'suspicion', 'experience'] as const;
function traitsIn(args: ToolArgs): ReaderChanges {
  const out: ReaderChanges = {};
  for (const key of ['name', 'about', 'likes', 'dislikes'] as const) { const value = optString(args, key); if (value !== undefined) out[key] = value.trim(); }
  for (const key of LEVELS) { const value = optNumber(args, key); if (value !== undefined) out[key] = Math.min(5, Math.max(1, Math.round(value))) as Level; }
  for (const key of ['mixesNames', 'resting'] as const) { const value = optBoolean(args, key); if (value !== undefined) out[key] = value; }
  const voice = optStringArray(args, 'voice');
  if (voice) out.voice = voice.map((line) => line.trim()).filter(Boolean).slice(0, 12);
  return out;
}
const told = ({ id, name, about, likes, dislikes, patience, memory, suspicion, experience, mixesNames, voice }: ReaderTraits & { id?: string }) => ({ id, name, about, likes, dislikes, patience, memory, suspicion, experience, mixesNames, voice });

function statusOf(ref: BookRef, view: ReadersView) {
  const run = useReadersRun.getState().runs[runKey(ref)], { pending } = view;
  const state = run ? run.status : pending.all ? 'idle' : 'done';
  const next = state === 'reading' ? 'Ask again in a while; wh_beta_reading already shows what there is.' : state === 'no-model' ? 'The text model is off: wh_beta_read goes on from here when it is back.' : pending.all ? 'wh_beta_read goes on with what is left.' : 'wh_beta_reading tells what happened to them.';
  return {
    job: runKey(ref), state, done: run?.done ?? 0, total: run?.total ?? 0, left: pending.all, minutesLeft: state === 'reading' && run ? minutesFor(run.total - run.done, Math.min(4, view.group.length)) : undefined,
    error: run?.error, model: run?.model || undefined, stuck: run?.stuck.length ? run.stuck.map((row) => ({ reader: nameIn(view)(row.readerId), sceneId: row.sceneId, why: row.why })) : undefined,
    reading: runKey(ref), uri: readingUri(ref), next,
  };
}
function notesIn(note: SceneNote) {
  const at = <T extends { paragraph: number; quote: string }>({ paragraph, quote }: T) => ({ paragraph, quote });
  return {
    happened: note.happened, felt: note.felt.map((row) => ({ tone: row.tone, says: row.text, ...at(row) })), lost: note.lost.map((row) => ({ says: row.text, ...at(row) })), distrusts: note.doubts.map((row) => ({ who: row.who, says: row.text, ...at(row) })),
    expects: note.guesses.map((row) => ({ says: row.text, sure: row.sure, ...at(row) })), wondered: note.questions.map((row) => ({ says: row.text, ...at(row) })), settled: note.settled.map((row) => ({ how: row.how, ...at(row) })),
    skipped: note.skipped.map(({ from, to, text, by }) => ({ from, to, says: text || undefined, by })), wantsTo: note.pull, why: note.why,
  };
}

export const BETA_READER_HANDLERS = {
  async wh_beta_readers(args: ToolArgs) {
    const ref = await open(args), view = await readersView(ref);
    return {
      scenes: view.book.scenes.length, chapters: new Set(view.book.scenes.map(({ writingId }) => writingId)).size, pending: view.pending, minutes: view.pending.all ? minutesFor(view.pending.all, Math.min(4, view.group.length || 1)) : 0,
      readers: view.readers.map((reader) => {
        const progress = view.group.find((row) => row.reader.id === reader.id), read = progress?.steps.filter(({ entry }) => entry).length ?? 0;
        return { ...told(reader), resting: reader.resting || undefined, read, changedSince: progress?.steps.filter(({ state }) => state === 'changed').length || undefined, editedSinceReading: progress?.outdated || undefined, wouldStopAt: view.left[reader.id] };
      }),
    };
  },
  async wh_beta_readers_propose(args: ToolArgs) {
    const ref = await open(args, true), size = Math.min(8, Math.max(1, Math.round(optNumber(args, 'size') ?? 5))), list = await proposeFor(ref, size);
    if (args.preview === true) return { preview: true, readers: list.map(told) };
    if (!list.length) return { readers: [], note: 'All the readers of the catalogue are already in the group.' };
    const rows = await addReaders(ref, list);
    return withAudit({ created: true, readers: rows.map(told) }, { projectId: ref.projectId, entityId: rows[0].id, entityIds: rows.map(({ id }) => id), table: 'betaReaders', kind: 'create', summary: `added ${rows.length} beta reader(s): ${rows.map(({ name }) => name).join(', ')}` });
  },
  async wh_beta_reader_save(args: ToolArgs) {
    const ref = await open(args, true), who = optString(args, 'readerId'), traits = traitsIn(args);
    if (!who) {
      if (!traits.name) throw new BridgeError('bad-args', 'A new reader needs a name.');
      const [row] = await addReaders(ref, [{ about: '', likes: '', dislikes: '', patience: 3, memory: 3, suspicion: 3, experience: 3, mixesNames: false, voice: [], ...traits, name: traits.name }]);
      return withAudit({ created: true, ...told(row) }, { projectId: ref.projectId, entityId: row.id, table: 'betaReaders', kind: 'create', summary: `created the beta reader ${row.name}` });
    }
    const reader = pick((await readersView(ref)).readers, who);
    if (!Object.keys(traits).length) throw new BridgeError('bad-args', 'Nothing to change.');
    const { before, after } = await guarded(() => updateReader(reader.id, traits)), old = Object.fromEntries(Object.keys(traits).map((key) => [key, before[key as keyof Reader]]));
    return withAudit({ ...told(after), resting: after.resting || undefined }, { projectId: ref.projectId, entityId: reader.id, table: 'betaReaders', kind: 'update', summary: `changed the beta reader ${after.name}`, before: { ...old, __absent: Object.keys(old).filter((key) => old[key] === undefined) } });
  },
  async wh_beta_reader_remove(args: ToolArgs) {
    const ref = await open(args, true), reader = pick((await readersView(ref)).readers, requireString(args, 'readerId'));
    if (useReadersRun.getState().runs[runKey(ref)]?.status === 'reading') throw new BridgeError('bad-args', 'They are reading now: stop them first with wh_beta_read_stop.');
    const gone = await removeReader(reader.id);
    return withAudit({ deleted: true, id: reader.id, name: reader.name, notes: gone.readings.length }, { projectId: ref.projectId, entityId: reader.id, table: 'betaReaders', kind: 'delete', summary: `removed the beta reader ${reader.name}`, before: { __betaReader: gone } });
  },
  async wh_beta_read(args: ToolArgs) {
    const ref = await open(args, true), view = await readersView(ref), only = optStringArray(args, 'readerIds'), upTo = optString(args, 'upToWritingId');
    const scope: ReadScope = optEnum(args, 'scope', ['all', 'changed', 'shaken', 'again'] as const) ?? 'all';
    const { run } = await guarded(() => startReading(ref, { scope, ...(only?.length ? { readerIds: only.map((who) => pick(view.readers, who).id) } : {}), ...(upTo ? { upTo: { writingId: upTo } } : {}) }));
    return { ...statusOf(ref, view), state: run.status, done: 0, total: run.total, minutesLeft: run.total ? minutesFor(run.total, Math.min(4, view.group.length)) : 0, ...(run.total ? {} : { note: 'There is nothing new to read.' }) };
  },
  async wh_beta_read_status(args: ToolArgs) { const ref = await open(args); return statusOf(ref, await readersView(ref)); },
  async wh_beta_read_stop(args: ToolArgs) {
    const ref = await open(args, true), was = useReadersRun.getState().runs[runKey(ref)]?.status === 'reading';
    stopReading(ref);
    return { stopped: was, ...(was ? {} : { note: 'Nobody was reading.' }) };
  },
  async wh_beta_reading(args: ToolArgs) {
    const ref = await open(args), view = await readersView(ref), words = wordsNow(), writingId = optString(args, 'writingId'), kinds = optStringArray(args, 'kinds');
    const wanted = (list: ReadersView['findings']) => list.filter((row) => (!writingId || row.place.writingId === writingId || row.clues?.some((clue) => clue.writingId === writingId)) && (!kinds?.length || kinds.includes(row.kind)));
    const findings = wanted(view.findings);
    return {
      readers: view.group.map(({ reader, steps }) => ({ name: reader.name, read: steps.filter(({ entry }) => entry).length, of: steps.length, wouldStopAt: view.left[reader.id] })),
      totals: Object.fromEntries(FINDING_KINDS.flatMap((kind) => { const n = findings.filter((row) => row.kind === kind).length; return n ? [[kind, n]] : []; })),
      findings: findings.map((row) => findingRow(view, row, words)), putAway: args.putAway === true ? wanted(view.away).map((row) => findingRow(view, row, words)) : view.away.length || undefined,
      changes: view.changes.filter((row) => !writingId || row.writingId === writingId).map((row) => changeRow(view, row)), curves: args.curves === false ? undefined : curveRows(view, writingId),
      pending: view.pending, note: 'What a reader says is a reaction, not a correction: several can disagree and all be right.',
    };
  },
  async wh_beta_notes(args: ToolArgs) {
    const ref = await open(args), view = await readersView(ref), sceneId = optString(args, 'sceneId') || optNumber(args, 'scene') ? sceneAt(view, args) : undefined, writingId = optString(args, 'writingId'), who = optString(args, 'readerId'), reader = who ? pick(view.readers, who) : undefined;
    const scenes = view.book.scenes.filter((scene) => (sceneId ? scene.id === sceneId : writingId ? scene.writingId === writingId : true)).slice(0, sceneId || writingId ? 80 : 12);
    if (writingId && !scenes.length) throw new BridgeError('not-found', 'That chapter is not in this book.');
    return { scenes: scenes.map((scene) => ({
      sceneId: scene.id, chapter: scene.title, number: scene.chapter, scene: scene.n + 1,
      notes: view.group.filter((row) => !reader || row.reader.id === reader.id).flatMap((row) => { const { entry, state } = row.steps[scene.order]; return entry ? [{ reader: row.reader.name, aboutAnOlderVersion: state === 'changed' || undefined, ...(args.remembered === true ? { remembered: entry.recall } : {}), ...notesIn(entry.note) }] : []; }),
      people: view.people.some((row) => row.sceneId === scene.id) && !reader ? view.people.filter((row) => row.sceneId === scene.id).map(({ name, quote, text, commentId }) => ({ name, quote: quote || undefined, text, commentId })) : undefined,
    })) };
  },
  async wh_beta_ask(args: ToolArgs) {
    const ref = await open(args, true), view = await readersView(ref), reader = pick(view.group.map((row) => row.reader), requireString(args, 'readerId')), progress = view.group.find((row) => row.reader.id === reader.id)!;
    const sceneId = sceneAt(view, args) ?? progress.steps.filter(({ entry }) => entry).at(-1)?.scene.id;
    if (!sceneId) throw new BridgeError('bad-args', `${reader.name} has not read anything yet.`);
    const talk = await guarded(() => askAReader(ref, reader.id, sceneId, requireString(args, 'question')));
    return withAudit({ id: talk.id, reader: reader.name, sceneId, answer: talk.answer, quotes: talk.quotes }, { projectId: ref.projectId, entityId: talk.id, table: 'betaTalks', kind: 'create', summary: `asked the beta reader ${reader.name}` });
  },
  async wh_beta_finding_set(args: ToolArgs) {
    const ref = await open(args, true), id = requireString(args, 'id'), view = await readersView(ref), away = args.putAway !== false;
    if (![...view.findings, ...view.away].some((row) => row.id === id)) throw new BridgeError('not-found', 'There is nothing with that id in wh_beta_reading.');
    const { before, after } = await dismissFinding(ref, id, away ? optString(args, 'why') ?? '' : null);
    return withAudit({ id, putAway: away }, { projectId: ref.projectId, entityId: after.id, table: 'betaReadingStates', kind: before.updatedAt ? 'update' : 'create', summary: away ? 'put away something the beta readers said' : 'brought back something the beta readers said', ...(before.updatedAt ? { before: { dismissed: before.dismissed } } : {}) });
  },
};

/** Undoing a removal: the reader comes back with their notes and their talks. */
export async function undoReaderRemoval(gone: GoneReader): Promise<void> {
  if (await db.betaReaders.get(gone.reader.id)) throw new BridgeError('cannot-undo', 'That reader is already back.');
  await restoreReader(gone);
}
