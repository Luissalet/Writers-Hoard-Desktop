// A rehearsal under way. The screen and the bridge share one per rehearsal, so
// whatever starts it, everybody sees the same scene go on and can stop it.
import { alike, direct, otherWays, play, playTurn, proposeVoices, proposeWants, readOpening, RehearsalError, review, type Craft, type Direction, type OpeningNotes, type TurnOrder, type VoiceIdea, type Watch } from '@/engines/writings/rehearsal/engine';
import { narrate, retell, type Pages } from '@/engines/writings/rehearsal/narrate';
import { hash, randomFrom } from '@/engines/writings/rehearsal/text';
import { childrenOf, keptBeats, markOf, pathTo, selfOf, stageAt, takeOf, turnsOf } from '@/engines/writings/rehearsal/tree';
import { MANNERS, type Beat, type BeatKind, type Draft, type Manner, type Rehearsal, type Setup } from '@/engines/writings/rehearsal/types';
import { RehearsalModelError, rehearsalModel, type ModelTrouble } from './model';
import { addBeats, beatId, beatsOf, editRehearsal, getRehearsal, keepWays, mendBeat, moveTo, readTake } from './store';

export type Phase = 'idle' | 'playing' | 'ways' | 'preparing' | 'telling';
export interface Trouble { code: ModelTrouble | 'leak' | 'nobody'; message: string }
export interface LiveRehearsal {
  phase: Phase;
  /** Who is thinking, by role id. */
  asking: string[];
  /** Who has an answer ready, and how badly they want to speak. */
  ready: Record<string, number | undefined>;
  /** Whose line has just been sent back, and why. */
  back: { role: string; faults: string[] } | null;
  directing: boolean;
  /** Somebody is reading the scene whole. */
  reading: boolean;
  /** The moment being played other ways. */
  moment: string | null;
  trouble: Trouble | null;
  /** The paragraph being told again. */
  paragraph: number | null;
  /** Thrown in while the scene runs, waiting for the turn to end. */
  waiting: number;
}
const QUIET: LiveRehearsal = { phase: 'idle', asking: [], ready: {}, back: null, directing: false, reading: false, moment: null, paragraph: null, trouble: null, waiting: 0 };

/** `turn` is one the author writes for somebody, with `says` and `does`. */
export type Interjection = Pick<Beat, 'text' | 'role' | 'heard' | 'wants' | 'hides' | 'says' | 'does'> & { kind: Exclude<BeatKind, 'cut'> };
export interface PlayOptions { turns?: number; order?: TurnOrder }

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';
function troubleOf(error: unknown): Trouble {
  if (error instanceof RehearsalModelError || error instanceof RehearsalError) return { code: error.code === 'model' ? 'failed' : error.code, message: error.message };
  return { code: 'failed', message: error instanceof Error ? error.message : String(error) };
}

export class RehearsalSession {
  readonly id: string;
  private live: LiveRehearsal = QUIET;
  private listeners = new Set<() => void>();
  private stopper: AbortController | null = null;
  private running: Promise<void> | null = null;
  private queue: Interjection[] = [];
  /** Told of every turn as it is played; the scene does not show the next one until this is done. */
  private pace: ((beats: readonly Beat[]) => Promise<void>) | null = null;
  constructor(id: string) { this.id = id; }

  readonly get = (): LiveRehearsal => this.live;
  readonly subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  private set(patch: Partial<LiveRehearsal>): void { this.live = { ...this.live, ...patch }; for (const listener of this.listeners) listener(); }
  private watch = (event: Watch): void => {
    if (event.type === 'asking') this.set({ asking: event.roles, ready: {}, back: null });
    else if (event.type === 'answered') this.set({ ready: { ...this.live.ready, [event.role]: event.urge ?? 5 } });
    else if (event.type === 'returned') this.set({ asking: [event.role], back: { role: event.role, faults: event.faults } });
    else this.set({ directing: true });
  };

  get busy(): boolean { return this.running !== null; }
  setPace(pace: ((beats: readonly Beat[]) => Promise<void>) | null): void { this.pace = pace; }
  forget(): void { this.set({ trouble: null }); }
  /** Stop now: the turn that was coming is dropped, what has been played stays. */
  async stop(): Promise<void> { this.stopper?.abort(); await this.running?.catch(() => undefined); }

  /** One thing at a time. Whatever was running is stopped first. */
  private async run(phase: Phase, work: (craft: (salt: string) => Craft, signal: AbortSignal) => Promise<void>, patch: Partial<LiveRehearsal> = {}): Promise<void> {
    await this.stop();
    const stopper = this.stopper = new AbortController();
    this.set({ ...QUIET, phase, waiting: this.queue.length, ...patch });
    const running = this.running = (async () => {
      const { projectId } = await getRehearsal(this.id), model = await rehearsalModel(projectId), { banned } = await getRehearsal(this.id);
      await work((salt) => ({ ask: model.ask, model: model.name, random: randomFrom(hash(salt)), id: beatId, signal: stopper.signal, banned, drafts: model.drafts, pick: (model.drafts ?? 1) > 1, watch: this.watch }), stopper.signal);
    })();
    try { await running; this.set(QUIET); } catch (error) {
      if (isAbort(error) || stopper.signal.aborted) this.set(QUIET);
      else { this.set({ ...QUIET, trouble: troubleOf(error) }); throw error; }
    } finally { if (this.running === running) { this.running = null; this.stopper = null; } }
  }

  /** Go on with the scene until the director cuts, the turns run out or somebody stops it. */
  async play({ turns, order }: PlayOptions = {}): Promise<void> {
    await this.run('playing', async (craft, signal) => {
      await this.readFirst(craft);
      if (signal.aborted) return;
      const read = await readTake(this.id), { beats } = read;
      let { rehearsal, path } = read, hold = 0;
      // Going on after a cut is going on from the last turn played: that cut stays as a branch of its own.
      if (path.at(-1)?.kind === 'cut') {
        hold = turnsOf(path).length + 4;
        rehearsal = await editRehearsal(this.id, (row) => ({ takes: row.takes.map((take) => take.id === row.active ? { ...take, head: path.at(-1)!.parent } : take) }));
        path = path.slice(0, -1);
      }
      const setup = setupOf(rehearsal), head = path.at(-1)?.id ?? null;
      const between = async (last: string | null): Promise<Beat[]> => {
        const thrown = this.queue.splice(0);
        if (!thrown.length) return [];
        const added = chain(thrown, last);
        await addBeats(this.id, added);
        this.set({ waiting: 0 });
        return added;
      };
      const steps = play(setup, path, craft(`${setup.seed}:${head}:${childrenOf(beats, head).length}`), { turns, order, between, hold });
      let coming = steps.next(), cut = false;
      for (;;) {
        const { value: step, done } = await coming;
        if (done || signal.aborted) break;
        if (step.type === 'beats') { await addBeats(this.id, step.beats); this.set({ asking: [], ready: {}, back: null }); }
        else if (step.type === 'direction') { await mendBeat(this.id, step.beatId, directed(step.direction)); this.set({ directing: false }); }
        else { await addBeats(this.id, [step.beat]); cut = true; }
        // The next turn is thought out while this one is being heard.
        coming = steps.next();
        coming.catch(() => undefined);
        if (step.type === 'beats' && this.pace) await Promise.race([this.pace(step.beats), stopped(signal)]);
      }
      if (signal.aborted) return;
      const left = this.queue.length ? await between((await readTake(this.id)).path.at(-1)?.id ?? null) : [];
      if (left.length) this.set({ waiting: 0 });
      // With the family's model at hand the scene is read whole as soon as it ends.
      if (cut && craft('').pick) { this.set({ phase: 'idle', asking: [], reading: true }); await this.remark(craft).catch((error: unknown) => { if (signal.aborted) throw error; }); }
    });
  }

  /** What a reader of the whole scene would stop at. Said beside each turn; nothing is changed. */
  async reread(): Promise<number> {
    let found = 0;
    await this.run('idle', async (craft) => { this.set({ reading: true }); found = await this.remark(craft); });
    return found;
  }
  private async remark(craft: (salt: string) => Craft): Promise<number> {
    const { rehearsal, path, take } = await readTake(this.id), kept = keptBeats(path, take), rows = await review(setupOf(rehearsal), kept, craft('review'));
    for (const beat of path) {
      const why = rows.find(({ beatId: id }) => id === beat.id)?.why;
      if (beat.remark !== why) await mendBeat(this.id, beat.id, { remark: why });
    }
    return rows.length;
  }

  /** What the author throws in. While the scene runs it waits for the turn to end; if not, it is there at once. */
  async interject(what: Interjection): Promise<void> {
    if (this.live.phase === 'playing') { this.queue.push(what); this.set({ waiting: this.queue.length }); return; }
    const { path } = await readTake(this.id), last = path.at(-1), onto = last?.kind === 'cut' ? last.parent : last?.id ?? null;
    await addBeats(this.id, chain([what], onto));
  }

  /** The author cuts: the scene ends with this turn, and what came after stays where it is, out of the scene. */
  async cut(keep: string): Promise<void> {
    await this.stop();
    const { path } = await readTake(this.id), last = path.at(-1);
    if (!last || !path.some(({ id }) => id === keep)) return;
    await addBeats(this.id, [{ id: beatId(), parent: last.kind === 'cut' ? last.parent : last.id, at: Date.now(), kind: 'cut', keep }]);
  }

  /** The same turn again, with something said to whoever plays it. The turn as it was stays beside the new one. */
  async again(beatIdToRedo: string, order: Omit<TurnOrder, 'roleId' | 'tried'> = {}): Promise<string | null> {
    const { beats } = await readTake(this.id), beat = beats.find(({ id }) => id === beatIdToRedo);
    let id: string | null = null;
    if (!beat?.role || beat.kind !== 'turn') return id;
    await this.run('ways', async (craft) => {
      await this.readFirst(craft);
      const rehearsal = await getRehearsal(this.id), setup = setupOf(rehearsal), before = pathTo(beats, beat.parent), used = siblings(beats, beat);
      const made = await redo(setup, before, beat, used, order, craft(`${setup.seed}:${beat.parent}:${used.length}:again`));
      const first = { ...made, ...(order.note ? { asked: order.note } : {}) };
      await keepWays(this.id, [first]);
      await moveTo(this.id, first.id, [...beats, first]);
      id = first.id;
    }, { moment: beat.id });
    return id;
  }

  /** The same moment played several other ways, to choose from. The take does not move until one is chosen. */
  async ways(beatIdToTry: string, count = 3): Promise<string[]> {
    const { beats } = await readTake(this.id), beat = beats.find(({ id }) => id === beatIdToTry), out: string[] = [];
    if (!beat?.role || beat.kind !== 'turn') return out;
    await this.run('ways', async (craft) => {
      await this.readFirst(craft);
      const rehearsal = await getRehearsal(this.id), setup = setupOf(rehearsal), before = pathTo(beats, beat.parent), used = siblings(beats, beat);
      // The ways that were left unplayed when the turn was made come first: they are there already.
      const kept = (beat.spare ?? []).filter((row) => used.every((other) => alike(other, { ...beat, ...row }) < 0.5)).slice(0, count)
        .map((row, k): Beat => ({ id: beatId(), parent: beat.parent, at: Date.now() + k, kind: 'turn', role: beat.role, ...row, ...(beat.model ? { model: beat.model } : {}) }));
      const more = kept.length < count ? await otherWays(setup, before, beat.role!, [...used, ...kept], craft(`${setup.seed}:${beat.parent}:${used.length}:ways`), count - kept.length) : [], made = [...kept, ...more];
      const fresh = made.filter((way, k) => !made.slice(0, k).some((other) => alike(other, way) >= 0.8));
      if (kept.length) await mendBeat(this.id, beat.id, { spare: undefined });
      await keepWays(this.id, fresh);
      out.push(...fresh.map(({ id }) => id));
    }, { moment: beat.id });
    return out;
  }

  /** The director looks once more at the scene as it stands. */
  async look(): Promise<Direction | null> {
    let seen: Direction | null = null;
    await this.run('playing', async (craft) => {
      const { rehearsal, path } = await readTake(this.id), last = path.at(-1);
      if (!last) return;
      seen = await direct(setupOf(rehearsal), path, craft('look'));
      if (seen) await mendBeat(this.id, last.id, directed(seen));
    });
    return seen;
  }

  /** From the opening: where they are, what is within reach, and what each one has seen of it. */
  private async readFirst(craft: (salt: string) => Craft): Promise<void> {
    const { rehearsal: { setup }, path } = await readTake(this.id);
    // Once, whenever there is a model for it: a scene set up without one is read when it is first played.
    if (setup.read || path.some(({ model }) => model)) return;
    const known = setup.place && setup.things.length && setup.roles.every(({ at }) => at), stage = stageAt(setup, path), aimless = setup.roles.length > 1 ? setup.roles.filter(({ id }) => !stage.wants[id].trim()) : [];
    if (known && !aimless.length) return;
    const { phase } = this.live;
    this.set({ phase: 'preparing' });
    // Somebody who wants nothing has no scene: whoever the author has said nothing about gets something that clashes with the rest.
    const [notes, ideas] = await Promise.all([
      known ? null : readOpening(setup.opening, setup.roles, setup.lang, craft('prepare'), selfOf(setup)),
      aimless.length ? proposeWants(setup.opening, setup.place, setup.roles, setup.lang, craft('wants'), selfOf(setup)).catch((error: unknown) => { if (error instanceof RehearsalModelError || isAbort(error)) throw error; return {}; }) : null,
    ]);
    const most = ideas ? Math.min(...aimless.map(({ id }) => (ideas as Ideas['wants'])[id]?.length ?? 0)) : 0, pick = most > 0 ? setup.seed % most : -1;
    await editRehearsal(this.id, (row) => {
      const read = { ...withNotes(row.setup, notes), read: true };
      return { setup: pick < 0 ? read : { ...read, roles: read.roles.map((role) => { const pair = (ideas as Ideas['wants'])[role.id]?.[pick]; return !pair || !aimless.some(({ id }) => id === role.id) ? role : { ...role, wants: pair.wants, hides: role.hides.trim() ? role.hides : pair.hides }; }) } };
    });
    this.set({ phase });
  }
  async wants(): Promise<Record<string, Array<{ wants: string; hides: string }>>> {
    let out: Record<string, Array<{ wants: string; hides: string }>> = {};
    await this.run('preparing', async (craft) => { const { setup } = await getRehearsal(this.id); out = await proposeWants(setup.opening, setup.place, setup.roles, setup.lang, craft('wants'), selfOf(setup)); });
    return out;
  }
  async voices(roleId: string): Promise<VoiceIdea[]> {
    let out: VoiceIdea[] = [];
    await this.run('preparing', async (craft) => {
      const { setup } = await getRehearsal(this.id), role = setup.roles.find(({ id }) => id === roleId);
      if (role) out = await proposeVoices(role, setup.roles.filter(({ id }) => id !== roleId).map(({ name, speech }) => ({ name, samples: speech.samples })), setup.lang, craft(`voices:${roleId}`));
    });
    return out;
  }

  /** The active take told in the author's voice, kept with the rehearsal until it goes to the chapter. */
  async tell(pages: Pages, options: { manners?: readonly Manner[]; takeId?: string } = {}): Promise<Draft | null> {
    let draft: Draft | null = null;
    await this.run('telling', async (craft) => {
      const { rehearsal, take, path } = await readTake(this.id, options.takeId), setup = setupOf(rehearsal), kept = keptBeats(path, take);
      draft = await narrate(take.id, { setup, kept, path, banned: rehearsal.banned }, pages, craft(`tell:${take.id}`), options.manners ?? MANNERS);
      const made: Draft | null = draft && { ...(draft as Draft), of: markOf(kept) };
      draft = made;
      await editRehearsal(this.id, () => ({ draft: made }));
    });
    return draft;
  }

  /** One paragraph of those pages again, with what the author says about it. */
  async retell(index: number, why: string, pages: Pages): Promise<void> {
    await this.run('telling', async (craft) => {
      const rehearsal = await getRehearsal(this.id), { draft } = rehearsal;
      if (!draft?.paragraphs[index]) return;
      const { take, path } = await readTake(this.id, draft.takeId), setup = setupOf(rehearsal);
      const made = await retell(draft, index, why, { setup, kept: keptBeats(path, take), path, banned: rehearsal.banned }, pages, craft(`retell:${index}:${Date.now()}`));
      await editRehearsal(this.id, (row) => row.draft ? { draft: { ...row.draft, paragraphs: row.draft.paragraphs.map((paragraph, at) => at === index ? made : paragraph) } } : {});
    }, { paragraph: index });
  }

  /** Mend a line or a gesture by hand. What the author changes teaches the actor how that character talks. */
  async mend(beat: string, patch: { says?: string; does?: string }): Promise<void> {
    const beats = await beatsOf(this.id), row = beats.find(({ id }) => id === beat);
    if (!row) return;
    const says = patch.says?.trim(), does = patch.does?.trim();
    await mendBeat(this.id, beat, { ...(says !== undefined ? { says, unsaid: undefined } : {}), ...(does !== undefined ? { does } : {}), mended: true, remark: undefined, was: row.was ?? { says: row.says, does: row.does }, returned: row.returned });
    if (row.role && says && row.says && says !== row.says) await editRehearsal(this.id, (r) => ({ corrections: { ...r.corrections, [row.role!]: [...(r.corrections?.[row.role!] ?? []).filter(({ from }) => from !== (row.was?.says ?? row.says)), { from: row.was?.says ?? row.says!, to: says }].slice(-12) } }));
  }
  async unmend(beat: string): Promise<void> {
    const row = (await beatsOf(this.id)).find(({ id }) => id === beat);
    if (!row?.was) return;
    await mendBeat(this.id, beat, { says: row.was.says, does: row.was.does, mended: undefined, was: undefined });
    const { role, says } = row;
    if (role && says) await editRehearsal(this.id, (r) => ({ corrections: { ...r.corrections, [role]: (r.corrections?.[role] ?? []).filter(({ to }) => to !== says) } }));
  }
  /** It is a lie, and from here on whoever said it knows it. */
  lie = (beat: string, truth: string | true | undefined): Promise<Beat> => mendBeat(this.id, beat, { lie: truth });
}

/** The setup as the actors get it, with what the author has mended so far. */
export function setupOf(rehearsal: Rehearsal): Setup {
  const { setup, corrections } = rehearsal;
  return { ...setup, roles: setup.roles.map((role) => corrections?.[role.id]?.length ? { ...role, speech: { ...role.speech, corrected: [...(role.speech.corrected ?? []), ...corrections[role.id]] } } : role) };
}

const stopped = (signal: AbortSignal): Promise<void> => new Promise((resolve) => { if (signal.aborted) resolve(); else signal.addEventListener('abort', () => resolve(), { once: true }); });
/** What was read in the opening, beside what the author had already said about it, which stays. */
export const withNotes = (setup: Setup, notes: OpeningNotes | null): Setup => !notes ? setup : {
  ...setup, read: true, place: setup.place || notes.place, things: setup.things.length ? setup.things : notes.things,
  roles: setup.roles.map((role) => { const seen = notes.roles[role.id]; return seen ? { ...role, ...(role.away || seen.away ? { away: true } : {}), ...(role.at || seen.at ? { at: role.at || seen.at } : {}), saw: seen.saw || role.saw } : role; }),
};
export interface Ideas { wants: Record<string, Array<{ wants: string; hides: string }>>; notes: OpeningNotes | null }
/** Before there is a rehearsal: where they are, what is at hand, and three ways of setting everybody against everybody. */
export async function ideasFor(projectId: string, setup: Setup, options: { signal?: AbortSignal } = {}): Promise<Ideas> {
  const model = await rehearsalModel(projectId), { opening, roles, lang } = setup;
  const craft: Craft = { ask: model.ask, random: randomFrom(setup.seed), id: beatId, signal: options.signal };
  const [notes, wants] = await Promise.all([setup.place && setup.things.length && setup.roles.every(({ at }) => at) ? null : readOpening(opening, roles, lang, craft, selfOf(setup)).catch((error: unknown) => { if (error instanceof RehearsalModelError) throw error; return null; }), proposeWants(opening, setup.place, roles, lang, craft, selfOf(setup))]);
  return { wants, notes };
}

const directed = ({ tension, room, push }: Direction): Partial<Beat> => ({ ...(tension !== undefined ? { tension } : {}), ...(room ? { room } : {}), ...(push ? { push } : {}) });
const siblings = (beats: readonly Beat[], beat: Beat): Beat[] => childrenOf(beats, beat.parent).filter(({ kind, role }) => kind === 'turn' && role === beat.role);

function chain(what: readonly Interjection[], last: string | null): Beat[] {
  const now = Date.now();
  let parent = last;
  return what.map((row, index) => { const beat: Beat = { id: beatId(), parent, at: now + index, ...row, ...(row.kind === 'turn' ? { mended: true } : {}) }; parent = beat.id; return beat; });
}

/** A turn played once more by the same character: with the author's note, and without repeating any of the ways already there. */
async function redo(setup: Setup, before: readonly Beat[], beat: Beat, used: readonly Beat[], order: Omit<TurnOrder, 'roleId' | 'tried'>, craft: Craft): Promise<Beat> {
  const tried = used.flatMap(({ says, unsaid }) => says ? [says + (unsaid ? ` ${unsaid}` : '')] : []);
  const [made] = await playTurn(setup, before, craft, { ...order, roleId: beat.role, tried });
  return made;
}

const sessions = new Map<string, RehearsalSession>();
export function sessionFor(id: string): RehearsalSession {
  const known = sessions.get(id);
  if (known) return known;
  const made = new RehearsalSession(id);
  sessions.set(id, made);
  return made;
}
export const takeName = (rehearsal: Rehearsal, id?: string): string => takeOf(rehearsal, id)?.name ?? '';
