// ============================================================================
// What the attempt comes to
// ============================================================================
//
// The model has said what the attempt is and what each result would mean. Here
// the world has its say: what is not here cannot be used, a door without its
// key does not open, the same failed attempt does not get a second roll. Only
// then are the dice rolled, and the effects of the result put into the world.
import { roll } from './dice';
import { cluesHere } from './brief';
import { apply, arrive, callName, carried, endingsNear, endingsOpen, exitsFrom, findClue, ground, HERO, peopleAt, placeById, route, thingById, thingsAt } from './state';
import { parseEffects } from './effects';
import { SAY } from './say';
import { fold, pick } from './text';
import type { ActKind, Adventure, Consequence, Outcome, Reading, Roll, State } from './types';

const KINDS: ActKind[] = ['go', 'look', 'search', 'talk', 'take', 'give', 'use', 'force', 'sneak', 'wait', 'other'];
const words = (value: unknown, max = 400): string => (typeof value === 'string' && !/^(null|none|ninguno|ninguna|-)$/i.test(value.trim()) ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** What the model answered, held to what exists. Throws when there is nothing usable in it. */
export function readingFrom(a: Adventure, s: State, raw: unknown, input: string): Reading {
  if (!raw || typeof raw !== 'object') throw new Error('unreadable');
  const row = raw as Record<string, unknown>;
  const consequence = (value: unknown): Consequence => {
    const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    return { text: words(item.text), then: parseEffects(a, s, item.then) };
  };
  const here = peopleAt(a, s, s.place), present = here.map((person) => ({ id: person.id, name: `${person.name} ${callName(a, s, person.id)}` }));
  const reach = [...carried(a, s), ...thingsAt(a, s, s.place)];
  const trait = (value: unknown, good: boolean) => { const found = pick(a.hero.traits, value); return found && (good ? found.mod > 0 : found.mod < 0) ? found.id : undefined; };
  const kind = KINDS.includes(row.kind as ActKind) ? row.kind as ActKind : 'other';
  const win = consequence(row.win);
  const aim = words(row.aim) || input;
  const near = new Set(cluesHere(a, s).map((clue) => clue.id));
  const places = [...a.places, ...s.added.places];
  return {
    kind, aim, seen: words(row.seen) || aim, quiet: row.quiet === true,
    to: kind === 'go' ? pick(places, row.to)?.id ?? (words(row.to) || undefined) : undefined,
    who: (Array.isArray(row.who) ? row.who : [row.who]).flatMap((said) => pick(present, said)?.id ?? []).filter((id, index, all) => all.indexOf(id) === index).slice(0, 3),
    on: pick(reach, row.on)?.id ?? (words(row.on, 120) || undefined),
    using: pick(reach, row.using)?.id ?? (words(row.using, 120) || undefined),
    says: words(row.says, 600) || undefined,
    assumes: words(row.assumes, 240) || undefined,
    law: pick(a.laws, row.law)?.id,
    hard: Math.max(0, Math.min(3, Math.round(Number(row.hard) || 0))) as Reading['hard'],
    trait: trait(row.trait, true), against: trait(row.against, false),
    minutes: Math.max(0, Math.min(240, Math.round(Number(row.minutes) || 5))),
    finds: (Array.isArray(row.finds) ? row.finds : []).filter((id): id is string => typeof id === 'string' && near.has(id)).slice(0, 2),
    win, price: consequence(row.price), miss: consequence(row.miss), ends: pick([...endingsOpen(a, s), ...endingsNear(a, s)], row.ends)?.id,
  };
}

const WALKS = /^(?:(?:me )?(?:voy|vuelvo|bajo|subo|cruzo|regreso|acerco|marcho|dirijo|encamino)|ir|volver|bajar|subir|cruzar|regresar|acercar[ms]e|dirigir[ms]e)(?: otra vez| de vuelta| de nuevo)? (?:al|a|hasta|hacia) (.+)$|^(?:i )?(?:go|walk|head|return|get)(?: back| over| up| down| out)? (?:to|towards?|into) (.+)$/;
const ARTICLE = /^(?:el|la|los|las|the) /;
/** Going somewhere near by open ways, and nothing else: there is nothing to judge, so nobody is asked. */
export function plainWalk(a: Adventure, s: State, input: string): Reading | null {
  const said = WALKS.exec(fold(input)), name = (said?.[1] ?? said?.[2] ?? '').replace(ARTICLE, '');
  if (!name) return null;
  // A place goes by its name and by what it is called from the ones next to it.
  const known = ground(a, s).flatMap((id) => [{ id, name: placeById(a, s, id)?.name ?? '' }, ...exitsFrom(a, s, id).map((exit) => ({ id: exit.to, name: exit.name }))]);
  const to = [...new Set(known.filter((row) => fold(row.name).replace(ARTICLE, '') === name).map((row) => row.id))];
  if (to.length !== 1 || to[0] === s.place) return null;
  const way = route(a, s, to[0]);
  if (!way || way.blocked || way.opens.length || way.minutes > 12 || peopleAt(a, s, s.place).some((person) => s.people[person.id].trust <= -2)) return null;
  const nothing: Consequence = { text: '', then: [] };
  return { kind: 'go', aim: input.trim(), seen: SAY[a.style.lang].goes(a.hero.name, placeById(a, s, to[0])!.name, 0), quiet: false, to: to[0], who: [], hard: 0, minutes: way.minutes, finds: [], win: nothing, price: nothing, miss: nothing };
}

/** The last step of an ending within reach, taken in its own words. */
export function lastStep(a: Adventure, s: State, input: string): Reading | null {
  const ending = endingsOpen(a, s).find((row) => fold(row.last!) === fold(input)), nothing: Consequence = { text: '', then: [] };
  return ending ? { kind: 'other', aim: input.trim(), seen: SAY[a.style.lang].does(a.hero.name, ending.last!), quiet: false, who: [], hard: 0, minutes: 5, finds: [], win: nothing, price: nothing, miss: nothing, ends: ending.id } : null;
}

export interface Settled {
  outcome: Outcome;
  why?: string;
  roll?: Roll;
  /** In order, as they happened. */
  events: string[];
  found: string[];
  learnt: string[];
  /** Natural minutes, before the pace of the game stretches them. */
  minutes: number;
  /** The clock runs as it is: walking and waiting are not stretched. */
  exact: boolean;
  arriving: boolean;
  /** Those of the events that nobody at the end of the walk has seen. */
  road: string[];
  /** Nobody else noticed. */
  unseen: boolean;
}

/** Same thing, same way: what a failed attempt is remembered by. */
export function attempt(s: State, r: Reading): string {
  return `${s.place}|${r.kind}|${r.on ?? r.who.join('+') ?? ''}|${r.using ?? ''}|${r.trait ?? ''}`;
}
const REPEATABLE: ReadonlySet<ActKind> = new Set(['talk', 'go', 'wait', 'look']);

export function settle(a: Adventure, s: State, r: Reading): Settled {
  const lang = a.style.lang, T = SAY[lang], hero = a.hero.name;
  const out: Settled = { outcome: 'done', events: [], found: [], learnt: [], minutes: r.minutes, exact: r.kind === 'wait' || r.kind === 'go', arriving: false, road: [], unseen: false };
  const refuse = (why: string, ...events: string[]): Settled => ({ ...out, outcome: 'refused', why, events: [r.seen, ...events], minutes: 2, exact: true });

  if (r.law) return refuse('law', T.law(a.laws.find((law) => law.id === r.law)!.text));
  if (r.assumes && r.hard === 0 && !r.win.text) return refuse('assumes', T.assumes(r.assumes.replace(/[.\s]+$/, '')));

  // Going somewhere: over known ground, through doors that open.
  let way: ReturnType<typeof route> = null;
  if (r.kind === 'go') {
    const target = placeById(a, s, r.to ?? null);
    if (!target) return refuse('no-way', T.noWay(hero, r.to ?? ''));
    if (target.id !== s.place) {
      way = route(a, s, target.id);
      if (!way) return refuse('no-way', T.noWay(hero, target.name));
      if (way.blocked && r.hard === 0) {
        const door = way.blocked, moved = door.from !== s.place;
        if (moved) { arrive(s, door.from); out.arriving = true; }
        return { ...refuse('shut', T.shut(door.name, door.locked?.how)), minutes: moved ? Math.max(2, way.minutes - door.minutes) : 2, arriving: moved, road: moved ? [r.seen] : [] };
      }
      out.minutes = way.minutes;
    }
  }

  const signature = attempt(s, r);
  if (r.hard > 0 && !REPEATABLE.has(r.kind) && s.tried.includes(signature)) return refuse('again', T.again());

  let outcome: Outcome = 'done';
  if (r.hard > 0) {
    const parts: Roll['parts'] = [];
    const add = (id: string | undefined) => { const trait = a.hero.traits.find((row) => row.id === id); if (trait) parts.push({ text: trait.text, mod: trait.mod }); };
    add(r.trait); add(r.against);
    if (r.hard === 1) parts.push({ text: lang === 'en' ? 'easy' : 'fácil', mod: 1 });
    if (r.hard === 3) parts.push({ text: lang === 'en' ? 'against the odds' : 'todo en contra', mod: -1 });
    if (s.marks.length) parts.push({ text: s.marks[s.marks.length - 1], mod: -1 });
    if (s.grit) parts.push({ text: lang === 'en' ? 'learnt from the last one' : 'escarmentado de antes', mod: s.grit });
    // Somebody who trusts or distrusts them makes it easier or harder to deal with that person.
    if (r.kind === 'talk' && r.who[0]) { const trust = s.people[r.who[0]].trust; if (Math.abs(trust) >= 2) parts.push({ text: callName(a, s, r.who[0]), mod: trust > 0 ? 1 : -1 }); }
    const rolled = roll(s, parts);
    out.roll = { dice: rolled.dice, mod: rolled.mod, total: rolled.total, parts: rolled.parts, odds: rolled.odds };
    outcome = rolled.outcome;
    s.grit = outcome === 'miss' ? 1 : 0;
  }
  out.outcome = outcome;
  const worked = outcome !== 'miss';
  out.unseen = r.quiet && outcome === 'win';
  out.events.push(worked ? r.seen : T.tries(r.seen));
  if (r.assumes) out.events.push(T.assumes(r.assumes.replace(/[.\s]+$/, '')));

  if (worked) {
    if (way) {
      const target = placeById(a, s, r.to!)!, opened: string[] = [];
      for (const door of [...way.opens, ...(way.blocked ? [way.blocked] : [])]) {
        apply(a, s, { do: 'open', place: door.from, to: door.to });
        const key = door.locked?.key ? thingById(a, s, door.locked.key)?.name : undefined;
        if (key && !way.blocked) opened.push(T.opens(hero, door.name, key));
      }
      arrive(s, target.id);
      out.arriving = true;
      const goes = T.goes(hero, target.name, way.minutes);
      out.road = [...(r.seen === T.goes(hero, target.name, 0) ? [] : [r.seen]), goes];
      out.events.splice(0, 1, ...out.road.slice(0, -1), ...(r.win.text ? [] : opened), goes);
      if (r.win.text) out.events.push(r.win.text);
    } else if (r.win.text) out.events.push(r.win.text);
    for (const effect of r.win.then) if (!(effect.do === 'move' && effect.who === HERO && r.kind === 'go')) {
      if (apply(a, s, effect) && effect.do === 'learn' && effect.who === HERO) out.learnt.push(effect.fact);
    }
    for (const id of r.finds) {
      const clue = a.clues.find((row) => row.id === id);
      const settled = clue ? findClue(a, s, id) : [];
      if (!clue || !settled.length) continue;
      if ('thing' in clue.at) apply(a, s, { do: 'show', thing: clue.at.thing });
      out.found.push(id);
      out.events.push(T.sees(clue.shows, 'place' in clue.at ? undefined : 'person' in clue.at ? callName(a, s, clue.at.person) : thingById(a, s, clue.at.thing)?.name));
      if (clue.fact in s.known && !out.learnt.includes(clue.fact) && s.known[clue.fact].at === s.at) out.learnt.push(clue.fact);
    }
    if (r.kind === 'take' && r.on && thingById(a, s, r.on) && !('hero' in s.things[r.on].at)) apply(a, s, { do: 'give', thing: r.on, to: HERO });
  }
  const bad = outcome === 'price' ? r.price : outcome === 'miss' ? r.miss : null;
  if (bad) {
    const before = JSON.stringify([s.people, s.things, s.threats, s.marks, s.exits]);
    out.events.push(outcome === 'price' && bad.text ? T.but(bad.text) : bad.text || T.delay());
    for (const effect of bad.then) apply(a, s, effect);
    // A bad result that changes nothing would be "nothing happens": something always gets closer.
    if (JSON.stringify([s.people, s.things, s.threats, s.marks, s.exits]) === before) {
      const threat = [...a.threats].sort((x, y) => (s.threats[y.id] ?? 0) / y.size - (s.threats[x.id] ?? 0) / x.size).find((row) => (s.threats[row.id] ?? 0) < row.size);
      if (threat) apply(a, s, { do: 'tick', threat: threat.id, by: 1 });
      out.minutes += 6;
    }
    if (outcome === 'miss' && !REPEATABLE.has(r.kind)) s.tried = [...s.tried, signature].slice(-40);
  }
  if (r.says && !out.events.some((event) => fold(event).includes(fold(r.says!).slice(0, 60)))) out.events.splice(1, 0, T.says(hero, r.says));
  return out;
}
