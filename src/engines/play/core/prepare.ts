// ============================================================================
// From a novel's world to something that can be played
// ============================================================================
//
// First three openings to choose from, each with a character, a moment and a
// clock. Then the chosen one is laid out in four questions: the cast with what
// each one keeps quiet, the places and things, what everybody will do on their
// own, and how it is found out and how it may end. The answers are tied
// together here (names to ids, times to minutes) and audited (audit.ts).
import { audit } from './audit';
import { clockTime, parseCondition } from './conditions';
import { digestText, type WorldDigest } from './digest';
import { parseEffects } from './effects';
import { CAST, PLACES, PLANS, PREMISES, WEB } from './schemas';
import { freshState } from './state';
import { clip, clock, fold, neat, overlap, pick } from './text';
import { PlayError } from './turn';
import type { Adventure, Clue, Fact, Lang, Llm, Person, Place, Style, Thing, Threat, Where } from './types';

export interface Premise {
  title: string;
  /** Codex card of the lead, and their name. */
  hero: string;
  heroName: string;
  /** Chapter after which it starts; null for before the first. */
  moment: string | null;
  situation: string;
  stake: string;
  start: number;
  end: number;
  deadline: string;
  tone: string;
}
export interface Wishes {
  hero?: string;
  /** undefined: wherever it suits. */
  moment?: string | null;
  /** What the player would like to happen, in their words. */
  wish?: string;
  pages: number;
}
export type PrepareStep = 'cast' | 'places' | 'plans' | 'web' | 'audit';

const PREMISES_ASK: Record<Lang, (pages: number) => string> = {
  es: (pages) => `Preparas partidas para jugar dentro de la novela de otra persona. Con su mundo delante, propones tres arranques que quepan en una sesión de unas ${pages} páginas.

Cada uno:
- Lo protagoniza un personaje suyo con algo que perder ahora mismo, en un momento preciso de la novela. No tiene por qué ser el protagonista de la novela: a menudo se juega mejor desde alguien del margen.
- Tiene un plazo que corre en el propio mundo, con hora: una marea, alguien que vuelve, una puerta que se cierra. Entre tres y diez horas.
- Se puede jugar: hay sitios adonde ir a pie, gente que quiere cosas que no caben juntas, algo que averiguar y más de una forma de acabar.
- No deshace nada de lo que la novela ya ha contado antes de ese momento, y cabe en sus huecos.
Los tres son distintos en quién lo protagoniza, en lo que se juega y en tono.

"hero": id de la ficha. "moment": id del capítulo tras el que empieza, o "inicio". "situation": dónde está, qué acaba de pasar y qué tiene que hacer, en dos o tres frases concretas con nombres del mundo; no reveles secretos. "stake": qué pierde si llega tarde. "start" y "end": horas (HH:MM). "deadline": qué ocurre a esa hora, en una frase corta que empiece por verbo («se cierran las compuertas»). "tone": dos o tres palabras.
"title": como el título de un capítulo, no de una película. Nada de «deberá descubrir la verdad» ni «antes de que sea demasiado tarde».`,
  en: (pages) => `You prepare games to be played inside somebody else's novel. With their world in front of you, propose three openings that fit in a session of about ${pages} pages.

Each one:
- Is led by one of their characters who has something to lose right now, at a precise moment of the novel. It need not be the novel's own lead: it often plays better from someone at the edge.
- Has a deadline running in the world itself, with a time: a tide, somebody coming back, a gate that closes. Between three and ten hours.
- Can be played: there are places to walk to, people who want things that cannot both be had, something to find out and more than one way to end.
- Undoes nothing the novel has already told before that moment, and fits in its gaps.
The three differ in who leads them, in what is at stake and in tone.

"hero": id of the card. "moment": id of the chapter after which it starts, or "start". "situation": where they are, what has just happened and what they have to do, in two or three concrete sentences with names from the world; give no secret away. "stake": what they lose if they are late. "start" and "end": times (HH:MM). "deadline": what happens at that time, a short phrase starting with a verb or a noun ("the sluices close"). "tone": two or three words.
"title": like a chapter title, not a film. No "must uncover the truth", no "before it is too late".`,
};

const CAST_ASK: Record<Lang, string> = {
  es: `Preparas una partida para jugar dentro de una novela. Tienes su mundo y la premisa elegida. Escribe quién sale y qué hay que saber.

- "hero": quién protagoniza, en dos frases; qué quiere esta noche; y de tres a cinco rasgos suyos que ayuden o estorben cuando intente algo («conoce el río de memoria» +1, «lee en la gente» +2, «miente mal» -1). Al menos uno malo. Salen de su ficha: son maneras de ser, no puntuaciones de un juego.
- "facts": de seis a nueve verdades de esta partida, con id f1, f2… Cuatro o cinco son secretas: cosas que hay que averiguar y que cambian lo que uno haría. f1 es el nudo; las demás lo rodean o lo tuercen. Las que no son secretas ya las sabe el protagonista. Cada una, una frase exacta con nombres. "question": cómo lo apuntaría en su cuaderno quien aún no lo sabe («Quién ha movido el libro»), sin destriparlo. "keys": dos o tres palabras que la delatarían. "from": id de la ficha o del capítulo de donde sale, o null si la inventas.
- "people": de cuatro a seis personas que podrá encontrar, de su mundo y con el id de su ficha; una nueva como mucho (id n1), si hace falta. Cada una quiere algo concreto para esta noche, y al menos dos quieren cosas que no caben juntas. Nadie está ahí para ayudar ni para explicar. "look": lo que se ve de ella a primera vista, con un detalle que no sean los ojos ni el pelo y que no delate ningún secreto. "who": quién es y qué le pasa hoy. "voice": cómo habla, con una manía concreta. "opens": lo que de verdad la haría hablar o ceder, algo que se pueda conseguir jugando. "never": su límite. "fears": lo que teme esta noche. "trust": de -3 a 3, cómo está con el protagonista. "met": si ya se conocen. "knows" y "hides": ids de hechos; lo que alguien calla está en las dos listas. Entre todos saben todos los secretos y ninguno los sabe todos; quien crea algo falso, dilo en "who".
- Lo que la novela ya cuenta es cierto. Lo que inventes tiene que caber en sus huecos y sonar a ella.`,
  en: `You prepare a game to be played inside a novel. You have its world and the chosen premise. Write who appears and what there is to know.

- "hero": who leads, in two sentences; what they want tonight; and three to five traits of theirs that help or hinder when they attempt something ("knows the river by heart" +1, "reads people" +2, "lies badly" -1). At least one bad one. They come from their card: ways of being, not game scores.
- "facts": six to nine truths of this game, with ids f1, f2… Four or five are secret: things to be found out that change what one would do. f1 is the knot; the others circle it or twist it. The ones that are not secret the lead already knows. Each one an exact sentence with names. "question": how somebody who does not know yet would write it in a notebook ("Who moved the book"), without giving it away. "keys": two or three words that would give it away. "from": id of the card or chapter it comes from, or null if you invent it.
- "people": four to six people they may meet, from the world and with the id of their card; one new at most (id n1), if needed. Each wants something concrete for tonight, and at least two want things that cannot both be had. Nobody is there to help or to explain. "look": what is seen of them at once, with a detail that is not eyes or hair and gives no secret away. "who": who they are and what is wrong today. "voice": how they speak, with one concrete habit. "opens": what would really make them talk or yield, something that can be achieved by playing. "never": their limit. "fears": what they fear tonight. "trust": -3 to 3, how they stand with the lead. "met": whether they already know each other. "knows" and "hides": ids of facts; what somebody keeps quiet is in both lists. Between them they know every secret and none knows them all; if somebody believes something false, say so in "who".
- What the novel already tells is true. What you invent has to fit in its gaps and sound like it.`,
};

const PLACES_ASK: Record<Lang, string> = {
  es: `Preparas una partida para jugar dentro de una novela. Tienes su mundo y la premisa elegida. Escribe los lugares y las cosas.

- "places": de cinco a ocho, con id p1, p2… Los de su mundo si los hay, y los huecos que falten. Cerca unos de otros: se va a pie. Cada uno sirve para algo distinto en esta historia. "look": lo que percibe cualquiera al llegar, una o dos frases, con algo que no se vea (un olor, un ruido, el suelo). "details": dos o tres cosas que piden que se las mire de cerca, sin explicar por qué. "exits": adonde se puede ir directamente, con los minutos y cómo se nombra desde ahí; todo queda comunicado, y no en fila. "locked": si está cerrado, qué valdría además de la llave («la tranca cede con una palanca»); null si está abierto. "hidden": true si no se ve a simple vista. Al menos un paso cerrado y como mucho uno escondido.
- "things": de cinco a nueve objetos con id o1, o2… que se puedan usar en esta historia. "at": id de un lugar, nombre de una persona, o "hero". "use": para qué sirve de verdad. "opens": "p3>p4" si es la llave de un paso, o null. "fixed": true si no se puede llevar. Dos o tres están escondidos. El protagonista lleva uno o dos.
- "start": id del lugar donde empieza.`,
  en: `You prepare a game to be played inside a novel. You have its world and the chosen premise. Write the places and the things.

- "places": five to eight, with ids p1, p2… Those of the world if there are any, and the missing ones in between. Close together: one goes on foot. Each is good for something different in this story. "look": what anybody perceives on arriving, one or two sentences, with something that is not seen (a smell, a noise, the ground). "details": two or three things that ask to be looked at closely, without explaining why. "exits": where one can go directly, with the minutes and how it is named from there; everything is connected, and not in a line. "locked": if it is shut, what else would do besides the key ("the bar gives with a lever"); null if open. "hidden": true if it is not seen at first sight. At least one way shut and one hidden at most.
- "things": five to nine objects with ids o1, o2… that can be used in this story. "at": id of a place, name of a person, or "hero". "use": what it is really good for. "opens": "p3>p4" if it is the key to a way, or null. "fixed": true if it cannot be carried. Two or three are hidden. The lead carries one or two.
- "start": id of the place where it begins.`,
};

const EFFECTS_HELP: Record<Lang, string> = {
  es: 'Efectos, una cadena cada uno: move QUIÉN LUGAR | give COSA QUIÉN | drop COSA | break COSA | trust PERSONA -1 | harm QUIÉN "marca breve" | die PERSONA | learn QUIÉN HECHO | open LUGAR LUGAR | close LUGAR LUGAR | tick m1 1 | flag nombre-corto. Condiciones, una cadena cada una: at QUIÉN LUGAR | has QUIÉN COSA | knows QUIÉN HECHO | alive QUIÉN | together PERSONA | trust PERSONA 2 | full m1 | flag nombre-corto | time HH:MM; con «not» delante, lo contrario. QUIÉN es hero o el id de una persona. Usa siempre los ids.',
  en: 'Effects, one string each: move WHO PLACE | give THING WHO | drop THING | break THING | trust PERSON -1 | harm WHO "short mark" | die PERSON | learn WHO FACT | open PLACE PLACE | close PLACE PLACE | tick m1 1 | flag short-name. Conditions, one string each: at WHO PLACE | has WHO THING | knows WHO FACT | alive WHO | together PERSON | trust PERSON 2 | full m1 | flag short-name | time HH:MM; with "not" in front, the opposite. WHO is hero or the id of a person. Always use the ids.',
};

const PLANS_ASK: Record<Lang, string> = {
  es: `Preparas una partida para jugar dentro de una novela. Tienes el reparto, los hechos y los lugares. Escribe lo que hará cada persona por su cuenta si nadie se mete: la historia que pasaría sin el protagonista.

- "at": dónde está al empezar (id de lugar), o null si aún no ha llegado.
- "steps": de dos a cuatro por persona, cada uno a su hora, repartidos por toda la noche. "does": lo que vería un testigo, una frase en tercera persona con su nombre y un verbo de acción. Que los planes se crucen: que uno estropee el de otro, que algo desaparezca, que alguien llegue tarde, que dos se encuentren donde no debían. "secret": true si lo haría a escondidas. "sign": lo que se notaría desde cualquier parte (una campana, una luz en la ladera, un motor), o null. "needs": condiciones sin las que no puede hacerlo. "then": lo que cambia en el mundo.
- Al menos una persona busca al protagonista en algún momento, por sus propias razones.
`,
  en: `You prepare a game to be played inside a novel. You have the cast, the facts and the places. Write what each person will do on their own if nobody interferes: the story that would happen without the lead.

- "at": where they are at the start (id of a place), or null if they have not arrived yet.
- "steps": two to four per person, each at its time, spread over the whole night. "does": what a witness would see, one sentence in the third person with their name and a verb of action. Let the plans cross: one spoils another's, something disappears, somebody comes late, two meet where they should not. "secret": true if they would do it unseen. "sign": what would be noticed from anywhere (a bell, a light on the hillside, an engine), or null. "needs": conditions without which they cannot do it. "then": what changes in the world.
- At least one person goes looking for the lead at some point, for reasons of their own.
`,
};

const WEB_ASK: Record<Lang, string> = {
  es: `Preparas una partida para jugar dentro de una novela. Tienes el reparto, los hechos, los lugares y las cosas. Escribe cómo se averigua, qué aprieta y cómo puede acabar.

- "clues": para cada hecho secreto, tres pistas en sitios distintos: un lugar, una cosa y una persona si se puede. "at": id del lugar, de la cosa o de la persona. "how": qué hay que hacer para notarla, concreto («pasar el dedo por el lomo del libro», «preguntarle por la fecha del entierro»). "shows": lo que se percibe, como prueba y nunca como conclusión; está ahí desde el principio, no depende de lo que alguien haga después. "weight": 3 si lo demuestra sola, 2 si apunta, 1 si solo da que pensar; entre las de un hecho suman 4 o más.
- "threats": una o dos cosas que empeoran solas. "size": de 3 a 6. "every": minutos entre un segmento y otro, o 0 si solo avanza cuando algo la empuja. "signs": qué se nota en cada segmento menos el último, en orden, y desde cualquier lugar de los que hay (un ruido, una luz, algo que cambia de hora): no sabes dónde estará el protagonista. "full": qué ocurre al llenarse; nunca la muerte del protagonista. "then": sus efectos. Se llaman m1, m2, por orden.
- "endings": de cuatro a seis. Dos buenos y muy distintos entre sí (en uno no se puede tener lo del otro), uno o dos a medias, uno malo. "when": condiciones que se cumplen todas a la vez; ninguno se cumple al empezar y los buenos piden dos o tres cosas que cuesten. "sense": qué significa acabar así, en una o dos frases. "last": lo último que hace el protagonista para acabar así, en infinitivo y concreto («Enseñar la carta en mitad de la misa»), porque quien juega decide si lo hace; null si el final le cae encima, como el malo.
- "laws": de dos a cuatro cosas que no pueden pasar en este mundo y que alguien podría intentar; salen de sus reglas o de su época.
`,
  en: `You prepare a game to be played inside a novel. You have the cast, the facts, the places and the things. Write how it is found out, what presses and how it may end.

- "clues": for each secret fact, three clues in different spots: a place, a thing and a person if possible. "at": id of the place, thing or person. "how": what has to be done to notice it, concretely ("run a finger along the spine of the book", "ask her the date of the burial"). "shows": what is perceived, as evidence and never as a conclusion; it is there from the start and does not depend on what somebody does later. "weight": 3 if it proves it alone, 2 if it points, 1 if it only makes one wonder; those of a fact add up to 4 or more.
- "threats": one or two things that get worse by themselves. "size": 3 to 6. "every": minutes between one segment and the next, or 0 if it only advances when something pushes it. "signs": what is noticed at each segment but the last, in order, and from any of the places (a noise, a light, something that comes at the wrong time): you do not know where the lead will be. "full": what happens when it fills up; never the lead's death. "then": its effects. They are called m1, m2, in order.
- "endings": four to six. Two good ones, very different from each other (in one you cannot have what the other gives), one or two mixed, one bad. "when": conditions that all hold at once; none holds at the start and the good ones ask for two or three things that cost something. "sense": what ending like this means, in a sentence or two. "last": the last thing the lead does to end it so, concrete and starting with a verb ("Read the letter out in the middle of mass"), because the player decides whether to do it; null if the ending falls on them, like the bad one.
- "laws": two to four things that cannot happen in this world and that somebody might try; they come from its rules or its time.
`,
};

const text = (value: unknown, max = 500): string => (typeof value === 'string' && !/^(null|none|ninguno|ninguna)$/i.test(value.trim()) ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const row = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const strings = (value: unknown, max = 8): string[] => list(value).map((item) => text(item, 300)).filter(Boolean).slice(0, max);
const whole = (value: unknown, low: number, high: number, fallback: number) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : fallback; };

async function ask(llm: Llm, asked: Parameters<Llm['json']>[0], signal: AbortSignal | undefined, usable: (answer: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  const call = neat(asked);
  let failure: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (signal?.aborted) throw new PlayError('stopped', 'stopped');
    try { const answer = row(await llm.json(attempt ? { ...call, temperature: Math.min(1, (call.temperature ?? 0.7) + 0.1 * attempt) } : call, signal)); if (usable(answer)) return answer; }
    catch (error) { failure = error; if (signal?.aborted) throw new PlayError('stopped', 'stopped'); if (error instanceof PlayError && error.message === 'no-model') throw error; }
  }
  throw new PlayError('model', failure instanceof Error ? failure.message : `No usable answer for ${call.name}.`);
}

export async function proposePremises(d: WorldDigest, wishes: Wishes, llm: Llm, signal?: AbortSignal): Promise<Premise[]> {
  const es = d.lang === 'es';
  const lead = d.people.find((person) => person.id === wishes.hero);
  const asked = [
    lead ? `${es ? 'Quien juega quiere ser' : 'The player wants to be'} [${lead.id}] ${lead.name}: ${es ? 'los tres arranques son suyos' : 'all three openings are theirs'}.` : '',
    d.moment ? `${es ? 'Empieza en este momento' : 'It starts at this moment'}: ${d.moment.label} [${d.moment.id ?? (es ? 'inicio' : 'start')}].` : '',
    wishes.wish ? `${es ? 'Lo que le apetece' : 'What they feel like'}: «${clip(wishes.wish, 600)}»` : '',
  ].filter(Boolean).join('\n');
  const answer = await ask(llm, { name: 'play_premises', system: PREMISES_ASK[d.lang](wishes.pages), user: `${digestText(d, 30000, lead ? [lead.id] : [])}\n\n${asked}`.trim(), schema: PREMISES, maxTokens: 1800, temperature: 0.9 }, signal, (value) => list(value.premises).length > 0);
  const people = d.people.filter((person) => !person.dead);
  const found = list(answer.premises).slice(0, 3).flatMap((value) => {
    const item = row(value), hero = lead ?? pick(people, item.hero);
    if (!hero || !text(item.situation)) return [];
    const start = clockTime(text(item.start), 0) ?? 21 * 60;
    let end = clockTime(text(item.end), start + 1) ?? start + 480;
    if (end - start < 120) end = start + 240;
    if (end - start > 16 * 60) end = start + 600;
    const chapter = d.chapters.find((entry) => entry.id === text(item.moment)) ?? d.chapters.find((entry) => fold(entry.title) === fold(text(item.moment)));
    return [{
      title: text(item.title, 80) || hero.name, hero: hero.id, heroName: hero.name, moment: d.moment ? d.moment.id : chapter?.id ?? null,
      situation: text(item.situation, 700), stake: text(item.stake, 300), start, end, deadline: text(item.deadline, 120).replace(/[.\s]+$/, ''), tone: text(item.tone, 80),
    }];
  });
  if (!found.length) throw new PlayError('model', 'No opening could be used.');
  return found;
}

/** What the four questions share, once there is a premise. */
function premiseText(d: WorldDigest, premise: Premise): string {
  const es = d.lang === 'es';
  return [
    `${es ? 'PREMISA' : 'PREMISE'}: ${premise.title}. ${premise.situation}`,
    `${es ? 'Protagonista' : 'Lead'}: [${premise.hero}] ${premise.heroName}. ${es ? 'Se juega' : 'At stake'}: ${premise.stake}`,
    `${clock(premise.start, d.lang)} → ${clock(premise.end, d.lang)}: ${premise.deadline}. ${es ? 'Tono' : 'Tone'}: ${premise.tone}`,
  ].join('\n');
}

export async function prepareAdventure(d: WorldDigest, premise: Premise, pages: number, llm: Llm, hooks: { step?: (step: PrepareStep, done: boolean) => void } = {}, signal?: AbortSignal): Promise<{ adventure: Adventure; mended: string[] }> {
  const lang = d.lang, world = digestText(d, 24000, [premise.hero]), base = `${world}\n\n${premiseText(d, premise)}`;
  const step = async <T>(name: PrepareStep, work: Promise<T>): Promise<T> => { hooks.step?.(name, false); const value = await work; hooks.step?.(name, true); return value; };

  const [castRaw, placesRaw] = await Promise.all([
    step('cast', ask(llm, { name: 'play_cast', system: CAST_ASK[lang], user: base, schema: CAST, maxTokens: 4200, temperature: 0.7, effort: 'low' }, signal, (value) => list(value.people).length >= 2 && list(value.facts).length >= 3)),
    step('places', ask(llm, { name: 'play_places', system: PLACES_ASK[lang], user: base, schema: PLACES, maxTokens: 3400, temperature: 0.7, effort: 'low' }, signal, (value) => list(value.places).length >= 3)),
  ]);
  const a = assemble(d, premise, pages, castRaw, placesRaw);

  const roster = [
    premiseText(d, premise),
    `${lang === 'es' ? 'PROTAGONISTA' : 'LEAD'} [hero] ${a.hero.name}: ${a.hero.who} ${lang === 'es' ? 'Quiere' : 'Wants'}: ${a.hero.wants}`,
    `${lang === 'es' ? 'PERSONAS' : 'PEOPLE'}:\n${a.people.map((p) => `[${p.id}] ${p.name}: ${p.who} ${lang === 'es' ? 'Quiere' : 'Wants'}: ${p.wants}. ${lang === 'es' ? 'Teme' : 'Fears'}: ${p.fears}. ${lang === 'es' ? 'Sabe' : 'Knows'}: ${p.knows.join(', ') || '—'}; ${lang === 'es' ? 'calla' : 'keeps quiet'}: ${p.hides.join(', ') || '—'}`).join('\n')}`,
    `${lang === 'es' ? 'HECHOS' : 'FACTS'}:\n${a.facts.map((f) => `[${f.id}] ${f.secret ? (lang === 'es' ? '(secreto) ' : '(secret) ') : ''}${f.text}`).join('\n')}`,
    `${lang === 'es' ? 'LUGARES' : 'PLACES'}:\n${a.places.map((p) => `[${p.id}] ${p.name}: ${clip(p.look, 140)} → ${p.exits.map((exit) => exit.to).join(', ')}`).join('\n')}`,
    `${lang === 'es' ? 'COSAS' : 'THINGS'}:\n${a.things.map((t) => `[${t.id}] ${t.name} (${'place' in t.at ? t.at.place : 'person' in t.at ? t.at.person : 'hero'}${t.hidden ? (lang === 'es' ? ', escondida' : ', hidden') : ''}): ${t.use}`).join('\n')}`,
    d.rules.length ? `${lang === 'es' ? 'REGLAS DEL MUNDO' : 'RULES OF THE WORLD'}:\n${d.rules.slice(0, 10).map((r) => `- ${clip(r.text, 220)}`).join('\n')}` : '',
    d.about ? clip(d.about, 400) : '',
  ].filter(Boolean).join('\n\n');
  const [plansRaw, webRaw] = await Promise.all([
    step('plans', ask(llm, { name: 'play_plans', system: `${PLANS_ASK[lang]}\n${EFFECTS_HELP[lang]}`, user: roster, schema: PLANS, maxTokens: 3600, temperature: 0.7, effort: 'low' }, signal, (value) => list(value.people).length > 0)),
    step('web', ask(llm, { name: 'play_web', system: `${WEB_ASK[lang]}\n${EFFECTS_HELP[lang]}`, user: roster, schema: WEB, maxTokens: 4200, temperature: 0.7, effort: 'low' }, signal, (value) => list(value.clues).length > 0 && list(value.endings).length > 0)),
  ]);
  hooks.step?.('audit', false);
  layPlans(a, plansRaw);
  layWeb(a, webRaw, d);
  const result = audit(a);
  if (result.fatal.length) throw new PlayError('model', `The prepared game is missing: ${result.fatal.join(', ')}.`);
  hooks.step?.('audit', true);
  return { adventure: result.adventure, mended: result.mended };
}

function source(d: WorldDigest, said: string): Fact['source'] | undefined {
  const id = said.replace(/[[\]]/g, '').trim();
  const card = [...d.people, ...d.places, ...d.things, ...d.ideas].find((item) => item.id === id);
  if (card) return { kind: 'card', id, title: card.name };
  const chapter = d.chapters.find((item) => item.id === id);
  if (chapter) return { kind: 'chapter', id, title: chapter.title };
  const rule = d.rules.find((item) => item.id === id);
  if (rule) return { kind: 'rule', id, title: clip(rule.text, 80) };
  const event = d.events.find((item) => item.id === id);
  return event ? { kind: 'event', id, title: clip(event.text, 80) } : undefined;
}

/** Cast and places into one adventure, still without plans, clues or endings. */
export function assemble(d: WorldDigest, premise: Premise, pages: number, cast: Record<string, unknown>, map: Record<string, unknown>): Adventure {
  const heroCard = d.people.find((person) => person.id === premise.hero);
  const heroRaw = row(cast.hero);
  const facts: Fact[] = list(cast.facts).slice(0, 12).flatMap((value, index) => {
    const item = row(value), body = text(item.text, 400);
    return body ? [{ id: /^f\d+$/.test(text(item.id)) ? text(item.id) : `f${index + 1}`, text: body, secret: item.secret === true, keys: strings(item.keys, 4), question: text(item.question, 140) || clip(body, 80), ...(source(d, text(item.from)) ? { source: source(d, text(item.from)) } : {}) }] : [];
  }).filter((fact, index, all) => all.findIndex((other) => other.id === fact.id) === index);
  const used = new Set<string>();
  const people: Person[] = list(cast.people).slice(0, 8).flatMap((value, index) => {
    const item = row(value), name = text(item.name, 80);
    const card = d.people.find((person) => person.id === text(item.id)) ?? d.people.find((person) => fold(person.name) === fold(name));
    if (!name || card?.id === premise.hero || fold(name) === fold(premise.heroName) || used.has(fold(name))) return [];
    used.add(fold(name));
    const ids = (value: unknown) => strings(value, 12).map((id) => id.replace(/[[\]]/g, '')).filter((id) => facts.some((fact) => fact.id === id));
    return [{
      id: `c${index + 1}`, name, ...(card ? { card: card.id } : {}), look: text(item.look, 260) || clip(card?.look ?? name, 160), who: text(item.who, 500) || clip(card?.gist ?? name, 300),
      voice: text(item.voice, 260) || card?.speech || '', lines: card?.lines.slice(0, 6) ?? [], place: null, wants: text(item.wants, 260), fears: text(item.fears, 200), never: text(item.never, 200), opens: text(item.opens, 260),
      trust: whole(item.trust, -3, 3, 0), knows: ids(item.knows), hides: ids(item.hides), met: item.met !== false, ...(card?.dead ? { dead: true } : {}), plan: [],
    } satisfies Person];
  });
  const rawPlaces = list(map.places).slice(0, 10).map(row).filter((item) => text(item.name));
  const placeId = (index: number) => `p${index + 1}`;
  const placeRefs = rawPlaces.map((item, index) => ({ id: placeId(index), raw: text(item.id), name: text(item.name, 80) }));
  const placeOf = (said: unknown): string | undefined => { const value = text(said).replace(/[[\]]/g, ''); return placeRefs.find((ref) => ref.raw === value || ref.id === value)?.id ?? pick(placeRefs, value)?.id; };
  const things: Thing[] = list(map.things).slice(0, 12).flatMap((value, index) => {
    const item = row(value), name = text(item.name, 80), at = text(item.at, 80).replace(/[[\]]/g, '');
    if (!name) return [];
    const where: Where = ['hero', 'heroe', 'protagonista'].includes(fold(at)) || fold(at) === fold(premise.heroName) ? { hero: true } : placeOf(at) ? { place: placeOf(at)! } : pick(people, at) ? { person: pick(people, at)!.id } : { place: placeId(index % Math.max(1, rawPlaces.length)) };
    const card = d.things.find((entry) => fold(entry.name) === fold(name));
    return [{ id: `o${index + 1}`, name, ...(card ? { card: card.id } : {}), look: text(item.look, 240), use: text(item.use, 240), at: where, hidden: item.hidden === true, ...(item.fixed === true ? { fixed: true } : {}) }];
  });
  const keyOf = new Map<string, string>();
  list(map.things).slice(0, 12).forEach((value, index) => { const [from, to] = text(row(value).opens).split('>').map((side) => placeOf(side?.trim() ?? '')); if (from && to && things.find((thing) => thing.id === `o${index + 1}`)) { keyOf.set(`${from}>${to}`, `o${index + 1}`); keyOf.set(`${to}>${from}`, `o${index + 1}`); } });
  const places: Place[] = rawPlaces.map((item, index) => {
    const id = placeId(index), name = text(item.name, 80), card = d.places.find((entry) => fold(entry.name) === fold(name)) ?? pick(d.places, name);
    return {
      id, name, ...(card ? { card: card.id } : {}), look: text(item.look, 400), details: strings(item.details, 4),
      exits: list(item.exits).slice(0, 6).flatMap((entry) => {
        const exit = row(entry), to = placeOf(exit.to);
        if (!to || to === id) return [];
        const key = keyOf.get(`${id}>${to}`), how = text(exit.locked, 160);
        return [{ to, name: text(exit.name, 80) || placeRefs.find((ref) => ref.id === to)!.name, minutes: whole(exit.minutes, 1, 90, 5), ...(exit.hidden === true ? { hidden: true } : {}), ...(key || how ? { locked: { ...(key ? { key } : {}), ...(how ? { how } : {}) } } : {}) }];
      }),
    };
  });
  const traits = list(heroRaw.traits).slice(0, 5).flatMap((value, index) => { const item = row(value), body = text(item.text, 120); return body ? [{ id: `r${index + 1}`, text: body, mod: whole(item.mod, -1, 2, 1) || 1 }] : []; });
  const style: Style = { ...d.style };
  return {
    v: 1, title: premise.title, premise: premise.situation, question: premise.stake, style,
    start: premise.start, end: premise.end, deadline: premise.deadline, pages,
    hero: { name: premise.heroName, card: premise.hero, who: text(heroRaw.who, 500) || clip(heroCard?.gist ?? '', 300), wants: text(heroRaw.wants, 300) || premise.stake, traits, place: placeOf(map.start) ?? 'p1' },
    places, people, things, facts, clues: [], threats: [], endings: [],
    laws: d.rules.slice(0, 3).map((rule, index) => ({ id: `l${index + 1}`, text: clip(rule.text, 260), source: { kind: 'rule' as const, id: rule.id, title: clip(rule.text, 60) } })),
    canon: [
      ...d.chapters.filter((chapter) => !chapter.before).slice(0, 5).map((chapter) => ({ text: `${chapter.title}: ${clip(chapter.gist, 220)}`, source: { kind: 'chapter' as const, id: chapter.id, title: chapter.title } })),
      ...d.events.filter((event) => !event.before).slice(0, 6).map((event) => ({ text: clip(event.text, 200), source: { kind: 'event' as const, id: event.id, title: clip(event.text, 60) } })),
    ],
  };
}

export function layPlans(a: Adventure, raw: Record<string, unknown>): void {
  const scratch = freshState(a, 1);
  for (const value of list(raw.people)) {
    const item = row(value), person = pick(a.people, text(item.id).replace(/[[\]]/g, ''));
    if (!person) continue;
    person.place = pick(a.places, text(item.at).replace(/[[\]]/g, ''))?.id ?? null;
    person.plan = list(item.steps).slice(0, 5).flatMap((entry, index) => {
      const step = row(entry), at = clockTime(text(step.at), a.start), where = pick(a.places, text(step.where).replace(/[[\]]/g, ''))?.id, does = text(step.does, 300);
      if (at === null || at > a.end || !where || !does) return [];
      const needs = strings(step.needs, 4).flatMap((line) => parseCondition(a, line) ?? []);
      return [{ id: `${person.id}s${index + 1}`, at, where, does, ...(step.secret === true ? { secret: true } : {}), ...(needs.length ? { needs } : {}), then: parseEffects(a, scratch, step.then), ...(text(step.sign) ? { sign: text(step.sign, 220) } : {}) }];
    });
  }
}

export function layWeb(a: Adventure, raw: Record<string, unknown>, d?: WorldDigest): void {
  const scratch = freshState(a, 1);
  a.threats = list(raw.threats).slice(0, 2).flatMap((value, index): Threat[] => {
    const item = row(value), name = text(item.name, 120);
    return name ? [{ id: `m${index + 1}`, name, size: whole(item.size, 3, 6, 4), every: whole(item.every, 0, 480, 0), signs: strings(item.signs, 6), full: { text: text(item.full, 320) || name, then: [] } }] : [];
  });
  // Effects may push the threats themselves, so they are read once these exist.
  list(raw.threats).slice(0, 2).forEach((value, index) => { const threat = a.threats.find((entry) => entry.id === `m${index + 1}`); if (threat) threat.full.then = parseEffects(a, scratch, row(value).then); });
  a.clues = list(raw.clues).slice(0, 24).flatMap((value, index): Clue[] => {
    const item = row(value), fact = pick(a.facts, text(item.fact).replace(/[[\]]/g, ''))?.id, at = text(item.at, 80).replace(/[[\]]/g, ''), how = text(item.how, 240), shows = text(item.shows, 320);
    if (!fact || !how || !shows) return [];
    const placeId = pick(a.places, at)?.id, thingId = a.things.find((thing) => thing.id === at)?.id ?? (placeId ? undefined : pick(a.things, at)?.id), personId = placeId || thingId ? undefined : pick(a.people, at)?.id;
    const where = a.people.some((person) => person.id === at) ? { person: at } : thingId ? { thing: thingId } : placeId ? { place: placeId } : personId ? { person: personId } : null;
    return where ? [{ id: `k${index + 1}`, fact, at: where, how, shows, weight: whole(item.weight, 1, 3, 2) }] : [];
  });
  a.endings = list(raw.endings).slice(0, 7).flatMap((value, index) => {
    const item = row(value), title = text(item.title, 100), kind = item.kind === 'good' || item.kind === 'bad' ? item.kind : 'mixed';
    return title ? [{ id: `e${index + 1}`, title, kind, when: strings(item.when, 6).flatMap((line) => parseCondition(a, line) ?? []), sense: text(item.sense, 400), ...(kind !== 'bad' && text(item.last) ? { last: text(item.last, 120).replace(/[.\s]+$/, '') } : {}) }] : [];
  });
  const laws = strings(raw.laws, 5);
  const known = a.laws.map((law) => law.text);
  a.laws = [...a.laws, ...laws.filter((line) => !known.some((text) => Math.max(overlap(line, text), overlap(text, line)) > 0.55)).map((line, index) => ({ id: `l${a.laws.length + index + 1}`, text: line, ...(d ? {} : {}) }))].slice(0, 6);
}
