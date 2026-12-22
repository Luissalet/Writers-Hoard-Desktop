// Small text tools the rehearsal shares: words that carry meaning, sentences,
// how much two lines have in common, and a generator that can be replayed.
import { stemWord } from '../continuity/knowledge';
import { foldText } from '../voice/dialogue';

const EMPTY = new Set((
  'a al algo alguien algun alguna algunos algunas alla alli ante antes aqui ahi asi aun aunque bajo bien cada casi como con contra cosa cosas cual cuando cuanto de del demas desde despues donde dos durante e el ella ellas ellos en entonces entre era eran eres es esa esas ese eso esos esta estaba estaban estan estar estas este esto estos estoy fue fueron ha habia habian habra hace hacia haces han has hasta hay haya he hemos hoy iba ir la las le les lo los luego mas me menos mi mia mio mis mismo misma mucha mucho muchos muy nada nadie ni ningun ninguna no nos nosotros nuestra nuestro nunca o os otra otras otro otros para pero poca poco por porque pues que quien quienes se sea ser si sido siempre sin sino sobre solo son soy su sus suya suyo tal tambien tampoco tan tanto te ti tiene tienes tengo toda todas todavia todo todos tras tu tus tuya tuyo un una unas uno unos usted ustedes va van vas voy vamos vez veces vosotros vuestro vuestra y ya yo ' +
  'dice decir digo dices dijo dijiste hacer hago hizo ver veo ves mira mirar sabes saber sabe quiero quieres quiere puedo puedes puede poner pone pon deja dejar dejo venir vienes viene ido creo crees claro vale bueno buena mal mejor peor verdad favor gracias ahora manana ayer dia noche rato momento ' +
  'about after again all also am an and any are as at away back be because been before being but by can come could did do does down each even ever for from get go going got had has have he her here him his how i if in into is it its just know like made make me more most much must my never no not nothing now of off on once one only or other our out over own really said same say see she should so some something still such take tell than that the their them then there these they thing think this those though time to too two under until up us very want was way we well went were what when where which while who why will with would yes yet you your okay sure right look'
).split(' '));

export const fold = foldText;
const TITLES = new Set('don dona d dna sr sra srta senor senora senorita padre madre fray sor tio tia abuelo abuela doctor doctora dr dra capitan capitana sargento inspector inspectora comisario el la los las lo un una de del mr mrs ms miss sir lady lord uncle aunt father mother captain sergeant doctor the a an of'.split(' '));
/** What somebody is called for short: «Carmen» of «Doña Carmen Ríos». */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.find((part) => !TITLES.has(fold(part).replace(/\./g, ''))) ?? parts[0] ?? '';
}
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Where somebody is named in a text already folded, in order. */
export function namedAt(folded: string, name: string): number[] {
  const short = fold(shortName(name));
  return short ? [...folded.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(short)}(?![\\p{L}\\p{N}])`, 'gu'))].map(({ index }) => index) : [];
}
export const isNamed = (text: string, name: string): boolean => namedAt(fold(text), name).length > 0;
export const wordsIn = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** Stems of the words that carry meaning, in order. */
export function meaning(text: string): string[] {
  return wordsIn(text).filter((word) => word.length > 2 && !EMPTY.has(word)).map(stemWord);
}

/** Sentences as written, with their closing mark. */
export function sentences(text: string): string[] {
  return (text.match(/[^.!?…]+(?:[.!?…]+["»”)]*|$)/gu) ?? []).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
}

/** Share of the smaller list that the other one also has, 0 to 1. */
export function overlap(a: readonly string[], b: readonly string[]): number {
  const x = new Set(a), y = new Set(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const word of x) if (y.has(word)) both++;
  return both / Math.min(x.size, y.size);
}

/** Words in common over words in total, 0 to 1. */
export function jaccard(a: Iterable<string>, b: Iterable<string>): number {
  const x = new Set(a), y = new Set(b);
  if (!x.size && !y.size) return 1;
  let both = 0;
  for (const word of x) if (y.has(word)) both++;
  return both / (x.size + y.size - both);
}

export function grams(words: readonly string[], n: number): string[] {
  const out: string[] = [];
  for (let k = 0; k + n <= words.length; k++) out.push(words.slice(k, k + n).join(' '));
  return out;
}

export type Random = () => number;
/** A generator that gives the same numbers for the same seed. */
export function randomFrom(seed: number): Random {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h >>> 0;
}
export const pickOne = <T>(list: readonly T[], random: Random): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
/** A draw around `mean` with that spread, never negative. */
export function around(mean: number, spread: number, random: Random): number {
  const z = Math.sqrt(-2 * Math.log(1 - random() * 0.999999)) * Math.cos(2 * Math.PI * random());
  return Math.max(0, mean + z * spread);
}
