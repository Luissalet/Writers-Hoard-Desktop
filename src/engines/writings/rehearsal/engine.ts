// The rehearsal itself: who is asked, who gets the floor, what comes back, who
// cuts in, when it ends. The model is a function that is handed in, so the same
// scene runs in the app, in a test or from a script against a real server.
import { cardOf, deal, moodOf, MOVES, type Card } from './cards';
import { byName, declines, listOf, onlySpeech, readObject, readReaction, textOf, type Reaction } from './parse';
import { actorMessages, againMessages, directorMessages, openingMessages, pickMessages, reviewMessages, saidToAll, voiceMessages, wantsMessages, type Draftee, type Message, type Order } from './prompts';
import { askAgain, mustRepeat, readTurn, trim } from './reader';
import { theirs } from './likeness';
import { bell, fold, isNamed, jaccard, meaning, namedAt, pickOne, sentences, shortName, wordsIn, type Random } from './text';
import { stageAt, turnsOf } from './tree';
import { splitParagraph } from '../voice/dialogue';
import type { Beat, Lang, Returned, Role, Setup } from './types';
import { leaksIn, namesOf, slipsIn, type Leak } from './wall';

export interface AskOptions {
  kind: 'actor' | 'director' | 'setup' | 'narrator' | 'pick';
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}
export type Ask = (messages: Message[], options: AskOptions) => Promise<string>;

export type Watch =
  | { type: 'asking'; roles: string[] }
  | { type: 'answered'; role: string; urge?: number }
  | { type: 'returned'; role: string; faults: string[] }
  | { type: 'director' };

export interface Craft {
  ask: Ask;
  random: Random;
  id: () => string;
  now?: () => number;
  signal?: AbortSignal;
  /** Words the author does not want in this book. */
  banned?: readonly string[];
  /** How many ways each turn is tried at once; the best one is played. */
  drafts?: number;
  /** Choose between good drafts by ear and not only by what can be counted. */
  pick?: boolean;
  watch?: (event: Watch) => void;
  /** Told of every call that was stopped because it carried something its character must not know. */
  leaked?: (leaks: Leak[], roleId: string) => void;
  model?: string;
}

export class RehearsalError extends Error {
  readonly code: 'nobody' | 'model' | 'leak';
  constructor(code: 'nobody' | 'model' | 'leak', message: string) { super(message); this.name = 'RehearsalError'; this.code = code; }
}

const HANDS = new Set(['busy', 'yesbut', 'quiet']);
/** Whether this turn goes without a gesture: the likelier the more hands have been moving. */
function keepsStill(path: readonly Beat[], card: Card | undefined, random: Random): boolean {
  if (card && HANDS.has(card.id)) return false;
  const last = turnsOf(path).slice(-4), moved = last.filter(({ does }) => does).length;
  return random() < [0.1, 0.3, 0.5, 0.7, 0.85][moved];
}

const TRIES = 2;
const HOT = 0.95;

/**
 * Words for a turn: as many as one of their own replies in the book. Without enough of them, as people talk in novels, where half
 * the replies are under a dozen words, one in ten goes past thirty, and four short ones in a row are rare.
 */
export function lengthFor(role: Pick<Role, 'speech'>, tension: number, random: Random): number {
  const { replies = [], mean = 7 } = role.speech;
  const drawn = replies.length >= 8 ? pickOne(replies, random) : 11 * Math.sqrt(Math.min(20, Math.max(3, mean)) / 8) * Math.exp(0.85 * bell(random));
  return Math.max(2, Math.min(60, Math.round(drawn * (1.12 - 0.03 * tension))));
}

interface Answer { role: Role; messages: Message[]; raw: string; reaction: Reaction; card?: Card; limit: number; still?: boolean }

const TO_ALL: Partial<Record<Lang, string>> = {};
async function call(setup: Setup, path: readonly Beat[], role: Role, order: Order, craft: Craft): Promise<{ messages: Message[]; raw: string; reaction: Reaction }> {
  const messages = actorMessages(setup, path, role.id, order);
  // The wall is checked on the very text that is sent, every time.
  const leaks = leaksIn(messages.map(({ content }) => content).join('\n'), setup, path, role.id, [TO_ALL[setup.lang] ??= saidToAll(setup.lang), order.note ?? '', ...(order.tried ?? [])].join('\n'));
  if (leaks.length) { craft.leaked?.(leaks, role.id); throw new RehearsalError('leak', `${role.name}: «${leaks[0].words}»`); }
  const options: AskOptions = { kind: 'actor', temperature: HOT, maxTokens: 420, signal: craft.signal };
  let raw = await craft.ask(messages, options), reaction = readReaction(raw, role.name, setup.lang);
  if (!reaction) {
    raw = await craft.ask(againMessages(messages, raw || '…', setup.lang === 'es' ? '- Faltan las líneas.' : '- The lines are missing.', setup.lang), options);
    reaction = readReaction(raw, role.name, setup.lang);
  }
  if (!reaction) {
    const { says } = onlySpeech(declines(raw) ? '' : raw.split('\n').filter(Boolean).at(-1) ?? '', role.name);
    // Without its lines it may still be a line; not somebody else's.
    if (!says || /^\p{Lu}[\p{L} .]{1,30}:\s/u.test(says)) throw new RehearsalError('model', setup.lang === 'es' ? 'El modelo no ha contestado nada que se pueda usar.' : 'The model gave nothing usable.');
    reaction = { says: says.slice(0, 300), does: '' };
  }
  return { messages, raw, reaction };
}

export interface TurnOrder {
  /** Who has to go now. */
  roleId?: string;
  note?: string;
  card?: string;
  /** Lines already used at this moment in other takes. */
  tried?: readonly string[];
  move?: string;
}

/** Asked to keep still they often move all the same; the line stays and the gesture goes. */
const settled = (reaction: Reaction, still: boolean | undefined): Reaction => still && reaction.says ? { ...reaction, does: '' } : reaction;

/** Ask one character, and send it back until the reader lets it through or gives up. */
async function insist(setup: Setup, path: readonly Beat[], first: Answer, order: TurnOrder, craft: Craft): Promise<{ answer: Answer; returned: Returned[] }> {
  const { lang } = setup, { role, card, limit } = first;
  const read = (reaction: Reaction) => readTurn(reaction, { setup, path, roleId: role.id, kept: reaction.kept, limit, card: card?.id, banned: craft.banned, tried: order.tried });
  const returned: Returned[] = [];
  const bare = turnsOf(path).slice(-3).every((beat) => !beat.does);
  let answer = first, reading = read(first.reaction);
  for (let tries = 0; tries < TRIES && mustRepeat(reading, tries); tries++) {
    // A tired gesture beside a good line is dropped, not discussed; unless nobody has moved for a while.
    const lineBad = reading.faults.some(({ part, weight }) => part === 'says' && weight >= 2);
    if (!lineBad && answer.reaction.says && !(bare && tries === 0)) break;
    returned.push({ says: answer.reaction.says, does: answer.reaction.does, faults: reading.faults.map(({ id, quote }) => ({ id, quote })) });
    craft.watch?.({ type: 'returned', role: role.id, faults: reading.faults.map(({ id }) => id) });
    const messages = againMessages(first.messages, answer.raw, askAgain(reading.faults, lang), lang);
    // A second try that does not arrive leaves the first one, which was good enough to be read.
    const raw = await craft.ask(messages, { kind: 'actor', temperature: HOT + 0.05 * (tries + 1), maxTokens: 420, signal: craft.signal }).catch((error: unknown) => { if (craft.signal?.aborted) throw error; return ''; });
    const again = readReaction(raw, role.name, setup.lang);
    if (!again) continue;
    const reaction = settled(again, first.still), next = read(reaction);
    if (next.score <= reading.score || !mustRepeat(next, tries + 1)) { answer = { ...answer, raw, reaction: { ...reaction, urge: reaction.urge ?? answer.reaction.urge } }; reading = next; }
  }
  if (reading.faults.some(({ weight }) => weight >= 2)) {
    const cut = trim(answer.reaction, reading.faults, limit);
    answer = { ...answer, reaction: { ...answer.reaction, ...cut } };
  }
  return { answer, returned };
}

const HANGING = new Set('que de la el los las un una mi tu su me te se lo le les nos a con por para sin si cuando porque pero y o como donde al del en no the a an my your his her to of with for if when because but and or as that i you'.split(' '));
/** Where somebody could cut in: after a word that leaves the rest hanging. */
export function cutPoint(says: string, random: Random): { heard: string; rest: string } | null {
  const words = says.split(/\s+/);
  if (words.length < 8) return null;
  const from = Math.max(3, Math.floor(words.length * 0.35)), to = Math.min(words.length - 3, Math.ceil(words.length * 0.8));
  const spots = Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k).filter((k) => !/[.!?…:;]$/.test(words[k - 1]));
  if (!spots.length) return null;
  const good = spots.filter((k) => HANGING.has(fold(words[k - 1]).replace(/[^\p{L}]/gu, '')));
  const at = pickOne(good.length ? good : spots, random);
  return { heard: words.slice(0, at).join(' ').replace(/[,;:]$/, ''), rest: words.slice(at).join(' ') };
}

const LEAVES: Record<Lang, RegExp> = {
  es: /(?:^|, |\by )(?:se va|se marcha|se larga|sale)(?: (?:de|a|al|por|hacia|dando|sin|con)\b|$)/u,
  en: /(?:^|, |\band )(?:leaves|walks out|goes out|storms out)(?: (?:the|through|by|into|without)\b|$)/u,
};
const NOT_LEAVING = /\b(?:sale (?:humo|agua|vapor)|leaves (?:the )?(?:\w+ )?(?:on|in|by|under|open|there|keys|cup|plate|glass|bag|coat|letter|money))/u;

/** One turn: the ones who are there take in the last thing, and one of them has the floor. */
export async function playTurn(setup: Setup, path: readonly Beat[], craft: Craft, order: TurnOrder = {}): Promise<Beat[]> {
  const stage = stageAt(setup, path), { random } = craft, now = craft.now ?? Date.now;
  const cast = setup.roles.filter(({ id }) => stage.present.has(id));
  if (!cast.length) throw new RehearsalError('nobody', setup.lang === 'es' ? 'No queda nadie en la sala.' : 'There is nobody left in the room.');
  const played = turnsOf(path), last = played.at(-1), over = last?.unsaid !== undefined;
  const wanted = order.roleId ? cast.filter(({ id }) => id === order.roleId) : [];
  let asked = wanted.length ? wanted : cast.length === 1 ? cast : cast.filter(({ id }) => id !== last?.role);
  if (over && !wanted.length && asked.length > 1) {
    const eager = [...asked].sort((a, b) => (last?.others?.[b.id]?.urge ?? 5) - (last?.others?.[a.id]?.urge ?? 5))[0];
    asked = [eager];
  }
  if (!wanted.length) asked = likely(asked, played, stage.push, random);
  craft.watch?.({ type: 'asking', roles: asked.map(({ id }) => id) });
  const alone = asked.length === 1;

  // Each one tries it a few ways at once, every way with its own nudge, and brings the best.
  const drafts = Math.max(1, Math.min(4, (craft.drafts ?? 1) + (alone && (craft.drafts ?? 1) > 1 ? 1 : 0)));
  const nudges = (role: Role): Array<Card | undefined> => {
    if (order.card || over) return Array.from({ length: drafts }, () => cardOf(order.card));
    const mood = moodOf(role, path, stage.tension), ban = cast.length === 1 ? ['few', 'order', 'yesbut', 'correct', 'mishear', 'aside', 'odd', 'lie'] : [];
    const first = deal(mood, random, { lang: setup.lang, push: stage.push[role.id], ban });
    // Whether the turn is a silence is settled once; or silences would never win against a line.
    return Array.from({ length: drafts }, (_, k) => !k || first?.silent ? first : deal(mood, random, { lang: setup.lang, ban: [...ban, 'quiet', ...(first ? [first.id] : [])] }));
  };
  const one = async (role: Role, card: Card | undefined): Promise<Answer> => {
    const limit = over ? Math.min(10, lengthFor(role, stage.tension, random)) : card?.max ?? lengthFor(role, stage.tension, random), still = !order.note && keepsStill(path, card, random);
    const made = await call(setup, path, role, { card, limit, still, cutIn: over, speak: over, note: order.note, tried: order.tried, move: order.move }, craft);
    return { role, ...made, reaction: settled(made.reaction, still), card, limit, still };
  };
  const spare = new Map<string, Answer[]>();
  const answers = await Promise.all(asked.map(async (role): Promise<Answer> => {
    const settled = await Promise.allSettled(nudges(role).map((card) => one(role, card))), made = settled.flatMap((row) => row.status === 'fulfilled' ? [row.value] : []);
    if (!made.length || settled.some((row) => row.status === 'rejected' && row.reason instanceof RehearsalError && row.reason.code === 'leak')) throw settled.find((row) => row.status === 'rejected')?.reason;
    const rated = made.map((answer) => ({ answer, ...worthOf(setup, path, answer, order, craft) })).sort((a, b) => b.worth - a.worth), [{ answer: best }] = rated;
    spare.set(role.id, rated.slice(1).filter(({ clean }) => clean).map(({ answer }) => answer));
    craft.watch?.({ type: 'answered', role: role.id, urge: best.reaction.urge });
    return best;
  }));

  const floor = alone ? answers[0] : whoGoes(answers, played, random), chosen = craft.pick ? await byEar(setup, path, floor, spare, craft) : floor;
  const { answer, returned } = await insist(setup, path, chosen, order, craft);
  const { reaction, role, card } = answer;
  const others: NonNullable<Beat['others']> = {};
  let moved = false;
  for (const other of answers) {
    if (other.role.id === role.id) continue;
    const { noticed, kept, move, urge, does } = other.reaction;
    const clean = does && !moved && random() < 0.55 && readTurn({ says: '', does }, { setup, path: [...path, { does: reaction.does } as Beat], roleId: other.role.id, banned: craft.banned }).score < 2;
    if (clean) moved = true;
    others[other.role.id] = { noticed, kept, move, urge, ...(clean ? { does } : {}) };
  }
  const cut = reaction.says && cast.length > 1 && !card?.max && !order.roleId && !played.slice(-3).some((beat) => beat.unsaid !== undefined) && random() < 0.08 + 0.03 * stage.tension
    ? cutPoint(reaction.says, random) : null;
  const whom = reaction.to && cast.find((other) => isNamed(reaction.to!, other.name) || fold(other.name).startsWith(fold(shortName(reaction.to!))));
  const beat: Beat = {
    id: craft.id(), parent: path.at(-1)?.id ?? null, at: now(), kind: 'turn', role: role.id,
    says: cut ? cut.heard : reaction.says, does: reaction.does, ...(cut ? { unsaid: cut.rest } : {}), ...(whom && whom.id !== role.id && cast.length > 2 ? { to: [whom.id] } : {}),
    inner: { noticed: reaction.noticed, kept: reaction.kept, move: reaction.move, urge: reaction.urge },
    ...(Object.keys(others).length ? { others } : {}), ...(card ? { card: card.id } : {}), ...(returned.length ? { returned } : {}), ...(craft.model ? { model: craft.model } : {}),
  };
  const kept = spare.get(role.id)?.filter((other, k, all) => [beat, ...all.slice(0, k).map(asBeat)].every((row) => alike(row, asBeat(other)) < 0.5)) ?? [];
  if (kept.length) beat.spare = kept.map(({ reaction: { says, does, noticed, kept: inside, move, urge }, card: nudge }) => ({ says, does, inner: { noticed, kept: inside, move, urge }, ...(nudge ? { card: nudge.id } : {}) }));
  if (reaction.does && LEAVES[setup.lang].test(fold(reaction.does)) && !NOT_LEAVING.test(fold(reaction.does))) {
    return [beat, { id: craft.id(), parent: beat.id, at: now() + 1, kind: 'exit', role: role.id }];
  }
  return [beat];
}

const asBeat = ({ role, reaction: { says, does } }: Answer): Beat => ({ id: '', parent: null, at: 0, kind: 'turn', role: role.id, says, does });
/** How good a draft is: what the reader has against it, and how much it sounds like whoever says it. */
function worthOf(setup: Setup, path: readonly Beat[], { role, reaction, card, limit }: Answer, order: TurnOrder, craft: Craft): { worth: number; clean: boolean } {
  const reading = readTurn(reaction, { setup, path, roleId: role.id, kept: reaction.kept, limit, card: card?.id, banned: craft.banned, tried: order.tried });
  const empty = !reaction.says && !reaction.does ? 3 : !reaction.says && !card?.silent ? 1 : 0, curt = reaction.says && limit >= 14 && !card?.max && wordsIn(reaction.says).length < limit * 0.35 ? 0.8 : 0;
  return { worth: 1.6 * theirs(setup, path, role.id, reaction.says) - reading.score - empty - curt + craft.random() * 0.4, clean: !mustRepeat(reading, 0) && !empty };
}

/** Between the best draft and the other good ones, the one that sounds true. What cannot be read leaves things as they were. */
async function byEar(setup: Setup, path: readonly Beat[], best: Answer, spare: Map<string, Answer[]>, craft: Craft): Promise<Answer> {
  const others = (spare.get(best.role.id) ?? []).filter((other) => alike(asBeat(best), asBeat(other)) < 0.8), all = [best, ...others];
  if (!others.length) return best;
  const said = await craft.ask(pickMessages(setup, path, best.role.id, all.map(({ reaction }) => reaction)), { kind: 'pick', temperature: 0, maxTokens: 12, signal: craft.signal }).catch((error: unknown) => { if (craft.signal?.aborted) throw error; return ''; });
  const chosen = all[Number(/\d+/.exec(said)?.[0]) - 1] ?? best;
  spare.set(best.role.id, all.filter((row) => row !== chosen));
  return chosen;
}

const TABLE = 3;
/** At a full table not everybody is about to speak: whoever has been spoken to, was bursting to say something or has been quiet too long. The rest hear it all the same. */
export function likely(roles: readonly Role[], played: readonly Beat[], push: Readonly<Record<string, string>>, random: Random): Role[] {
  if (roles.length <= TABLE) return [...roles];
  const back = [...played].reverse(), [last] = back;
  const score = ({ id, name }: Role): number => {
    const since = back.findIndex((beat) => beat.role === id), quiet = since < 0 ? played.length : since, urge = back.find((beat) => beat.others?.[id]?.urge !== undefined)?.others?.[id]?.urge ?? 5;
    return (last?.to?.includes(id) || (last?.says && isNamed(last.says, name)) ? 6 : 0) + (push[id] ? 3 : 0) + urge * 0.5 + Math.min(8, quiet) * 0.7 + random() * 3;
  };
  return roles.map((role) => ({ role, at: score(role) })).sort((a, b) => b.at - a.at).slice(0, TABLE).map(({ role }) => role);
}

/** The floor goes to whoever cannot wait, unless they have had it too much. */
function whoGoes(answers: readonly Answer[], played: readonly Beat[], random: Random): Answer {
  const recent = played.slice(-8), last = played.at(-1);
  const score = ({ role, reaction, card }: Answer): number => {
    const share = recent.length ? recent.filter((beat) => beat.role === role.id).length / recent.length : 0;
    const called = last?.says && isNamed(last.says, role.name) ? 3 : 0;
    return (reaction.urge ?? 5) + (random() - 0.5) * 3 + called - share * 7 + (reaction.says ? 2 : card?.silent ? 0 : -2);
  };
  return [...answers].map((answer) => ({ answer, at: score(answer) })).sort((a, b) => b.at - a.at)[0].answer;
}

export interface Direction {
  tension?: number;
  room?: Record<string, string>;
  push?: Record<string, string>;
  /** The scene ends, and with which beat. */
  cut?: { keep: string; why: string };
}

/** The director looks at the whole scene and says how it stands. Null when the answer cannot be read. */
export async function direct(setup: Setup, path: readonly Beat[], craft: Craft, hold = 0): Promise<Direction | null> {
  const shown = path.filter((beat) => !['cut', 'note', 'goal'].includes(beat.kind)), earliest = Math.max(4, Math.round(setup.length * 0.55), hold);
  if (!shown.length) return null;
  craft.watch?.({ type: 'director' });
  const answer = readObject(await craft.ask(directorMessages(setup, path, earliest), { kind: 'director', temperature: 0.3, maxTokens: 500, signal: craft.signal }));
  if (!answer) return null;
  const names = namesOf(setup), tension = Number(answer.tension);
  // The director has seen everybody from the inside, and this goes back to one of them: only what can be seen, clause by clause.
  const room = byName(answer.sala ?? answer.room, names, (row) => textOf(row).slice(0, 160) || undefined);
  for (const [id, text] of Object.entries(room)) {
    const seen = text.split(/(?<=[,;.])\s+/).filter((part) => !MIND[setup.lang].test(fold(part)) && !slipsIn(part, setup, path, id).length && !leaksIn(part, setup, path, id).length).join(' ').replace(/[,;.\s]+$/, '');
    if (seen) room[id] = seen; else delete room[id];
  }
  const push = byName(answer.cartas ?? answer.cards, names, (row) => cardOf(textOf(row).split(/[\s(]/)[0])?.id);
  if (answer.vueltas === true || answer.circling === true) for (const { id } of setup.roles) push[id] ??= 'turn';
  const wants = answer.corta === true || answer.cut === true, over = turnsOf(path).length >= Math.max(setup.length, hold) + 4;
  const at = Math.round(Number(answer.ultimo ?? answer.last));
  const keep = shown[Number.isFinite(at) ? Math.max(0, Math.min(shown.length, at) - 1) : shown.length - 1];
  const enough = turnsOf(path).length >= earliest;
  return {
    ...(Number.isFinite(tension) ? { tension: Math.max(0, Math.min(10, tension)) } : {}), ...(Object.keys(room).length ? { room } : {}), ...(Object.keys(push).length ? { push } : {}),
    ...((wants && enough) || over ? { cut: { keep: keep.id, why: textOf(answer.motivo ?? answer.why).slice(0, 160) } } : {}),
  };
}

/** Somebody reads the scene whole and says which turns do not stand. Empty when it cannot be read, or when all of them do. */
export async function review(setup: Setup, path: readonly Beat[], craft: Craft): Promise<Array<{ beatId: string; why: string }>> {
  const shown = path.filter((beat) => !['cut', 'note', 'goal'].includes(beat.kind));
  if (turnsOf(shown).length < 4) return [];
  const answer = readObject(await craft.ask(reviewMessages(setup, path), { kind: 'director', temperature: 0.2, maxTokens: 400, signal: craft.signal })), rows = answer?.flojos ?? answer?.weak;
  const out = new Map<string, string>();
  for (const row of Array.isArray(rows) ? rows as Array<Record<string, unknown> | null> : []) {
    const beat = shown[Number(row?.turno ?? row?.turn) - 1], why = textOf(row?.porque ?? row?.why).replace(/[.\s]+$/, '').slice(0, 160);
    if (beat?.kind === 'turn' && why && !out.has(beat.id) && out.size < 4) out.set(beat.id, why);
  }
  return [...out].map(([beatId, why]) => ({ beatId, why }));
}

/** When the director is worth asking: every few turns, and whenever somebody comes, goes or something happens. */
export function directorDue(setup: Setup, path: readonly Beat[]): boolean {
  const since = [...path].reverse().findIndex((beat) => beat.tension !== undefined);
  const recent = path.slice(since < 0 ? 0 : path.length - since);
  const turns = turnsOf(recent).length;
  if (recent.some((beat) => ['event', 'enter', 'exit'].includes(beat.kind)) && turns >= 1) return true;
  return turns >= (turnsOf(path).length >= setup.length * 0.6 ? 2 : 3);
}

export type Step = { type: 'beats'; beats: Beat[] } | { type: 'direction'; beatId: string; direction: Direction } | { type: 'cut'; beat: Beat };

/**
 * Let it run. The director reads while the next turn is being played, so the
 * scene never waits; when the cut comes, the turn played meanwhile is left
 * after it, out of the scene but there to be read.
 */
export async function* play(setup: Setup, start: readonly Beat[], craft: Craft, options: { turns?: number; order?: TurnOrder; /** What the author has thrown in meanwhile, already hung from the last beat. */ between?: (last: string | null) => Promise<Beat[]>; /** No cut before this many turns: the author has asked for more. */ hold?: number } = {}): AsyncGenerator<Step, void> {
  let path = [...start];
  let looking: { beatId: string; done: Promise<Direction | null> } | null = null;
  const limit = options.turns ?? Math.max(setup.length - turnsOf(start).length, 0) + 6;
  const settle = async function* (wait: boolean): AsyncGenerator<Step, boolean> {
    if (!looking) return false;
    const { beatId, done } = looking;
    const state = wait ? await done : await Promise.race([done, Promise.resolve(undefined)]);
    if (state === undefined) return false;
    looking = null;
    if (!state) return false;
    path = path.map((beat) => beat.id === beatId ? { ...beat, ...(state.tension !== undefined ? { tension: state.tension } : {}), ...(state.room ? { room: state.room } : {}), ...(state.push ? { push: state.push } : {}) } : beat);
    yield { type: 'direction', beatId, direction: state };
    if (!state.cut) return false;
    const beat: Beat = { id: craft.id(), parent: path.at(-1)!.id, at: (craft.now ?? Date.now)(), kind: 'cut', keep: state.cut.keep, why: state.cut.why };
    path.push(beat);
    yield { type: 'cut', beat };
    return true;
  };
  for (let n = 0; n < limit; n++) {
    if (craft.signal?.aborted) return;
    path.push(...await options.between?.(path.at(-1)?.id ?? null) ?? []);
    const beats = await playTurn(setup, path, craft, n === 0 ? options.order : undefined);
    path.push(...beats);
    yield { type: 'beats', beats };
    if (yield* settle(true)) return;
    const present = stageAt(setup, path).present.size;
    // With nobody left to talk to there is one more thing to see: what the one who stays does.
    if (present <= 1 && setup.roles.length > 1 && beats.at(-1)?.kind !== 'exit' && path.some((beat) => beat.kind === 'exit')) {
      const beat: Beat = { id: craft.id(), parent: path.at(-1)!.id, at: (craft.now ?? Date.now)(), kind: 'cut', keep: path.filter((b) => b.kind === 'turn' || b.kind === 'exit').at(-1)!.id, why: setup.lang === 'es' ? 'Se queda a solas' : 'Left alone' };
      path.push(beat);
      yield { type: 'cut', beat };
      return;
    }
    if (directorDue(setup, path)) {
      const done = direct(setup, path, craft, options.hold).catch((error: unknown) => { if (craft.signal?.aborted) throw error; return null; });
      done.catch(() => undefined);
      looking = { beatId: path.at(-1)!.id, done };
    }
  }
  yield* settle(true);
}

/** The same moment played other ways, each with a different aim and none like another. */
export async function otherWays(setup: Setup, before: readonly Beat[], roleId: string, used: readonly Beat[], craft: Craft, count = 3): Promise<Beat[]> {
  const role = setup.roles.find(({ id }) => id === roleId)!, { random } = craft, stage = stageAt(setup, before);
  const tried = used.flatMap((beat) => beat.says ? [beat.says + (beat.unsaid ? ` ${beat.unsaid}` : '')] : []);
  const moves = new Set(used.map((beat) => beat.inner?.move).filter(Boolean)), cards = new Set(used.map((beat) => beat.card));
  const wanted: Array<{ move: string; card?: Card }> = [];
  while (wanted.length < count) {
    const free = MOVES[setup.lang].filter((move) => !moves.has(move));
    const move = pickOne(free.length ? free : MOVES[setup.lang], random);
    moves.add(move);
    const card = deal(moodOf(role, before, stage.tension), random, { lang: setup.lang, ban: [...cards].filter((id): id is string => Boolean(id)), always: wanted.length > 0 });
    cards.add(card?.id);
    wanted.push({ move, card });
  }
  craft.watch?.({ type: 'asking', roles: [roleId] });
  const one = async ({ move, card }: (typeof wanted)[number], also: readonly string[]): Promise<Beat> => {
    const limit = card?.max ?? lengthFor(role, stage.tension, random), order: TurnOrder = { roleId, tried: [...tried, ...also], move };
    const made = await call(setup, before, role, { card, limit, tried: order.tried, move }, craft);
    const { answer, returned } = await insist(setup, before, { role, ...made, card, limit }, order, craft);
    const { says, does, noticed, kept, move: aim, urge } = answer.reaction;
    return {
      id: craft.id(), parent: before.at(-1)?.id ?? null, at: (craft.now ?? Date.now)(), kind: 'turn', role: roleId, says, does, inner: { noticed, kept, move: aim ?? move, urge },
      ...(card ? { card: card.id } : {}), ...(returned.length ? { returned } : {}), ...(craft.model ? { model: craft.model } : {}),
    };
  };
  const made = await Promise.all(wanted.map((row) => one(row, [])));
  // They were asked at once, so two may still coincide: the later one goes again knowing the others.
  for (let k = 1; k < made.length; k++) {
    if (made.slice(0, k).some((other) => alike(other, made[k]) >= 0.5)) made[k] = await one(wanted[k], made.slice(0, k).flatMap(({ says }) => says ? [says] : []));
  }
  return made.map((beat, k) => ({ ...beat, at: beat.at + k }));
}

/** How close two ways of playing a moment are, 0 to 1. */
export function alike(a: Beat, b: Beat): number {
  if (!a.says && !b.says) return jaccard(meaning(a.does ?? ''), meaning(b.does ?? ''));
  if (!a.says || !b.says) return 0;
  const x = meaning(a.says), y = meaning(b.says);
  return x.length && y.length ? jaccard(x, y) : wordsIn(a.says).join(' ') === wordsIn(b.says).join(' ') ? 1 : 0;
}

export interface OpeningNotes { place: string; things: string[]; roles: Record<string, { away: boolean; at: string; saw: string }> }

const MIND: Record<Lang, RegExp> = {
  es: /(?<!\p{L})(?:pens|piens|sab(?:ia|e )|supo|record|recuerd|sinti|sient|sent(?:ia|ir)|temi|tem(?:ia|e )|quer(?:ia|e )|quier|quiso|imagin|sospech|comprend|entend|entiend|decid|olvid|dese|cre(?:ia|yo|e )|se (?:dijo|dice)|se pregunt|ocult|escond|callab|mentir|mient|mintio)/u,
  en: /(?<!\p{L})(?:thought|thinks?|knew|knows?|remember|felt|fear|want|imagin|suspect|understood|decid|forgot|wish|believ|wonder|hid |hiding|lied|kept to)/u,
};
/** The same said of oneself, in a book told in the first person: the verbs that only fit an “I”, and those that fit one behind it. */
const MINDS_TOLD: Record<Lang, RegExp> = { es: new RegExp(`${MIND.es.source}|(?<!\\p{L})(?:me (?:dije|digo|pregunt)|(?:creo|crei|temo|supe|quise|menti|senti|dudo|dude)(?!\\p{L})|se que(?!\\p{L})|no se (?:si|que|quien|donde|cuando|como|por que)(?!\\p{L}))`, 'u'), en: MIND.en };
const MINE: Record<Lang, RegExp> = {
  es: /^(?:me |no se |(?:pense|pienso|supe|se que|recorde|recuerdo|senti|siento|temi|temo|quise|quiero|imagine|imagino|sospeche|sospecho|comprendi|comprendo|entendi|entiendo|decidi|decido|olvide|olvido|desee|deseo|crei|creo|oculte|oculto|escondi|escondo|menti|miento|dudo|dude)(?!\p{L}))/u,
  en: /^$/,
};
const I: Record<Lang, RegExp> = { es: /(?<!\p{L})yo (?:\p{L}+ ){0,2}$/u, en: /(?<!\p{L})i(?:['’](?:d|m|ve))? (?:\p{L}+ ){0,2}$/u };
/** What somebody says they want or think is heard by whoever is there; what they do not say is not. */
const SAID = /(?<!\p{L})(?:dic|dij|pid|pregunt|contest|respond|cuent|cont|grit|susurr|repit|repet|murmur|tell|told|say|said|ask|answer|whisper)\p{L}*(?: a)?(?: \p{L}+)? (?:que|si|that|if|whether|s?he|they|you|i)(?: \p{L}+){0,4} $/u;
const UNSAID = /(?<!\p{L})(?:no|nunca|sin|never|not|without)(?: \p{L}+)? $|n['’]t $/u;
const reported = (text: string): boolean => { const said = SAID.exec(text); return Boolean(said) && !UNSAID.test(text.slice(0, said!.index)); };
/** Whose head a sentence is in: whoever is named closest before the verb that tells it, or `self` when it is the one who says “I”. Empty when it does not say; null when it tells nothing of the kind. */
export function headOf(sentence: string, people: readonly string[], lang: Lang, self?: string): string | null {
  const folded = fold(sentence), verb = (self ? MINDS_TOLD : MIND)[lang].exec(folded);
  if (!verb) return null;
  if (self && (MINE[lang].test(folded.slice(verb.index)) || I[lang].test(folded.slice(0, verb.index)))) return self;
  let whose = '', at = -1;
  for (const name of people) { const near = namedAt(folded, name).filter((index) => index < verb.index).at(-1) ?? -1; if (near > at) { at = near; whose = name; } }
  if (reported(folded.slice(0, verb.index))) return null;
  return whose || self || '';
}
/** Sentences that tell what goes on inside this one. */
export const mindsOf = (text: string, name: string, people: readonly string[], lang: Lang): string[] => sentences(text).filter((sentence) => headOf(sentence, people, lang) === name);
/** What the narrator tells of a text, paragraph by paragraph, without what anybody says in it. */
const narrationIn = (text: string): string => text.split(/\n+/).map((row) => { const split = splitParagraph(row.trim()); return split ? split.narration : row; }).filter(Boolean).join('\n');

/** Take from what a character is told anything that came out of somebody else's head. `self` is whoever tells the source in the first person. */
export function withoutMinds(told: string, source: string, own: string, others: readonly string[], lang: Lang, self?: string): string {
  if (self && own === self) return told;
  const people = [own, ...others];
  const inside = sentences(narrationIn(source)).filter((sentence) => { const head = headOf(sentence, people, lang, self); return head !== null && head !== own; }).map(meaning);
  return sentences(told).filter((sentence) => {
    const head = headOf(sentence, people, lang), stems = meaning(sentence);
    if (head === own) return true;
    if (head) return false;
    return !inside.some((theirs) => stems.join(' ') === theirs.join(' ') || stems.length >= 3 && theirs.length >= 3 && jaccard(stems, theirs) >= 0.6);
  }).join(' ');
}

/** `self` is the name of whoever tells it in the first person. */
export async function readOpening(opening: string, cast: ReadonlyArray<Draftee & { id: string }>, lang: Lang, craft: Craft, self?: string): Promise<OpeningNotes> {
  const answer = readObject(await craft.ask(openingMessages(opening, cast, lang, self), { kind: 'setup', temperature: 0.4, maxTokens: 1400, signal: craft.signal }));
  if (!answer) throw new RehearsalError('model', lang === 'es' ? 'El modelo no ha contestado nada que se pueda usar.' : 'The model gave nothing usable.');
  const names = Object.fromEntries(cast.map(({ id, name }) => [id, name]));
  const rows = byName(answer.personajes ?? answer.characters, names, (row) => {
    const value = (row ?? {}) as Record<string, unknown>;
    return { away: value.esta === false || value.here === false, at: textOf(value.donde ?? value.where).slice(0, 200), saw: textOf(value.visto ?? value.saw).slice(0, 1600) };
  });
  return {
    place: textOf(answer.lugar ?? answer.place).slice(0, 240), things: [...new Set(listOf(answer.cosas ?? answer.things).map((thing) => thing.replace(/[.\s]+$/, '')))].slice(0, 18),
    roles: Object.fromEntries(cast.map(({ id, name }) => {
      const row = rows[id] ?? { away: false, at: '', saw: '' };
      return [id, { ...row, saw: withoutMinds(row.saw, opening, name, cast.filter((other) => other.id !== id).map((other) => other.name), lang, self) }];
    })),
  };
}

export async function proposeWants(opening: string, place: string, cast: ReadonlyArray<Draftee & { id: string }>, lang: Lang, craft: Craft, self?: string): Promise<Record<string, Array<{ wants: string; hides: string }>>> {
  const answer = readObject(await craft.ask(wantsMessages(opening, place, cast, lang, self), { kind: 'setup', temperature: 0.9, maxTokens: 1200, signal: craft.signal }));
  return byName(answer, Object.fromEntries(cast.map(({ id, name }) => [id, name])), (row) => Array.isArray(row)
    ? row.map((pair) => { const value = (pair ?? {}) as Record<string, unknown>; return { wants: textOf(value.quiere ?? value.wants).slice(0, 200), hides: textOf(value.calla ?? value.hides).slice(0, 200) }; }).filter(({ wants }) => wants) : undefined);
}

export interface VoiceIdea { name: string; how: string; lines: string[] }
export async function proposeVoices(person: Draftee, others: ReadonlyArray<{ name: string; samples: readonly string[] }>, lang: Lang, craft: Craft): Promise<VoiceIdea[]> {
  const answer = readObject(await craft.ask(voiceMessages(person, others, lang), { kind: 'setup', temperature: 1, maxTokens: 1200, signal: craft.signal }));
  const rows = answer?.voces ?? answer?.voices;
  return (Array.isArray(rows) ? rows : []).map((row) => { const value = (row ?? {}) as Record<string, unknown>; return { name: textOf(value.nombre ?? value.name), how: textOf(value.como ?? value.how), lines: listOf(value.frases ?? value.lines).map((line) => onlySpeech(line).says).filter(Boolean).slice(0, 8) }; }).filter(({ lines }) => lines.length >= 3);
}
