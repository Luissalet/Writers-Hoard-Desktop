// ============================================================================
// One page of the game, from what the player writes to what is read
// ============================================================================
//
//   read    the attempt, and what each result would mean        (model, before any roll)
//   settle  dice, doors, objects, clues, effects                (settle.ts, no model)
//   answer  whoever is there, each from what they alone know    (model, one question per person)
//   pass    time runs: plans go on elsewhere, threats grow      (state.ts, no model)
//   write   the page, from the list of what happened            (model, as it is written)
//   note    what the page added to the world; three ways on     (model, while it is being read)
//
// A page is only returned whole. If anything fails or is stopped on the way,
// the game stays on the page before.
import { held, mindBrief, nameOf, pageBrief, judgeBrief } from './brief';
import { READ, MIND, NOTE, PLAN, LAST } from './schemas';
import { parseEffects } from './effects';
import { SAY } from './say';
import { lastStep, plainWalk, readingFrom, settle, type Settled } from './settle';
import { advance, allPeople, allThings, apply, callName, carried, cloneState, detailsOf, endingNow, endingsNear, freshState, HERO, pace, peopleAt, personById, personState, placeById, settleThreats, takeLast, thingById, thingsAt, traces, witness } from './state';
import { clip, clock, fold, neat, overlap, pick, takeSentences } from './text';
import { spent } from './vices';
import { judgeSystem, mindSystem, noteSystem, pageSystem, planSystem } from './voices';
import type { Lang, Act, Adventure, Llm, Page, Person, Reaction, Reading, State, Step } from './types';

export type Stage = 'reading' | 'people' | 'writing' | 'noting';
export interface TurnHooks {
  stage?: (stage: Stage) => void;
  /** Dice and consequences, before the page is written. */
  act?: (act: Act) => void;
  /** The page so far, whole sentences only. */
  text?: (soFar: string) => void;
}
export interface Played {
  page: Page;
  /** The same page with what comes after reading it: ways on, new things, or the epilogue. */
  noted: Promise<Page>;
}

export type PlayErrorCode = 'model' | 'empty' | 'over' | 'stopped';
export class PlayError extends Error {
  readonly code: PlayErrorCode;
  constructor(code: PlayErrorCode, message: string) { super(message); this.name = 'PlayError'; this.code = code; }
}

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const asText = (value: unknown, max = 400): string => (typeof value === 'string' && !/^(null|none)$/i.test(value.trim()) ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const asRow = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** One question with a shape, asked twice at most. */
export async function ask(llm: Llm, asked: Parameters<Llm['json']>[0], signal?: AbortSignal): Promise<Record<string, unknown>> {
  const call = neat(asked);
  let failure: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) throw new PlayError('stopped', 'stopped');
    try {
      const answer = asRow(await llm.json(attempt ? { ...call, temperature: Math.min(1, (call.temperature ?? 0.4) + 0.2) } : call, signal));
      if (Object.keys(answer).length) return answer;
    } catch (error) { failure = error; if (signal?.aborted) throw new PlayError('stopped', 'stopped'); if (error instanceof PlayError && error.message === 'no-model') throw error; }
  }
  throw failure instanceof PlayError ? failure : new PlayError('model', failure instanceof Error ? failure.message : 'The model gave no usable answer.');
}

/** What the player's line means here. One question, before any roll. */
export async function readAttempt(a: Adventure, page: Page, input: string, llm: Llm, signal?: AbortSignal): Promise<Reading> {
  const plain = lastStep(a, page.state, input) ?? plainWalk(a, page.state, input);
  if (plain) return plain;
  const raw = await ask(llm, { name: 'play_read', system: judgeSystem(a.style.lang), user: judgeBrief(a, page.state, page.text, input), schema: READ, maxTokens: 1000, temperature: 0.2 }, signal);
  return readingFrom(a, page.state, raw, input);
}

/** What only the lead perceives. */
const isOwn = (event: string, lang: Lang): boolean => event.startsWith(lang === 'en' ? 'They see this' : 'Ve esto');

/** Who has something to say about it: those it is aimed at, then one witness, if it can be noticed at all. */
function answering(a: Adventure, s: State, who: string[], result: Settled, idle: boolean): Person[] {
  const here = peopleAt(a, s, s.place).filter((person) => s.people[person.id].alive);
  const aimed = who.flatMap((id) => here.find((person) => person.id === id) ?? []).slice(0, 2);
  if (result.unseen || (idle && !aimed.length && !result.arriving)) return aimed;
  if (aimed.length) return aimed;
  // The one with most at stake: strong feelings about the hero, or something to hide.
  return [...here].sort((x, y) => Math.abs(s.people[y.id].trust) + y.hides.length - Math.abs(s.people[x.id].trust) - x.hides.length).slice(0, 1);
}

async function answer(a: Adventure, s: State, person: Person, events: string[], said: string | undefined, verdict: string, reach: readonly string[], llm: Llm, signal?: AbortSignal): Promise<Reaction | null> {
  try {
    const raw = await ask(llm, { name: 'play_mind', system: mindSystem(a, s, person), user: mindBrief(a, s, person, [], events, said, verdict, reach), schema: MIND, maxTokens: 400, temperature: 0.8 }, signal);
    const does = asText(raw.does, 220), says = asText(raw.says, 420).replace(/^[—–\-«"“\s]+|[»"”\s]+$/g, '');
    if (!does && !says) return null;
    const knows = s.people[person.id].knows;
    const tells = typeof raw.tells === 'string' && knows.includes(raw.tells) ? raw.tells : undefined;
    const goes = pick([...a.places, ...s.added.places], raw.goes)?.id;
    const among = (ids: readonly string[], value: unknown) => pick(ids.flatMap((id) => thingById(a, s, id) ?? []), value)?.id;
    return { who: person.id, does, says, why: asText(raw.why, 240), tells, claims: asText(raw.claims, 200) || undefined, lies: raw.lies === true, goes: goes && goes !== s.place ? goes : undefined, takes: among(reach, raw.takes), gives: among(held(s, person.id), raw.gives), trust: Math.max(-1, Math.min(1, Math.round(Number(raw.trust) || 0))), rethink: raw.rethink === true };
  } catch (error) { if (signal?.aborted) throw error; return null; }
}

/** Somebody whose plan no longer works makes another. Done while the page is being read. */
async function replan(a: Adventure, s: State, person: Person, llm: Llm, signal?: AbortSignal): Promise<Step[] | null> {
  const lang = a.style.lang, now = s.people[person.id];
  const user = [
    `${clock(s.at, lang)} → ${clock(a.end, lang)} (${a.deadline})`,
    [...a.places, ...s.added.places].map((place) => `[${place.id}] ${place.name}`).join(' · '),
    allPeople(a, s).filter((other) => other.id !== person.id && s.people[other.id].alive).map((other) => `[${other.id}] ${other.name}`).join(' · '),
    allThings(a, s).filter((thing) => { const at = s.things[thing.id].at; return 'person' in at && at.person === person.id; }).map((thing) => `[${thing.id}] ${thing.name}`).join(' · '),
    now.seen.slice(-8).map((row) => `${clock(row.at, lang)} ${row.text}`).join('\n'),
  ].filter(Boolean).join('\n');
  const raw = await ask(llm, { name: 'play_plan', system: planSystem(a, s, person), user, schema: PLAN, maxTokens: 700, temperature: 0.7 }, signal);
  const steps = asList(raw.steps).slice(0, 3).flatMap((value, index) => {
    const row = asRow(value), at = timeAfter(asText(row.at), s.at, a.end), where = pick([...a.places, ...s.added.places], row.where)?.id, does = asText(row.does, 260);
    if (at === null || !where || !does) return [];
    return [{ id: `${person.id}r${s.page}${index}`, at, where, does, secret: row.secret === true, then: parseEffects(a, s, row.then), ...(asText(row.sign) ? { sign: asText(row.sign, 200) } : {}) } satisfies Step];
  });
  return steps.length ? steps.sort((x, y) => x.at - y.at) : null;
}

/** "3:40" as the next time the clock says so after `from`. */
export function timeAfter(said: string, from: number, end: number): number | null {
  const hit = /(\d{1,2})[:.h](\d{2})?/.exec(said);
  if (!hit) return null;
  const day = (Number(hit[1]) % 24) * 60 + Number(hit[2] ?? 0);
  for (let at = day; at <= end + 1440; at += 1440) if (at > from) return at <= end ? at : null;
  return null;
}

const META = /(?:^|\s)(?:¿?qué (?:haces|harás|decides|quieres hacer)|what do you do|tirada de dados|dice roll|quien juega|the player)\b/iu;

/** Write a page sentence by sentence: only whole ones are shown, and one that talks about the game is left out. */
async function write(a: Adventure, brief: string, words: [number, number] | null, llm: Llm, hooks: TurnHooks, signal?: AbortSignal): Promise<string> {
  let shown = '', buffer = '';
  const add = (sentence: string) => { if (META.test(sentence)) return; shown += sentence; hooks.text?.(shown.trimStart()); };
  const full = await llm.prose({ ...neat({ system: pageSystem(a), user: words ? `${brief}\n${SAY[a.style.lang].length(words[0], words[1])}` : brief }), name: 'play_page', maxTokens: 900, temperature: 0.85 }, (piece) => {
    buffer += piece;
    const { whole, rest } = takeSentences(buffer);
    buffer = rest;
    whole.forEach(add);
  }, signal);
  if (!shown && !buffer) buffer = full;
  if (buffer.trim()) add(buffer);
  const text = tidy(shown);
  if (!text) throw new PlayError('empty', 'The model wrote nothing.');
  hooks.text?.(text);
  return text;
}

/** Straight typography and paragraphs, whatever the model sent. */
export function tidy(text: string): string {
  return text.replace(/\r/g, '').replace(/^\s*(?:#+ .*|\*\*[^*\n]+\*\*)\s*\n/u, '').replace(/\*+([^*\n]+)\*+/g, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n\n')
    .split(/\n+/).map((line) => line.trim().replace(/^[-–]\s*(?=[\p{Lu}¿¡])/u, '—')).filter(Boolean).join('\n\n').trim();
}

function mentions(a: Adventure, s: State, text: string): void {
  const said = fold(text);
  for (const person of allPeople(a, s)) {
    const now = s.people[person.id];
    if (!now.met && said.includes(fold(person.name.split(' ').slice(-1)[0])) && peopleAt(a, s, s.place).includes(person)) now.met = true;
  }
}

/** The first page: where they are and what presses. */
export async function openGame(a: Adventure, seed: number, llm: Llm, hooks: TurnHooks = {}, signal?: AbortSignal): Promise<Played> {
  const started = Date.now(), s = freshState(a, seed), T = SAY[a.style.lang];
  s.page = 1;
  hooks.stage?.('writing');
  const place = placeById(a, s, s.place);
  const here = peopleAt(a, s, s.place).filter((person) => s.people[person.id].alive);
  const events = [T.begins(a.hero.name, a.hero.who, a.hero.wants), T.hour(clock(s.at, a.style.lang), a.deadline, clock(a.end, a.style.lang)), ...here.map((person) => `${callName(a, s, person.id)}: ${clip(person.look, 120)}`)];
  const text = await write(a, `${T.open(a.premise)}\n\n${pageBrief(a, s, { events, before: '', arriving: Boolean(place), spent: [] })}`, null, llm, hooks, signal);
  mentions(a, s, text);
  const page: Page = { id: newId(), parent: null, n: 1, input: null, act: null, text, choices: [], state: s, at: Date.now(), ms: Date.now() - started };
  return { page, noted: note(a, page, llm, hooks, [], signal) };
}

/** One turn. `trail` is the game up to `page`, oldest first. `ready` is what the attempt means, when somebody thought of it before it was made. */
export async function playTurn(a: Adventure, page: Page, trail: readonly Page[], input: string, llm: Llm, hooks: TurnHooks = {}, signal?: AbortSignal, ready?: Promise<Reading>): Promise<Played> {
  if (page.state.over) throw new PlayError('over', 'This game has already ended.');
  if (!input.trim()) throw new PlayError('empty', 'Nothing was written.');
  const started = Date.now(), T = SAY[a.style.lang], lang = a.style.lang;
  hooks.stage?.('reading');
  const reading = await ready?.catch(() => null) ?? await readAttempt(a, page, input, llm, signal);
  const s = cloneState(page.state);
  s.page = page.n + 1;
  const before = { place: s.place, clues: Object.keys(s.clues).length, known: Object.keys(s.known).length, trust: JSON.stringify(Object.values(s.people).map((row) => row.trust)), things: JSON.stringify(s.things) };
  const result = settle(a, s, reading);
  const events = [...result.events];
  // Whoever is there sees it when it happens: the ones at the end of a walk, on arrival.
  const atDoor = result.road.length ? [T.arrives(a.hero.name), ...result.events.filter((event) => !result.road.includes(event) && !isOwn(event, lang))] : [];
  const seenBy = () => {
    if (!result.unseen) witness(a, s, s.place, atDoor.length ? atDoor.join(' ') : [result.outcome === 'miss' ? T.tries(reading.seen) : reading.seen, reading.says ? T.says(a.hero.name, reading.says) : ''].filter(Boolean).join(' '));
    s.log.push({ at: s.at, place: s.place, who: [HERO, ...peopleAt(a, s, s.place).map((person) => person.id)], text: result.events.slice(0, 3).join(' '), seen: true, page: s.page, kind: 'hero' });
  };
  if (!(reading.kind === 'go' && result.arriving)) seenBy();

  // Walking takes its time before arriving; the rest, while it is done.
  const natural = result.outcome === 'price' && !result.exact ? result.minutes * 1.3 : result.minutes;
  const left = Math.max(0, a.end - s.at);
  // The last thing somebody does takes what it takes: nothing else is let in between.
  const closing = Boolean(reading.ends) && result.outcome !== 'miss' && result.outcome !== 'refused';
  const minutes = Math.min(left, result.exact || closing ? result.minutes : pace(a, s, natural));
  if (reading.kind === 'go' && result.arriving && result.minutes > left) {
    events.splice(0, events.length, T.midway(a.hero.name, nameOf(a, s, s.place), a.deadline));
    s.place = before.place;
    result.arriving = false;
  }
  const lost = new Set<string>();
  const pass = (length: number) => { const passed = advance(a, s, length); passed.lost.forEach((id) => lost.add(id)); return passed; };
  const noticed: string[] = [];
  const notice = (passed: ReturnType<typeof advance>) => {
    for (const id of passed.came) if (!passed.noticed.some((text) => fold(text).includes(fold(nameOf(a, s, id))))) noticed.push(T.arrives(callName(a, s, id)));
    noticed.push(...passed.noticed);
    for (const id of passed.went) if (!passed.came.includes(id) && s.people[id].place !== s.place) noticed.push(T.leaves(callName(a, s, id)));
  };
  if (reading.kind === 'go' && result.arriving) {
    // On the road nobody sees them and they see nobody.
    const arrivedAt = s.place;
    s.place = '';
    const passed = pass(minutes);
    s.place = arrivedAt;
    seenBy();
    events.push(...traces(s).map(T.trace));
    noticed.push(...passed.noticed);
    // Walking takes what it takes; late in a game, arriving takes a while too, or it would not end when it was meant to.
    const linger = s.page > a.pages * 0.6 ? Math.min(a.end - s.at, pace(a, s, 5) - minutes) : 0;
    if (linger > 0) notice(pass(linger));
  } else if (reading.kind === 'wait') {
    // Waiting ends when something happens.
    for (let more = Math.min(left, Math.max(5, minutes)); more > 0; more -= 5) { const passed = pass(Math.min(5, more)); notice(passed); if (passed.noticed.length || passed.came.length) break; }
  }

  hooks.stage?.('people');
  const around = peopleAt(a, s, s.place).filter((person) => s.people[person.id].alive);
  const people = answering(a, s, result.outcome === 'refused' && result.why !== 'assumes' && result.why !== 'law' ? [] : reading.who, result, ['look', 'wait', 'other'].includes(reading.kind) && reading.hard === 0);
  const hero = a.hero.name;
  const seen = [...(atDoor.length ? atDoor : result.events.filter((event) => !isOwn(event, lang))), ...noticed];
  // What lies here in sight, and what the lead is holding out.
  const reach = [...thingsAt(a, s, s.place).filter((thing) => !thing.fixed && !s.things[thing.id].hidden).map((thing) => thing.id), ...(reading.kind === 'give' || reading.kind === 'talk' ? [reading.using, reading.on] : []).filter((id): id is string => id !== undefined && id in s.things && 'hero' in s.things[id].at)];
  const answers = await Promise.all(people.map((person) => {
    const aimed = reading.who.includes(person.id) && reading.hard > 0;
    const verdict = !aimed ? '' : [
      result.outcome === 'win' ? T.won(hero, reading.win.text) : result.outcome === 'price' ? T.paid(hero, reading.win.text, reading.price.text) : result.outcome === 'miss' ? T.lost(hero, reading.miss.text) : '',
      ...result.learnt.filter((id) => s.people[person.id].knows.includes(id)).map((id) => T.tell(id, a.facts.find((fact) => fact.id === id)!.text)),
    ].filter(Boolean).join('\n');
    return answer(a, s, person, seen, reading.says, verdict, reach, llm, signal);
  }));
  const reactions = answers.filter((row): row is Reaction => row !== null);
  for (const reaction of reactions) {
    const now = s.people[reaction.who], name = callName(a, s, reaction.who);
    events.push(T.reacts(name, reaction.does, reaction.says));
    // What the attempt did to them and what they make of it are the same step, not two.
    if (reaction.trust && Math.sign(now.trust - (page.state.people[reaction.who]?.trust ?? now.trust)) !== Math.sign(reaction.trust)) apply(a, s, { do: 'trust', who: reaction.who, by: reaction.trust });
    if (reaction.tells) {
      now.told = [...new Set([...(now.told ?? []), reaction.tells])];
      // What goes down in the notebook has to be on the page.
      if (apply(a, s, { do: 'learn', who: HERO, fact: reaction.tells })) { result.learnt.push(reaction.tells); events.push(T.lets(name, a.facts.find((fact) => fact.id === reaction.tells)!.text)); }
      for (const other of peopleAt(a, s, s.place)) if (other.id !== reaction.who) apply(a, s, { do: 'learn', who: other.id, fact: reaction.tells });
    }
    if (reaction.claims) s.said = [...s.said, { at: s.at, page: s.page, who: reaction.who, text: reaction.claims, ...(reaction.lies ? { lie: true } : {}) }].slice(-60);
    witness(a, s, s.place, T.reacts(name, reaction.does, reaction.says), [reaction.who]);
    now.seen = [...now.seen, { at: s.at, text: T.reacts(name, reaction.does, reaction.says) }].slice(-24);
    // Nobody parts with a thing when they have just refused, nor to somebody they do not know well.
    if (reaction.gives && (now.trust >= 1 || ((result.outcome === 'win' || result.outcome === 'price') && reading.who.includes(reaction.who))) && apply(a, s, { do: 'give', thing: reaction.gives, to: HERO })) events.push(T.hands(name, nameOf(a, s, reaction.gives), a.hero.name));
    if (reaction.takes && !('person' in s.things[reaction.takes].at) && apply(a, s, { do: 'give', thing: reaction.takes, to: reaction.who })) events.push(T.picks(name, nameOf(a, s, reaction.takes)));
    if (reaction.goes) { apply(a, s, { do: 'move', who: reaction.who, to: reaction.goes }); events.push(s.visited.includes(reaction.goes) ? T.leavesFor(name, nameOf(a, s, reaction.goes)) : T.leaves(name)); }
    if (reaction.rethink) lost.add(reaction.who);
  }
  if (!(reading.kind === 'go' && result.arriving) && reading.kind !== 'wait') notice(pass(minutes));
  // The clock can run more than the gesture asks for: whoever reads has to notice it too.
  if (reading.kind !== 'go' && reading.kind !== 'wait' && s.at - page.state.at - reading.minutes >= 20) events.push(T.passes(clock(s.at, lang)));
  noticed.push(...settleThreats(a, s));
  events.push(...noticed.filter((text, index, all) => all.indexOf(text) === index && !events.includes(text)).slice(0, 4));

  const moved = s.place !== before.place;
  const anything = moved || Object.keys(s.clues).length > before.clues || Object.keys(s.known).length > before.known || JSON.stringify(s.things) !== before.things || JSON.stringify(Object.values(s.people).map((row) => row.trust)) !== before.trust || result.outcome === 'miss' || result.outcome === 'price' || noticed.length > 0;
  s.still = anything ? 0 : s.still + 1;
  const act: Act = { reading, outcome: result.outcome, ...(result.why ? { why: result.why } : {}), ...(result.roll ? { roll: result.roll } : {}), minutes: s.at - page.state.at, events, reactions, found: result.found, learnt: [...new Set(result.learnt)] };
  // Two pages without news: somebody with something at stake comes looking, instead of the player having to guess.
  if (s.still >= 2) { const nudge = stir(a, s); if (nudge) { events.push(nudge); s.still = 0; } }
  const near = endingsNear(a, page.state).some((row) => row.id === reading.ends);
  const chosen = result.outcome === 'miss' || result.outcome === 'refused' ? undefined : near ? takeLast(a, s, reading.ends) : a.endings.find((row) => row.id === reading.ends);
  s.over = chosen ? { ending: chosen.id, title: chosen.title, kind: chosen.kind, at: s.at } : endingNow(a, s);
  hooks.act?.(act);

  hooks.stage?.('writing');
  const ending = s.over ? a.endings.find((row) => row.id === s.over!.ending) : undefined;
  const sentences = events.length;
  const size: [number, number] = reading.kind === 'talk' ? [45 + sentences * 12, 85 + sentences * 22] : [50 + sentences * 12, 90 + sentences * 24];
  if (moved && !page.state.visited.includes(s.place)) { size[0] += 25; size[1] += 45; }
  const brief = pageBrief(a, s, { events, before: page.text, arriving: moved && !page.state.visited.includes(s.place), spent: spent(a, [...trail, page], s.place), gone: around.filter((person) => s.people[person.id].place !== s.place) });
  const text = await write(a, s.over ? `${brief}\n\n${T.last(ending?.sense || a.deadline)}` : brief, s.over ? null : [Math.min(size[0], 130), Math.min(size[1], 210 + Math.max(0, sentences - 6) * 15)], llm, hooks, signal);
  mentions(a, s, text);
  const next: Page = { id: newId(), parent: page.id, n: page.n + 1, input: input.trim(), act, text, choices: [], state: s, at: Date.now(), ms: Date.now() - started };
  return { page: next, noted: s.over ? epilogue(a, next, llm, hooks, signal) : note(a, next, llm, hooks, [...lost], signal) };

  function stir(adventure: Adventure, state: State): string | null {
    const soon = allPeople(adventure, state).flatMap((person) => state.people[person.id].plan.map((step) => ({ person, step }))).filter(({ person, step }) => state.people[person.id].alive && !step.secret && step.at < adventure.end).sort((x, y) => x.step.at - y.step.at)[0];
    if (soon) {
      const passed = pass(Math.max(1, Math.min(45, soon.step.at - state.at)));
      if (passed.noticed.length) return passed.noticed[0];
    }
    const near = [...allPeople(adventure, state)].filter((person) => state.people[person.id].alive && state.people[person.id].place && state.people[person.id].place !== state.place)
      .sort((x, y) => y.hides.length + Math.abs(state.people[y.id].trust) - x.hides.length - Math.abs(state.people[x.id].trust))[0];
    if (!near) return null;
    apply(adventure, state, { do: 'move', who: near.id, to: state.place });
    return lang === 'en' ? `${callName(adventure, state, near.id)} arrives: has been looking for ${hero}.` : `Llega ${callName(adventure, state, near.id)}: venía buscando a ${hero}.`;
  }
}

/** What should have come after a page and did not (the app was closed while it was being read). */
export function finishPage(a: Adventure, page: Page, llm: Llm, signal?: AbortSignal): Promise<Page> {
  return page.state.over ? epilogue(a, page, llm, {}, signal) : note(a, page, llm, {}, [], signal);
}

/** After the page: what it added to the world, three ways on, and whoever has to change their plans. Never fails: a page without this is still a page. */
async function note(a: Adventure, page: Page, llm: Llm, hooks: TurnHooks, lost: string[], signal?: AbortSignal): Promise<Page> {
  hooks.stage?.('noting');
  const s = cloneState(page.state), lang = a.style.lang;
  const place = placeById(a, s, s.place);
  // Whoever reads the page is not told of things nobody has seen; what exists already is not made twice either way.
  const inSight = [...thingsAt(a, s, s.place), ...carried(a, s)].map((thing) => thing.name).concat(detailsOf(a, s));
  const there = [...allThings(a, s).map((thing) => thing.name), ...(place?.details ?? []), ...(s.added.details[s.place] ?? [])];
  const user = [
    `${place?.name}. ${peopleAt(a, s, s.place).map((person) => callName(a, s, person.id)).join(', ')}`,
    `${lang === 'en' ? 'ALREADY THERE' : 'YA ESTABA'}: ${inSight.join('; ')}`,
    `${lang === 'en' ? 'TAKEN AS TRUE' : 'SE DA POR CIERTO'}: ${[...a.laws.map((law) => law.text), ...a.facts.filter((fact) => fact.id in s.known).map((fact) => fact.text)].slice(-10).join(' / ')}`,
    `${lang === 'en' ? 'WANTS' : 'QUIERE'}: ${a.hero.wants}`,
    page.input ? `${lang === 'en' ? 'HAS JUST DONE' : 'ACABA DE HACER'}: ${page.input}` : '',
    `${lang === 'en' ? 'PAGE' : 'PÁGINA'}:\n${page.text}`,
  ].filter(Boolean).join('\n');
  const [raw] = await Promise.all([
    ask(llm, { name: 'play_note', system: noteSystem(lang), user, schema: NOTE, maxTokens: 500, temperature: 0.6 }, signal).catch(() => ({} as Record<string, unknown>)),
    ...lost.slice(0, 2).map(async (id) => { const person = personById(a, s, id); if (!person || !s.people[id].alive) return; const plan = await replan(a, s, person, llm, signal).catch(() => null); if (plan) s.people[id].plan = plan; }),
  ]);
  for (const value of asList(raw.things).slice(0, 3)) {
    const name = asText(asRow(value).name, 60);
    if (!name || there.some((known) => overlap(name, known) >= 0.6 || overlap(known, name) >= 0.8) || allPeople(a, s).some((person) => overlap(name, person.name) > 0.5)) continue;
    const id = `n${s.added.things.length + 1}`;
    s.added.things.push({ id, name, look: '', use: '', at: { place: s.place } });
    s.things[id] = { at: { place: s.place }, hidden: false };
  }
  const details = asList(raw.details).map((value) => asText(value, 90)).filter((text) => text && !there.some((known) => overlap(text, known) >= 0.6)).slice(0, 2);
  const gone = asList(raw.gone).flatMap((value) => detailsOf(a, s).find((known) => overlap(known, asText(value, 90)) >= 0.8) ?? []).slice(0, 3);
  if (gone.length) s.added.gone = { ...s.added.gone, [s.place]: [...(s.added.gone?.[s.place] ?? []), ...gone] };
  if (details.length) s.added.details[s.place] = [...(s.added.details[s.place] ?? []), ...details].slice(-6);
  for (const value of asList(raw.people).slice(0, 2)) {
    const row = asRow(value), name = asText(row.name, 60), look = asText(row.look, 160);
    if (!name || fold(name) === fold(a.hero.name) || allPeople(a, s).some((person) => overlap(name, `${person.name} ${person.look}`) >= 0.5 || overlap(person.name, name) >= 0.5)) continue;
    const id = `x${s.added.people.length + 1}`;
    const person: Person = { id, name, look: look || name, who: look || name, voice: '', lines: [], place: s.place, wants: lang === 'en' ? 'to get on with their own business' : 'seguir a lo suyo', fears: '', never: '', opens: '', trust: 0, knows: [], hides: [], met: true, plan: [] };
    s.added.people.push(person);
    s.people[id] = personState(person);
  }
  const choices = asList(raw.choices).map((value) => asText(value, 120).replace(/^[\d.)\-•\s]+/, '').replace(/[.\s]+$/, '')).filter((text, index, all) => text.length > 3 && all.findIndex((other) => overlap(other, text) > 0.8) === index && (!page.input || overlap(page.input, text) < 0.8)).slice(0, 3);
  return { ...page, choices, state: s };
}

/** What became of each one, and where the game parted from the novel. */
async function epilogue(a: Adventure, page: Page, llm: Llm, hooks: TurnHooks, signal?: AbortSignal): Promise<Page> {
  hooks.stage?.('noting');
  const s = page.state, lang = a.style.lang;
  const user = [
    `${s.over?.title}. ${a.endings.find((row) => row.id === s.over?.ending)?.sense ?? ''}`,
    allPeople(a, s).filter((person) => !person.id.startsWith('x')).map((person) => { const now = s.people[person.id]; return `${person.name}: ${now.alive ? nameOf(a, s, now.place ?? '') : lang === 'en' ? 'dead' : 'ha muerto'}. ${person.wants}`; }).join('\n'),
    s.log.map((row) => `${clock(row.at, lang)} ${row.text}`).slice(-40).join('\n'),
    a.canon.length ? `${lang === 'en' ? 'WHAT THE NOVEL TELLS' : 'LO QUE CUENTA LA NOVELA'}:\n${a.canon.map((row) => `- ${row.text}`).join('\n')}` : '',
    `${lang === 'en' ? 'LAST PAGE' : 'ÚLTIMA PÁGINA'}:\n${page.text}`,
  ].filter(Boolean).join('\n\n');
  const system = lang === 'en'
    ? 'A played story has just ended. "after": what became of each person who mattered, one concrete sentence each (an image or a fact from days or years later, never a judgement), five at most, the lead first. "apart": where this game parted from what the novel tells: "novel" what the novel says, "here" what happened instead; only real differences, four at most, empty if none.'
    : 'Acaba de terminar una historia jugada. "after": qué fue de cada persona que importó, una frase concreta por cada una (una imagen o un hecho de días o años después, nunca un juicio), cinco como mucho y primero quien la protagoniza. "apart": dónde se separó esta partida de lo que cuenta la novela: "novel" lo que dice la novela, "here" lo que pasó en su lugar; solo diferencias de verdad, cuatro como mucho, vacío si no hay.';
  const raw = await ask(llm, { name: 'play_last', system, user, schema: LAST, maxTokens: 800, temperature: 0.7 }, signal).catch(() => ({} as Record<string, unknown>));
  return {
    ...page, last: {
      after: asList(raw.after).map((value) => ({ who: asText(asRow(value).who, 80), text: asText(asRow(value).text, 320) })).filter((row) => row.text).slice(0, 5),
      apart: asList(raw.apart).map((value) => ({ novel: asText(asRow(value).novel, 280), here: asText(asRow(value).here, 280) })).filter((row) => row.novel && row.here).slice(0, 4),
    },
  };
}
