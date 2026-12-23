// ============================================================================
// What each voice of the game is shown
// ============================================================================
//
// Three readers, three different pages. The one who judges sees what is hidden
// here and what people want; whoever plays a person sees only what that person
// knows; the one who writes sees only what the hero can perceive. Keeping them
// apart is what makes a secret a secret: a model cannot leak what it was never
// told.
import { allPlaces, callName, carried, detailsOf, endingsNear, endingsOpen, exitsFrom, ground, HERO, peopleAt, personById, placeById, thingById, thingsAt } from './state';
import { clip, clock, tail } from './text';
import type { Adventure, Lang, Person, State } from './types';

export const LABELS = {
  es: {
    time: 'HORA', left: 'faltan', until: 'para que', here: 'AQUÍ', details: 'A la vista', exits: 'Salidas', far: 'Más lejos', closed: 'cerrada', there: 'ahora allí', opensWith: 'abre', otherwise: 'de otra forma',
    present: 'PRESENTES', nobody: 'nadie', wants: 'quiere', yields: 'cede si', never: 'nunca', hides: 'calla', trust: 'con el protagonista',
    things: 'COSAS AQUÍ', hidden: 'escondida, no la ha visto', carries: 'LLEVA', nothing: 'nada', clues: 'PISTAS QUE QUEDAN AQUÍ (la persona que juega no sabe que existen)', does: 'se nota si',
    hero: 'PROTAGONISTA', traits: 'Rasgos', state: 'Estado', laws: 'LO QUE NO PUEDE PASAR EN ESTE MUNDO', threats: 'AMENAZAS', known: 'YA SABE', last: 'LO ÚLTIMO QUE SE HA LEÍDO', tried: 'YA LO INTENTÓ ASÍ Y NO SALIÓ', canEnd: 'LA HISTORIA PUEDE ACABAR YA, SI HACE ESTO', writes: 'ESCRIBE',
    site: 'CÓMO ES EL SITIO (quien lee aún no lo ha visto)', nobodyElse: 'No hay nadie más.', gone: 'se va antes de que acabe la página', yours: 'LLEVAS', has: 'lleva', reach: 'A MANO', before: 'JUSTO ANTES', happens: 'OCURRE EN ESTA PÁGINA, EN ESTE ORDEN', place: 'LUGAR Y HORA', used: 'YA GASTADO EN PÁGINAS ANTERIORES (no lo repitas)', says: 'Dice', silent: 'No dice nada',
    where: 'DÓNDE ESTÁS', seenToday: 'LO QUE HAS VISTO HOY', justNow: 'ACABA DE PASAR DELANTE DE TI', and: 'y',
    h: 'h', min: 'min', wounded: 'marcado por',
  },
  en: {
    time: 'TIME', left: 'left', until: 'until', here: 'HERE', details: 'In sight', exits: 'Ways out', far: 'Further away', closed: 'shut', there: 'there now', opensWith: 'opens with', otherwise: 'otherwise',
    present: 'PRESENT', nobody: 'nobody', wants: 'wants', yields: 'gives in if', never: 'never', hides: 'keeps quiet', trust: 'towards the lead',
    things: 'THINGS HERE', hidden: 'hidden, not seen yet', carries: 'CARRIES', nothing: 'nothing', clues: 'CLUES LEFT HERE (the person playing does not know they exist)', does: 'noticed by',
    hero: 'LEAD CHARACTER', traits: 'Traits', state: 'State', laws: 'WHAT CANNOT HAPPEN IN THIS WORLD', threats: 'THREATS', known: 'ALREADY KNOWS', last: 'THE LAST THING READ', tried: 'ALREADY TRIED THIS WAY, FAILED', canEnd: 'THE STORY CAN END NOW, IF THEY DO THIS', writes: 'WRITES',
    site: 'WHAT THE PLACE IS LIKE (the reader has not seen it yet)', nobodyElse: 'Nobody else is here.', gone: 'leaves before the page ends', yours: 'YOU CARRY', has: 'carries', reach: 'WITHIN REACH', before: 'JUST BEFORE', happens: 'WHAT HAPPENS ON THIS PAGE, IN THIS ORDER', place: 'PLACE AND TIME', used: 'ALREADY SPENT ON EARLIER PAGES (do not repeat)', says: 'Says', silent: 'Says nothing',
    where: 'WHERE YOU ARE', seenToday: 'WHAT YOU HAVE SEEN TODAY', justNow: 'THIS HAS JUST HAPPENED IN FRONT OF YOU', and: 'and',
    h: 'h', min: 'min', wounded: 'marked by',
  },
} as const;

export function span(minutes: number, lang: Lang): string {
  const L = LABELS[lang], h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return h ? `${h} ${L.h}${m ? ` ${m} ${L.min}` : ''}` : `${m} ${L.min}`;
}

/** For whoever judges: everything that is here, hidden things included. */
export function judgeBrief(a: Adventure, s: State, last: string, input: string): string {
  const L = LABELS[a.style.lang], lang = a.style.lang;
  const place = placeById(a, s, s.place);
  const out: string[] = [];
  out.push(`${L.time}: ${clock(s.at, lang)} (${span(Math.max(0, a.end - s.at), lang)}: ${a.deadline})`);
  out.push(`${L.here}: [${place?.id}] ${place?.name}. ${place?.look ?? ''}`);
  const details = detailsOf(a, s);
  if (details.length) out.push(`${L.details}: ${details.join('; ')}`);
  out.push(`${L.exits}: ${exitsFrom(a, s, s.place, true).map((exit) => `[${exit.to}] ${exit.name} (${exit.minutes} ${L.min}${exit.closed ? `, ${L.closed}${exit.locked?.key ? `; ${L.opensWith} [${exit.locked.key}]` : ''}${exit.locked?.how ? `; ${L.otherwise}: ${exit.locked.how}` : ''}` : ''}${exit.unseen ? `, ${L.hidden}` : ''}${peopleAt(a, s, exit.to).length ? `; ${L.there}: ${peopleAt(a, s, exit.to).map((person) => person.name).join(', ')}` : ''})`).join(' · ') || '—'}`);
  const near = new Set([s.place, ...(place?.exits ?? []).map((exit) => exit.to)]);
  const walked = new Set(ground(a, s));
  const far = allPlaces(a, s).filter((row) => !near.has(row.id) && walked.has(row.id));
  if (far.length) out.push(`${L.far}: ${far.map((row) => `[${row.id}] ${row.name}`).join(' · ')}`);
  const present = peopleAt(a, s, s.place);
  out.push(`${L.present}: ${present.length ? '' : L.nobody}`);
  for (const person of present) {
    const now = s.people[person.id];
    out.push(`  [${person.id}] ${callName(a, s, person.id)}${now.met ? '' : ` (${person.name})`}. ${clip(person.who, 160)} ${L.wants}: ${person.wants}. ${L.yields}: ${person.opens}. ${L.never}: ${person.never}. ${L.hides}: ${person.hides.filter((id) => !(id in s.known)).map((id) => `[${id}] ${a.facts.find((fact) => fact.id === id)?.text.replace(/[.\s]+$/, '') ?? ''}`).join(' / ') || '—'}. ${held(s, person.id).length ? `${L.has}: ${held(s, person.id).map((id) => `[${id}] ${thingById(a, s, id)?.name ?? ''}`).join(', ')}. ` : ''}${L.trust}: ${now.trust}${now.marks.length ? `. ${now.marks.join(', ')}` : ''}`);
  }
  const things = thingsAt(a, s, s.place, true);
  if (things.length) out.push(`${L.things}: ${things.map((thing) => `[${thing.id}] ${thing.name}${s.things[thing.id].hidden ? ` (${L.hidden})` : ''}${thing.look ? `: ${clip(thing.look, 80)}` : ''}`).join(' · ')}`);
  const clues = cluesHere(a, s);
  if (clues.length) out.push(`${L.clues}:\n${clues.map((clue) => `  [${clue.id}] ${L.does}: ${clue.how}`).join('\n')}`);
  out.push(`${L.hero}: ${a.hero.name}. ${a.hero.who} ${L.wants}: ${a.hero.wants}`);
  out.push(`  ${L.traits}: ${a.hero.traits.map((trait) => `[${trait.id}] ${trait.text} (${trait.mod > 0 ? '+' : ''}${trait.mod})`).join(' · ')}`);
  if (s.marks.length) out.push(`  ${L.state}: ${s.marks.join(', ')}`);
  out.push(`${L.carries}: ${carried(a, s).map((thing) => `[${thing.id}] ${thing.name}${thing.use ? ` (${clip(thing.use, 60)})` : ''}`).join(' · ') || L.nothing}`);
  const known = a.facts.filter((fact) => fact.id in s.known).slice(-8);
  if (known.length) out.push(`${L.known}: ${known.map((fact) => clip(fact.text, 110)).join(' / ')}`);
  if (a.threats.length) out.push(`${L.threats}: ${a.threats.map((threat) => `[${threat.id}] ${threat.name} (${s.threats[threat.id] ?? 0}/${threat.size})`).join(' · ')}`);
  if (a.laws.length) out.push(`${L.laws}:\n${a.laws.map((law) => `  [${law.id}] ${law.text}`).join('\n')}`);
  const tried = s.tried.filter((row) => row.startsWith(`${s.place}|`)).map((row) => row.split('|').slice(1, 4).filter(Boolean).join(' '));
  if (tried.length) out.push(`${L.tried}: ${tried.join(' / ')}`);
  const open = [...endingsOpen(a, s), ...endingsNear(a, s)];
  if (open.length) out.push(`${L.canEnd}: ${open.map((row) => `[${row.id}] ${row.last}`).join(' · ')}`);
  out.push(`${L.last}: «${tail(last, 700)}»`);
  out.push(`\n${L.writes} (${a.hero.name}): «${input.trim()}»`);
  return out.join('\n');
}

/** Clues that could be noticed from here: in the place, on somebody present, or in a thing at hand. */
export function cluesHere(a: Adventure, s: State) {
  const present = new Set(peopleAt(a, s, s.place).map((person) => person.id));
  const things = new Set([...thingsAt(a, s, s.place, true), ...carried(a, s)].map((thing) => thing.id));
  return a.clues.filter((clue) => !(clue.id in s.clues) && ('place' in clue.at ? clue.at.place === s.place : 'person' in clue.at ? present.has(clue.at.person) : things.has(clue.at.thing)));
}

/** For whoever plays somebody: what that person knows and has seen, and nothing else. */
export function mindBrief(a: Adventure, s: State, person: Person, before: string[], events: string[], said: string | undefined, verdict: string, reach: readonly string[] = []): string {
  const L = LABELS[a.style.lang], lang = a.style.lang, now = s.people[person.id];
  const place = placeById(a, s, now.place);
  const others = peopleAt(a, s, now.place).filter((other) => other.id !== person.id).map((other) => other.name);
  // What has just happened is told below, once.
  const earlier = now.seen.filter((row) => !events.some((event) => row.text.includes(event))).slice(-9);
  const out = [
    `${L.where}: ${place?.name}, ${clock(s.at, lang)}. ${a.hero.name}${others.length ? `, ${others.join(', ')}` : ''}.`,
    `${L.seenToday}: ${earlier.map((row) => `${clock(row.at, lang)} ${row.text}`).join(' / ') || '—'}`,
  ];
  const named = (ids: readonly string[]) => ids.flatMap((id) => { const thing = thingById(a, s, id); return thing ? [`[${id}] ${thing.name}${thing.use ? ` (${clip(thing.use, 80)})` : ''}`] : []; }).join(' · ');
  const mine = held(s, person.id);
  if (mine.length) out.push(`${L.yours}: ${named(mine)}`);
  if (reach.length) out.push(`${L.reach}: ${named(reach)}`);
  if (before.length) out.push(`${L.before}: ${before.join(' ')}`);
  out.push(`${L.justNow}:\n${events.map((event) => `- ${event}`).join('\n')}`);
  if (said && !events.some((event) => event.includes(said))) out.push(`${a.hero.name}: «${said}»`);
  if (verdict) out.push(verdict);
  return out.join('\n');
}

/** For whoever writes the page: what can be perceived, and what happens. */
export function pageBrief(a: Adventure, s: State, options: { events: string[]; before: string; arriving: boolean; spent: string[]; /** Who was there and has left before the page is over. */ gone?: readonly Person[] }): string {
  const L = LABELS[a.style.lang], lang = a.style.lang;
  const place = placeById(a, s, s.place);
  const present = peopleAt(a, s, s.place).filter((person) => s.people[person.id].alive);
  const out = [`${L.place}: ${place?.name}, ${clock(s.at, lang)}.`];
  if (options.arriving && place) out.push(`${L.site}: ${place.look}${place.details.length ? ` ${L.details}: ${place.details.join('; ')}.` : ''}`);
  const shown = (person: Person) => `${callName(a, s, person.id)}${s.people[person.id].met ? ` (${clip(person.look, 90)})` : ''}`;
  const here = [...present.map(shown), ...(options.gone ?? []).map((person) => `${shown(person)}, ${L.gone}`)];
  out.push(here.length ? `${L.present}: ${here.join('; ')}` : L.nobodyElse);
  const bag = carried(a, s).map((thing) => thing.name);
  if (bag.length) out.push(`${L.carries}: ${bag.join(', ')}`);
  if (s.marks.length) out.push(`${L.state}: ${s.marks.join(', ')}`);
  if (options.spent.length) out.push(`${L.used}: ${options.spent.join(' · ')}`);
  if (options.before) out.push(`${L.before}: «${tail(options.before, 500)}»`);
  out.push(`${L.happens}:\n${options.events.map((event, index) => `${index + 1}. ${event}`).join('\n')}`);
  return out.join('\n');
}

/** What a person has on them. */
export const held = (s: State, who: string): string[] => Object.entries(s.things).flatMap(([id, row]) => ('person' in row.at && row.at.person === who ? [id] : []));

export function nameOf(a: Adventure, s: State, id: string): string {
  return id === HERO ? a.hero.name : personById(a, s, id)?.name ?? thingById(a, s, id)?.name ?? placeById(a, s, id)?.name ?? id;
}
