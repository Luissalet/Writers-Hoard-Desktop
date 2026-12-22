// ============================================================================
// Playing: one page at a time, whoever asks for it
// ============================================================================
//
// The screen and the bridge tools both come through here, so a game never has
// two pages being written at once, and a page that is being written goes on if
// the person looks at something else. What follows a page (choices, epilogue)
// is waited for before the next one, not before showing it.
import { create } from 'zustand';
import { generateId } from '@/utils/idGenerator';
import { db } from '@/db';
import { prepareAdventure, proposePremises, type PrepareStep, type Premise, type Wishes } from './core/prepare';
import { finishPage, openGame, playTurn, PlayError, readAttempt, type Played, type Stage } from './core/turn';
import type { Act, Adventure, Llm, Reading } from './core/types';
import { appLlm } from './llm';
import { addPage, finishRow, gamePages, getGame, trailTo } from './store';
import { takeToNovel, type Taken, type TakeStep, type TakeWishes } from './take';
import type { PlayGame, PlayPage } from './types';
import { readWorld } from './world';

export interface Running {
  stage: Stage;
  input: string | null;
  /** The page as it is being written. */
  text: string;
  act: Act | null;
  since: number;
}
interface PlayState {
  /** By game: the page being written. */
  running: Record<string, Running>;
  /** By game: what follows the last page is still being thought. */
  noting: Record<string, boolean>;
  errors: Record<string, string>;
  /** By project: a game being prepared. */
  preparing: Record<string, { step: PrepareStep; done: PrepareStep[]; title: string; since: number } | undefined>;
  /** By game: pages being told again for the novel. Its error goes under `<game>:take`. */
  taking: Record<string, { step: TakeStep; text: string }>;
  /** Grows with every page written, so that whoever shows a game reads it again. */
  version: number;
}
export const usePlay = create<PlayState>(() => ({ running: {}, noting: {}, errors: {}, preparing: {}, taking: {}, version: 0 }));
const set = usePlay.setState;
const without = <T>(record: Record<string, T>, key: string): Record<string, T> => { const next = { ...record }; delete next[key]; return next; };
const touch = () => set((state) => ({ version: state.version + 1 }));

const stops = new Map<string, AbortController>();
const notes = new Map<string, Promise<void>>();
let model: Llm = appLlm;
/** Tests play with a stand-in. */
export function usePlayModel(llm: Llm | null): void { model = llm ?? appLlm; }

export const playErrorCode = (error: unknown): string => (error instanceof PlayError ? (error.message === 'no-model' ? 'no-model' : error.code) : 'failed');

async function run(gameId: string, input: string | null, work: (signal: AbortSignal, hooks: Parameters<typeof openGame>[3]) => Promise<Played>): Promise<PlayPage> {
  if (stops.has(gameId)) throw new PlayError('empty', 'busy');
  const control = new AbortController();
  stops.set(gameId, control);
  set((state) => ({ errors: without(state.errors, gameId), running: { ...state.running, [gameId]: { stage: input === null ? 'writing' : 'reading', input, text: '', act: null, since: Date.now() } } }));
  const change = (part: Partial<Running>) => set((state) => (state.running[gameId] ? { running: { ...state.running, [gameId]: { ...state.running[gameId], ...part } } } : state));
  try {
    const game = await getGame(gameId);
    if (!game) throw new Error('This game no longer exists.');
    const played = await work(control.signal, { stage: (stage) => change({ stage }), act: (act) => change({ act }), text: (text) => change({ text }) });
    const row = await addPage(game, played.page);
    // From here on the page is there to read; the rest arrives while it is read.
    set((state) => ({ noting: { ...state.noting, [gameId]: true } }));
    const tail = played.noted.then((page) => finishRow(row.id, page)).then(() => undefined, () => undefined).finally(() => { notes.delete(gameId); set((state) => ({ noting: without(state.noting, gameId) })); touch(); });
    notes.set(gameId, tail);
    return row;
  } catch (error) {
    if (!control.signal.aborted) set((state) => ({ errors: { ...state.errors, [gameId]: playErrorCode(error) } }));
    throw error;
  } finally {
    stops.delete(gameId);
    set((state) => ({ running: without(state.running, gameId) }));
    touch();
  }
}

/** What follows the page being read: waited for, or done now if it was never done. */
export async function settled(gameId: string): Promise<void> { await notes.get(gameId); }

export async function premisesFor(projectId: string, wishes: Wishes, signal?: AbortSignal): Promise<Premise[]> {
  const world = await readWorld(projectId, wishes.moment);
  if (!world.people.length) throw new PlayError('empty', 'no-people');
  return proposePremises(world, wishes, model, signal);
}

/** Prepare an adventure from a premise and leave it ready on its first page. */
export async function startGame(projectId: string, premise: Premise, pages: number, options: { seed?: number; signal?: AbortSignal } = {}): Promise<PlayGame> {
  const since = Date.now();
  set((state) => ({ preparing: { ...state.preparing, [projectId]: { step: 'cast', done: [], title: premise.title, since } } }));
  try {
    const world = await readWorld(projectId, premise.moment);
    const { adventure, mended } = await prepareAdventure(world, premise, pages, model, {
      step: (step, done) => set((state) => { const now = state.preparing[projectId]; return now ? { preparing: { ...state.preparing, [projectId]: { ...now, step, done: done ? [...now.done, step] : now.done } } } : state; }),
    }, options.signal);
    const game: PlayGame = {
      id: generateId('play'), projectId, title: adventure.title, adventure, mended, premise, moment: premise.moment, momentLabel: world.moment?.label ?? '',
      seed: options.seed ?? Math.floor(Math.random() * 2 ** 31), head: null, status: 'playing', createdAt: Date.now(), updatedAt: Date.now(),
    };
    await db.playGames.add(game);
    touch();
    return game;
  } finally { set((state) => ({ preparing: { ...state.preparing, [projectId]: undefined } })); }
}

/** The first page. Again, for another go at the same adventure: other dice, same world. */
export async function beginGame(gameId: string, seed?: number): Promise<PlayPage> {
  const game = await getGame(gameId);
  if (!game) throw new Error('This game no longer exists.');
  const dice = seed ?? (game.head ? Math.floor(Math.random() * 2 ** 31) : game.seed);
  return run(gameId, null, (signal, hooks) => openGame(game.adventure, dice, model, hooks, signal));
}

const starting = new Set<string>();
/** A prepared game that nobody has opened yet gets its first page, once, whoever notices first. */
export async function beginIfNew(gameId: string): Promise<void> {
  if (starting.has(gameId) || stops.has(gameId)) return;
  starting.add(gameId);
  try { const game = await getGame(gameId); if (game && !game.head) await beginGame(gameId); } finally { starting.delete(gameId); }
}

/** What each of the ways on offered would mean, thought out while the page is being read: choosing one does not wait for it. */
const ahead = new Map<string, { page: string; control: AbortController; begun: Set<string>; readings: Map<string, Promise<Reading>> }>();
export function forgetAhead(gameId: string): void { ahead.get(gameId)?.control.abort(); ahead.delete(gameId); }
export function thinkAhead(gameId: string, adventure: Adventure, page: PlayPage): void {
  if (page.state.over || ahead.get(gameId)?.page === page.id || stops.has(gameId)) return;
  forgetAhead(gameId);
  const control = new AbortController(), readings = new Map<string, Promise<Reading>>(), begun = new Set<string>();
  ahead.set(gameId, { page: page.id, control, begun, readings });
  // One after another: whoever is playing may be about to write something else.
  let before: Promise<unknown> = Promise.resolve();
  for (const choice of page.choices) {
    const reading = before.then(() => { if (control.signal.aborted) throw new PlayError('stopped', 'stopped'); begun.add(choice); return readAttempt(adventure, page, choice, model, control.signal); });
    before = reading.catch(() => undefined);
    readings.set(choice, reading);
  }
}

export async function act(gameId: string, input: string): Promise<PlayPage> {
  await settled(gameId);
  const [game, pages] = await Promise.all([getGame(gameId), gamePages(gameId)]);
  const trail = trailTo(pages, game?.head ?? null), page = trail[trail.length - 1];
  if (!game || !page) throw new Error('This game has not begun.');
  // One that has not been begun would wait for the others: it is asked now instead.
  const thought = ahead.get(gameId), ready = thought?.page === page.id && thought.begun.has(input.trim()) ? thought.readings.get(input.trim()) : undefined;
  if (!ready) forgetAhead(gameId);
  return run(gameId, input, async (signal, hooks) => {
    // The one chosen goes on; those behind it are not needed any more.
    if (ready) { const stop = () => forgetAhead(gameId); signal.addEventListener('abort', stop, { once: true }); void ready.then(stop, stop); }
    return playTurn(game.adventure, page, trail.slice(0, -1), input, model, hooks, signal, ready);
  });
}

/** Choices or epilogue for a page that was left without them. */
export async function finish(gameId: string, page: PlayPage): Promise<void> {
  if (notes.has(gameId) || stops.has(gameId) || page.choices.length || page.last) return;
  const game = await getGame(gameId);
  if (!game) return;
  set((state) => ({ noting: { ...state.noting, [gameId]: true } }));
  const work = finishPage(game.adventure, page, model).then((done) => finishRow(page.id, done)).then(() => undefined, () => undefined).finally(() => { notes.delete(gameId); set((state) => ({ noting: without(state.noting, gameId) })); touch(); });
  notes.set(gameId, work);
  await work;
}

const takes = new Map<string, AbortController>();
export const takeErrorKey = (gameId: string) => `${gameId}:take`;
/** Propose pages to the novel: the ones given, or the likely ones. It goes on if the person looks at something else. */
export async function take(gameId: string, pageIds: readonly string[] | null, wishes: TakeWishes): Promise<Taken> {
  if (takes.has(gameId)) throw new PlayError('empty', 'busy');
  const control = new AbortController(), key = takeErrorKey(gameId);
  takes.set(gameId, control);
  set((state) => ({ errors: without(state.errors, key), taking: { ...state.taking, [gameId]: { step: 'scene', text: '' } } }));
  const change = (part: Partial<PlayState['taking'][string]>) => set((state) => (state.taking[gameId] ? { taking: { ...state.taking, [gameId]: { ...state.taking[gameId], ...part } } } : state));
  try { return await takeToNovel(gameId, pageIds, wishes, model, { step: (step) => change({ step }), text: (text) => change({ text }), signal: control.signal }); }
  catch (error) {
    if (!control.signal.aborted) set((state) => ({ errors: { ...state.errors, [key]: error instanceof PlayError && error.message === 'nothing' ? 'nothing' : playErrorCode(error) } }));
    throw error;
  } finally { takes.delete(gameId); set((state) => ({ taking: without(state.taking, gameId) })); touch(); }
}
export function stopTaking(gameId: string): void { takes.get(gameId)?.abort(); }

export function stop(gameId: string): void { stops.get(gameId)?.abort(); }
export const isWriting = (gameId: string): boolean => stops.has(gameId);
export function clearError(gameId: string): void { set((state) => ({ errors: without(state.errors, gameId) })); }
export { touch as gamesChanged };
