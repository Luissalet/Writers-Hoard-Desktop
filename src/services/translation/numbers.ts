// The numbers a sentence states, in figures or in words, so a year or a sum
// that changed on the way is seen. Words are read in Spanish and English; in
// any other language only the figures are.
import { baseOf, profileOf } from './languages';

export interface NumberFound { value: number; /** Written with figures. */ figures: boolean; text: string }

const table = (list: string): Record<string, number> => Object.fromEntries(list.split(' ').map((pair) => { const [word, value] = pair.split(':'); return [word, Number(value)]; }));
const ES = table('cero:0 dos:2 tres:3 cuatro:4 cinco:5 seis:6 siete:7 ocho:8 nueve:9 diez:10 once:11 doce:12 trece:13 catorce:14 quince:15 dieciseis:16 diecisiete:17 dieciocho:18 diecinueve:19 veinte:20 veintiun:21 veintiuno:21 veintiuna:21 veintidos:22 veintitres:23 veinticuatro:24 veinticinco:25 veintiseis:26 veintisiete:27 veintiocho:28 veintinueve:29 treinta:30 cuarenta:40 cincuenta:50 sesenta:60 setenta:70 ochenta:80 noventa:90 cien:100 ciento:100 doscientos:200 doscientas:200 trescientos:300 trescientas:300 cuatrocientos:400 cuatrocientas:400 quinientos:500 quinientas:500 seiscientos:600 seiscientas:600 setecientos:700 setecientas:700 ochocientos:800 ochocientas:800 novecientos:900 novecientas:900 mil:1000 millon:1000000 millones:1000000 tercero:3 tercera:3 tercer:3 cuarto:4 cuarta:4 quinto:5 quinta:5 sexto:6 sexta:6 septimo:7 septima:7 octavo:8 octava:8 noveno:9 novena:9 decimo:10 decima:10 docena:12 quincena:15');
const EN = table('zero:0 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10 eleven:11 twelve:12 thirteen:13 fourteen:14 fifteen:15 sixteen:16 seventeen:17 eighteen:18 nineteen:19 twenty:20 thirty:30 forty:40 fifty:50 sixty:60 seventy:70 eighty:80 ninety:90 hundred:100 thousand:1000 million:1000000 millions:1000000 third:3 fourth:4 fifth:5 sixth:6 seventh:7 eighth:8 ninth:9 tenth:10 eleventh:11 twelfth:12 dozen:12 fortnight:15');
Object.assign(ES, table('undecimo:11 undecima:11 duodecimo:12 duodecima:12 vigesimo:20 vigesima:20 trigesimo:30 trigesima:30 centesimo:100 centesima:100 milesimo:1000 milesima:1000'));
Object.assign(EN, table('thirteenth:13 fourteenth:14 fifteenth:15 sixteenth:16 seventeenth:17 eighteenth:18 nineteenth:19 twentieth:20 thirtieth:30 fortieth:40 fiftieth:50 sixtieth:60 seventieth:70 eightieth:80 ninetieth:90 hundredth:100 thousandth:1000'));
const WORDS: Record<string, Record<string, number>> = { es: ES, en: EN };
/** Units, joined to a ten («cuarenta y uno», «forty-one»); alone they are an article or a pronoun. */
const ONE: Record<string, ReadonlySet<string>> = { es: new Set(['uno', 'una', 'un']), en: new Set(['one', 'first']) };
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function spelled(text: string, language: string): NumberFound[] {
  const words = WORDS[language];
  if (!words) return [];
  const out: NumberFound[] = [];
  let total = 0, current = 0, seen: string[] = [], last = 0, joiner = false;
  const flush = () => { if (seen.length) out.push({ value: total + current, figures: false, text: seen.join(' ') }); total = current = last = 0; seen = []; joiner = false; };
  for (const token of text.matchAll(/\p{L}+|[^\p{L}\s-]+/gu)) {
    const word = fold(token[0]), one = ONE[language].has(word);
    const value = Object.hasOwn(words, word) ? words[word] : one && seen.length && last >= 20 && last < 100 && last % 10 === 0 ? 1 : null;
    if (value === null) {
      if (seen.length && (word === 'y' || word === 'and') && !joiner) { joiner = true; continue; }
      flush();
      continue;
    }
    if (value === 1_000_000) { total = (total + (current || 1)) * value; current = 0; }
    else if (value === 1000) { total += (current || 1) * 1000; current = 0; }
    else if (value === 100 && language === 'en') current = (current || 1) * 100;
    else if (!seen.length) current = value;
    else if (last === 100 || last === 1000 || last === 1_000_000 || last % 100 === 0 && last && value < 100) current += value;
    else if (last >= 20 && last < 100 && last % 10 === 0 && value < 10) current += value;
    // «nineteen eighty-one»: a year in two halves.
    else if (language === 'en' && !joiner && current >= 10 && current < 100 && value >= 10 && value < 100) current = current * 100 + value;
    else { flush(); current = value; }
    seen.push(token[0]); last = value; joiner = false;
  }
  flush();
  return out;
}

export function numbersIn(text: string, tag: string): NumberFound[] {
  const { decimal } = profileOf(tag), group = decimal === ',' ? '.' : ',';
  const found: NumberFound[] = [];
  const rest = text.replace(/\d+(?:[.,\u00a0\u202f ]\d{3}(?!\d))*(?:[.,]\d+)?/g, (raw) => {
    const compact = raw.replace(/[\u00a0\u202f ]/g, '');
    // «3.000» is three thousand in both, whichever mark the other language groups with.
    const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(compact) ? compact.replace(/[.,]/g, '') : compact.replaceAll(group, '').replace(decimal, '.');
    found.push({ value: Number(grouped), figures: true, text: raw.trim() });
    return ' ¬ ';
  });
  return [...found, ...spelled(rest, baseOf(tag))].filter((n) => Number.isFinite(n.value));
}

/** A room, a quarter of an hour, a musical interval: words that are only sometimes a number. */
const ALSO = new Set(['cuarto', 'cuarta', 'quinta', 'sexto', 'octava', 'tercera', 'tercero', 'tercer', 'third', 'fourth']);
/** Numbers of one side the other does not state. Small words are left alone: «dos» is also «both» and «a couple». */
export function numbersThatDiffer(source: string, sourceTag: string, target: string, targetTag: string): { missing: NumberFound[]; added: NumberFound[] } {
  const a = numbersIn(source, sourceTag), b = numbersIn(target, targetTag);
  const words = Boolean(WORDS[baseOf(sourceTag)] && WORDS[baseOf(targetTag)]);
  const matters = (n: NumberFound) => n.figures || (words && n.value > 2 && !ALSO.has(fold(n.text)));
  const left = [...b], missing: NumberFound[] = [];
  for (const n of a) { const i = left.findIndex((m) => m.value === n.value); if (i >= 0) left.splice(i, 1); else if (matters(n)) missing.push(n); }
  // Figures the other language writes out in words it does not know how to read.
  if (!WORDS[baseOf(targetTag)]) return { missing: missing.filter((n) => n.figures && n.value > 20), added: [] };
  if (!WORDS[baseOf(sourceTag)]) return { missing, added: [] };
  return { missing, added: left.filter(matters) };
}
