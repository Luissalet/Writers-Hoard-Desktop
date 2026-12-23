// ============================================================================
// Can this be played to the end?
// ============================================================================
//
// What a model prepares always comes with loose ends: a door that leads
// nowhere, a secret nobody can find out, an ending that waits for something
// nothing causes. Each one is mended here by the plainest means, and what was
// mended is reported so that it can be read (and tested).
import { check, freshState, HERO } from './state';
import { overlap } from './text';
import type { Adventure, Condition, Effect, Place } from './types';

export interface Audited { adventure: Adventure; mended: string[]; fatal: string[] }

export function audit(input: Adventure): Audited {
  const a = structuredClone(input), mended: string[] = [], fatal: string[] = [];
  const es = a.style.lang === 'es';
  const place = (id: string | null | undefined): Place | undefined => a.places.find((row) => row.id === id);
  if (a.places.length < 2) fatal.push('places');
  if (!a.people.length) fatal.push('people');
  if (fatal.length) return { adventure: a, mended, fatal };

  if (!place(a.hero.place)) { a.hero.place = a.places[0].id; mended.push('hero start'); }

  // Ways: both directions, to places that exist, and everything joined up.
  for (const row of a.places) row.exits = row.exits.filter((exit, index, all) => { const keep = exit.to !== row.id && Boolean(place(exit.to)) && all.findIndex((other) => other.to === exit.to) === index; if (!keep) mended.push(`exit ${row.id}>${exit.to}`); return keep; });
  for (const row of a.places) for (const exit of row.exits) {
    const back = place(exit.to)!;
    if (!back.exits.some((other) => other.to === row.id)) { back.exits.push({ to: row.id, name: row.name, minutes: exit.minutes, ...(exit.locked ? { locked: { ...exit.locked } } : {}) }); mended.push(`way back ${back.id}>${row.id}`); }
  }
  const reach = (open: boolean): Set<string> => {
    const seen = new Set([a.hero.place]), queue = [a.hero.place];
    while (queue.length) for (const exit of place(queue.shift()!)!.exits) if (!seen.has(exit.to) && (open || !exit.hidden)) { seen.add(exit.to); queue.push(exit.to); }
    return seen;
  };
  for (const row of a.places) if (!reach(true).has(row.id)) {
    const start = place(a.hero.place)!;
    start.exits.push({ to: row.id, name: row.name, minutes: 10 });
    row.exits.push({ to: start.id, name: start.name, minutes: 10 });
    mended.push(`joined ${row.id}`);
  }
  // Nobody starts locked in.
  const first = place(a.hero.place)!;
  if (first.exits.every((exit) => exit.locked || exit.hidden)) { const exit = first.exits[0]; if (exit) { delete exit.locked; delete exit.hidden; const back = place(exit.to)!.exits.find((other) => other.to === first.id); if (back) { delete back.locked; delete back.hidden; } mended.push('first door opened'); } }

  // Things and people are somewhere.
  for (const thing of a.things) {
    const ok = 'hero' in thing.at || 'gone' in thing.at || ('place' in thing.at ? Boolean(place(thing.at.place)) : a.people.some((row) => 'person' in thing.at && row.id === thing.at.person));
    if (!ok) { thing.at = { place: a.places[a.things.indexOf(thing) % a.places.length].id }; mended.push(`thing ${thing.id}`); }
    if ('hero' in thing.at) thing.hidden = false;
  }
  for (const row of a.places) for (const exit of row.exits) if (exit.locked?.key && !a.things.some((thing) => thing.id === exit.locked!.key)) { delete exit.locked.key; mended.push(`key of ${row.id}>${exit.to}`); }
  for (const person of a.people) {
    if (person.place !== null && !place(person.place)) { person.place = a.places[a.people.indexOf(person) % a.places.length].id; mended.push(`place of ${person.id}`); }
    person.knows = [...new Set([...person.knows, ...person.hides])].filter((id) => a.facts.some((fact) => fact.id === id));
    person.hides = person.hides.filter((id) => person.knows.includes(id));
    person.plan = person.plan.filter((step) => place(step.where) && step.at > a.start && step.at <= a.end).sort((x, y) => x.at - y.at);
    // Someone who is nowhere and never arrives is not in the story.
    if (person.place === null && !person.dead && !person.plan.length) { person.place = a.places[(a.people.indexOf(person) + 1) % a.places.length].id; mended.push(`arrival of ${person.id}`); }
  }

  // Every secret can be found out: enough evidence, or somebody who may tell it.
  if (!a.facts.some((fact) => fact.secret)) fatal.push('secrets');
  a.clues = a.clues.filter((clue) => { const at = clue.at; const ok = a.facts.some((fact) => fact.id === clue.fact) && ('place' in at ? Boolean(place(at.place)) : 'person' in at ? a.people.some((row) => row.id === at.person && !row.dead) : a.things.some((row) => row.id === at.thing)); if (!ok) mended.push(`clue ${clue.id}`); return ok; });
  for (const fact of a.facts.filter((row) => row.secret)) {
    const mine = a.clues.filter((clue) => clue.fact === fact.id), weight = mine.reduce((sum, clue) => sum + clue.weight, 0);
    if (mine.length && weight < 3) { mine.sort((x, y) => y.weight - x.weight)[0].weight += 3 - weight; mended.push(`weight of ${fact.id}`); }
    if (!mine.length && !a.people.some((person) => person.knows.includes(fact.id) && !person.dead)) {
      const holder = a.people.find((person) => !person.dead)!;
      holder.knows.push(fact.id); holder.hides.push(fact.id);
      mended.push(`${holder.id} knows ${fact.id}`);
    }
  }

  // Threats fill up in time to matter, and never on their own before half the game.
  const length = a.end - a.start;
  for (const threat of a.threats) {
    threat.size = Math.max(3, Math.min(6, Math.round(threat.size)));
    if (threat.every > 0) {
      const wanted = Math.max(length * 0.55, Math.min(length * 1.05, threat.every * threat.size));
      if (Math.abs(wanted - threat.every * threat.size) > 1) mended.push(`pace of ${threat.id}`);
      threat.every = Math.max(1, Math.round(wanted / threat.size));
    }
  }

  // Endings that something in the game can bring about.
  const flags = new Set<string>();
  const effects: Effect[] = [...a.people.flatMap((person) => person.plan.flatMap((step) => step.then)), ...a.threats.flatMap((threat) => threat.full.then)];
  for (const effect of effects) if (effect.do === 'flag' && !effect.off) flags.add(effect.flag);
  const possible = (condition: Condition): boolean => {
    if (condition.not) return true;
    switch (condition.is) {
      case 'flag': return flags.has(condition.flag);
      case 'time': return condition.from <= a.end;
      case 'has': return a.things.some((thing) => thing.id === condition.thing && !thing.fixed && !('gone' in thing.at));
      case 'alive': case 'trust': case 'together': return condition.who === HERO || a.people.some((person) => person.id === condition.who && !person.dead);
      default: return true;
    }
  };
  for (const ending of a.endings) {
    const kept = ending.when.filter(possible);
    if (kept.length !== ending.when.length) { mended.push(`conditions of ${ending.id}`); ending.when = kept; }
  }
  // What shows only when somebody looks for it is not told at first sight.
  const quiet = <T extends { id: string; look: string }>(row: T, clues: typeof a.clues) => {
    const parts = row.look.split(/(?<=[.;])\s+/), kept = parts.filter((part) => !clues.some((clue) => overlap(part, clue.shows) >= 0.5 || overlap(clue.shows, part) >= 0.5));
    if (kept.length && kept.length < parts.length) { row.look = kept.join(' ').replace(/;$/, '.'); mended.push(`look of ${row.id}`); }
  };
  for (const person of a.people) quiet(person, a.clues.filter((clue) => 'person' in clue.at && clue.at.person === person.id));
  for (const thing of a.things) quiet(thing, a.clues.filter((clue) => 'thing' in clue.at && clue.at.thing === thing.id));
  for (const row of a.places) quiet(row, a.clues.filter((clue) => 'place' in clue.at && clue.at.place === row.id));
  const start = freshState(a, 1);
  a.endings = a.endings.filter((ending) => {
    const already = ending.when.length > 0 && ending.when.every((condition) => check(a, start, condition));
    if (already) {
      // True from the start: it can only be about how the night ends.
      ending.when.push({ is: 'time', from: ending.last ? Math.round(a.start + length * 0.4) : a.end });
      mended.push(`${ending.id} waits for the end`);
    }
    // Setting foot somewhere is no ending while the night is young.
    else if (ending.when.length && ending.when.filter((condition) => !check(a, start, condition)).every((condition) => condition.is === 'at')) {
      ending.when.push({ is: 'time', from: Math.round(a.start + length * (ending.last ? 0.3 : 0.6)) });
      mended.push(`${ending.id} waits until late`);
    }
    // A good ending has to be earned.
    if (ending.kind === 'good' && !ending.when.some((condition) => ['knows', 'has', 'together', 'trust', 'at'].includes(condition.is) && !condition.not)) { ending.kind = 'mixed'; mended.push(`${ending.id} is not earned`); }
    return true;
  });
  const core = a.facts.find((fact) => fact.secret);
  if (core && !a.endings.some((ending) => ending.kind === 'good' && ending.when.length)) {
    a.endings.unshift({ id: 'e0', title: es ? 'A tiempo' : 'In time', kind: 'good', when: [{ is: 'knows', who: HERO, fact: core.id }, { is: 'time', from: Math.round(a.start + length * 0.7) }], sense: es ? `${a.hero.name} ha sabido lo que había que saber antes de que fuera tarde.` : `${a.hero.name} learnt what there was to learn before it was too late.` });
    mended.push('a good ending');
  }
  if (!a.endings.some((ending) => ending.kind === 'bad')) {
    a.endings.push({ id: `e${a.endings.length + 1}`, title: a.deadline, kind: 'bad', when: [{ is: 'time', from: a.end }], sense: es ? `Llega la hora y ${a.hero.name} no ha conseguido lo que quería.` : `Time is up and ${a.hero.name} has not got what they wanted.` });
    mended.push('a bad ending');
  }
  return { adventure: a, mended, fatal };
}
