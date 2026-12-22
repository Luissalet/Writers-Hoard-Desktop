// A stand-in for the language model: it answers each question of the game with
// plain rules over the text it is shown, never with anything from outside it.
// Enough to play whole games without a server, and to check what each voice
// was told. A few scripted pages (SCRIPT) read as a real one would.
import type { JsonCall, Llm, ProseCall } from '@/engines/play/core/types';
import { fold, overlap, words } from '@/engines/play/core/text';
import { CAST, PLACES, PLANS, PREMISES, WEB } from './valdehozAnswers';

type Row = Record<string, unknown>;
export interface Asked { name: string; system: string; user: string; answer: unknown }

const line = (user: string, start: string): string => user.split('\n').find((row) => row.startsWith(start))?.slice(start.length).replace(/^:\s*/, '') ?? '';
const refs = (text: string): Array<{ id: string; name: string }> => [...text.matchAll(/\[(\w+)\]\s*([^(·\n[]+)/g)].map((hit) => ({ id: hit[1], name: hit[2].trim() }));

interface Scripted { input: RegExp; read: Row; page: string; choices: string[]; minds?: Record<string, Row> }
export const OPENING = `Nieves apagó la estufa a las diez menos cuarto, y a las diez seguía allí, con la mano encima de la chapa. El inventario estaba cerrado. Once pupitres, una pizarra, un mapa que no había querido nadie. Fuera no quedaba más ruido que el del río.

El lazo azul estaba en el pupitre de la ventana. Tina lo perdía todos los días y todos los días alguien se lo traía, pero ya no quedaba quien se lo trajera. Nieves lo dobló en cuatro y se lo guardó en el bolsillo del abrigo.

El abuelo dormía en el camión desde las nueve. «Está con usted», había dicho sin abrir los ojos cuando fue a preguntarle.

Cogió el farol y lo agitó junto al oído. Agua para unas horas. A las cinco y media salía el camión, y en la lista que el cabo había clavado en la portezuela había doce nombres y once rayas.`;
export const SCRIPT: Scripted[] = [
  {
    input: /pupitre|ventana/i,
    read: { kind: 'search', aim: 'ver lo que Tina ve desde su sitio', seen: 'Nieves se sienta en el pupitre de Tina y mira por la ventana.', on: 'el pupitre de la ventana', hard: 1, trait: 'r1', minutes: 5, find: /pupitre de Tina/, win: { text: 'Desde ese sitio, y solo desde ese, la ventana da al codo del río.', then: [] }, price: { text: 'se le hace tarde mirando.', then: [] }, miss: { text: 'El cristal devuelve la luz del farol y no enseña nada; en la calle, el cabo ve la luz y viene.', then: ['move c3 p1'] } },
    page: `Se sentó donde se sentaba ella. Las rodillas le daban en la tapa y tuvo que ladearse para mirar como miraba la niña. La ventana no enseñaba la plaza, ni el camino, ni la iglesia. Enseñaba dos chopos y, entre los dos, un trozo de tejado.

Era el del molino. Se levantó y dejó de verse. Volvió a sentarse y allí estaba.

En la madera, debajo de la tinta vieja de otros, había rayas hechas con la uña. Siete. La última todavía tenía serrín.`,
    choices: ['Bajar a casa de Práxedes, que es la que vive más cerca del río', 'Despertar al abuelo y enseñarle el lazo', 'Seguir mirando el tejado hasta que pase algo'],
  },
  {
    input: /casa de pr[aá]xedes|pr[aá]xedes, que/i,
    read: { kind: 'go', aim: 'llegar a casa de Práxedes', seen: 'Nieves entra en la cocina de Práxedes.', to: 'p5', hard: 0, minutes: 8, win: { text: '', then: [] } },
    page: `Bajó por la calle con el farol tapado por el abrigo. En las fachadas, la raya de minio iba subiendo a medida que bajaba la cuesta: por las rodillas, por el pecho, por encima de su cabeza.

La única lumbre del pueblo estaba en aquella cocina. La puerta no tenía echada la tranca. Olía a sopa de ajo.

Práxedes no se levantó. Tenía las manos metidas en las mangas y unas botas de hombre, recién engrasadas, que le venían grandes.

—Maestra que viene de noche trae deberes —dijo.

En la mesa había un plato. Las dos sillas estaban separadas.`,
    choices: ['Preguntarle por Tina sin rodeos', 'Sentarse en la otra silla y esperar a que hable ella', 'Mirar la puerta de atrás con la excusa del frío'],
    minds: { Práxedes: { does: 'No se levanta; esconde las manos en las mangas.', says: 'Maestra que viene de noche trae deberes.', why: 'Quiere saber cuánto sabe antes de abrir la boca.', trust: 0 } },
  },
  {
    input: /d[oó]nde est[aá] tina|por tina/i,
    read: { kind: 'talk', aim: 'que Práxedes le diga dónde está Tina', seen: 'Nieves le pregunta a Práxedes dónde está Tina.', who: ['c1'], says: '¿Dónde está Tina, Práxedes?', hard: 3, trait: 'r2', minutes: 6, win: { text: 'Práxedes mira la puerta de atrás antes de contestar.', then: [] }, price: { text: 'a cambio quiere que Nieves no le diga nada al cabo.', then: ['trust c1 1'] }, miss: { text: 'Práxedes se levanta, pone la tranca y da la conversación por terminada.', then: ['trust c1 -1'] } },
    page: `—¿Dónde está Tina, Práxedes?

La vieja se levantó por primera vez. Fue hasta la puerta, encajó la tranca con el talón de la mano y volvió a sentarse, pero en la otra silla, la que estaba más cerca del fuego.

—A la que busca de noche se le pierde el día —dijo—. Las niñas vuelven solas. Los que no vuelven son los otros.

Nieves miró el barreño. Había dos platos dentro, y del agua aún salía vaho.`,
    choices: ['Señalar los dos platos y no decir nada', 'Prometerle que el cabo no sabrá nada por ella', 'Salir por la puerta de atrás antes de que la pare'],
    minds: { Práxedes: { does: 'Pone la tranca en la puerta y cambia de silla.', says: 'A la que busca de noche se le pierde el día. Las niñas vuelven solas.', why: 'Si nombra el molino, la maestra bajará y el cabo detrás.', claims: 'Práxedes dice que las niñas vuelven solas.', lies: true, trust: 0 } },
  },
];

const VOICES: Record<string, string[]> = {
  Práxedes: ['Quien pregunta con prisa se lleva media verdad.', 'Usted cuente pupitres, que se le da bien.', 'En esta casa no falta nadie, señora maestra.', ''],
  Anselmo: ['Bueno, verá, es que con la mudanza…', 'Bueno, yo, a esas horas, ya no…', 'Bueno. No son horas para la torre.'],
  Ruiz: ['¿Y usted qué hacía aquí, maestra?', 'Once rayas, señora. Once.', 'Siga. No tengo prisa.'],
  Eladio: ['Son treinta y cinco minutos de pista. Con luna, treinta.', 'Usted suba al primero.', ''],
  Damián: ['¿Puedo… puedo acercar la luz?', 'No le diga a mi madre que ha bajado.', 'Aquí no viene nadie.'],
  Tina: ['Eso no me lo han dicho.', 'Si se lo digo ya no es un secreto, es una noticia.', '¿Usted sabe afilar un lápiz con navaja?'],
};

function read(user: string): Row {
  const input = /«([^«»]*)»\s*$/.exec(user)?.[1] ?? '';
  const hidden = user.split('\n').filter((row) => /^\s+\[k\d+\]/.test(row)).map((row) => ({ id: /\[(k\d+)\]/.exec(row)![1], how: row.split(':').slice(1).join(':') }));
  const present = user.split('\n').filter((row) => /^\s+\[(?:c|x)\d+\]/.test(row)).flatMap((row) => refs(row).slice(0, 1)).map((person) => ({ ...person, name: person.name.split('.')[0] }));
  const base: Row = { kind: 'other', aim: input, seen: `Nieves hace esto: ${input}`, quiet: false, to: null, who: [], on: null, using: null, says: null, assumes: null, law: null, hard: 0, trait: null, against: null, minutes: 6, finds: [], win: { text: '', then: [] }, price: null, miss: null };
  const scripted = SCRIPT.find((row) => row.input.test(input));
  if (scripted && !('to' in scripted.read && line(user, 'AQUÍ').startsWith(`[${scripted.read.to}]`))) {
    const { find, ...rest } = scripted.read;
    return { ...base, ...rest, finds: find instanceof RegExp ? hidden.filter((clue) => (find as RegExp).test(clue.how)).map((clue) => clue.id) : [] };
  }
  if (/pistola|disparo/i.test(input)) return { ...base, assumes: 'que lleva una pistola' };
  const law = refs(user.split('LO QUE NO PUEDE PASAR EN ESTE MUNDO')[1]?.split('\nLO ÚLTIMO')[0] ?? '');
  if (/compuertas|llam(?:o|ar) por tel[eé]fono/i.test(input)) return { ...base, law: law.find((row) => overlap(row.name, input) > 0.1 || /tel[eé]fono/i.test(row.name) === /tel[eé]fono/i.test(input))?.id ?? null };
  const ways = [...refs(line(user, 'Salidas')), ...refs(line(user, 'Más lejos, ya conocidos'))];
  const names: Record<string, RegExp> = { p1: /escuela/i, p2: /plaza|cami[oó]n/i, p3: /iglesia/i, p4: /campanario|torre/i, p5: /pr[aá]xedes/i, p6: /cementerio|tumba|sepultura/i, p7: /molino/i, p8: /presa/i };
  const target = /^(?:voy|ir|bajo|bajar|subo|subir|vuelvo|volver|salgo|entro)\b/i.test(input) ? Object.entries(names).find(([id, test]) => test.test(input) && ways.some((way) => way.id === id))?.[0] ?? Object.entries(names).find(([, test]) => test.test(input))?.[0] : undefined;
  if (target) return { ...base, kind: 'go', to: target, minutes: 5 };
  if (/^(?:espero|esperar)/i.test(input)) return { ...base, kind: 'wait', minutes: 60 };
  const clue = hidden.map((row) => ({ ...row, score: words(input).filter((word) => words(row.how).some((other) => other.slice(0, 5) === word.slice(0, 5))).length })).sort((x, y) => y.score - x.score)[0];
  const person = present.find((row) => words(row.name).some((word) => fold(input).includes(word))) ?? present[0];
  if (/pregunt|digo|hablo|cuento|prometo|—|\?/i.test(input) && person) {
    return { ...base, kind: 'talk', who: [person.id], seen: `Nieves habla con ${person.name}.`, says: /[¿?]/.test(input) ? input.replace(/^.*?([¿])/, '$1') : null, hard: 2, trait: 'r2', minutes: 6, finds: clue && clue.score >= 1 ? [clue.id] : [], win: { text: `${person.name} contesta a lo que le ha preguntado.`, then: [`trust ${person.id} 1`] }, price: { text: `${person.name} querrá algo a cambio.`, then: [`trust ${person.id} 1`, 'tick m2 1'] }, miss: { text: `${person.name} se cierra.`, then: [`trust ${person.id} -1`] } };
  }
  const thing = refs(`${line(user, 'COSAS AQUÍ')}`).find((row) => overlap(row.name, input) >= 0.5);
  if (/^(?:cojo|coger|me llevo)/i.test(input) && thing) return { ...base, kind: 'take', on: thing.id, minutes: 2, win: { text: `Se lleva ${thing.name}.`, then: [`give ${thing.id} hero`] } };
  if (clue && clue.score >= 1) return { ...base, kind: 'search', on: clue.how.trim().slice(0, 40), hard: 1, trait: 'r1', minutes: 10, finds: [clue.id], win: { text: 'Mira con cuidado.', then: [] }, price: { text: 'hace ruido y se oye fuera.', then: ['tick m2 1'] }, miss: { text: 'La luz del farol se ve desde la calle.', then: ['tick m2 1'] } };
  return { ...base, kind: 'look', minutes: 4, win: { text: 'No hay nada que no estuviera antes.', then: [] } };
}

/** Whether what happens is what a scripted attempt was about. */
const tells = (user: string, read: Row): boolean => user.includes(String(read.seen)) || (read.kind === 'go' && read.to === 'p5' && /va hasta la casa de Práxedes|: La casa de Práxedes,[\s\S]*\n- Llega Nieves/i.test(user));

function mind(system: string, user: string, count: number): Row {
  const name = /^(?:Eres|You are) ([^.\n]+)/.exec(system)?.[1] ?? '';
  for (const scripted of SCRIPT) for (const [who, row] of Object.entries(scripted.minds ?? {})) if (name.includes(who) && tells(user, scripted.read)) return { says: '', why: '', claims: null, tells: null, lies: false, trust: 0, goes: null, rethink: false, does: '', ...row };
  const key = Object.keys(VOICES).find((word) => name.includes(word)), lines = key ? VOICES[key] : ['No sé nada de eso.'];
  const given = /\[(f\d+)\]/.exec(user.split('Suéltalo')[1] ?? '')?.[1] ?? null;
  const yields = /lo consigue contigo/.test(user) && !/no lo consigue contigo/.test(user);
  const own = [...(system.split('Callas')[1] ?? '').matchAll(/\[(f\d+)\]/g)].map((hit) => hit[1]);
  return { does: `${name.split(' ')[0] === 'Don' ? name : name.split(' ')[0]} mira hacia la puerta.`, says: lines[count % lines.length], why: 'No se fía.', claims: null, tells: given ?? (yields ? own[0] ?? null : null), lies: false, trust: 0, goes: null, rethink: false };
}

function page(user: string): string {
  if (/PRIMERA PÁGINA|FIRST PAGE/.test(user)) return OPENING;
  const scripted = SCRIPT.find((row) => tells(user, row.read));
  if (scripted) return scripted.page;
  const events = user.split('\n').flatMap((row) => /^\d+\.\s+(.*)/.exec(row)?.[1] ?? []);
  return events.map((event) => {
    const said = /^([^:]+): (.*?)(?: Dice: «([^»]+)»| No dice nada\.)?$/.exec(event);
    if (said) return `${said[2]}${said[3] ? `\n\n—${said[3]}` : ''}`;
    return event.replace(/^Ve esto(?: en [^:]+)?, y nada más que esto: /, '').replace(/^Nieves hace esto: /, '').replace(/^Nieves Cobo dice: «(.+)»$/, '—$1');
  }).filter(Boolean).join('\n\n') || 'No pasó nada que pudiera contarse.';
}

function note(user: string): Row {
  const text = user.split('PÁGINA:\n')[1] ?? '';
  const scripted = SCRIPT.find((row) => text.trim().startsWith(row.page.slice(0, 40)));
  if (scripted) return { things: [], details: [], people: [], choices: scripted.choices };
  if (text.startsWith(OPENING.slice(0, 40))) return { things: [], details: [], people: [], choices: ['Sentarse en el pupitre de Tina y mirar por la ventana', 'Bajar a casa de Práxedes, que es la que vive más cerca del río', 'Cruzar la plaza y preguntarle al cabo'] };
  return { things: [], details: [], people: [], choices: ['Volver a la plaza', 'Preguntar por Tina', 'Esperar un rato sin hacer ruido'] };
}

export function answerTo(name: string, system: string, user: string, count: number): unknown {
  switch (name) {
    case 'play_premises': return PREMISES;
    case 'play_cast': return CAST;
    case 'play_places': return PLACES;
    case 'play_plans': return PLANS;
    case 'play_web': return WEB;
    case 'play_read': return read(user);
    case 'play_mind': return mind(system, user, count);
    case 'play_note': return note(user);
    case 'play_plan': return { steps: [{ at: '05:00', where: 'p2', does: 'Vuelve a la plaza y se sienta en el estribo del camión.', secret: false, sign: null, then: [] }] };
    case 'play_last': return { after: [{ who: 'Nieves Cobo', text: 'En la escuela nueva pidió doce pupitres y nadie le preguntó para quién era el último.' }, { who: 'Tina', text: 'Aprendió a nadar en el pantano, tres veranos después, justo encima de su casa.' }], apart: [{ novel: 'Tina se va con Nieves por la carretera nueva.', here: 'Tina se fue sola en el camión.' }] };
    case 'play_scene': return 'Nieves Cobo dobló el lazo azul en cuatro y se lo guardó.\n\nEn la madera del pupitre había siete rayas hechas con la uña. La última tenía serrín.\n\n—Maestra que viene de noche trae deberes —dijo Práxedes, sin levantarse.\n\nHabía un plato en la mesa y dos sillas separadas. Nieves se sentó en la que estaba caliente.';
    case 'play_take': return {
      title: 'La silla caliente',
      facts: [
        { kind: 'trait', about: 'Práxedes Olmo', other: null, name: null, type: null, text: 'Calza unas botas de hombre recién engrasadas que le vienen grandes.', why: 'página 3, se ven debajo de la mesa' },
        { kind: 'relation', about: 'Tina', other: 'Práxedes Olmo', name: null, type: null, text: 'Tina pasa por la cocina de Práxedes todas las noches.', why: 'página 3, la segunda silla' },
        { kind: 'card', about: null, other: null, name: 'El pupitre de la ventana', type: 'item', text: 'Tiene siete rayas hechas con la uña en la madera, una por cada noche que Tina ha visto luz en el molino.', why: 'página 2' },
        { kind: 'event', about: 'Eladio Rincón', other: null, name: null, type: null, text: 'Eladio llama a la presa la noche antes del cierre y cuelga sin decir la hora.', why: 'página 9' },
        { kind: 'trait', about: 'Práxedes Olmo', other: null, name: null, type: null, text: 'La partida la deja sentada en la cocina.', why: 'no vale: habla de la partida' },
      ],
      idea: { title: 'La lista que no cuadra', text: 'El cabo sabe desde el principio que falta una raya y no lo dice, porque la raya que falta es la de su hermano.' },
    };
    case 'play_page': return page(user);
    default: return {};
  }
}

/** The stand-in as the game sees it, with a record of everything it was asked. */
export function standIn(options: { change?: (name: string, answer: unknown, call: { system: string; user: string }) => unknown } = {}): Llm & { asked: Asked[] } {
  const asked: Asked[] = [];
  const reply = (call: JsonCall | ProseCall) => {
    const plain = answerTo(call.name, call.system, call.user, asked.length);
    const answer = options.change ? options.change(call.name, plain, call) : plain;
    asked.push({ name: call.name, system: call.system, user: call.user, answer });
    return answer;
  };
  return {
    asked,
    async json(call) { return structuredClone(reply(call)); },
    async prose(call, onText) { const text = String(reply(call)); for (let at = 0; at < text.length; at += 17) onText(text.slice(at, at + 17)); return text; },
  };
}
