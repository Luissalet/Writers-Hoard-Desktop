// What gives away a machine writing dialogue. The list itself is the family's,
// shared with every app that has something written: a line and a gesture are two
// of the kinds of text it knows. Here it takes the shape the rehearsal needs, with
// what only makes sense while a scene is being played.
import type { Lang } from './types';
import { fold } from './text';
// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import { check } from '../../../../electron/vendor/hoard-commons/prose.js';
// @ts-expect-error The same.
import data from '../../../../electron/vendor/hoard-commons/prose-data.js';

export type Part = 'says' | 'does';
export interface ViceGroup {
  id: string;
  part: Part;
  name: { es: string; en: string };
  /** What the actor is told when it comes back. */
  ask: { es: string; en: string };
}
export interface Fault {
  id: string;
  part: Part;
  /** The words as written. */
  quote: string;
  start: number;
  end: number;
  /** 1 a doubt, 2 a fault, 3 enough on its own. */
  weight: 1 | 2 | 3;
  /** What it is and what to do instead, when it is not one of the groups. */
  name?: string;
  ask?: string;
}

export const GROUPS: readonly ViceGroup[] = Object.entries((data as { lines: { groups: Record<string, Omit<ViceGroup, 'id'>> } }).lines.groups).map(([id, group]) => ({ id, ...group }));
const whole = (source: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, 'gu');
/** What the family's list does not have yet: lines from a trailer, which nobody says in a kitchen. Found by holding the dialogue machines write against the dialogue of novels. */
const MORE: ReadonlyArray<readonly [group: string, weight: 1 | 2 | 3, es: string, en: string]> = [
  ['dubbing', 2, '(?:necesito|necesitamos|necesitare) (?:tu|su|vuestra) ayuda|que (?:te|le|os) trae (?:por |a |hasta )?(?:aqui|estas|mi|este|esta)|(?:te|le|os) (?:he estado|he|estaba|estabamos) esperando', 'i need your help|what brings you|i\'?(?:ve| have) been (?:expecting|waiting for|looking for) you'],
  ['dubbing', 2, '(?:es|ya es|ha llegado|llego) (?:la hora|hora|el momento) de|(?:antes de que )?sea demasiado tarde|es solo el (?:comienzo|principio)|esto (?:no )?(?:acaba|termina|solo acaba) (?:aqui|de empezar)', '(?:it\'?s|it is) time (?:to|for|we)|the time has come|before it\'?s too late|(?:only|just) the beginning|this ends (?:here|now)'],
  ['dubbing', 2, 'no podemos (?:permitir|dejar) que|(?:tiene que|debe) (?:de )?haber (?:otra|una|alguna) (?:forma|manera|salida)|encontrar(?:emos|e)? (?:una|la) (?:forma|manera) de|lo (?:hemos logrado|logramos|has logrado)', 'we can\'?(?:t|not) (?:let|allow|afford)|there (?:has to|must) be (?:another|a|some) way|find a way to|we (?:did|made) it'],
  ['dubbing', 2, 'me temo que|dejame (?:adivinar|explicarte|ver si lo entiendo|ayudarte)|permiteme|si me permites|que te hace pensar', 'let me (?:guess|explain|get this straight|help you)|what makes you think|(?:you think|do you think) you can(?: just)?|allow me'],
  ['poster', 2, 'mas alla de(?:l)? (?:lo que|la|los|las|todo|mi|tu|nuestr\\p{L}+)|(?:no es|no era|no se trata de|no fue) (?:solo|solamente|simplemente|un simple|una simple)|(?:algo |mucho )?mas que (?:un|una) simple', '(?:it\'?s|is|was|that\'?s) (?:not|n\'t) just|isn\'?t just|more than just|beyond (?:the|what|all|my|your|our)'],
  ['poster', 2, 'juntos (?:podemos|podremos|podriamos|somos|lo (?:haremos|lograremos|conseguiremos)|encontraremos)|(?:un|el) (?:futuro|mundo) (?:mejor|donde|en el que)|(?:cambiar(?:lo|ia|a)?|cambio) (?:todo|el (?:mundo|destino|curso|rumbo|futuro)|(?:la|nuestra|tu|mi) (?:historia|vida))|nada (?:volvera a|va a) ser (?:igual|lo mismo)', 'together,? we (?:can|will|could|\'ll)|a (?:future|world|place) where|chang\\p{L}* (?:everything|the (?:world|course|future)|(?:our|your|my) (?:life|lives))|nothing will ever be the same'],
  // The kitchen table of a television drama: right in shape, and nobody's.
  ['dubbing', 2, 'eso no es una respuesta|que conveniente|buen intento|no me mires asi|relajate|respira(?=[.!]|$)|no (?:he venido|vengo) a (?:discutir|pelear(?:me)?|pedirte nada)|esto no (?:va a acabar|acabara|puede acabar) bien|(?:o )?tengo que adivinarlo|no juegues conmigo|ahorratelo|por que ahora(?=\\?|$)', 'that\'?s not an answer|how convenient|nice try|don\'?t look at me like that|just breathe|i didn\'?t come here to (?:fight|argue)|this (?:won\'?t|isn\'?t going to) end well|or do i have to guess|don\'?t play games|spare me|why now(?=\\?|$)'],
  ['minutes', 2, 'ya no (?:se quien eres|te (?:conozco|reconozco))|eres (?:igual|identic[oa]|clavad[oa]) (?:que|a) (?:el|ella|tu|mama|papa|mi)|te pareces (?:mas )?(?:a|al) (?:el|ella|tu|mama|papa|abuel[oa])|eso (?:dijiste|decias) (?:la ultima vez|la otra vez|siempre)|lo que pasa es que (?:no|tu)|nunca (?:preguntas|escuchas|me (?:preguntas|escuchas|has (?:preguntado|escuchado|entendido)))', 'i don\'?t (?:even )?know who you are(?: anymore)?|you\'?re (?:just |exactly )?like (?:him|her|your (?:mother|father)|mum|mom|dad)|that\'?s what you said last time|you never (?:ask|asked|listen|listened)'],
  ['minutes', 1, 'siempre (?:haces|dices|has hecho|estas) (?:lo mismo|igual|eso|asi)|nunca (?:estas|has estado|estuviste)', 'you always (?:do|say) (?:this|that)|you were never (?:there|here)'],
  ['telling', 2, 'cuando (?:papa|mama|(?:mi|tu|nuestro|nuestra) (?:padre|madre)|(?:el|la) abuel[oa]) (?:murio|se (?:murio|fue)|falto|enfermo)|(?:papa|mama) (?:habria|hubiera|siempre decia|nunca habria|estaria)', '(?:when|after|since) (?:dad|mum|mom|(?:my|your|our) (?:father|mother)|grand\\p{L}+) (?:died|left|passed)|(?:dad|mum|mom) (?:would have|always said|would be)'],
  ['clinic', 2, 'lo (?:hago|hice|he hecho|hacia) por (?:ti|nosotr[oa]s|vosotr[oa]s|tu bien|la familia)|dejame (?:ayudarte|entrar)|no tienes que (?:pasar|hacerlo) (?:por esto )?sol[oa]', 'i (?:did|do|\'?m doing) (?:it|this) for (?:you|us)|let me (?:help|in)(?=[.,!]|$)'],
  ['poster', 2, '(?:las|los) \\p{L}+ no (?:se )?(?:mienten|firman|perdonan|olvidan|preguntan|hablan|contestan|pagan|avisan|lloran|entienden|recuerdan|esperan|duermen|escuchan|curan|sangran|vuelven|devuelven|cambian)(?: (?:sol[oa]s|a nadie|por nadie|recibos|facturas|deudas))?(?=[.,;]|$)|(?:las|los|el|la) (?:casas?|paredes|muertos|cosas|recuerdos|heridas|secretos|mentiras|papeles|numeros|rio|mar|tiempo|dinero|miedo|silencio) (?:siempre |tambien |nunca |no )?(?:tienen? memoria|guardan? (?:todo|secretos|silencio)|ganan?|habla[n]?|miente[n]?|pesan?|esperan?|perdonan?|olvidan?|curan?)|uno (?:se (?:acostumbra|cansa|olvida)|aprende)(?= a|[.,;]|$)|no todo se (?:arregla|compra|cura|soluciona|puede arreglar)', '(?:the )?(?:houses?|walls|dead|things|memories|wounds|secrets|papers|numbers|river|sea|money|silence) (?:always |never |don\'?t |doesn\'?t )(?:lies?|wins?|forgets?|forgives?|remembers?|waits?|heals?|speaks?|talks?|pays?|signs?)|you get used to (?:it|anything)|not everything can be (?:fixed|bought)|money (?:can\'?t|doesn\'?t) (?:fix|buy)'],
  ['lofty', 2, '(?:el|mi|tu|su|nuestro) destino|la oscuridad|la esencia|sabiduria|(?:los|sus|tus|mis) secretos|(?:el|un) legado|la esperanza', '(?:my|your|our|his|her) destiny|the darkness|the shadows|wisdom|legacy|the unknown|secrets of'],
];
const EXTRA = { es: MORE.map(([id, weight, es]) => ({ id, weight, at: whole(es) })), en: MORE.map(([id, weight, , en]) => ({ id, weight, at: whole(en) })) };
const KIND = { says: 'line', does: 'gesture' } as const;
const found = (text: string, part: Part, lang: Lang) => (check(text, { genre: KIND[part], lang }) as { findings: Array<Pick<Fault, 'id' | 'start' | 'end' | 'weight'>> }).findings;

/** What a page of narration has in common with a machine's: the family's list for novels. A note there is not worth a word here. */
export function proseIn(text: string, lang: Lang): Fault[] {
  const seen = check(text, { genre: 'novel', lang }) as { findings: Array<{ id: string; grade: 'note' | 'check' | 'fault'; weight: number; start: number; end: number; quote: string; why: string; hint: string }> };
  return seen.findings.filter(({ grade }) => grade !== 'note').map(({ id, grade, weight, start, end, quote, why, hint }) => ({ id: `prose:${id}`, part: 'does', quote, start, end, weight: grade === 'fault' ? weight >= 3 ? 3 : 2 : weight >= 1.8 ? 2 : 1, name: why.replace(/\.$/, ''), ask: hint || why }));
}

/** Every stock phrase in a line or a gesture, with its place. `own` are words the author does not want either. */
export function vicesIn(text: string, part: Part, lang: Lang, own: readonly string[] = []): Fault[] {
  const written = text.normalize('NFC'), folded = fold(written);
  if (!folded.trim()) return [];
  const out: Fault[] = [];
  const add = (id: string, weight: 1 | 2 | 3, start: number, end: number) => {
    // One hit per stretch: the heaviest reason stays.
    const over = out.findIndex((fault) => start < fault.end && fault.start < end);
    const fault: Fault = { id, part, quote: written.slice(start, end), start, end, weight };
    if (over < 0) out.push(fault);
    else if (out[over].weight < weight) out[over] = fault;
  };
  for (const { id, weight, start, end } of found(written, part, lang)) add(id, weight, start, end);
  if (part === 'says') for (const { id, weight, at } of EXTRA[lang]) for (const match of folded.matchAll(at)) add(id, weight, match.index, match.index + match[0].length);
  for (const phrase of own) {
    const wanted = fold(phrase.trim());
    if (wanted.length < 2) continue;
    for (let at = folded.indexOf(wanted); at >= 0; at = folded.indexOf(wanted, at + wanted.length)) add('mine', 3, at, at + wanted.length);
  }
  return out.sort((a, b) => a.start - b.start);
}
