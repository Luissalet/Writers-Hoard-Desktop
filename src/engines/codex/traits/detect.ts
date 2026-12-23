// What the manuscript says about a character that the card does not: a haircut, a
// lost finger, a birthday, a scar nobody wrote down. Pure and without a model:
// it reads the chapters as the dialogue reader leaves them (who speaks, what is
// narration) and looks for the ways Spanish and English say that somebody is no
// longer as they were. It prefers to miss one than to invent it: a sentence with
// no clear owner, denied, supposed or dreamt is left alone.
import { calledIn, foldText, nameIndex, type ReadParagraph, type VoiceCharacter, type VoiceGender } from '@/engines/writings/voice/dialogue';
import { sentencesOf } from '@/engines/writings/voice/script';
import { fold, TRAIT_WORDS, traitWordIn } from './lexicon';
import { ageText, readNumber, type TraitRow } from './model';
import type { StoryPoint, TraitPart } from './types';

export interface TraitFinding {
  id: string;
  /** The same without the character: what a card remembers when the author says no. */
  key: string;
  characterId: string;
  writingId: string;
  paragraph: number;
  column: number;
  /** The sentence that says it. */
  quote: string;
  /** `changed`: something happened to them; `missing`: the card says nothing of it; `differs`: the card says another thing. */
  kind: 'changed' | 'missing' | 'differs';
  part: TraitPart;
  trait: string;
  /** Empty: they no longer have it. */
  value: string;
  /** What the card says at that point. */
  known: string | null;
  /** It was so before the story opens («de niña se había roto…»). */
  before?: boolean;
  confidence: number;
  /** Read by the model, not by the rules. */
  by?: 'model';
}

type Lang = 'es' | 'en';
interface Reading { part: TraitPart; es: string; en: string; value: string; kind?: TraitFinding['kind']; gender?: VoiceGender; /** 1 I, 2 you, 3 they. */ person?: 1 | 2 | 3; at: number; length: number; sure?: number }
/** `earlier`: what was being talked about just before, for «se la había cortado». */
interface Rule { re: RegExp; read: (m: RegExpExecArray, raw: (from: number, to: number) => string, earlier: string) => Omit<Reading, 'at' | 'length'> | null }

const PRONOUN: Record<string, 1 | 2 | 3> = { me: 1, te: 2, se: 3, le: 3, la: 3, lo: 3, les: 3, my: 1, your: 2, his: 3, her: 3, their: 3, i: 1, you: 2, he: 3, she: 3, they: 3 };
const HAIR = 'pelo|cabello|melena|cabeza|coleta|trenzas?|flequillo', FACIAL = 'barba|bigote|perilla';
/** Since when: a time or something that happened, never a place («desde la puerta»). */
const SINCE = 'desde\\s+(?:entonces|que\\s|siempre|hacia\\s|(?:el|la|los|las|aquel|aquella|su)\\s+(?:accidente|entierro|funeral|incendio|golpe|invierno|verano|otono|primavera|dia|noche|ano|divorcio|parto|susto|disparo|naufragio|derrumbe|juicio|ataque|infarto|ictus|guerra|operacion|caida|muerte|enfermedad|boda|pelea|fiebre|carcel|paliza|explosion|desgracia|perdida|viudez|mili|atentado|secuestro)(?![\\p{L}]))';
const TAIL = '(?:\\s*,)?(?:\\s+((?:de|del|a|al|por|hasta|en|casi|muy)\\s+[^.,;:!?—]{2,42}))?';
const LIMB: Record<string, [string, string]> = {
  ojo: ['Ojos', 'Eyes'], ojos: ['Ojos', 'Eyes'], brazo: ['Brazos', 'Arms'], mano: ['Manos', 'Hands'], dedo: ['Manos', 'Hands'], dedos: ['Manos', 'Hands'], pierna: ['Piernas', 'Legs'], pie: ['Piernas', 'Legs'],
  oreja: ['Orejas', 'Ears'], diente: ['Dientes', 'Teeth'], dientes: ['Dientes', 'Teeth'], eye: ['Ojos', 'Eyes'], arm: ['Brazos', 'Arms'], hand: ['Manos', 'Hands'], finger: ['Manos', 'Hands'], fingers: ['Manos', 'Hands'],
  leg: ['Piernas', 'Legs'], foot: ['Piernas', 'Legs'], ear: ['Orejas', 'Ears'], tooth: ['Dientes', 'Teeth'], teeth: ['Dientes', 'Teeth'],
};
const STATES: Record<string, [TraitPart, string, string]> = {
  cieg: ['look', 'Ojos', 'Eyes'], tuert: ['look', 'Ojos', 'Eyes'], coj: ['look', 'Andares', 'Gait'], manc: ['look', 'Brazos', 'Arms'], calv: ['look', 'Pelo', 'Hair'], can: ['look', 'Pelo', 'Hair'], canos: ['look', 'Pelo', 'Hair'],
  mud: ['voice', 'Voz', 'Voice'], sord: ['other', 'Oído', 'Hearing'], ronc: ['voice', 'Voz', 'Voice'], afonic: ['voice', 'Voz', 'Voice'],
};
const TEMPER = 'confiad|pacient|olvidadiz|despistad|maniatic|mezquin|tacan|timid|atrevid|rencoros|celos|introvertid|pesimist|optimist|ingenu|inocent|huran|desconfiad|amarg|agri|dur|fri|cruel|cinic|callad|silencios|taciturn|reservad|hosc|arisc|iracund|irritable|impacient|violent|agresiv|temeros|asustadiz|miedos|cobard|valient|audaz|temerari|prudent|precavid|melancolic|trist|alegr|risuen|amable|dulc|tiern|generos|egoist|avar|orgullos|soberbi|arrogant|humild|sever|sever|estrict|blandengue|bland|sentimental|devot|supersticios|paranoic|obsesiv|metodic|descuidad|distant|insegur|segur|solitari|sociabl|hablador|parlanchin|apatic|indolent|sombri|hermetic|resentid|vengativ|calculador|pragmatic|escéptic|esceptic';
const JOBS = 'celador|policia|soldad|marin|medic|enfermer|abogad|juez|jueza|cura|monj|maestr|profesor|cociner|camarer|taxist|periodist|escritor|pintor|music|actor|actriz|librer|panader|carpinter|albanil|pescador|cazador|mercenari|guardi|espi|ladron|contrabandist|capitan|comandant|sargent|tenient|general|alcald|alcaldes|concejal|ministr|rey|reina|princip|princes|sacerdot|sacerdotis|obisp|detectiv|inspector|miner|jardiner|conductor|pilot|mecanic|costurer|modist|sastr|pastor|granjer|tabernero|tabernera|posader|carter|bomber|vendedor|comerciant|banquer|director|jef|encargad|gerent|president|secretari|senador|diputad|coronel|almirant|caporal|capataz';
const jobGender = (word: string): VoiceGender | undefined => /(?:a|triz)$/.test(word) && !/(?:ista|policia|guardia|espia)$/.test(word) ? 'feminine' : /o$/.test(word) ? 'masculine' : undefined;
type HairTrait = 'Pelo' | 'Barba' | 'Bigote';
/** What «la» stands for: the last hair or beard named before. */
const lastHair = (earlier: string): HairTrait | null => { const word = [...earlier.matchAll(new RegExp(`(?<![\\p{L}])(?:${HAIR}|${FACIAL})(?![\\p{L}])`, 'gu'))].pop()?.[0]; return !word ? null : word === 'bigote' ? 'Bigote' : /barba|perilla/.test(word) ? 'Barba' : 'Pelo'; };
const hairReading = (trait: HairTrait, value: string) => ({ part: 'look' as const, es: trait, en: trait === 'Pelo' ? 'Hair' : trait === 'Barba' ? 'Beard' : 'Moustache', value });
const COLOR: Record<string, string> = {};
for (const group of ['verde green esmeralda', 'azul blue celeste turquesa zarco', 'gris grey gray plomizo acero', 'marron castano pardo brown cafe avellana hazel', 'negro black azabache', 'miel ambar dorado amber golden', 'blanco white cano plateado silver', 'rubio blond blonde trigueno pajizo', 'pelirrojo rojo red redhead cobrizo caoba auburn rojizo', 'violeta violet morado']) {
  const [first, ...rest] = group.split(' ');
  for (const word of [first, ...rest]) COLOR[word] = first;
}
export const COLORS = Object.keys(COLOR).map(word => word.endsWith('o') ? `${word.slice(0, -1)}[oa]s?` : `${word}(?:e?s)?`).join('|');
const colorOf = (word: string): string | undefined => { const folded = fold(word); return COLOR[folded] ?? COLOR[folded.replace(/e?s$/, '')] ?? COLOR[folded.replace(/as?$/, 'o')] ?? COLOR[folded.replace(/s$/, '')]; };
const colorsIn = (text: string) => new Set((fold(text).match(/\p{L}+/gu) ?? []).map(colorOf).filter((color): color is string => !!color));
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const trim = (text: string) => text.replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s+/g, ' ');
const endGender = (word: string): VoiceGender | undefined => /as?$/.test(word) ? 'feminine' : /os?$/.test(word) ? 'masculine' : undefined;
/** Where a description stops being about the trait: «en la ceja que no estaba allí» → «en la ceja». */
const untilClause = (text: string) => trim(text.split(/\s+a\s+(?=\p{Lu})/u)[0].split(/\s+(?:que|cuando|mientras|porque|como si|y (?:no|se|le|la|lo|el|ella)|pero|aunque|desde|aquel|aquella|esa (?:manana|tarde|noche|mañana)|ese (?:dia|día)|that|when|while|because|but|and (?:he|she|it|they)|since)\b/iu)[0]);

const RULES: Rule[] = [
  // Hair and beard
  { re: new RegExp(`\\b(se|me|te|le)\\s+(?:l[oae]s?\\s+)?(?:(?:habia|habian|ha|han|he|has)\\s+)?(cortado|corto|corte|cortaste|cortaron|rapado|rapo|rape|rapaste|raparon|afeitado|afeito|afeite|afeitaste|afeitaron|tenido|tino|teni|teniste|tineron|alisado|aliso|rizado|rizo|trenzado|trenzo)\\s+(?:(?:el|la|las|los|su|todo el)\\s+)?(${HAIR}|${FACIAL})\\b${TAIL}`, 'u'),
    read: (m, raw) => {
      const verb = m[2], facial = new RegExp(`^(?:${FACIAL})$`, 'u').test(m[3]), person = PRONOUN[m[1]];
      const tail = m[4] ? untilClause(raw(m.index + m[0].length - m[4].length, m.index + m[0].length)) : '';
      if (/^afeit|^afeit/.test(verb) && facial) return { part: 'look', es: m[3] === 'bigote' ? 'Bigote' : 'Barba', en: m[3] === 'bigote' ? 'Moustache' : 'Beard', value: '', person };
      const place = /^(?:por|hasta|a|al|casi|muy)\b/i.test(tail) ? tail : '';
      const base = /^cort/.test(verb) ? 'corto' : /^(?:rap|afeit)/.test(verb) ? 'rapado' : /^t[ei]n/.test(verb) ? 'teñido' : /^alis/.test(verb) ? 'liso' : /^riz/.test(verb) ? 'rizado' : 'trenzado';
      const value = base === 'teñido' ? trim(/^de\b/i.test(tail) ? `teñido ${tail}` : 'teñido') : place ? `${base}, ${place}` : base;
      return facial ? { part: 'look', es: m[3] === 'bigote' ? 'Bigote' : 'Barba', en: 'Beard', value: value === 'corto' ? 'recortada' : value, person } : { part: 'look', es: 'Pelo', en: 'Hair', value, person };
    } },
  { re: new RegExp(`\\b(se|me|te)\\s+(?:(?:habia|ha|he|has)\\s+)?(?:dejado|dejo|deje|dejaste)\\s+(?:crecer\\s+)?(?:(?:el|la|una|un)\\s+)?(barba|bigote|perilla|pelo largo|melena|pelo|cabello)\\b${TAIL}`, 'u'),
    read: (m) => /barba|perilla/.test(m[2]) ? { part: 'look', es: 'Barba', en: 'Beard', value: m[2] === 'perilla' ? 'perilla' : 'crecida', person: PRONOUN[m[1]] }
      : m[2] === 'bigote' ? { part: 'look', es: 'Bigote', en: 'Moustache', value: 'sí', person: PRONOUN[m[1]] } : { part: 'look', es: 'Pelo', en: 'Hair', value: 'largo', person: PRONOUN[m[1]] } },
  // The same without the noun, or with it said before
  { re: new RegExp(`\\b(se|me|te)\\s+(?:habia|ha|he|has)\\s+(rapado|pelado|tenido|afeitado)(?:\\s+(de\\s+(?:${COLORS})))?(?!\\s+(?:el|la|los|las|a|que)\\b)(?![\\p{L}])`, 'u'),
    read: (m) => m[2] === 'tenido' ? (m[3] ? { ...hairReading('Pelo', `teñido ${m[3]}`), person: PRONOUN[m[1]] } : null) : { ...(m[2] === 'afeitado' ? hairReading('Barba', '') : hairReading('Pelo', 'rapado')), person: PRONOUN[m[1]] } },
  { re: /\b(se|me|te)\s+(?:la|lo|las|los)\s+(?:(?:habia|ha|he|has)\s+)?(cortado|corto|corte|cortaste|quitado|quito|quite|quitaste|afeitado|afeito|afeite|afeitaste|rapado|rapo|rape|rapaste)\b/u,
    read: (m, _raw, earlier) => { const what = lastHair(earlier); if (!what) return null; const gone = what !== 'Pelo'; if (!gone && /^quit/.test(m[2])) return null; return { ...hairReading(what, gone ? '' : /^cort/.test(m[2]) ? 'corto' : 'rapado'), person: PRONOUN[m[1]], sure: -0.05 }; } },
  { re: new RegExp(`\\b(?:llevaba|lleva|tenia|tiene|lucia|traia)\\s+(?:ahora\\s+|ya\\s+)?(?:el|la)\\s+(pelo|cabello|melena|barba)\\s+(?:muy\\s+|mas\\s+|casi\\s+)?(?:cortad[oa]|cort[oa]|larg[oa]|rapad[oa]|rizad[oa]|lis[oa]|tenid[oa]|al\\s+(?:rape|cero|uno|dos)|a\\s+cepillo|por\\s+(?:la|los|las)\\s+(?:cintura|hombros|nuca|orejas|espalda)|${COLORS})(?![\\p{L}])(?:\\s+(?:a|al|por|hasta|de|y)\\s+[^.,;:!?—]{3,30})?`, 'u'),
    read: (m, raw) => { const beard = m[1] === 'barba', at = m.index + m[0].indexOf(m[1]) + m[1].length; return { ...hairReading(beard ? 'Barba' : 'Pelo', untilClause(raw(at, m.index + m[0].length))), kind: 'missing', person: 3 }; } },
  { re: new RegExp(`\\b(se|me|te)\\s+(?:habia|ha|he|has)\\s+tenido\\b[^.;:!?—]{0,30}?\\bde\\s+(?:un\\s+)?((?:${COLORS})(?:\\s+[^.,;:!?—\\s]+){0,2})`, 'u'),
    read: (m, raw) => ({ ...hairReading('Pelo', `teñido de ${raw(m.index + m[0].length - m[2].length, m.index + m[0].length)}`), person: PRONOUN[m[1]] }) },
  { re: /\btien(?:es|e)\s+(?:ya\s+|muchas\s+)?canas\b/u, read: (m) => ({ ...hairReading('Pelo', 'con canas'), person: m[0].startsWith('tienes') ? 2 : 3 }) },
  { re: /\b(?:cara|rostro|frente)(?:\s+de\s+\p{L}+(?:\s+\p{L}+)?)?\s+se\s+(?:(?:le|me|te)\s+)?(?:habia\s+|ha\s+)?(?:llenado|lleno|cubierto|cubrio)\s+de\s+(arrugas|cicatrices|manchas|pecas|granos)\b/u, read: (m) => ({ part: 'look', es: m[1] === 'cicatrices' ? 'Cicatriz' : m[1] === 'pecas' ? 'Pecas' : 'Rostro', en: m[1] === 'cicatrices' ? 'Scar' : m[1] === 'pecas' ? 'Freckles' : 'Face', value: m[1] === 'cicatrices' ? 'en la cara' : m[1] === 'pecas' ? 'sí' : `con ${m[1]}`, person: 3 }) },
  { re: /\b(?:aparecio|volvio|regreso|llego|entro|salio|vino|venia|iba|estaba|andaba)\s+(?:ya\s+|todo\s+|toda\s+|recien\s+|muy\s+)?(afeitad|rapad|rasurad)([oa])\b/u,
    read: (m) => ({ ...(m[1] === 'rapad' ? hairReading('Pelo', 'rapado') : hairReading('Barba', '')), person: 3, gender: endGender(m[2]) }) },
  { re: /\b(?:se|me|te)\s+(?:habia\s+dejado|ha\s+dejado|dejo)\s+la\s+barba\s+(?:mucho\s+|un poco\s+)?((?:mas\s+)?(?:larga|corta|cerrada|espesa))\b/u, read: (m) => ({ ...hairReading('Barba', m[1].replace('mas', 'más')), person: PRONOUN[m[0].slice(0, 2)] }) },
  { re: /\bse\s+(le|me|te)\s+(?:(?:habia|ha)\s+)?(?:caido|cayo|caia|estaba cayendo)\s+(?:todo\s+)?el\s+(?:pelo|cabello)\b/u, read: (m) => ({ ...hairReading('Pelo', 'se le ha caído'), person: PRONOUN[m[1]] }) },
  { re: /\b(le|me|te)\s+(?:(?:habian|han)\s+salido|salieron|salian|estaban saliendo)\s+(?:las\s+primeras\s+|muchas\s+)?(canas|arrugas)\b/u, read: (m) => m[2] === 'canas' ? { ...hairReading('Pelo', 'con canas'), person: PRONOUN[m[1]] } : { part: 'look', es: 'Rostro', en: 'Face', value: 'con arrugas', person: PRONOUN[m[1]] } },
  { re: /\b(pelo|cabello|melena|barba|sienes)(?:\s+de\s+\p{L}+(?:\s+\p{L}+)?)?\s+se\s+(?:(le|me|te)\s+)?(?:(?:habian?|han?)\s+)?(?:vuelto|volvio|volvieron|puesto|puso|llenado|lleno|quedado|quedo|caido|cayo)(?:\s+(?:casi\s+|del todo\s+|completamente\s+)?((?:de\s+)?[^.,;:!?—\s]{3,20}(?:\s+de canas)?))?/u,
    read: (m, raw) => { const what = m[3] ? raw(m.index + m[0].length - m[3].length, m.index + m[0].length) : ''; const beard = m[1] === 'barba'; return { part: 'look', es: beard ? 'Barba' : 'Pelo', en: beard ? 'Beard' : 'Hair', value: /ca(?:ido|yo)\b/.test(m[0]) ? 'se le ha caído' : trim(what) || 'cano', person: m[2] ? PRONOUN[m[2]] : 3 }; } },
  // Losses, blindness and the like
  { re: /\b(?:(?:habia|ha|he|has)\s+)?(perdido|perdio|perdi|perdiste)\s+(un|el|una|la|dos|tres|cuatro|varios|los|las)\s+(ojos?|brazo|manos?|dedos?|piernas?|pie|oreja|dientes?)\b(?!\s+(?:que|de\s+(?!la\s+mano|una\s+mano|el\s+pie|un\s+pie)))(\s+(?:izquierd|derech|menique|anular|indice|pulgar|corazon)[oa]?s?)?((?:\s+(?:de|del)\s+(?:la|el|una|un)\s+(?:mano|pie)(?:\s+(?:izquierd|derech)[oa])?)?)/u,
    read: (m) => { const limb = LIMB[m[3]] ?? LIMB[m[3].replace(/s$/, '')]; const many = /^(?:dos|tres|cuatro|varios|los|las)$/.test(m[2]);
      return { part: 'look', es: limb[0], en: limb[1], value: trim(`le falta${many ? 'n' : ''} ${m[2]} ${m[3]}${(m[4] ?? '').replace('menique', 'meñique').replace('indice', 'índice').replace('corazon', 'corazón')}${m[5] ?? ''}`), person: /perdi$/.test(m[1]) || /\bhe\b/.test(m[0]) ? 1 : /perdiste$|\bhas\b/.test(m[0]) ? 2 : 3 }; } },
  { re: /\b(le|me|te)\s+(?:(?:habian|han)\s+)?(?:amputado|amputaron|cortado|cortaron|arrancado|arrancaron|cercenado|cercenaron)\s+(el|la|un|una|dos|tres|los|las)\s+(ojos?|brazo|manos?|dedos?|piernas?|pie|oreja)\b(\s+(?:izquierd|derech)[oa]s?)?/u,
    read: (m) => { const limb = LIMB[m[3]] ?? LIMB[m[3].replace(/s$/, '')]; return { part: 'look', es: limb[0], en: limb[1], value: trim(`le falta${/^(?:dos|tres|los|las)$/.test(m[2]) ? 'n' : ''} ${m[2]} ${m[3]}${m[4] ?? ''}`), person: PRONOUN[m[1]] }; } },
  { re: /\b(se|me|te)\s+(?:(?:habia|ha|he|has)\s+)?(?:quedado|quedo|quede|vuelto|volvio)\s+(?:casi\s+|completamente\s+|totalmente\s+)?(cieg|tuert|coj|manc|calv|canos|can|mud|sord|ronc|afonic)([oa])\b(?!\s+de\s+(?!un\b|el\b|la\b|una\b|nacimiento))((?:\s+(?:de|del)\s+(?:un|el|la)\s+(?:ojo|oido|pierna)(?:\s+(?:izquierd|derech)[oa])?)?)/u,
    read: (m, raw) => { const [part, es, en] = STATES[m[2]]; const start = m.index + m[0].length - m[4].length - m[3].length - m[2].length; return { part, es, en, value: trim(raw(start, m.index + m[0].length)), person: PRONOUN[m[1]], gender: endGender(m[3]) }; } },
  { re: /\b(le|me|te)\s+falta(?:ba|ban|n)?\s+(un|una|el|la|dos|tres|cuatro|varios)\s+(ojos?|brazo|manos?|dedos?|piernas?|pie|oreja|dientes?)\b((?:\s+(?:izquierd|derech|menique|anular|indice|pulgar)[oa]?s?)?(?:\s+(?:de|en)\s+(?:la|el)\s+(?:mano|pie|boca)(?:\s+(?:izquierd|derech)[oa])?)?)/u,
    read: (m, raw) => { const limb = LIMB[m[3]] ?? LIMB[m[3].replace(/s$/, '')], end = m.index + m[0].length; return { part: 'look', es: limb[0], en: limb[1], value: trim(`le falta${/^(?:dos|tres|cuatro|varios)$/.test(m[2]) ? 'n' : ''} ${m[2]} ${m[3]}${raw(end - m[4].length, end)}`), kind: 'missing', person: PRONOUN[m[1]] }; } },
  { re: /\b(le|me|te)\s+(?:(?:habia|ha)\s+)?(?:quedado|quedo)\s+(?:la|el|las|los|una|un)\s+(boca|cara|manos?|pierna|cojera|parpado|labio|mandibula)\b((?:\s+(?:torcid|paralizad|inutil|caid|rigid|deforme|hinchad|marcad)\p{L}*)?)/u,
    read: (m, raw) => { const cojera = m[2] === 'cojera'; if (!m[3] && !cojera) return null; const end = m.index + m[0].length, hit = traitWordIn(m[2]); return { part: 'look', es: cojera ? 'Andares' : hit?.word.es ?? 'Rostro', en: cojera ? 'Gait' : hit?.word.en ?? 'Face', value: cojera ? 'cojea' : raw(end - m[3].length - m[2].length, end), person: PRONOUN[m[1]] }; } },
  { re: /\bperdido\s+la\s+vista\b((?:\s+(?:de|del)\s+(?:un\s+)?ojo(?:\s+(?:izquierd|derech)o)?)?)/u, read: (m) => ({ part: 'look', es: 'Ojos', en: 'Eyes', value: `sin vista${m[1]}`, person: 3 }) },
  { re: /\b(?:cojeaba|cojea)\b/u, read: () => ({ part: 'look', es: 'Andares', en: 'Gait', value: 'cojea', kind: 'missing', person: 3 }) },
  { re: /\b(?:se|me|te)\s+(?:(?:habia|ha|he|has)\s+)?(?:partido|partio|roto|rompio|rompi|parti)\s+(?:el|la|un|una|los|dos)\s+(nariz|dientes?|mandibula)\b/u,
    read: (m) => ({ part: 'look', es: m[1] === 'nariz' ? 'Nariz' : /^d/.test(m[1]) ? 'Dientes' : 'Rostro', en: m[1] === 'nariz' ? 'Nose' : /^d/.test(m[1]) ? 'Teeth' : 'Face', value: m[1] === 'nariz' ? 'rota' : m[1] === 'mandibula' ? 'mandíbula rota' : `${m[1]} roto${m[1].endsWith('s') ? 's' : ''}`, person: PRONOUN[m[0].slice(0, 2)] }) },
  { re: /\b(?:quemadura|herida|fuego|acido|explosion|navajazo|golpe)\s+(le|me|te)\s+(?:(?:habia|ha)\s+)?(?:dejado|dejo)\s+(?:a\s+\p{L}+\s+)?(?:el|la|los|las)\s+([^.,;:!?—]{4,42})/u,
    read: (m, raw) => { const end = m.index + m[0].length, value = untilClause(raw(end - m[2].length, end)), hit = traitWordIn(value); return hit && !hit.word.mark ? { part: hit.word.part, es: hit.word.es, en: hit.word.en, value, person: PRONOUN[m[1]] } : null; } },
  // Lasting things said in passing
  { re: /\bcon\s+(?:el|la)\s+(pelo|cabello|melena|barba)\s+(?:muy\s+|mas\s+|casi\s+|recien\s+)?(cortisim[oa]|larguisim[oa]|cort[oa]|larg[oa]|cortad[oa]|rapad[oa]|tenid[oa]|al\s+(?:rape|cero|uno|dos)|blanc[oa]|gris)(?![\p{L}])/u,
    read: (m, raw) => ({ ...hairReading(m[1] === 'barba' ? 'Barba' : 'Pelo', raw(m.index + m[0].length - m[2].length, m.index + m[0].length)), kind: 'missing', person: 3 }) },
  { re: /\bllevaba\s+(?:ahora|ya\s+siempre)\s+el\s+(?:pelo|cabello)\s+([^.,;:!?—]{4,40})/u, read: (m, raw) => ({ ...hairReading('Pelo', untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length))), person: 3 }) },
  { re: /\b(?:(?:habia|ha|he|has)\s+encanecido|encanecio)\b/u, read: () => ({ ...hairReading('Pelo', 'canoso'), person: 3 }) },
  { re: new RegExp(`\\b(se|me|te)\\s+(?:(?:habia|ha|he|has)\\s+)?(?:puesto|puso|puse|hecho|hizo|hice|dado|dio|di)\\s+(?:unas\\s+|la\\s+)?(mechas|rastas|extensiones|trenzas|permanente|reflejos)(?![\\p{L}])(\\s+(?:${COLORS}))?`, 'u'),
    read: (m) => ({ ...hairReading('Pelo', `con ${m[2]}${m[3] ?? ''}`), person: PRONOUN[m[1]] }) },
  { re: /\b(se|me|te)\s+(?:(?:habia|ha|he|has)\s+)?(?:dejado|dejo|deje)\s+(flequillo|el\s+flequillo|patillas|las\s+patillas|coleta|la\s+coleta|rastas)\b/u, read: (m) => ({ ...hairReading('Pelo', `con ${m[2].replace(/^(?:el|las?)\s+/, '')}`), person: PRONOUN[m[1]] }) },
  { re: /\b(?:llevaba|gastaba|usaba|lucia)\s+(?:ahora\s+|ya\s+)?(?:unas\s+|un\s+|una\s+)?(gafas|lentes|bigote|perilla|barba|parche|peluca|audifono|dentadura postiza|muletas|baston)(?![\p{L}])(?!\s+de\s+(?:\p{L}+\s+)?(?:dias|semanas)|\s+de\s+sol)/u,
    read: (m) => { const hit = traitWordIn(m[1]); return { part: 'look', es: hit?.word.es ?? cap(m[1]), en: hit?.word.en ?? cap(m[1]), value: 'sí', kind: 'missing', person: 3, sure: -0.05 }; } },
  { re: /\b(?:necesitaba|usaba|andaba\s+con|caminaba\s+con|se\s+apoyaba\s+en|iba\s+con|iba\s+en)\s+(?:ya\s+|ahora\s+|siempre\s+)?(?:un\s+|una\s+|unas\s+)?(baston|muletas?|silla\s+de\s+ruedas|andador)(?![\p{L}])/u,
    read: (m) => ({ part: 'look', es: m[1].startsWith('silla') ? 'Andares' : m[1] === 'andador' ? 'Andares' : 'Bastón', en: /^silla|^andador/.test(m[1]) ? 'Gait' : 'Cane', value: m[1].startsWith('silla') ? 'en silla de ruedas' : m[1] === 'andador' ? 'con andador' : m[1].startsWith('muleta') ? 'con muletas' : 'sí', kind: 'missing', person: 3 }) },
  { re: new RegExp(`\\b(vestia|hablaba|tartamudeaba|andaba|caminaba)\\s+([^.,;:!?—]{0,36}?)\\s*\\b${SINCE}`, 'u'),
    read: (m, raw) => {
      const from = m.index + m[1].length + 1, value = trim(raw(from, from + m[2].length));
      if (m[1] === 'tartamudeaba') return { part: 'voice', es: 'Voz', en: 'Voice', value: 'tartamudea', person: 3 };
      if (value.length < 4 || /^(?:a|al|con\s+(?:el|la|los|las|su|sus)|por|hacia)\s|^\p{L}+[aie]ndo(?!\p{L})/iu.test(value)) return null;
      return m[1] === 'hablaba' ? { part: 'voice', es: 'Voz', en: 'Voice', value, person: 3 } : m[1] === 'vestia' ? { part: 'clothes', es: 'Ropa', en: 'Clothes', value, person: 3 } : { part: 'look', es: 'Andares', en: 'Gait', value, person: 3 };
    } },
  { re: /\bhablaba\s+ahora\s+((?:con|en|a|como|mas|muy|despacio|bajo)\s*[^.,;:!?—]{0,36})/u, read: (m, raw) => { const value = untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)); return /^con\s+(?:el|la|los|las|su)\s/iu.test(value) ? null : { part: 'voice', es: 'Voz', en: 'Voice', value, person: 3 }; } },
  { re: new RegExp(`\\bya\\s+no\\s+era\\s+(?:tan\\s+)?((?:${TEMPER})[oae]?)(?![\\p{L}])`, 'u'), read: (m, raw) => ({ part: 'temper', es: 'Carácter', en: 'Temper', value: `ya no es ${raw(m.index + m[0].length - m[1].length, m.index + m[0].length)}`, person: 3, gender: endGender(m[1]) }) },
  { re: new RegExp(`\\b(se|me|te)\\s+(?:tino|teni|teniste)\\s+de\\s+(${COLORS})(?![\\p{L}])`, 'u'), read: (m, raw) => ({ ...hairReading('Pelo', `teñido de ${raw(m.index + m[0].length - m[2].length, m.index + m[0].length)}`), person: PRONOUN[m[1]] }) },
  { re: /\b(le|me|te)\s+(?:habia\s+)?(?:crecido|crecio)\s+(?:el\s+pelo|el\s+cabello|la\s+melena|la\s+barba)((?:\s+(?:hasta|por)\s+[^.,;:!?—]{3,30})?)/u,
    read: (m, raw) => { const to = untilClause(raw(m.index + m[0].length - m[2].length, m.index + m[0].length)), beard = m[0].includes('barba'); return { ...hairReading(beard ? 'Barba' : 'Pelo', `${beard ? 'larga' : 'largo'}${to ? `, ${to}` : ''}`), person: PRONOUN[m[1]] }; } },
  { re: /\b(le|me|te)\s+(?:habian?|han?)\s+salido\s+(?:ya\s+)?(barriga|canas|arrugas|joroba|chepa|papada|ojeras)\b/u,
    read: (m) => m[2] === 'ojeras' ? null : m[2] === 'canas' ? { ...hairReading('Pelo', 'con canas'), person: PRONOUN[m[1]] } : { part: 'look', es: m[2] === 'arrugas' ? 'Rostro' : 'Constitución', en: m[2] === 'arrugas' ? 'Face' : 'Build', value: `con ${m[2]}`, person: PRONOUN[m[1]] } },
  { re: /\b(?:llevaba|tenia|lucia)\s+(?:ahora\s+)?un\s+(ojo\s+de\s+cristal|diente\s+de\s+oro|brazo\s+ortopedico|garfio)\b/u,
    read: (m, raw) => { const hit = traitWordIn(m[1])!; return { part: 'look', es: hit.word.es, en: hit.word.en, value: `un ${raw(m.index + m[0].length - m[1].length, m.index + m[0].length)}`, kind: 'missing', person: 3 }; } },
  { re: /\b(?:habia\s+perdido|perdio)\s+(?:el\s+oido|la\s+audicion)((?:\s+(?:derecho|izquierdo))?)/u, read: (m) => ({ part: 'other', es: 'Oído', en: 'Hearing', value: m[1] ? `sin oído${m[1]}` : 'sin oído', person: 3 }) },
  { re: /\b(le|me|te)\s+(?:habia\s+quedado|quedo)\s+un\s+(temblor|ceceo|tartamudeo|tic|silbido)\b((?:\s+(?:en|al)\s+[^.,;:!?—]{3,30})?)/u,
    read: (m, raw) => { const tail = untilClause(raw(m.index + m[0].length - m[3].length, m.index + m[0].length)), where = traitWordIn(tail), voice = /^(?:ceceo|tartamudeo|silbido)$/.test(m[2]) || where?.word.part === 'voice' || /hablar/.test(tail); return { part: voice ? 'voice' : 'look', es: voice ? 'Voz' : where?.word.es ?? 'Rostro', en: voice ? 'Voice' : where?.word.en ?? 'Face', value: trim(`con un ${m[2]}${voice && where ? '' : ` ${tail}`}`), person: PRONOUN[m[1]] }; } },
  { re: /\b(le|me|te)\s+(?:habia\s+)?(comido|quemado|abrasado|deformado|destrozado|desfigurado|quemo|abraso|deformo|destrozo|desfiguro)\s+(media\s+cara|la\s+cara|el\s+rostro|las\s+manos|la\s+mano|el\s+brazo|la\s+espalda|un\s+brazo|una\s+mano)((?:\s+(?:izquierd|derech)[oa])?)/u,
    read: (m) => { const hit = traitWordIn(m[3])!, end = /^las/.test(m[3]) ? 'as' : /^(?:la|una|media)\b/.test(m[3]) ? 'a' : 'o', how = /^(?:quem|abras)/.test(m[2]) ? 'quemad' : /^d/.test(m[2]) ? m[2].replace(/(?:ado|o)$/, 'ad') : 'destrozad'; return { part: 'look', es: hit.word.es, en: hit.word.en, value: `${/^(?:media|un)/.test(m[3]) ? `${m[3]}${m[4]} ` : m[4] ? `${m[3].split(' ')[1]}${m[4]} ` : ''}${how}${end}`, person: PRONOUN[m[1]] }; } },
  { re: /\b(?:ascendio|ascendieron|nombro|nombraron|degrado|degradaron)\s+a\s+(?:\p{L}+\s+){1,3}?(?:a|como)\s+(\p{L}{3,}(?:\s+(?:de|del)\s+[^.,;:!?—]{3,24})?)/u,
    read: (m, raw) => new RegExp(`^(?:${JOBS})[oae]?(?![\\p{L}])`, 'u').test(m[1]) ? { part: 'role', es: 'Papel', en: 'Role', value: raw(m.index + m[0].length - m[1].length, m.index + m[0].length), person: 3 } : null },
  { re: /\bdesde\s+(?:la|el|los|las|aquella?|aquellos|aquellas|que|entonces)\b[^.;:!?—]{0,44}?,?\s+(?:ya\s+)?tartamudeaba\b/u, read: () => ({ part: 'voice', es: 'Voz', en: 'Voice', value: 'tartamudea', person: 3 }) },
  { re: /\bcon\s+la\s+cabeza\s+(rapada|afeitada)\b/u, read: () => ({ ...hairReading('Pelo', 'rapado'), kind: 'missing', person: 3 }) },
  { re: /\b(?:arrastraba|arrastra)\s+(?:ya\s+)?((?:una|la)\s+pierna(?:\s+(?:izquierda|derecha))?)/u, read: (m) => ({ part: 'look', es: 'Andares', en: 'Gait', value: `arrastra ${m[1]}`, kind: 'missing', person: 3 }) },
  { re: new RegExp(`\\bera\\s+(?:ahora|ya)\\s+(?:un|una)\\s+(?:hombre|mujer|muchach[oa]|chic[oa]|persona)\\s+(?:muy\\s+|mas\\s+)?((?:${TEMPER})[oae]?)(?![\\p{L}])`, 'u'), read: (m, raw) => ({ part: 'temper', es: 'Carácter', en: 'Temper', value: raw(m.index + m[0].length - m[1].length, m.index + m[0].length), person: 3 }) },
  { re: new RegExp(`\\b${SINCE}[^.;:!?—]{0,40}?,\\s*(?:\\p{L}+(?:\\s+\\p{L}+)?\\s+)?vestia\\s+(de\\s+[^.,;:!?—]{3,30})`, 'u'), read: (m, raw) => ({ part: 'clothes', es: 'Ropa', en: 'Clothes', value: untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)), person: 3 }) },
  { re: /\buna\s+(?:(?:gran|vieja|nueva)\s+)?quemadura\s+(le|me|te)\s+(?:cubria|cruzaba|bajaba\s+por|marcaba|subia\s+por)\s+([^.,;:!?—]{3,36}?)(?=\s+a\s+\p{L}|[.,;:!?—]|$)/u, read: (m, raw) => ({ part: 'look', es: 'Quemadura', en: 'Burn', value: `en ${untilClause(raw(m.index + m[0].length - m[2].length, m.index + m[0].length))}`, kind: 'missing', person: PRONOUN[m[1]] }) },
  { re: /\b(se|me|te)\s+(?:habia\s+)?operado\s+(?:de\s+)?(?:la|el|los|las)\s+(nariz|orejas?|ojos?|barbilla|cara)\b/u, read: (m) => { const hit = traitWordIn(m[2])!; return { part: 'look', es: hit.word.es, en: hit.word.en, value: /s$/.test(m[2]) ? 'operados' : 'operada', person: PRONOUN[m[1]] }; } },
  { re: /\b(?:llevaba|lucia|tenia)\s+(?:ahora\s+)?(?:un|otro)\s+(?:piercing|pendiente|aro)\s+((?:en|de)\s+[^.,;:!?—]{4,30})/u, read: (m, raw) => ({ part: 'look', es: 'Piercing', en: 'Piercing', value: untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)), kind: 'missing', person: 3 }) },
  { re: /\b(le|me|te)\s+temblaban\s+(?:ya|ahora|siempre)\s+las\s+manos\b/u, read: (m) => ({ part: 'look', es: 'Manos', en: 'Hands', value: 'le tiemblan', person: PRONOUN[m[1]] }) },
  { re: /\b(le|me|te)\s+(?:(?:habian?|han?)\s+)?(?:saltado|saltaron|salto|volado|volaron|volo|partido|partieron|partio)\s+(un|una|dos|tres|cuatro|varios|los)\s+(dientes?|dedos?|ojo|oreja|muelas?)(?![\p{L}])/u,
    read: (m) => { const limb = LIMB[m[3]] ?? LIMB.dientes; return { part: 'look', es: limb[0], en: limb[1], value: `le falta${/^(?:un|una)$/.test(m[2]) ? '' : 'n'} ${m[2]} ${m[3]}`, person: PRONOUN[m[1]] }; } },
  { re: /\b(?:volvio|regreso|aparecio|llego|salio|habia\s+vuelto)\b[^.;,:!?]{0,30}?\bsin\s+(un|una|el|la|dos|tres)\s+(ojo|brazo|mano|dedos?|piernas?|pie|oreja|dientes?)(?![\p{L}])((?:\s+(?:izquierd|derech)[oa])?)/u,
    read: (m) => { const limb = LIMB[m[2]] ?? LIMB[m[2].replace(/s$/, '')]; return { part: 'look', es: limb[0], en: limb[1], value: `le falta${/^(?:dos|tres)$/.test(m[1]) ? 'n' : ''} ${m[1]} ${m[2]}${m[3]}`, person: 3 }; } },
  { re: /\bse\s+(le|me|te)\s+(?:habia\s+)?(?:ido|fue|apagado|apago|perdido)\s+la\s+voz\s+(?:para\s+siempre|del\s+todo)/u, read: (m) => ({ part: 'voice', es: 'Voz', en: 'Voice', value: 'sin voz', person: PRONOUN[m[1]] }) },
  { re: /\b(estas|estaba|te\s+veo|la\s+encontro|lo\s+encontro)\s+(?:mucho\s+)?mas\s+(delgad|gord|flac|viej|alt|fuert)([oae])(?![\p{L}])(?!\s+(?:que|en)\s)/u,
    read: (m) => ({ part: 'look', es: 'Constitución', en: 'Build', value: `más ${m[2]}${m[3]}`, person: /^(?:estas|te)/.test(m[1]) ? 2 : 3, gender: endGender(m[3]), sure: -0.05 }) },
  { re: /\b(adelgazo|engordo|encogio|envejecio)\s+((?:\p{L}+\s+)?(?:kilos|anos|libras|de golpe|mucho))(?![\p{L}])/u,
    read: (m, raw) => ({ part: 'look', es: 'Constitución', en: 'Build', value: `ha ${({ adelgazo: 'adelgazado', engordo: 'engordado', encogio: 'encogido', envejecio: 'envejecido' } as Record<string, string>)[m[1]]} ${raw(m.index + m[0].length - m[2].length, m.index + m[0].length)}`, person: 3 }) },
  { re: new RegExp(`\\b(?:habia|ha)\\s+dejado\\s+de\\s+ser\\s+(?:\\p{L}+\\s+){0,3}?((?:${TEMPER})[oae]?)(?![\\p{L}])`, 'u'), read: (m, raw) => ({ part: 'temper', es: 'Carácter', en: 'Temper', value: `ya no es ${raw(m.index + m[0].length - m[1].length, m.index + m[0].length)}`, person: 3, gender: endGender(m[1]) }) },
  // Marks: a scar, a tattoo, glasses…
  { re: /\b(?:con|tenia|llevaba|lucia|traia|ensenaba|ensenando|asomaba)\s+(?:un|una|otro|otra)\s+(?:(?:gran|nuevo|nueva|viejo|vieja|pequeno|pequena|enorme)\s+)?(tatuaje|quemadura|cicatriz)\b(?:\s+(?:nuev[oa]|reciente|rosad[oa]|larg[oa]|fin[oa]|blanc[oa]|enorme))?\s+((?:en|sobre|bajo|de|por|del|a lo largo de)\s+[^.,;:!?—]{3,42})/u,
    read: (m, raw) => { const end = m.index + m[0].length, hit = traitWordIn(m[1])!; return { part: 'look', es: hit.word.es, en: hit.word.en, value: untilClause(raw(end - m[2].length, end)), kind: 'missing', person: 3 }; } },
  { re: /\b(se|me|te)\s+(?:(?:habia|ha|he|has)\s+)?(?:puesto|puso|puse|comprado|compro)\s+(gafas|lentes|lentillas|un parche|un piercing|una peluca|un audifono|dentadura postiza|un diente de oro)\b/u,
    read: (m, raw) => { const end = m.index + m[0].length, value = raw(end - m[2].length, end), hit = traitWordIn(m[2]), named = hit?.word.mark; return { part: 'look', es: named ? hit.word.es : value.replace(/^una? /, '').replace(/^./, c => c.toUpperCase()), en: named ? hit.word.en : value, value: named && !/^una? /.test(m[2]) ? 'sí' : value, person: PRONOUN[m[1]] }; } },
  { re: /\bdesde\s+(?:la|el|los|las|aquella?|aquellos|aquellas|que)\s+[^.;:!?—]{2,44}?,\s*(?:\p{L}+(?:\s+\p{L}+)?\s+)?(?:ya\s+)?(hablaba|caminaba|andaba|llevaba|usaba|vestia)\s+([^.,;:!?—]{3,42})/u,
    read: (m, raw) => {
      const end = m.index + m[0].length, value = untilClause(raw(end - m[2].length, end));
      if (m[1] === 'hablaba') return { part: 'voice', es: 'Voz', en: 'Voice', value, person: 3 };
      if (/^(?:caminaba|andaba)$/.test(m[1])) return /^(?:con|como|enc|torc|a )/.test(fold(value)) ? { part: 'look', es: 'Andares', en: 'Gait', value, person: 3 } : null;
      const hit = traitWordIn(value);
      return hit && (hit.word.mark || hit.word.part === 'clothes') ? { part: hit.word.part, es: hit.word.es, en: hit.word.en, value: value.replace(/^(?:unas?|un|el|la|los|las)\s+/iu, ''), person: 3 } : null;
    } },
  { re: /\b(?:una|la|su|aquella|esa|otra|nueva)\s+(?:(?:larga|fina|gruesa|vieja|nueva|profunda|pequena|enorme|fea|rosada|reciente)\s+)?cicatriz\b(?:\s+(?:larga|fina|gruesa|blanca|rosada|reciente|nueva|profunda|palida|irregular))?(?:\s+que)?(?:\s+(?:(le|me|te)\s+)?(?:cruzaba|cruza|partia|parte|recorria|recorre|surcaba|surca|atravesaba|atraviesa|bajaba por|marcaba|marca)\s+([^.,;:!?—]{3,42})|\s+((?:en|sobre|bajo|encima de|debajo de)\s+[^.,;:!?—]{3,42}))/u,
    read: (m, raw) => { const end = m.index + m[0].length, tail = m[2] ?? m[3]; const place = untilClause(raw(end - tail.length, end)); return { part: 'look', es: 'Cicatriz', en: 'Scar', value: m[2] ? `en ${place}` : place, kind: 'missing', person: m[1] ? PRONOUN[m[1]] : 3, sure: m[1] ? 0 : -0.05 }; } },
  { re: /\b(?:le|me|te)\s+(?:(?:habia|ha)\s+)?(?:quedado|quedo|quedaria|dejado|dejo|dejaria)\s+(?:una|otra)\s+cicatriz\b((?:\s+[^.,;:!?—]{3,42})?)/u,
    read: (m, raw) => { const end = m.index + m[0].length; const place = untilClause(raw(end - m[1].length, end)); return { part: 'look', es: 'Cicatriz', en: 'Scar', value: place || 'sí', person: PRONOUN[m[0].slice(0, 2)] }; } },
  { re: /\b(?:se|me|te)\s+(?:(?:habia|ha|he|has)\s+)?(?:hecho|hizo|hice|hiciste|tatuado|tatuo|tatue)\s+(?:(?:un|otro)\s+tatuaje\s*)?((?:un|una|el|la|en)\s+[^.,;:!?—]{3,42})/u,
    read: (m, raw) => /tatu/.test(m[0]) ? { part: 'look', es: 'Tatuaje', en: 'Tattoo', value: untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)), person: PRONOUN[m[0].slice(0, 2)] } : null },
  { re: /\b(?:habia empezado a|empezo a|desde entonces|ahora|desde aquel dia|ya siempre|tuvo que)\s+(?:llevaba|llevar|usaba|usar|caminaba con|caminar con|andaba con|se apoyaba en|vestia|vestir)\s+(?:siempre\s+)?((?:unas?|un|el|la|los|las)?\s*[^.,;:!?—]{3,42})/u,
    read: (m, raw) => { const text = untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)), hit = traitWordIn(text); if (!hit || !(hit.word.mark || hit.word.part === 'clothes')) return null; return { part: hit.word.part, es: hit.word.es, en: hit.word.en, value: text.replace(/^(?:unas?|un|el|la|los|las)\s+/iu, ''), person: 3 }; } },
  { re: /\bya no\s+(?:llevaba|usaba|vestia|necesitaba|lucia)\s+((?:el|la|los|las|su|sus)?\s*[^.,;:!?—]{3,32})/u,
    read: (m, raw) => { const hit = traitWordIn(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)); return hit && (hit.word.mark || hit.word.part === 'clothes' || /Barba|Bigote/.test(hit.word.es)) ? { part: hit.word.part, es: hit.word.es, en: hit.word.en, value: '', person: 3 } : null; } },
  { re: /\b(?:habia cambiado|ha cambiado|cambio)\s+(?:el|la|los|las|su|sus)\s+([^.,;:!?—]{3,30}?)\s+por\s+((?:un|una|unos|unas|el|la|los|las)\s+[^.,;:!?—]{3,42})/u,
    read: (m, raw) => { const hit = traitWordIn(m[1]); return hit?.word.part === 'clothes' ? { part: 'clothes', es: 'Ropa', en: 'Clothes', value: untilClause(raw(m.index + m[0].length - m[2].length, m.index + m[0].length)), person: 3 } : null; } },
  // Voice
  { re: /\bvoz(?:\s+de\s+\p{L}+(?:\s+\p{L}+)?)?\s+se\s+(?:(le|me|te)\s+)?(?:(?:habia|ha)\s+)?(?:vuelto|volvio|quedado|quedo|hecho|hizo|puesto|puso)\s+((?:mas\s+|muy\s+)?[^.,;:!?—]{3,32})/u,
    read: (m, raw) => ({ part: 'voice', es: 'Voz', en: 'Voice', value: untilClause(raw(m.index + m[0].length - m[2].length, m.index + m[0].length)), person: m[1] ? PRONOUN[m[1]] : 3 }) },
  { re: /\b(?:desde entonces|desde aquel dia|desde aquella noche|desde el accidente|desde el incendio)\s*,?\s*(?:hablaba|habla|solo hablaba)\s+([^.,;:!?—]{3,42})/u,
    read: (m, raw) => ({ part: 'voice', es: 'Voz', en: 'Voice', value: untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)), person: 3 }) },
  { re: /\b(?:habia empezado a|empezo a|ahora)\s+(?:tartamudear|tartamudeaba)\b/u, read: () => ({ part: 'voice', es: 'Voz', en: 'Voice', value: 'tartamudea', person: 3 }) },
  { re: /\b(?:habia\s+perdido|perdio)\s+(la voz|el acento)\b/u, read: (m) => m[1] === 'la voz' ? { part: 'voice', es: 'Voz', en: 'Voice', value: 'sin voz', person: 3, sure: -0.1 } : { part: 'voice', es: 'Acento', en: 'Accent', value: '', person: 3 } },
  // Temper
  { re: new RegExp(`\\b(se|me|te)\\s+(?:(?:habia|ha|he|has)\\s+)?(?:vuelto|volvio|volvi|volviste|hecho|hizo|tornado|torno)\\s+((?:(?:mucho\\s+)?mas|muy|tan)?\\s*(?:${TEMPER})(?:[oae]s?|)?(?:\\s+(?:y|e)\\s+(?:${TEMPER})(?:[oae]s?|)?)?)(?![\\p{L}])`, 'u'),
    read: (m, raw) => { const value = trim(raw(m.index + m[0].length - m[2].length, m.index + m[0].length)); return { part: 'temper', es: 'Carácter', en: 'Temper', value, person: PRONOUN[m[1]], gender: endGender(fold(value)) }; } },
  { re: /\b(se|me|te)\s+(?:habia|ha|he|has)\s+(endurecido|amargado|apagado|ablandado|serenado|agriado|envalentonado)\b/u, read: (m) => ({ part: 'temper', es: 'Carácter', en: 'Temper', value: `se ha ${m[2]}`, person: PRONOUN[m[1]] }) },
  { re: /\bya no era\s+(?:el|la)\s+(?:mism[oa]\s+)?(?:\p{L}+\s+)?(\p{L}{4,})\b(?=\s+(?:que|de)\b|[.,;])/u,
    read: (m) => new RegExp(`^(?:${TEMPER}|pacient|confiad|inocent|ingenu)[oae]?$`, 'u').test(m[1]) ? { part: 'temper', es: 'Carácter', en: 'Temper', value: `ya no es ${m[1]}`, person: 3, gender: endGender(m[1]) } : null },
  // Age, office, build
  { re: /\b(?:se\s+(?:(?:habia|ha)\s+)?(?:hecho|hizo|metido a|metio a)|trabajaba ahora de|ahora trabajaba de|ahora era|ya era)\s+(?:(?:el|la|un|una)\s+)?(\p{L}{3,})/u,
    read: (m, raw) => new RegExp(`^(?:${JOBS})[oae]?$`, 'u').test(m[1]) ? { part: 'role', es: 'Papel', en: 'Role', value: raw(m.index + m[0].length - m[1].length, m.index + m[0].length), person: 3, gender: jobGender(m[1]) } : null },
  { re: /\bse\s+(?:(?:habia|ha)\s+)?(?:quedado|quedo)\s+(en los huesos|en los puros huesos|hech[oa] un palo)\b/u, read: (m) => ({ part: 'look', es: 'Constitución', en: 'Build', value: m[1], person: 3 }) },
  { re: /\bse\s+(?:(?:habia|ha)\s+)?(?:hecho|hizo|vuelto|puesto|puso)\s+(viej|gord|flac|fuert|enorm)([oae])\b/u, read: (m) => ({ part: 'look', es: 'Constitución', en: 'Build', value: m[1] === 'viej' ? 'ha envejecido' : `más ${m[1]}${m[2]}`, person: 3, gender: endGender(m[2]) }) },
  { re: /\b(?:(?:habia|ha|he|has)\s+crecido|crecio)\s+((?:casi\s+)?(?:un|dos|tres|cuatro|diez|medio)\s+(?:palmos?|centimetros|dedos|cabeza)|mucho)\b/u, read: (m) => ({ part: 'look', es: 'Constitución', en: 'Build', value: `ha crecido ${m[1].replace('centimetros', 'centímetros')}`, person: 3 }) },
  { re: /\b(?:estaba|se quedo|quedo|habia quedado|se habia quedado)\s+(?:ya\s+)?(?:embarazada|encinta|prenada)((?:\s+de\s+\p{L}+\s+(?:meses|semanas))?)/u, read: (m) => ({ part: 'look', es: 'Constitución', en: 'Build', value: `embarazada${m[1]}`, person: 3, gender: 'feminine' }) },
  { re: /\b(?:(?:habia|ha|he|has)\s+)?(cumplido|cumplio|cumpli|cumpliste|cumplia|acababa de cumplir|acaba de cumplir)\s+((?:los\s+)?(?:\d{1,3}|\p{L}+(?:\s+y\s+\p{L}+)?)(?:\s+anos)?)(?![\p{L}])/u,
    read: (m) => { const age = readNumber(m[2]); return age && age > 1 && age < 200 ? { part: 'age', es: 'Edad', en: 'Age', value: String(age), person: /cumpli$|\bhe\b/.test(m[0].replace(m[2], '').trim()) ? 1 : /cumpliste|\bhas\b/.test(m[0]) ? 2 : 3 } : null; } },
  { re: /\b(?<!(?:cuando|que|desde que)\s+)(?<!(?:cuando|que)\s+\p{L}+\s+)ten(?:ia|go|ias)\s+(\d{1,3}|\p{L}+(?:\s+y\s+\p{L}+)?)\s+anos\b(?!\s+(?:menos|mas|de|cuando))/u,
    read: (m) => { const age = readNumber(m[1]); return age && age > 1 && age < 200 ? { part: 'age', es: 'Edad', en: 'Age', value: String(age), kind: 'missing', person: m[0].startsWith('tengo') ? 1 : m[0].startsWith('tenias') ? 2 : 3 } : null; } },
  { re: /\b(la|lo)\s+(?:(?:habian|han)\s+)?(?:hecho|hicieron)\s+(\p{L}{3,})/u,
    read: (m, raw) => new RegExp(`^(?:${JOBS})[oae]?$`, 'u').test(m[2]) ? { part: 'role', es: 'Papel', en: 'Role', value: raw(m.index + m[0].length - m[2].length, m.index + m[0].length), person: 3, gender: m[1] === 'la' ? 'feminine' : 'masculine' } : null },
  { re: /\b(?:la|lo|me|te)\s+(?:(?:habian|han)\s+)?(?:nombrado|nombraron|ascendido|ascendieron|degradado|degradaron)\s+(?:a\s+|como\s+)?([^.,;:!?—]{3,36})/u,
    read: (m, raw) => ({ part: 'role', es: 'Papel', en: 'Role', value: untilClause(raw(m.index + m[0].length - m[1].length, m.index + m[0].length)), person: PRONOUN[m[0].slice(0, 2)], gender: m[0].startsWith('la') ? 'feminine' : m[0].startsWith('lo') ? 'masculine' : undefined }) },
  { re: /\b(?:habia|ha|he|has)\s+(adelgazado|engordado|encogido|envejecido)((?:\s+(?:\p{L}+\s+)?(?:kilos|anos|libras|de golpe|mucho)(?:\s+de golpe)?)?)/u,
    read: (m, raw) => ({ part: 'look', es: 'Constitución', en: 'Build', value: `ha ${trim(raw(m.index + m[0].length - m[1].length - m[2].length, m.index + m[0].length))}`, person: /\bhe\b/.test(m[0]) ? 1 : /\bhas\b/.test(m[0]) ? 2 : 3 }) },
  // The colour of the eyes and the hair
  { re: new RegExp(`\\b(?:(sus|mis|tus|los|unos|con|de|ojos?)\\s+)?(?:(?:grandes|enormes|pequenos|bonitos)\\s+)?(ojos|pelo|cabello|melena)\\s+(?:(?:muy|tan|casi|largo|corto|rizado|liso|lacio|grandes|enormes)\\s+)?(${COLORS})(?![\\p{L}])`, 'u'),
    read: (m, raw) => { const eyes = m[2] === 'ojos'; const start = m.index + m[0].length - m[3].length; if (eyes && /^roj/.test(m[3])) return null; return { part: 'look', es: eyes ? 'Ojos' : 'Pelo', en: eyes ? 'Eyes' : 'Hair', value: raw(start, start + m[3].length), kind: 'missing', person: m[1] === 'mis' ? 1 : m[1] === 'tus' ? 2 : 3 }; } },
  // English
  { re: /\b(?:(i|you|he|she|they|\p{L}+)\s+(?:(?:had|has|have|'d|'s)\s+)?)(cut|cropped|dyed|shaved|chopped)\s+(?:off\s+)?(my|your|his|her|their)\s+(hair|beard|moustache|head)(?:\s+(short|off|[a-z]+))?/u,
    read: (m) => { const beard = m[4] === 'beard' || m[4] === 'moustache'; if (beard) return /shaved/.test(m[2]) ? { part: 'look', es: 'Barba', en: 'Beard', value: '', person: PRONOUN[m[3]] } : null;
      return { part: 'look', es: 'Pelo', en: 'Hair', value: m[2] === 'dyed' ? `dyed${m[5] && colorOf(m[5]) ? ` ${m[5]}` : ''}` : m[2] === 'shaved' ? 'shaved' : 'short', person: PRONOUN[m[3]], gender: m[3] === 'her' ? 'feminine' : m[3] === 'his' ? 'masculine' : undefined }; } },
  { re: /\b(?:had|has|have)?\s*lost\s+(an?|his|her|my|your|two|three)\s+(?:(left|right|little|index|ring)\s+)?(eye|arm|hand|fingers?|leg|foot|ear|tooth|teeth)\b/u,
    read: (m) => { const limb = LIMB[m[3]]; return { part: 'look', es: limb[0], en: limb[1], value: trim(`missing ${/^(?:two|three)$/.test(m[1]) ? m[1] : /^[aeiou]/.test(m[2] ?? m[3]) ? 'an' : 'a'} ${m[2] ?? ''} ${m[3]}`), person: PRONOUN[m[1]] ?? 3 }; } },
  { re: /\b(?:an?|the|his|her|my|your|another)\s+(?:(?:long|thin|new|fresh|pale|pink|jagged|deep|old)\s+)*scar\s+((?:on|across|over|above|below|under|down|along|through)\s+(?:his|her|my|your|the)\s+[^.,;:!?—]{3,32})/u,
    read: (m, raw) => { const end = m.index + m[0].length; const place = untilClause(raw(end - m[1].length, end)); return { part: 'look', es: 'Cicatriz', en: 'Scar', value: place, kind: 'missing', person: /\bmy\b/.test(m[0]) ? 1 : /\byour\b/.test(m[0]) ? 2 : 3, gender: /\bher\b/.test(m[0]) ? 'feminine' : /\bhis\b/.test(m[0]) ? 'masculine' : undefined }; } },
  { re: /\b(?:had\s+|has\s+)?(?:turned|just turned)\s+([a-z]+(?:-[a-z]+)?|\d{1,3})(?=[\s.,;]|$)/u, read: (m) => { const age = readNumber(m[1].replace('-', ' ')); return age && age > 4 && age < 200 ? { part: 'age', es: 'Edad', en: 'Age', value: String(age), person: 3, sure: -0.1 } : null; } },
  { re: /\b(?:had\s+)?(?:gone|went)\s+(blind|bald|grey|gray|deaf|mute|lame)\b/u, read: (m) => { const [part, es, en] = STATES[{ blind: 'cieg', bald: 'calv', grey: 'can', gray: 'can', deaf: 'sord', mute: 'mud', lame: 'coj' }[m[1]]!]; return { part, es, en, value: m[1], person: 3 }; } },
  { re: new RegExp(`\\b(his|her|my|your|with|the)\\s+(?:(?:big|wide|pale|dark|light|bright)\\s+)?(${COLORS})\\s+(eyes|hair)\\b`, 'u'), read: (m) => ({ part: 'look', es: m[3] === 'eyes' ? 'Ojos' : 'Pelo', en: m[3] === 'eyes' ? 'Eyes' : 'Hair', value: m[2], kind: 'missing', person: PRONOUN[m[1]] ?? 3, gender: m[1] === 'her' ? 'feminine' : m[1] === 'his' ? 'masculine' : undefined }) },
];

export const UNREAL = /\b(?:son(?:o|aba|ando)|cre(?:ia|yo|ian|yeron)\s+que|temia\s+que|parecia\s+que|imagin\p{L}*|como si|ojala|quiza|quizas|tal vez|acaso|si\s+(?:se|le|me|te)\s+\p{L}+(?:ara|iera|ase|iese)|habria|podria|deberia|dreamt|dreamed|imagin\p{L}*|as if|maybe|perhaps|would have)\b/u;
export const DENIED = /\b(?:no|nunca|jamas|nadie|ni|sin|casi|tampoco|never|not|nobody|almost|without|nor)(?:\s+(?:se|le|me|te|lo|la|los|las|habia|ha|had|has|his|her))*\s*$/u;
export const BEFORE = /\b(?:de (?:nin[oa]|pequen[oa]|joven|chic[oa])|cuando era|en su juventud|en su infancia|(?:hacia|desde hacia|hace) (?:\p{L}+ )?anos|anos (?:atras|antes)|desde siempre|as a (?:child|boy|girl)|years (?:ago|before|earlier)|when (?:he|she) was)\b/u;

/** Words that say something, cut to their stem: enough to see that two descriptions talk of the same. */
export const stems = (text: string) => new Set((fold(text).match(/\p{L}{3,}|\d+/gu) ?? []).filter(word => !/^(?:con|los|las|una|unos|unas|del|por|que|sus|muy|mas|the|and|his|her|with|ano|anos|years?|old)$/.test(word)).map(word => /^\d/.test(word) ? word : word.replace(/(?:os|as|es|o|a|e|s)$/, '').slice(0, 6)));

/** What a finding is called: the part, the trait and what it says, in any order of words. */
export const findingKey = (part: TraitPart, trait: string, value: string) => `${part}:${fold(trait)}:${[...stems(value)].sort().join('-') || 'none'}`;

/** Whether the card already says it. */
export function covered(rows: readonly TraitRow[], found: { part: TraitPart; es: string; en: string; value: string }): { known: string | null; covered: boolean } {
  const names = [fold(found.es), fold(found.en)];
  const same = rows.filter(row => row.part === found.part && (names.includes(fold(row.trait)) || names.includes(fold(row.trait).replace(/e?s$/, '')) || names.some(name => name.replace(/e?s$/, '') === fold(row.trait))));
  const known = same.map(row => row.value).join('; ') || null;
  if (!found.value) return { known, covered: !same.length && !rows.some(row => row.part === found.part && names.some(name => fold(row.value).includes(name))) };
  if (found.part === 'age') { const age = known ? readNumber(known) : null; return { known, covered: age === readNumber(found.value) }; }
  if (found.value.startsWith('ya no es ')) return { known, covered: fold(known ?? '').includes(fold(found.value)) };
  const own = stems(`${found.es} ${found.en}`), wanted = new Set([...stems(found.value)].filter(word => !own.has(word))), said = stems(rows.filter(row => row.part === found.part || row.part === 'other').map(row => `${row.trait} ${row.value}`).join(' '));
  // «Un parche en el ojo» is not on a card because it speaks of the eyes: it has to speak of the patch.
  if (!same.length && found.part === 'look' && ![...own].some(word => said.has(word))) return { known, covered: false };
  if (!wanted.size) return { known, covered: same.length > 0 };
  const colors = colorsIn(found.value);
  if (colors.size && same.length && [...colorsIn(known ?? '')].some(color => colors.has(color))) return { known, covered: true };
  // «hasta la cintura» is not «hasta los hombros», however much the rest agrees.
  const reach = /\b(?:hasta|por|to|down to)\s+(?:la|el|los|las|the|her|his)\s+(\p{L}+)/u.exec(fold(found.value))?.[1];
  if (reach && same.length && [...stems(reach)].some(word => !said.has(word))) return { known, covered: false };
  const hits = [...wanted].filter(word => said.has(word)).length;
  return { known, covered: hits / wanted.size >= (same.length ? 0.5 : 0.75) };
}

interface Mention { id: string; at: number }
export interface DetectInput {
  chapters: ReadonlyArray<{ writingId: string; paragraphs: readonly ReadParagraph[]; narratorId?: string }>;
  characters: readonly VoiceCharacter[];
  /** What a card says at a point of the story. */
  cardAt: (characterId: string, point: StoryPoint) => readonly TraitRow[];
  /** The language each card is written in, to name the trait as the card does. */
  languageOf?: (characterId: string) => Lang;
}
export const MIN_CONFIDENCE = 0.6;
/** «Teo miró a» …: whoever comes next is the one being described. */
const LOOKED_AT = /\b(?:mir|observ|vio|vieron|encontr|reconoc|contempl|advirti|not|fij)\p{L}*[^.]{0,30}\ba\s+$/u;

export function findTraitChanges({ chapters, characters, cardAt, languageOf = () => 'es' }: DetectInput): TraitFinding[] {
  const names = nameIndex(characters), byId = new Map(characters.map(row => [row.id, row]));
  const searches = names.map(row => ({ id: row.characterId, re: new RegExp(`(?<![\\p{L}\\p{N}])${row.folded.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu') }));
  const mentions = (folded: string): Mention[] => {
    const taken: Array<[number, number]> = [], out: Mention[] = [];
    for (const { id, re } of searches) for (const hit of folded.matchAll(re)) {
      const start = hit.index, end = start + hit[0].length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      taken.push([start, end]); out.push({ id, at: start });
    }
    return out.sort((a, b) => a.at - b.at);
  };
  const suits = (id: string, gender?: VoiceGender) => { const own = byId.get(id)?.gender; return !gender || !own || own === 'neutral' || own === gender; };
  const out = new Map<string, TraitFinding>();

  for (const chapter of chapters) {
    const { paragraphs, writingId } = chapter;
    const folded = paragraphs.map(row => foldText(row.text));
    const named = folded.map(mentions);
    paragraphs.forEach((paragraph, index) => {
      if (folded[index].length !== paragraph.text.length) return;               // a letter that folds to two: the columns would lie
      for (const span of paragraph.spans) {
        const stretch = paragraph.text.slice(span.start, span.end);
        for (const cut of sentencesOf(stretch, 'es')) {
          const start = span.start + cut.start, end = span.start + cut.end, text = folded[index].slice(start, end), raw = paragraph.text.slice(start, end);
          if (text.length < 8) continue;
          for (const rule of RULES) {
            const match = rule.re.exec(text);
            if (!match || DENIED.test(text.slice(0, match.index)) || UNREAL.test(text.slice(0, match.index + match[0].length))) continue;
            const read = rule.read(match, (from, to) => raw.slice(from, to), `${index ? folded[index - 1].slice(-160) : ''} ${folded[index].slice(Math.max(0, start - 200), start)}`);
            if (!read) continue;
            const owner = whose({ read, match, index, start, end, speech: span.kind !== 'narration', paragraph });
            if (!owner || owner.sure + (read.sure ?? 0) < MIN_CONFIDENCE) continue;
            const lang = languageOf(owner.id), value = read.part === 'age' ? ageText(Number(read.value), lang) : read.value;
            const card = covered(cardAt(owner.id, { writingId }), { ...read, value });
            if (card.covered) continue;
            const before = BEFORE.test(text), trait = read[lang];
            const kind = read.kind === 'missing' ? (card.known && colorsIn(value).size && colorsIn(card.known).size ? 'differs' : 'missing') : 'changed';
            if (read.part === 'age' && card.known && (readNumber(card.known) ?? 0) > Number(read.value) && !before) continue;       // a birthday that is remembered
            const key = findingKey(read.part, trait, value), id = `${owner.id}:${key}`;
            if (out.has(id)) continue;                                            // said again later: the first time counts
            // Two rules on the same words: the one that says more.
            const twin = [...out.values()].find(row => row.characterId === owner.id && row.writingId === writingId && row.paragraph === index && row.column === start && row.trait === trait);
            if (twin) { if (value.length <= twin.value.length) continue; out.delete(twin.id); }
            out.set(id, { id, key, characterId: owner.id, writingId, paragraph: index, column: start, quote: raw.trim(), kind, part: read.part, trait, value, known: card.known, ...(before ? { before } : {}), confidence: Math.round((owner.sure + (read.sure ?? 0)) * 100) / 100 });
          }
        }
      }
    });

    interface Asked { read: Omit<Reading, 'at' | 'length'>; match: RegExpExecArray; index: number; start: number; end: number; speech: boolean; paragraph: ReadParagraph }
    function whose({ read, match, index, start, end, speech, paragraph }: Asked): { id: string; sure: number } | null {
      const line = paragraph.line, speaker = line?.speakerId && line.confidence >= MIN_CONFIDENCE ? line.speakerId : null;
      if (read.person === 1) { const id = speech ? speaker : chapter.narratorId; return id && suits(id, read.gender) ? { id, sure: speech ? 0.9 * Math.max(0.75, line!.confidence) : 0.85 } : null; }
      if (read.person === 2) {
        if (!speech) return null;
        const called = calledIn(paragraph.text, names).filter(id => id !== speaker && suits(id, read.gender));
        if (called.length === 1) return { id: called[0], sure: 0.88 };
        const others = new Set<string>();
        for (let at = Math.max(0, index - 3); at <= Math.min(paragraphs.length - 1, index + 2); at += 1) { const id = paragraphs[at].line?.speakerId; if (at !== index && id && id !== speaker) others.add(id); }
        const only = [...others].filter(id => suits(id, read.gender));
        if (speaker && only.length === 1) return { id: only[0], sure: 0.72 };
        const present = new Set([...named[index], ...(named[index + 1] ?? [])].map(row => row.id).filter(id => id !== speaker && suits(id, read.gender)));
        return speaker && !only.length && present.size === 1 ? { id: [...present][0], sure: 0.68 } : null;
      }
      // «el perro de Bruno cojeaba»: the dog; «la voz de Bruno», Bruno
      const lent = (row: Mention) => { const noun = /(?<![\p{L}])(?:el|la|los|las|un|una|su|al|del)\s+(\p{L}+)\s+de\s+(?:la\s+|el\s+)?$/u.exec(folded[index].slice(start, row.at))?.[1]; return !!noun && !traitWordIn(noun); };
      const here = named[index].filter(row => row.at >= start && row.at < end && suits(row.id, read.gender) && !(row.at < start + match.index && lent(row))), at = start + match.index, stop = at + match[0].length;
      const owned = here.find(row => row.at >= stop && /^\s+(?:de|del)\s+(?:la\s+|el\s+)?$/u.test(folded[index].slice(stop, row.at)));
      if (owned) return { id: owned.id, sure: 0.95 };
      const within = new Set(here.filter(row => row.at >= at && row.at < stop).map(row => row.id));
      if (within.size === 1) return { id: [...within][0], sure: 0.93 };
      const inside = here.filter(row => row.at < at);
      // «Nerea miró a Teo: se había cortado el pelo» may be either; the object of a verb of looking is the likely one.
      if (inside.length) {
        const last = inside[inside.length - 1], ids = new Set(inside.map(row => row.id));
        if (ids.size === 1) return { id: last.id, sure: 0.95 };
        const seen = LOOKED_AT.test(folded[index].slice(start, last.at));
        return { id: seen ? last.id : inside[0].id, sure: seen ? 0.8 : /[,:;]/.test(folded[index].slice(last.at, at)) ? 0.62 : 0.66 };
      }
      if (speech) return here.length === 1 ? { id: here[0].id, sure: 0.7 } : null;
      if (here.length === 1) return { id: here[0].id, sure: 0.82 };
      const pastHere = named[index].filter(row => row.at < start && suits(row.id, read.gender));
      if (pastHere.length) { const ids = [...new Set(pastHere.map(row => row.id))]; return ids.length === 1 ? { id: ids[0], sure: 0.85 } : { id: pastHere[pastHere.length - 1].id, sure: LOOKED_AT.test(folded[index].slice(0, pastHere[pastHere.length - 1].at)) ? 0.76 : 0.6 }; }
      if (speaker && suits(speaker, read.gender)) return { id: speaker, sure: 0.8 };
      const around = new Set<string>();
      for (let back = index - 1; back >= Math.max(0, index - 3); back -= 1) {
        for (const row of named[back]) if (suits(row.id, read.gender)) around.add(row.id);
        const id = paragraphs[back].line?.speakerId; if (id && suits(id, read.gender)) around.add(id);
        if (around.size) break;
      }
      if (around.size === 1) return { id: [...around][0], sure: 0.68 };
      const next = new Set(named[index].filter(row => row.at >= end && suits(row.id, read.gender)).map(row => row.id));
      return !around.size && next.size === 1 ? { id: [...next][0], sure: 0.64 } : null;
    }
  }
  return [...out.values()];
}

/** Names of the traits the lexicon knows, for a list to choose from. */
export const traitNames = (part: TraitPart, lang: Lang): string[] => [...new Set(TRAIT_WORDS.filter(row => row.part === part).map(row => row[lang]))];
