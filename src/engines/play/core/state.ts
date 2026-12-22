// ============================================================================
// The world while it is played: what is where, who knows what, what time it is
// ============================================================================
//
// Every change goes through `apply` (one effect from a closed list) or
// `advance` (time passing: people carry on with their plans, threats grow).
// Both work on a copy the caller made with `cloneState`. An effect that makes
// no sense here (a door that does not exist, a dead man walking) is dropped and
// reported, never guessed.
import { fold } from './text';
import type { Adventure, Condition, Effect, Exit, Happening, Person, PersonState, Place, State, Step, Thing, Where, Ending } from './types';

export const HERO = 'hero';
const TRUST_MAX = 3;

export function cloneState(state: State): State { return structuredClone(state); }

export function freshState(adventure: Adventure, seed: number): State {
  const known: State['known'] = {};
  for (const fact of adventure.facts) if (!fact.secret) known[fact.id] = { at: adventure.start, how: 'start' };
  return {
    at: adventure.start, page: 0, dice: seed | 0, place: adventure.hero.place, marks: [], grit: 0,
    people: Object.fromEntries(adventure.people.map((person) => [person.id, personState(person)])),
    things: Object.fromEntries(adventure.things.map((thing) => [thing.id, { at: thing.at, hidden: thing.hidden === true }])),
    exits: {}, visited: [adventure.hero.place], known, clues: {}, said: [],
    threats: Object.fromEntries(adventure.threats.map((threat) => [threat.id, 0])),
    flags: [], tried: [], added: { places: [], people: [], things: [], details: {} }, log: [], still: 0,
  };
}

export function personState(person: Person): PersonState {
  return { place: person.dead ? null : person.place, alive: !person.dead, trust: person.trust, marks: [], knows: [...person.knows], met: person.met, seen: [], plan: structuredClone(person.plan) };
}

// ---------------------------------------------------------------------------
// Looking things up (what the adventure brought and what the pages have added)
// ---------------------------------------------------------------------------

export const allPlaces = (a: Adventure, s: State): Place[] => [...a.places, ...s.added.places];
/** What is in sight in a place, as things stand now. */
export const detailsOf = (a: Adventure, s: State, id: string | null = s.place): string[] => {
  const gone = s.added.gone?.[id ?? ''] ?? [];
  return [...(placeById(a, s, id)?.details ?? []), ...(s.added.details[id ?? ''] ?? [])].filter((text) => !gone.includes(text));
};
export const allPeople = (a: Adventure, s: State): Person[] => [...a.people, ...s.added.people];
export const allThings = (a: Adventure, s: State): Thing[] => [...a.things, ...s.added.things];
export const placeById = (a: Adventure, s: State, id: string | null): Place | undefined => allPlaces(a, s).find((place) => place.id === id);
export const personById = (a: Adventure, s: State, id: string): Person | undefined => allPeople(a, s).find((person) => person.id === id);
export const thingById = (a: Adventure, s: State, id: string): Thing | undefined => allThings(a, s).find((thing) => thing.id === id);

/** What the hero calls somebody: by name once met, by what they look like before. */
export function callName(a: Adventure, s: State, id: string): string {
  if (id === HERO) return a.hero.name;
  const person = personById(a, s, id);
  if (!person) return id;
  return s.people[id]?.met ? person.name : person.look.split(/[.,;]/)[0] || person.name;
}

export function peopleAt(a: Adventure, s: State, place: string | null): Person[] {
  return place ? allPeople(a, s).filter((person) => s.people[person.id]?.place === place) : [];
}

const isAt = (where: Where, place: string) => 'place' in where && where.place === place;
export function thingsAt(a: Adventure, s: State, place: string, withHidden = false): Thing[] {
  return allThings(a, s).filter((thing) => { const now = s.things[thing.id]; return now && isAt(now.at, place) && (withHidden || !now.hidden); });
}
export function carried(a: Adventure, s: State, who = HERO): Thing[] {
  return allThings(a, s).filter((thing) => {
    const at = s.things[thing.id]?.at;
    return at && (who === HERO ? 'hero' in at : 'person' in at && at.person === who);
  });
}

export interface OpenExit extends Exit { closed: boolean; unseen: boolean; from: string }
export function exitsFrom(a: Adventure, s: State, from: string, withHidden = false): OpenExit[] {
  const place = placeById(a, s, from);
  return (place?.exits ?? []).map((exit) => {
    const now = s.exits[`${from}>${exit.to}`];
    return { ...exit, from, closed: now ? now.locked : Boolean(exit.locked), unseen: now ? now.hidden : exit.hidden === true };
  }).filter((exit) => withHidden || !exit.unseen);
}

/** The shortest way over what the hero has seen, doors they can open included. `blocked` is the first door that stops them. */
/** Everywhere that can be walked to from here by ways nobody hides: the lead lives in this world. */
export function ground(a: Adventure, s: State): string[] {
  const seen = new Set([s.place, ...s.visited]), queue = [...seen];
  while (queue.length) for (const exit of exitsFrom(a, s, queue.shift()!)) if (!seen.has(exit.to)) { seen.add(exit.to); queue.push(exit.to); }
  return [...seen];
}

export function route(a: Adventure, s: State, to: string): { path: string[]; minutes: number; opens: OpenExit[]; blocked?: OpenExit } | null {
  const has = new Set(carried(a, s).map((thing) => thing.id));
  const search = (allowClosed: boolean) => {
    const best = new Map<string, { cost: number; path: string[]; opens: OpenExit[]; blocked?: OpenExit }>([[s.place, { cost: 0, path: [s.place], opens: [] }]]);
    const queue = [s.place];
    while (queue.length) {
      queue.sort((x, y) => best.get(x)!.cost - best.get(y)!.cost);
      const here = queue.shift()!;
      const now = best.get(here)!;
      for (const exit of exitsFrom(a, s, here)) {
        const opens = exit.closed && exit.locked?.key !== undefined && has.has(exit.locked.key);
        if (exit.closed && !opens && !allowClosed) continue;
        const cost = now.cost + exit.minutes;
        if (cost >= (best.get(exit.to)?.cost ?? Infinity)) continue;
        best.set(exit.to, { cost, path: [...now.path, exit.to], opens: opens ? [...now.opens, exit] : now.opens, blocked: now.blocked ?? (exit.closed && !opens ? exit : undefined) });
        queue.push(exit.to);
      }
    }
    return best.get(to);
  };
  const found = search(false) ?? search(true);
  return found ? { path: found.path, minutes: found.cost, opens: found.opens, ...(found.blocked ? { blocked: found.blocked } : {}) } : null;
}

// ---------------------------------------------------------------------------
// Conditions and effects
// ---------------------------------------------------------------------------

const placeOf = (s: State, who: string): string | null => (who === HERO ? s.place : s.people[who]?.place ?? null);

export function check(a: Adventure, s: State, condition: Condition): boolean {
  const value = (() => {
    switch (condition.is) {
      case 'at': return placeOf(s, condition.who) === condition.place;
      case 'has': return carried(a, s, condition.who).some((thing) => thing.id === condition.thing);
      case 'knows': return condition.who === HERO ? condition.fact in s.known : s.people[condition.who]?.knows.includes(condition.fact) === true;
      case 'alive': return condition.who === HERO ? true : s.people[condition.who]?.alive === true;
      case 'together': return s.people[condition.who]?.alive === true && s.people[condition.who].place === s.place;
      case 'trust': return (s.people[condition.who]?.trust ?? -9) >= condition.min;
      case 'full': return s.flags.includes(`full:${condition.threat}`);
      case 'flag': return s.flags.includes(condition.flag);
      case 'time': return s.at >= condition.from;
    }
  })();
  return condition.not ? !value : value;
}

/** Put one change into the world. False when it cannot be: nothing is touched then. */
export function apply(a: Adventure, s: State, effect: Effect): boolean {
  const person = 'who' in effect && effect.who !== HERO ? s.people[effect.who] : undefined;
  if ('who' in effect && effect.who !== HERO && !person) return false;
  switch (effect.do) {
    case 'move': {
      if (!placeById(a, s, effect.to)) return false;
      if (effect.who === HERO) arrive(s, effect.to);
      else { if (!person!.alive) return false; person!.place = effect.to; }
      return true;
    }
    case 'give': {
      const thing = s.things[effect.thing];
      if (!thing || 'gone' in thing.at || (effect.to !== HERO && !s.people[effect.to])) return false;
      if (thingById(a, s, effect.thing)?.fixed) return false;
      thing.at = effect.to === HERO ? { hero: true } : { person: effect.to };
      thing.hidden = false;
      return true;
    }
    case 'drop': {
      const thing = s.things[effect.thing];
      const place = effect.place ?? s.place;
      if (!thing || 'gone' in thing.at || !placeById(a, s, place)) return false;
      thing.at = { place };
      return true;
    }
    case 'break': { const thing = s.things[effect.thing]; if (!thing || 'gone' in thing.at) return false; thing.at = { gone: true }; return true; }
    case 'learn': {
      if (!a.facts.some((fact) => fact.id === effect.fact)) return false;
      if (effect.who === HERO) { if (effect.fact in s.known) return false; s.known[effect.fact] = { at: s.at, how: 'told' }; return true; }
      if (person!.knows.includes(effect.fact)) return false;
      person!.knows.push(effect.fact);
      return true;
    }
    case 'clue': return findClue(a, s, effect.clue).length > 0;
    case 'trust': person!.trust = Math.max(-TRUST_MAX, Math.min(TRUST_MAX, person!.trust + Math.max(-2, Math.min(2, effect.by)))); return effect.by !== 0;
    case 'harm': { const marks = effect.who === HERO ? s.marks : person!.marks; if (!effect.what.trim() || marks.some((mark) => fold(mark) === fold(effect.what))) return false; marks.push(effect.what.trim()); return true; }
    case 'heal': {
      const marks = effect.who === HERO ? s.marks : person!.marks;
      if (!marks.length) return false;
      const at = effect.what ? marks.findIndex((mark) => fold(mark) === fold(effect.what!)) : marks.length - 1;
      marks.splice(at < 0 ? marks.length - 1 : at, 1);
      return true;
    }
    case 'die': {
      // The hero does not die in the middle of a page: it is an ending's business.
      if (effect.who === HERO || !person!.alive) return false;
      person!.alive = false;
      person!.plan = [];
      for (const thing of carried(a, s, effect.who)) if (person!.place) s.things[thing.id].at = { place: person!.place };
      return true;
    }
    case 'open': case 'close': {
      const from = placeById(a, s, effect.place);
      const exit = from?.exits.find((row) => row.to === effect.to);
      if (!exit) return false;
      const locked = effect.do === 'close';
      s.exits[`${effect.place}>${effect.to}`] = { locked, hidden: false };
      if (placeById(a, s, effect.to)?.exits.some((row) => row.to === effect.place)) s.exits[`${effect.to}>${effect.place}`] = { locked, hidden: false };
      return true;
    }
    case 'show': { const thing = s.things[effect.thing]; if (!thing?.hidden) return false; thing.hidden = false; return true; }
    case 'new': {
      const name = effect.name.trim();
      if (!name || allThings(a, s).some((thing) => fold(thing.name) === fold(name))) return false;
      const id = `n${s.added.things.length + 1}`;
      s.added.things.push({ id, name, look: '', use: '', at: effect.to === HERO ? { hero: true } : { place: s.place } });
      s.things[id] = { at: effect.to === HERO ? { hero: true } : { place: s.place }, hidden: false };
      return true;
    }
    case 'tick': {
      const threat = a.threats.find((row) => row.id === effect.threat);
      if (!threat || s.flags.includes(`full:${threat.id}`)) return false;
      s.threats[threat.id] = Math.max(0, Math.min(threat.size, (s.threats[threat.id] ?? 0) + Math.max(-2, Math.min(3, Math.round(effect.by)))));
      return true;
    }
    case 'flag': {
      const has = s.flags.includes(effect.flag);
      if (effect.off) { if (!has) return false; s.flags = s.flags.filter((flag) => flag !== effect.flag); return true; }
      if (has) return false;
      s.flags.push(effect.flag);
      return true;
    }
  }
}

/** The clue is seen; with enough weight behind it, the fact is settled too. Returns the facts settled now (the clue's own when it was only seen). */
export function findClue(a: Adventure, s: State, id: string): string[] {
  const clue = a.clues.find((row) => row.id === id);
  if (!clue || id in s.clues) return [];
  s.clues[id] = { at: s.at, page: s.page };
  if (clue.fact in s.known) return [clue.fact];
  const weight = a.clues.filter((row) => row.fact === clue.fact && row.id in s.clues).reduce((sum, row) => sum + row.weight, 0);
  if (weight >= 3) s.known[clue.fact] = { at: s.at, how: 'found' };
  return [clue.fact];
}

export function arrive(s: State, place: string): void {
  s.place = place;
  if (!s.visited.includes(place)) s.visited.push(place);
}

/** Everybody awake in `place` remembers it. */
export function witness(a: Adventure, s: State, place: string | null, text: string, except: string[] = []): string[] {
  const who = peopleAt(a, s, place).map((person) => person.id).filter((id) => !except.includes(id) && s.people[id].alive);
  for (const id of who) s.people[id].seen = [...s.people[id].seen, { at: s.at, text }].slice(-24);
  return who;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

export interface Passed {
  /** What the hero notices of it, in order. */
  noticed: string[];
  /** Who arrived where the hero is, and who left it. */
  came: string[];
  went: string[];
  /** Whose plan has just stopped making sense. */
  lost: string[];
}

const POSTPONED = 20;

/** Let time pass. People carry out the steps that fall due, in order; threats grow; the hero notices what can be noticed from where they are. */
export function advance(a: Adventure, s: State, minutes: number, lang = a.style.lang): Passed {
  const until = Math.max(s.at, s.at + Math.max(0, Math.round(minutes)));
  const out: Passed = { noticed: [], came: [], went: [], lost: [] };
  const from = s.at;
  for (let guard = 0; guard < 200; guard += 1) {
    let next: { person: Person; step: Step } | undefined;
    for (const person of allPeople(a, s)) {
      const mine = s.people[person.id];
      if (!mine?.alive) continue;
      for (const step of mine.plan) if (step.at <= until && (!next || step.at < next.step.at)) next = { person, step };
    }
    if (!next) break;
    const { person, step } = next, mine = s.people[person.id];
    s.at = Math.max(s.at, step.at);
    const seenByHero = step.where === s.place;
    // Whoever does not want to be seen waits for the hero to leave; after a while they give up and find another way.
    if (step.secret && seenByHero) {
      const waited = (step as Step & { waited?: number }).waited ?? 0;
      if (waited >= 2) { mine.plan = mine.plan.filter((row) => row !== step); out.lost.push(person.id); }
      else { step.at = s.at + POSTPONED; (step as Step & { waited?: number }).waited = waited + 1; }
      continue;
    }
    mine.plan = mine.plan.filter((row) => row !== step);
    if ((step.needs ?? []).some((condition) => !check(a, s, condition))) { out.lost.push(person.id); continue; }
    const before = mine.place;
    if (before !== step.where) {
      if (before === s.place) { out.went.push(person.id); witness(a, s, before, leaves(lang, person.name), [person.id]); }
      mine.place = step.where;
      if (seenByHero) out.came.push(person.id);
    }
    for (const effect of step.then) apply(a, s, effect);
    const others = witness(a, s, step.where, step.does, [person.id]);
    mine.seen = [...mine.seen, { at: s.at, text: step.does }].slice(-24);
    s.log.push({ at: s.at, place: step.where, who: [person.id, ...others], text: step.does, seen: seenByHero, ...(step.secret ? { secret: true } : {}), page: s.page, kind: 'plan' });
    if (seenByHero) out.noticed.push(step.does);
    else if (step.sign) out.noticed.push(step.sign);
  }
  s.at = until;
  for (const threat of a.threats) {
    if (threat.every > 0) {
      const due = Math.floor((until - a.start) / threat.every) - Math.floor((from - a.start) / threat.every);
      for (let segment = 0; segment < due; segment += 1) apply(a, s, { do: 'tick', threat: threat.id, by: 1 });
    }
  }
  out.noticed.push(...settleThreats(a, s));
  return out;
}

/** What those who are here were doing a moment before the hero came in, and shows. Told once. */
export function traces(s: State): string[] {
  const rows = s.log.filter((row) => row.kind === 'plan' && !row.seen && !row.secret && row.place === s.place && row.at >= s.at - 30 && s.people[row.who[0]]?.alive && s.people[row.who[0]].place === s.place);
  const last = [...new Map(rows.map((row) => [row.who[0], row])).values()].slice(-2);
  for (const row of last) row.seen = true;
  return last.map((row) => row.text);
}

/** The sign of a threat that has grown since it was last told, and what happens when one fills up. */
export function settleThreats(a: Adventure, s: State): string[] {
  const out: string[] = [];
  for (const threat of a.threats) {
    const level = s.threats[threat.id] ?? 0, told = `told:${threat.id}:`;
    const last = Number(s.flags.find((flag) => flag.startsWith(told))?.slice(told.length) ?? 0);
    if (level <= last) continue;
    s.flags = [...s.flags.filter((flag) => !flag.startsWith(told)), `${told}${level}`];
    if (level >= threat.size && !s.flags.includes(`full:${threat.id}`)) {
      s.flags.push(`full:${threat.id}`);
      for (const effect of threat.full.then) apply(a, s, effect);
      s.log.push({ at: s.at, place: null, who: [], text: threat.full.text, seen: true, page: s.page, kind: 'threat' });
      out.push(threat.full.text);
    } else {
      const sign = threat.signs[Math.min(level, threat.signs.length) - 1];
      if (sign) { s.log.push({ at: s.at, place: null, who: [], text: sign, seen: true, page: s.page, kind: 'threat' }); out.push(sign); }
    }
  }
  return out;
}

const leaves = (lang: string, name: string) => (lang === 'en' ? `${name} leaves.` : `${name} se va.`);

/** Minutes this page should take so that the game ends around the page it was meant to. */
export function pace(a: Adventure, s: State, natural: number): number {
  const left = Math.max(1, a.end - s.at), pagesLeft = Math.max(1, a.pages - s.page);
  const average = left / pagesLeft;
  // 8 minutes is what an ordinary action takes when nobody is in a hurry.
  const stretched = Math.round((Math.max(0, natural) / 8) * average);
  return natural <= 0 ? 0 : Math.max(1, Math.min(Math.round(average * 1.6), stretched));
}

export function happened(s: State, happening: Omit<Happening, 'at' | 'page'>): void {
  s.log.push({ ...happening, at: s.at, page: s.page });
}

const holds = (a: Adventure, s: State, ending: Ending): boolean => ending.when.length > 0 && ending.when.every((condition) => check(a, s, condition));
const taken = (ending: Ending): string => `last:${ending.id}`;
const waits = (s: State, ending: Ending): boolean => ending.kind !== 'bad' && Boolean(ending.last) && !s.flags.includes(taken(ending));
/** Endings within reach: everything they ask for holds, and what is left is one last thing that only the player decides. */
export const endingsOpen = (a: Adventure, s: State): Ending[] => (s.over ? [] : a.endings.filter((ending) => waits(s, ending) && holds(a, s, ending)));
/** One step short of that, and what is missing is only what somebody thinks or knows: the last thing can be done already, and may be what brings it about. */
export const endingsNear = (a: Adventure, s: State): Ending[] => (s.over ? [] : a.endings.filter((ending) => {
  const missing = ending.when.filter((condition) => !check(a, s, condition));
  return waits(s, ending) && missing.length === 1 && (missing[0].is === 'trust' || missing[0].is === 'knows');
}));
/** The last thing is done. It ends here if everything else holds; if not, it will as soon as it does. */
export function takeLast(a: Adventure, s: State, id: string | undefined): Ending | undefined {
  const ending = a.endings.find((row) => row.id === id);
  if (!ending || holds(a, s, ending)) return ending;
  s.flags = [...s.flags, taken(ending)];
  return undefined;
}
/** Which of them are said aloud: a good part of the game is over by then. Whoever does it sooner, unasked, ends it all the same. */
export const endingsOffered = (a: Adventure, s: State): Ending[] => (s.page >= Math.ceil(a.pages * 0.4) ? endingsOpen(a, s) : []);

/** The ending the world is already in, if any. At the deadline there is always one. */
export function endingNow(a: Adventure, s: State): State['over'] | undefined {
  const met = a.endings.find((ending) => (!waits(s, ending) || s.at >= a.end) && holds(a, s, ending));
  if (met) return { ending: met.id, title: met.title, kind: met.kind, at: s.at };
  if (s.at < a.end) return undefined;
  const closest = [...a.endings].filter((ending) => ending.kind !== 'good')
    .map((ending) => ({ ending, score: ending.when.length ? ending.when.filter((condition) => check(a, s, condition)).length / ending.when.length : 0.5 }))
    .sort((x, y) => y.score - x.score)[0]?.ending ?? a.endings[a.endings.length - 1];
  return closest ? { ending: closest.id, title: closest.title, kind: closest.kind, at: s.at } : { ending: '', title: a.deadline, kind: 'mixed', at: s.at };
}
