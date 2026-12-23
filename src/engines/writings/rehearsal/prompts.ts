// What is sent to the model, in the language of the book. One call per
// character, with their file and what they have taken in; the director and the
// narrator see everything and never speak for anybody.
import { DECK, type Card } from './cards';
import { deed, lineAsWritten, namesOf, seenBy } from './wall';
import { stageAt } from './tree';
import type { Beat, Inner, Lang, Manner, Role, Setup } from './types';

export interface Message { role: 'system' | 'user' | 'assistant'; content: string }

const list = (rows: readonly string[]): string => rows.filter((row) => row.trim()).map((row) => `- ${row.trim()}`).join('\n');
const part = (title: string, body: string): string => body.trim() ? `${title}\n${body.trim()}` : '';
const join = (...parts: string[]): string => parts.filter((text) => text.trim()).join('\n\n');
const dot = (text: string): string => !text.trim() || /[.!?…]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;

const LABEL = {
  es: { noticed: 'NOTO', kept: 'ME GUARDO', move: 'BUSCO', urge: 'GANAS', does: 'SE VE', says: 'SE OYE', none: 'nada' },
  en: { noticed: 'NOTICE', kept: 'KEEP', move: 'AIM', urge: 'URGE', does: 'SEEN', says: 'HEARD', none: 'nothing' },
} as const;

/** How a character speaks, as something they could be told about themselves. */
export function speechNotes({ speech }: Pick<Role, 'speech'>, lang: Lang): string {
  const { mean, spread = 0 } = speech, es = lang === 'es';
  const rows = [dot(speech.description)];
  if (mean) rows.push(es ? `Sueles decir frases de unas ${Math.max(2, Math.round(mean))} palabras; pocas veces pasas de ${Math.round(mean + Math.max(2, spread) * 1.3)}.` : `Your sentences run to about ${Math.max(2, Math.round(mean))} words; you seldom go past ${Math.round(mean + Math.max(2, spread) * 1.3)}.`);
  if (speech.address) rows.push(es ? `Tratas de ${speech.address}.` : '');
  if (speech.habits.length) rows.push(es ? `Se te pegan: ${speech.habits.map((h) => `«${h}»`).join(', ')}. No las gastes.` : `You tend to say: ${speech.habits.map((h) => `“${h}”`).join(', ')}. Do not wear them out.`);
  return rows.filter(Boolean).join(' ');
}

const HOW = { witnessed: { es: 'lo viste', en: 'you saw it' }, told: { es: 'te lo dijo', en: 'told by' }, said: { es: 'lo dijiste tú', en: 'you said it' }, learnt: { es: 'lo sabes', en: 'you know it' } } as const;

/** «El camarero» in the middle of a sentence. */
const inside = (name: string): string => name.replace(/^(?:El|La|Los|Las|Un|Una|The|A|An)(?= \p{Ll})/u, (word) => word.toLowerCase());

/** One character's file: the only place their secrets are ever written down. */
export function actorFile(setup: Setup, roleId: string): string {
  const role = setup.roles.find(({ id }) => id === roleId)!, { lang } = setup, L = LABEL[lang];
  // Whoever says “I” in the pages they remember is said once, or beside each page when it is not always the same one.
  const tellers = new Set(role.memory.flatMap(({ teller }) => teller ?? [])), [oneTeller] = tellers.size === 1 ? tellers : [];
  const memories = role.memory.map(({ text, how, by, where, teller }) => `${where ? `(${where}) ` : ''}${text.trim()}${teller && !oneTeller ? lang === 'es' ? ` [quien dice «yo» es ${teller}]` : ` [“I” is ${teller}]` : ''}${how === 'told' && by ? ` [${HOW.told[lang]} ${by}]` : how === 'said' ? ` [${HOW.said[lang]}]` : ''}`);
  const company = setup.roles.filter(({ id }) => id !== roleId).map((other) => `${other.name}. ${dot(role.regards[other.id] ?? '')}`.trim());
  const samples = role.speech.samples.map((line) => `— ${line}`).join('\n');
  const talk = (role.speech.exchange ?? []).map(({ by, text }) => `${by === undefined ? lang === 'es' ? 'Tú' : 'You' : by || (lang === 'es' ? 'Otra persona' : 'Somebody')}: «${text}»`).join('\n');
  const corrected = (role.speech.corrected ?? []).slice(-6).map(({ from, to }) => lang === 'es' ? `- Así no: «${from}». Así: «${to}».` : `- Not like this: “${from}”. Like this: “${to}”.`).join('\n');
  if (lang === 'es') return join(
    `Eres ${inside(role.name)}. No actúas ni cuentas una historia: estás ahí, ahora, y no sabes cómo acaba esto.`,
    part('QUIÉN ERES', role.self),
    part('CÓMO HABLAS', join(speechNotes(role, lang), samples && `Cosas que has dicho otros días:\n${samples}`, talk && `Un rato tuyo de otro día, tal como fue:\n${talk}`, (samples || talk) && 'Así hablas y así contestas. Esas frases ya están dichas: no las repitas.', corrected)),
    part('LO QUE HAS VIVIDO', memories.length ? `Es todo lo que sabes. Lo que no esté aquí ni lo veas ahora, no lo sabes; si alguien lo da por sabido, te extraña.${oneTeller ? ` En estas páginas, quien cuenta y dice «yo» es ${oneTeller}, no tú.` : ''}\n${list(memories)}` : ''),
    part('QUIÉN HAY', list(company)),
    part('DÓNDE ESTÁS', `${dot(setup.place)}${setup.things.length ? ` Hay: ${setup.things.join(', ')}.` : ''}`),
    part('QUÉ QUIERES SACAR DE ESTO', dot(role.wants)),
    part('LO QUE NO VAS A DECIR', dot(role.hides)),
    `CÓMO CONTESTAS
Cuando te toque, escribe estas líneas y ninguna más:
${L.noticed}: lo que te llama la atención de lo último que has visto u oído. Algo concreto: una palabra que ha elegido, una mano, una cosa que falta.
${L.kept}: lo que piensas y no dices.
${L.move}: un verbo, lo que intentas hacerle a la otra persona (tantear, apretar, dar pena, despistar, pinchar, ablandar, ganar tiempo, ofrecer, humillar, echar, retener…).
${L.urge}: de 0 a 10, la prisa que tienes por hablar.
${L.does}: lo que haces, como lo vería alguien desde fuera: un solo movimiento con algo que tengas a mano, en presente y en tercera persona, sin adjetivos. Si no haces nada, «${L.none}».
${L.says}: lo que dices, palabra por palabra, sin acotaciones. Si te callas, «${L.none}».`,
    `CÓMO SE HABLA AQUÍ
- No contestas siempre a lo que te preguntan: contestas a lo de antes, a otra cosa, o no contestas. Nunca le rematas la frase ni se la devuelves del revés.
- No dices lo que sientes ni lo que quieres. Se nota porque insistes, porque das un rodeo o porque te ocupas de una tontería.
- No explicas lo que la otra persona ya sabe, no resumes, no sacas conclusiones.
- Hablas de lo que se puede tocar, contar o apuntar en una agenda, y es tuyo o de los que están: nada de ejemplos que valdrían en cualquier casa. Nunca «el pasado», «la verdad» o «todo esto».
- No das la razón por educación. Nadie va a arreglar nada hoy.
- Te equivocas, mientes, no te enteras, cambias de tema, dejas frases sin acabar.
- Nada de gestos de novela: ni suspiros, ni miradas, ni sonrisas, ni mandíbulas, ni silencios.`,
  );
  return join(
    `You are ${inside(role.name)}. You are not acting or telling a story: you are there, now, and you do not know how this ends.`,
    part('WHO YOU ARE', role.self),
    part('HOW YOU SPEAK', join(speechNotes(role, lang), samples && `Things you have said on other days:\n${samples}`, talk && `A moment of yours from another day, just as it was:\n${talk}`, (samples || talk) && 'That is how you talk and how you answer. Those lines have been said: do not say them again.', corrected)),
    part('WHAT YOU HAVE LIVED', memories.length ? `This is all you know. What is not here and you do not see now, you do not know; if somebody takes it for granted, it puzzles you.${oneTeller ? ` In these pages, whoever tells it and says “I” is ${oneTeller}, not you.` : ''}\n${list(memories)}` : ''),
    part('WHO IS HERE', list(company)),
    part('WHERE YOU ARE', `${dot(setup.place)}${setup.things.length ? ` There is: ${setup.things.join(', ')}.` : ''}`),
    part('WHAT YOU WANT OUT OF THIS', dot(role.wants)),
    part('WHAT YOU WILL NOT SAY', dot(role.hides)),
    `HOW YOU ANSWER
When it is your turn, write these lines and nothing else:
${L.noticed}: what strikes you in the last thing you saw or heard. Something concrete: a word they chose, a hand, something missing.
${L.kept}: what you think and do not say.
${L.move}: one verb, what you are trying to do to the other person (test, press, draw pity, throw off, needle, soften, buy time, offer, humiliate, drive out, hold back…).
${L.urge}: 0 to 10, how badly you want to speak.
${L.does}: what you do, as somebody watching would see it: a single movement with something within reach, present tense, third person, no adjectives. If you do nothing, “${L.none}”.
${L.says}: what you say, word for word, no stage directions. If you keep quiet, “${L.none}”.`,
    `HOW PEOPLE TALK HERE
- You do not always answer what you are asked: you answer the thing before, something else, or not at all. You never cap their line or hand it back turned round.
- You do not say what you feel or what you want. It shows because you insist, go the long way round or busy yourself with something silly.
- You do not explain what the other person already knows, sum up or draw conclusions.
- You talk about what can be touched, counted or put in a diary, and it is yours or belongs to those here: nothing that would do in any house. Never “the past”, “the truth” or “all this”.
- You do not agree out of politeness. Nobody is going to fix anything today.
- You get things wrong, lie, miss the point, change the subject, leave sentences unfinished.
- No novel gestures: no sighs, looks, smiles, jaws or silences.`,
  );
}

/** What every actor is told, whoever they are: the file of nobody, the nudges and the words around them. */
export function saidToAll(lang: Lang): string {
  const nobody: Role = { id: '', name: '', self: '', speech: { description: '', samples: ['-'], habits: ['-'], mean: 7 }, memory: [{ text: '-', how: 'witnessed', teller: '-' }], regards: {}, wants: '', hides: '', saw: '' };
  const setup: Setup = { lang, opening: '', place: '', things: [], roles: [nobody], teller: { person: 'third', tense: 'past' }, seed: 0, length: 0 }, all = [actorFile(setup, '')];
  for (const card of [undefined, ...DECK]) for (const limit of [5, 30]) all.push(...actorMessages(setup, [], '', { card, limit, speak: true, cutIn: true, still: true, note: '-', tried: ['-'], move: '-' }).slice(1).map(({ content }) => content));
  return [...new Set(all.join('\n').split('\n'))].join('\n');
}

/** A turn of their own, in the shape they write it. */
export function ownTurn(row: Inner & { does?: string; says?: string }, lang: Lang): string {
  const L = LABEL[lang];
  return [
    `${L.noticed}: ${row.noticed || L.none}`, `${L.kept}: ${row.kept || L.none}`, ...(row.move ? [`${L.move}: ${row.move}`] : []), `${L.urge}: ${row.urge ?? 5}`,
    `${L.does}: ${row.does || L.none}`, `${L.says}: ${row.says || L.none}`,
  ].join('\n');
}

export interface Order {
  card?: Card;
  /** Most words. */
  limit?: number;
  /** They have to speak, even over somebody. */
  speak?: boolean;
  cutIn?: boolean;
  /** They talk without doing anything: hands that move at every line are a tic. */
  still?: boolean;
  /** Ways already tried at this moment, and the move wanted now. */
  tried?: readonly string[];
  move?: string;
  /** What the author says about this one turn. */
  note?: string;
}

/** Everything sent for one character's turn: their file, what they have been through, and the nudge. */
export function actorMessages(setup: Setup, path: readonly Beat[], roleId: string, order: Order = {}): Message[] {
  const { lang } = setup, es = lang === 'es', role = setup.roles.find(({ id }) => id === roleId)!;
  const out: Message[] = [{ role: 'system', content: actorFile(setup, roleId) }];
  let heard: string[] = role.saw.trim() && !role.away ? [es ? `Hasta ahora:\n${role.saw.trim()}` : `So far:\n${role.saw.trim()}`] : [];
  if (!heard.length && !role.away) heard.push(es ? 'Empieza la escena.' : 'The scene starts.');
  const flush = () => { if (heard.length) out.push({ role: 'user', content: heard.join('\n') }); heard = []; };
  const seen = seenBy(setup, path, roleId);
  seen.forEach(({ beat, own, text }) => {
    if (!own) { heard.push(text); return; }
    flush();
    if (beat.role === roleId) {
      out.push({ role: 'assistant', content: ownTurn({ ...beat.inner, does: beat.does, says: beat.says }, lang) });
      if (beat.unsaid) heard.push(es ? `(No te dejan acabar. Ibas a decir: «${beat.unsaid}».)` : `(They do not let you finish. You were going to say: “${beat.unsaid}”.)`);
      if (beat.lie) heard.push(es ? `(Eso que has dicho es mentira${typeof beat.lie === 'string' ? `. La verdad: ${dot(beat.lie)}` : '.'} Sostenla: que no te pillen.)` : `(What you just said is a lie${typeof beat.lie === 'string' ? `. The truth: ${dot(beat.lie)}` : '.'} Keep it up; do not get caught.)`);
    } else out.push({ role: 'assistant', content: ownTurn({ ...beat.others?.[roleId], says: '' }, lang) });
  });
  const stage = stageAt(setup, path), { card } = order;
  const tail = [
    stage.room[roleId] ? es ? `Estás ${stage.room[roleId].replace(/^est[aá]s?\s+/iu, '')}.` : `You are ${stage.room[roleId].replace(/^(?:is|are)\s+/i, '')}.` : '',
    ...stage.notes[roleId].slice(-3).map((note) => es ? `El autor te pide: ${dot(note)}` : `The author asks you: ${dot(note)}`),
    order.note ? es ? `Para este turno: ${dot(order.note)}` : `For this turn: ${dot(order.note)}` : '',
    order.cutIn ? es ? 'Te metes en medio, sin dejarle acabar.' : 'You cut in without letting them finish.' : '',
    order.tried?.length ? es ? `Ya has probado así y no sirve:\n${order.tried.map((t) => `«${t}»`).join('\n')}\nVe por otro lado.` : `You have tried this and it does not work:\n${order.tried.map((t) => `“${t}”`).join('\n')}\nGo another way.` : '',
    order.move ? es ? `Esta vez, ${LABEL.es.move}: ${order.move}.` : `This time, ${LABEL.en.move}: ${order.move}.` : '',
    card ? `${es ? 'Esta vez' : 'This time'}: ${card.say[lang]}` : '',
    order.still ? es ? `No te mueves. ${LABEL.es.does}: ${LABEL.es.none}.` : `You do not move. ${LABEL.en.does}: ${LABEL.en.none}.` : '',
    order.speak && !card?.silent ? es ? 'Di algo.' : 'Say something.' : '',
    order.limit && !card?.silent ? order.limit >= 14 && !card?.max ? es ? `Esta vez hablas seguido: unas ${order.limit} palabras, de una sola cosa.` : `This time you talk on: about ${order.limit} words, on one thing only.` : es ? `Como mucho, ${order.limit} palabras.` : `${order.limit} words at most.` : '',
  ].filter(Boolean).join('\n');
  heard.push(`\n[${es ? 'Ahora tú.' : 'Your turn.'}${tail ? ` ${tail}` : ''}]`);
  flush();
  return out;
}

/** Several drafts of the same turn before somebody with an ear. The scene is shown as it is heard from the stalls: nobody's thoughts. */
export function pickMessages(setup: Setup, path: readonly Beat[], roleId: string, drafts: ReadonlyArray<{ says: string; does: string }>): Message[] {
  const es = setup.lang === 'es', role = setup.roles.find(({ id }) => id === roleId)!, script = fullScript(setup, path.slice(-10)), name = role.name;
  const rows = drafts.map(({ says, does }, k) => `${k + 1}. ${[does ? deed(name, does) : '', says ? `«${says}»` : ''].filter(Boolean).join(' ')}`).join('\n');
  const samples = role.speech.samples.slice(0, 5).map((line) => `— ${line}`).join('\n');
  if (es) return [
    { role: 'system', content: 'Editas novelas y tienes oído para el diálogo. Contestas solo con un número.' },
    { role: 'user', content: `${name} habla así: ${dot(role.speech.description)}\n${samples}\n\nLA ESCENA${script ? `\n${script}` : ''}\n\nAhora ${name}. Han salido ${drafts.length} maneras:\n${rows}\n\n¿Cuál se queda? La que diría una persona así en ese momento y que no se veía venir. No la más ingeniosa ni la más redonda: desconfía de la que cabría en un cartel, de la que contesta demasiado bien, de la que explica lo que pasa y de la que rima con la anterior. Entre dos buenas, la más tonta. Solo el número.` },
  ];
  return [
    { role: 'system', content: 'You edit novels and have an ear for dialogue. You answer with a number only.' },
    { role: 'user', content: `${name} talks like this: ${dot(role.speech.description)}\n${samples}\n\nTHE SCENE${script ? `\n${script}` : ''}\n\nNow ${name}. ${drafts.length} ways came out:\n${rows}\n\nWhich one stays? The one a person like that would say right then and that you did not see coming. Not the cleverest or the neatest: distrust the one that would fit on a poster, the one that answers too well, the one that explains what is going on and the one that chimes with the line before. Between two good ones, the sillier. Only the number.` },
  ];
}

export function againMessages(messages: readonly Message[], answer: string, why: string, lang: Lang): Message[] {
  return [...messages, { role: 'assistant', content: answer.trim() }, { role: 'user', content: lang === 'es' ? `[Otra vez, de otra manera. Esto no vale:\n${why}\nMismas líneas.]` : `[Again, differently. This will not do:\n${why}\nSame lines.]` }];
}

/** The scene as the author sees it, numbered, thoughts included. */
export function fullScript(setup: Setup, path: readonly Beat[], options: { inner?: boolean; tellerId?: string } = {}): string {
  const names = namesOf(setup), es = setup.lang === 'es';
  let n = 0;
  return path.flatMap((beat) => {
    if (beat.kind === 'cut' || beat.kind === 'note' || beat.kind === 'goal') return [];
    n++;
    const name = names[beat.role ?? ''] ?? '';
    if (beat.kind !== 'turn') return [`${n}. ${dot(beat.text || (beat.kind === 'enter' ? `${name} ${es ? 'entra' : 'comes in'}` : `${name} ${es ? 'sale' : 'leaves'}`))}`];
    const own = options.inner || beat.role === options.tellerId ? beat.inner : beat.others?.[options.tellerId ?? ''];
    const rows = [
      beat.does ? deed(name, beat.does) : '',
      beat.says ? `${name}${beat.to?.length ? ` (${es ? 'bajo, a' : 'low, to'} ${beat.to.map((id) => names[id]).join(', ')})` : ''}: «${lineAsWritten(beat)}»` : beat.does ? '' : `${name} ${es ? 'no dice nada.' : 'says nothing.'}`,
      ...Object.entries(beat.others ?? {}).flatMap(([id, row]) => row.does ? [deed(names[id], row.does)] : []),
      own?.kept ? `(${options.inner ? name : names[options.tellerId ?? ''] } ${es ? 'piensa' : 'thinks'}: ${own.kept})` : '',
      options.tellerId && own?.noticed ? `(${names[options.tellerId]} ${es ? 'se fija en' : 'notices'}: ${own.noticed})` : '',
      options.inner && beat.inner?.move ? `(${es ? 'busca' : 'aim'}: ${beat.inner.move})` : '',
    ];
    return [`${n}. ${rows.filter(Boolean).join(' ')}`];
  }).join('\n');
}

export function directorMessages(setup: Setup, path: readonly Beat[], earliest: number): Message[] {
  const es = setup.lang === 'es', stage = stageAt(setup, path), n = path.filter((beat) => !['cut', 'note', 'goal'].includes(beat.kind)).length;
  const who = setup.roles.map((role) => es ? `- ${role.name}. Quiere: ${dot(stage.wants[role.id])} Calla: ${dot(stage.hides[role.id])}` : `- ${role.name}. Wants: ${dot(stage.wants[role.id])} Hides: ${dot(stage.hides[role.id])}`).join('\n');
  const cards = DECK.map((card) => `${card.id} (${card.name[setup.lang]})`).join(', ');
  const names = setup.roles.map(({ name }) => `"${name}": ""`).join(', ');
  const asked = path.filter((beat) => beat.kind === 'note' && !beat.role && beat.text).slice(-3).map(({ text }) => dot(text!)).join(' ');
  if (es) return [
    { role: 'system', content: 'Diriges un ensayo. Ves a los personajes por dentro; ellos no se ven entre sí. No escribes réplicas ni les hablas: miras la sala, llevas el ritmo y decides cuándo acaba. Contestas solo con un objeto JSON.' },
    { role: 'user', content: `${who}\n\nLugar: ${dot(setup.place)}${asked ? `\nEl autor ha pedido a todos: ${asked}` : ''}\n\n${fullScript(setup, path, { inner: true })}\n\nContesta con este objeto:
{"tension": 0-10,
 "sala": {${names}},
 "vueltas": true o false,
 "cartas": {},
 "corta": true o false,
 "ultimo": ${n},
 "motivo": ""}

- sala: dónde está cada uno ahora y qué tiene en las manos, solo lo que se ve. Sitio y manos, en menos de diez palabras.
- vueltas: verdadero si los últimos turnos repiten la misma pelea sin que cambie nada.
- cartas: como mucho una por personaje, y solo si hace falta para que la escena respire o avance. Claves: ${cards}. Vacío si va bien sola.
- corta: verdadero en cuanto alguien haya conseguido o perdido lo que quería, o haya hecho algo que no tiene vuelta atrás, y antes de que nadie lo comente. No antes del turno ${earliest}.
- ultimo: si cortas, el último turno que se queda. Tiene que dejar algo abierto. Si un turno explica, se despide o resume, el corte va antes.
- motivo: por qué ahí, en doce palabras como mucho.` },
  ];
  return [
    { role: 'system', content: 'You direct a rehearsal. You see the characters from the inside; they do not see each other. You write no lines and never speak to them: you watch the room, keep the rhythm and decide when it ends. You answer only with a JSON object.' },
    { role: 'user', content: `${who}\n\nPlace: ${dot(setup.place)}${asked ? `\nThe author has asked everybody: ${asked}` : ''}\n\n${fullScript(setup, path, { inner: true })}\n\nAnswer with this object:
{"tension": 0-10,
 "room": {${names}},
 "circling": true or false,
 "cards": {},
 "cut": true or false,
 "last": ${n},
 "why": ""}

- room: where each one is now and what is in their hands, only what can be seen. Place and hands, under ten words.
- circling: true when the last turns repeat the same fight and nothing changes.
- cards: one per character at most, only if the scene needs it to breathe or move. Keys: ${cards}. Empty if it is going well.
- cut: true as soon as somebody has got or lost what they wanted, or done something that cannot be undone, and before anybody comments on it. Not before turn ${earliest}.
- last: if you cut, the last turn that stays. It must leave something open. If a turn explains, says goodbye or sums up, cut before it.
- why: why there, twelve words at most.` },
  ];
}

/** The scene from end to end before a reader who wants to close the book: what only shows with everything in sight. */
export function reviewMessages(setup: Setup, path: readonly Beat[]): Message[] {
  const es = setup.lang === 'es', voices = setup.roles.map(({ name, speech }) => `- ${name}. ${dot(speech.description)}`).join('\n');
  if (es) return [
    { role: 'system', content: 'Lees para una editorial y casi nada te convence. No reescribes ni halagas: señalas. Contestas solo con un objeto JSON.' },
    { role: 'user', content: `CÓMO HABLA CADA UNO\n${voices}\n\nLA ESCENA\n${fullScript(setup, path)}\n\n¿En qué turnos se nota que esto lo ha escrito alguien? Como mucho cuatro, los peores; ninguno si no los hay:
{"flojos": [{"turno": 0, "porque": ""}]}

Mira, por este orden:
- una frase que no diría nadie, o que cierra demasiado bien;
- alguien que habla como otro;
- una cosa que cambia de sitio sola, o que alguien hace dos veces;
- dos turnos hechos con el mismo molde;
- una respuesta que solo está para que la siguiente luzca.
- porque: hasta diez palabras, sobre ese turno y no en general.` },
  ];
  return [
    { role: 'system', content: 'You read for a publisher and hardly anything convinces you. You do not rewrite or flatter: you point. You answer only with a JSON object.' },
    { role: 'user', content: `HOW EACH ONE TALKS\n${voices}\n\nTHE SCENE\n${fullScript(setup, path)}\n\nIn which turns does it show that somebody wrote this? Four at most, the worst; none if there are none:
{"weak": [{"turn": 0, "why": ""}]}

Look, in this order, for:
- a line nobody would say, or that closes too neatly;
- somebody who talks like somebody else;
- a thing that changes place by itself, or that somebody does twice;
- two turns made in the same mould;
- an answer that is only there for the next one to shine.
- why: ten words at most, about that turn and not in general.` },
  ];
}

export interface Draftee { name: string; self: string; wants?: string; hides?: string }

/** From the author's opening, what each one has taken in, and what is in the room. */
/** Whose “I” the opening is in. */
const whoseI = (self: string | undefined, lang: Lang): string => self ? lang === 'es' ? `\n(Lo cuenta ${self}: quien dice «yo» es ${self}.)` : `\n(${self} tells it: “I” is ${self}.)` : '';

export function openingMessages(opening: string, cast: readonly Draftee[], lang: Lang, self?: string): Message[] {
  const names = cast.map(({ name }) => name).join(', ');
  if (lang === 'es') return [
    { role: 'system', content: 'Preparas una escena para que unos actores la improvisen. Lees el arranque que ha escrito el autor y dices, para cada personaje, solo lo que ese personaje ha visto, oído o hecho. Contestas solo con un objeto JSON.' },
    { role: 'user', content: `ARRANQUE\n${opening.trim()}${whoseI(self, lang)}\n\nPERSONAJES: ${names}\n\nContesta con este objeto:
{"lugar": "dónde y cuándo, una frase",
 "cosas": ["entre ocho y catorce cosas que hay en ese sitio y se pueden coger, abrir, romper o señalar"],
 "personajes": {${cast.map(({ name }) => `"${name}": {"esta": true, "donde": "dónde está y qué tiene en las manos", "visto": ""}`).join(',\n  ')}}}

- cosas: las que salen en el arranque y otras corrientes que seguro que hay ahí. Concretas y cotidianas.
- esta: falso si todavía no ha llegado.
- visto: de dos a cinco frases en segunda persona y en presente, solo con lo que ese personaje ha podido ver, oír o hacer. Si el narrador cuenta lo que piensa, siente, sabe o esconde otro, no lo pongas. Si cuenta lo que piensa él, sí. Lo que el narrador le dice solo al lector no se lo digas a nadie.` },
  ];
  return [
    { role: 'system', content: 'You prepare a scene for actors to improvise. You read the opening the author wrote and say, for each character, only what that character has seen, heard or done. You answer only with a JSON object.' },
    { role: 'user', content: `OPENING\n${opening.trim()}${whoseI(self, lang)}\n\nCHARACTERS: ${names}\n\nAnswer with this object:
{"place": "where and when, one sentence",
 "things": ["eight to fourteen things in that place that can be picked up, opened, broken or pointed at"],
 "characters": {${cast.map(({ name }) => `"${name}": {"here": true, "where": "where they are and what is in their hands", "saw": ""}`).join(',\n  ')}}}

- things: the ones in the opening and other ordinary ones that are surely there. Concrete, everyday.
- here: false if they have not arrived yet.
- saw: two to five sentences in the second person, present tense, only what that character could see, hear or do. If the narrator tells what somebody else thinks, feels, knows or hides, leave it out. If it tells what they think themselves, put it in. What the narrator tells only the reader, tell nobody.` },
  ];
}

/** Wants that cannot all be had, and something each one has a reason to keep quiet. */
export function wantsMessages(opening: string, place: string, cast: readonly Draftee[], lang: Lang, self?: string): Message[] {
  // What the author has settled for some of them is where the rest start from.
  const set = cast.some(({ wants }) => wants?.trim()), settled = ({ wants, hides }: Draftee) => !wants?.trim() ? '' : lang === 'es' ? `\n(Ya decidido. Quiere: ${dot(wants)}${hides?.trim() ? ` Calla: ${dot(hides)}` : ''})` : `\n(Settled. Wants: ${dot(wants)}${hides?.trim() ? ` Hides: ${dot(hides)}` : ''})`;
  const files = cast.map((one) => `${one.name}: ${one.self.replace(/\s+/g, ' ').slice(0, 900)}${settled(one)}`).join('\n\n');
  if (lang === 'es') return [
    { role: 'system', content: 'Ayudas a un novelista a preparar una escena. Propones lo que quiere cada personaje y lo que se calla. Contestas solo con un objeto JSON.' },
    { role: 'user', content: `ARRANQUE\n${opening.trim()}${whoseI(self, lang)}\n\nLugar: ${place}\n\nPERSONAJES\n${files}\n\nPara cada uno, tres parejas distintas de querer y callar:
{${cast.map(({ name }) => `"${name}": [{"quiere": "", "calla": ""}, {"quiere": "", "calla": ""}, {"quiere": "", "calla": ""}]`).join(',\n ')}}

- quiere: algo que se puede conseguir o perder en esta conversación y que depende del otro: que haga, dé, enseñe, deje o admita una cosa con nombre. Que salga de este arranque y de estas personas, no de cualquier pelea. Nunca un sentimiento ni «que le entienda».
- calla: un hecho concreto que lo cambiaría todo si se supiera, o que le da vergüenza.
- La primera pareja de cada uno choca con la primera de los demás; la segunda con la segunda; la tercera con la tercera. La tercera, la menos esperada.${set ? '\n- Lo ya decidido se repite tal cual en las tres, y lo de los demás choca con ello.' : ''}
- Frases de menos de quince palabras, en infinitivo o con «que».` },
  ];
  return [
    { role: 'system', content: 'You help a novelist set up a scene. You propose what each character wants and what they keep quiet. You answer only with a JSON object.' },
    { role: 'user', content: `OPENING\n${opening.trim()}${whoseI(self, lang)}\n\nPlace: ${place}\n\nCHARACTERS\n${files}\n\nFor each one, three different pairs of want and hide:
{${cast.map(({ name }) => `"${name}": [{"wants": "", "hides": ""}, {"wants": "", "hides": ""}, {"wants": "", "hides": ""}]`).join(',\n ')}}

- wants: something that can be won or lost in this conversation and that depends on the other one: that they do, give, show, leave or admit a thing with a name. It should come from this opening and these people, not from any quarrel. Never a feeling or “to be understood”.
- hides: a concrete fact that would change everything if it came out, or that shames them.
- Each one's first pair clashes with the others' first pair; the second with the second; the third with the third. The third is the least expected.${set ? '\n- What is settled is repeated as it is in all three, and the rest clash with it.' : ''}
- Under fifteen words each.` },
  ];
}

/** Ways of talking to choose from, for somebody who has not spoken in the book yet. */
export function voiceMessages(person: Draftee, others: readonly { name: string; samples: readonly string[] }[], lang: Lang): Message[] {
  const rest = others.filter(({ samples }) => samples.length).map(({ name, samples }) => `${name}:\n${samples.slice(0, 4).map((s) => `— ${s}`).join('\n')}`).join('\n\n');
  if (lang === 'es') return [
    { role: 'system', content: 'Buscas la voz de un personaje de novela. Propones maneras de hablar y las enseñas con frases suyas. Contestas solo con un objeto JSON.' },
    { role: 'user', content: `${person.name}: ${person.self}\n${rest ? `\nAsí hablan los demás; que no se confunda con ninguno:\n${rest}\n` : ''}\nTres voces muy distintas entre sí para ${person.name}:
{"voces": [{"nombre": "dos o tres palabras", "como": "una frase: largo de las frases, qué evita, qué manía tiene al hablar", "frases": ["seis frases suyas de un día cualquiera"]}]}

- Las frases hablan de cosas menudas (la compra, una avería, el autobús), nunca de su vida ni de lo que siente.
- Que se le reconozca por la forma: cómo pregunta, qué se come, por dónde empieza, qué palabra gasta.
- Castellano hablado, sin muletillas de tebeo.` },
  ];
  return [
    { role: 'system', content: 'You look for the voice of a character in a novel. You propose ways of speaking and show them with lines of theirs. You answer only with a JSON object.' },
    { role: 'user', content: `${person.name}: ${person.self}\n${rest ? `\nThis is how the others speak; none should be mistaken for this one:\n${rest}\n` : ''}\nThree very different voices for ${person.name}:
{"voices": [{"name": "two or three words", "how": "one sentence: length of sentences, what they avoid, what habit they have", "lines": ["six lines of theirs from any day"]}]}

- The lines are about small things (shopping, a breakdown, the bus), never their life or feelings.
- They should be recognisable by form: how they ask, what they leave out, where they start, what word they overuse.` },
  ];
}

export interface Telling {
  /** Pages of the author, as they are. */
  pages: readonly string[];
  /** Figures of their narration, in words. */
  figures: string;
  before: string;
  after: string;
  manner: Manner;
}
const MANNER: Record<Manner, { es: string; en: string }> = {
  spoken: { es: 'Casi todo diálogo, con muy pocas acotaciones: solo las que hagan falta para saber quién habla o qué hace.', en: 'Almost all dialogue, with very few tags: only what is needed to know who speaks or what they do.' },
  told: { es: 'Más narración que diálogo: deja en estilo directo solo las réplicas que merecen oírse, y cuenta el resto de pasada.', en: 'More narration than dialogue: keep in direct speech only the lines worth hearing and tell the rest in passing.' },
  close: { es: 'Pegado a quien lo cuenta: lo que tiene delante, lo que toca, en qué se fija mientras los demás hablan.', en: 'Close to whoever tells it: what is in front of them, what they touch, what they look at while the others talk.' },
};

/** From a take to prose in the author's own narration. */
export function narratorMessages(setup: Setup, kept: readonly Beat[], telling: Telling): Message[] {
  const es = setup.lang === 'es', { teller } = setup, name = setup.roles.find(({ id }) => id === teller.roleId)?.name;
  const script = fullScript(setup, kept, { tellerId: teller.roleId });
  const pages = telling.pages.map((page) => page.trim()).join('\n\n* * *\n\n');
  if (es) return [
    { role: 'system', content: join('Eres quien narra esta novela. Escribes como en estas páginas, que son del autor, y no mejor ni más bonito:', pages, telling.figures && `Cómo narra: ${telling.figures}`) },
    { role: 'user', content: `${telling.before.trim() ? `LO ANTERIOR (ya está escrito, no lo repitas)\n${telling.before.trim()}\n\n` : ''}LO QUE PASA\n${script}\n${telling.after.trim() ? `\nLO QUE VIENE DESPUÉS (ya está escrito)\n${telling.after.trim()}\n` : ''}
Cuéntalo. ${teller.person === 'first' ? `En primera persona, con la voz de ${name ?? 'quien narra'}` : 'En tercera persona'}, en ${teller.tense === 'past' ? 'pasado' : 'presente'}${name && teller.person === 'third' ? `, desde donde está ${name}` : ''}.
${MANNER[telling.manner].es}

- Esto no es un guion: elige. Sáltate turnos, junta gestos, cambia el orden de un detalle. No hace falta contarlo todo.
- Las réplicas que pongas, tal cual o más cortas. Ninguna nueva.
- ${name ? `Solo lo que ${name} ve, oye o piensa. De los demás, lo que se ve.` : 'Lo que se ve y se oye. Nada de lo que piensan.'}
- No expliques qué significa un gesto ni por qué alguien dice lo que dice.
- Sin «como si», sin silencios que pesan, sin miradas ni suspiros, sin adjetivos por parejas.
- Acaba en un hecho o en una réplica, nunca en una frase redonda.

Párrafos separados por una línea en blanco; el diálogo, con raya. Al final de cada párrafo, entre corchetes, los números de los turnos que cuenta: [3, 4]. Nada más.` },
  ];
  return [
    { role: 'system', content: join('You narrate this novel. You write as in these pages, which are the author\'s, no better and no prettier:', pages, telling.figures && `How they narrate: ${telling.figures}`) },
    { role: 'user', content: `${telling.before.trim() ? `WHAT COMES BEFORE (already written, do not repeat it)\n${telling.before.trim()}\n\n` : ''}WHAT HAPPENS\n${script}\n${telling.after.trim() ? `\nWHAT COMES AFTER (already written)\n${telling.after.trim()}\n` : ''}
Tell it. ${teller.person === 'first' ? `In the first person, in ${name ?? 'the narrator'}'s voice` : 'In the third person'}, ${teller.tense} tense${name && teller.person === 'third' ? `, from where ${name} stands` : ''}.
${MANNER[telling.manner].en}

- This is not a script: choose. Skip turns, merge gestures, move a detail. Not everything has to be told.
- The lines you use, as they are or shorter. No new ones.
- ${name ? `Only what ${name} sees, hears or thinks. Of the rest, what can be seen.` : 'What can be seen and heard. Nothing they think.'}
- Do not explain what a gesture means or why somebody says what they say.
- No “as if”, no heavy silences, no looks or sighs, no adjectives in pairs.
- End on a fact or a line, never on a neat sentence.

Paragraphs separated by a blank line. At the end of each paragraph, in square brackets, the numbers of the turns it tells: [3, 4]. Nothing else.` },
  ];
}

export function mendMessages(messages: readonly Message[], paragraph: string, around: { before: string; after: string }, why: string, lang: Lang): Message[] {
  return [...messages, { role: 'user', content: lang === 'es'
    ? `[Rehaz solo este párrafo; lo demás está bien.\n${around.before ? `Antes: ${around.before}\n` : ''}Párrafo: ${paragraph}\n${around.after ? `Después: ${around.after}\n` : ''}No vale:\n${why}\nEscribe solo el párrafo nuevo, sin corchetes.]`
    : `[Redo only this paragraph; the rest is fine.\n${around.before ? `Before: ${around.before}\n` : ''}Paragraph: ${paragraph}\n${around.after ? `After: ${around.after}\n` : ''}This will not do:\n${why}\nWrite only the new paragraph, no brackets.]` }];
}
