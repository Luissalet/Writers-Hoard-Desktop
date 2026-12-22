// The words of a description: which part of a card a field belongs to, and which
// trait a phrase of an appearance talks about, in Spanish and in English.
import type { TraitPart } from './types';

export const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const FIELD_PARTS: Array<[TraitPart, RegExp]> = [
  ['age', /^(age|edad|anos|years)$/],
  ['clothes', /^(cloth|outfit|ropa|vestuario|vestimenta|atuendo|indumentaria|armor|armadura|uniform)/],
  ['voice', /^(voice|voz|speech|habla|como habla|forma de hablar|accent|acento|manner of speaking)/],
  ['temper', /^(personality|personalidad|caracter|temperament|temper|flaws?$|defecto|virtu|humor|miedos?$|fears?$|manias?$)/],
  ['role', /^(role|rol|papel|occupation|ocupacion|oficio|profesion|job|rango|rank|cargo|titulo|title$|puesto|trabajo)/],
  ['look', /^(physical|appearance|look|aspect|fisic|descripcion fisica|hair|pelo|cabello|eyes?$|ojos?$|height|altura|estatura|build|complexi|constitucion|skin|piel|species|especie|raza|race$|scar|cicatri|weight|peso|face|cara|rostro|rasgos|barba|beard|tatuaje|tattoo|marcas?$|gender|genero|sex|sexo)/],
];
const PLACE_PARTS: Array<[TraitPart, RegExp]> = [
  ['mood', /^(climate|clima|mood|ambiente|atmosphere|atmosfera|population|poblacion|inhabitants|habitantes|olor|smell|sonido|sound)/],
  ['layout', /^(region|geography|geografia|layout|distribucion|plano|territory|territorio|size|tamano|superficie)/],
  ['look', /^(estado$|state$|condition|condicion|notable|rasgos|appearance|aspect|look|descripcion|architecture|arquitectura|material|color)/],
];
const ITEM_PARTS: Array<[TraitPart, RegExp]> = [
  ['look', /^(type|tipo|material|appearance|aspect|look|color|size|tamano|peso|weight|forma|estado|condition|propert|propiedad)/],
];

/** The part a field of a card belongs to. */
export function partOfField(key: string, cardType: string): TraitPart {
  const name = fold(key.replace(/([a-z])([A-Z])/g, '$1 $2'));
  const table = cardType === 'character' ? FIELD_PARTS : cardType === 'location' ? PLACE_PARTS : ITEM_PARTS;
  return table.find(([, test]) => test.test(name))?.[0] ?? 'other';
}
export const isGenderField = (key: string) => /^(gender|genero|sex|sexo)$/.test(fold(key));
/** Fields that describe several traits at once and are read phrase by phrase. */
export const isAppearanceField = (key: string) => /^(physical ?description|appearance|look|aspecto( fisico)?|descripcion fisica|fisico|rasgos)$/.test(fold(key.replace(/([a-z])([A-Z])/g, '$1 $2')));

export interface TraitWord { es: string; en: string; part: TraitPart; word: RegExp; /** Says more than the place it is on: a scar on the eyebrow is a scar. */ mark?: boolean; plural?: boolean }
const w = (es: string, en: string, source: string, more: Partial<TraitWord> = {}): TraitWord => ({ es, en, part: 'look', word: new RegExp(`(?<![\\p{L}])(?:${source})(?![\\p{L}])`, 'u'), ...more });

/** In the order they are looked for: marks first. Matched on folded text. */
export const TRAIT_WORDS: TraitWord[] = [
  w('Cicatriz', 'Scar', 'cicatri(?:z|ces)|costuron(?:es)?|scars?', { mark: true }),
  w('Tatuaje', 'Tattoo', 'tatuajes?|tattoos?', { mark: true }),
  w('Quemadura', 'Burn', 'quemaduras?|burns?', { mark: true }),
  w('Lunar', 'Mole', 'lunar(?:es)?|moles?|birthmarks?|marca de nacimiento', { mark: true }),
  w('Pecas', 'Freckles', 'pecas|pecos[oa]|freckles|freckled', { mark: true, plural: true }),
  w('Parche', 'Eyepatch', 'parche|eye ?patch', { mark: true }),
  w('Gafas', 'Glasses', 'gafas|lentes|anteojos|glasses|spectacles', { mark: true, plural: true }),
  w('Bastón', 'Cane', 'baston|muletas?|cane|crutch(?:es)?', { mark: true }),
  w('Prótesis', 'Prosthesis', 'protesis|garfio|prosthetic|prosthesis', { mark: true }),
  w('Cuernos', 'Horns', 'cuernos?|horns?', { mark: true, plural: true }),
  w('Cola', 'Tail', 'cola|tail', { mark: true }),
  w('Alas', 'Wings', 'alas|wings?', { mark: true, plural: true }),
  w('Barba', 'Beard', 'barba|perilla|beard|goatee|stubble'),
  w('Bigote', 'Moustache', 'bigotes?|moustache|mustache'),
  w('Pelo', 'Hair', 'pelo|cabellos?|melena|cabellera|flequillo|trenzas?|coletas?|mono|rizos|canas|calv[oa]|rubi[oa]|pelirroj[oa]|hair|haired|curls|braids?|ponytail|bald|blond|blonde|redhead'),
  w('Ojos', 'Eyes', 'ojos?|mirada|eyes?|eyed|gaze', { plural: true }),
  w('Cejas', 'Eyebrows', 'cejas?|eyebrows?', { plural: true }),
  w('Nariz', 'Nose', 'nariz|nose'),
  w('Boca', 'Mouth', 'boca|labios?|mouth|lips?'),
  w('Dientes', 'Teeth', 'dientes?|colmillos?|tooth|teeth|fangs?', { plural: true }),
  w('Orejas', 'Ears', 'orejas?|ears?', { plural: true }),
  w('Piel', 'Skin', 'piel|tez|cutis|skin|complexion'),
  w('Rostro', 'Face', 'cara|rostro|facciones|pomulos|mandibula|barbilla|menton|frente|mejillas?|face|jaw|chin|cheekbones|cheeks?|forehead'),
  w('Manos', 'Hands', 'manos?|dedos?|unas?|hands?|fingers?|nails?', { plural: true }),
  w('Brazos', 'Arms', 'brazos?|hombros?|arms?|shoulders?', { plural: true }),
  w('Piernas', 'Legs', 'piernas?|pies?|rodillas?|legs?|feet|foot|knees?', { plural: true }),
  w('Espalda', 'Back', 'espaldas?|back'),
  w('Andares', 'Gait', 'cojera|cojea|andar(?:es)?|paso|limps?|gait'),
  w('Constitución', 'Build', 'alt[oa]|baj[oa]|baj(?:ito|ita)|delgad[oa]s?|flac[oa]|gord[oa]|corpulent[oa]|robust[oa]|esbelt[oa]|menud[oa]|fornid[oa]|musculos[oa]|fuerte|atletic[oa]|enjut[oa]|encorvad[oa]|estatura|complexion|constitucion|altura|metros?|cm|tall|short|thin|slim|slender|stocky|heavy|broad|lean|muscular|petite|build|height'),
  w('Ropa', 'Clothes', 'ropa|abrigo|chaqueta|cazadora|vestido|traje|uniforme|camisa|camiseta|falda|pantalon(?:es)?|vaqueros|botas|zapatos|capa|sombrero|gorra|bufanda|guantes|corbata|tunica|armadura|coat|jacket|dress|suit|uniform|shirt|skirt|trousers|jeans|boots|shoes|cloak|cape|hat|cap|scarf|gloves|tie|robe|armou?r', { part: 'clothes' }),
  w('Voz', 'Voice', 'voz|acento|voice|accent', { part: 'voice' }),
];

/** The trait a phrase talks about: a mark before the place it is on, else the first one named. */
export function traitWordIn(phrase: string): { word: TraitWord; at: number; length: number } | null {
  const text = fold(phrase);
  let best: { word: TraitWord; at: number; length: number } | null = null;
  for (const word of TRAIT_WORDS) {
    const hit = word.word.exec(text);
    if (!hit) continue;
    if (word.mark) return { word, at: hit.index, length: hit[0].length };
    if (!best || hit.index < best.at) best = { word, at: hit.index, length: hit[0].length };
  }
  return best;
}

const LEAD = /^(?:(?:y|e|con|de|del|tiene|lleva|luce|es|era|un|una|unos|unas|el|la|los|las|su|sus|muy|and|with|has|he|she|is|a|an|the|his|her|of|wears|wearing)\s+)+/iu;
/** Words that are the description itself, not only the place it is on. */
const SELF = /^(?:canas|calv[oa]|rubi[oa]|pelirroj[oa]|pecos[oa]|freckled|bald|blond|blonde|redhead|cojea|limps?|melena|trenzas?|coletas?|mono|rizos|flequillo|cabellera|braids?|ponytail|curls|perilla|goatee|stubble|garfio|muletas?|crutch(?:es)?|colmillos?|fangs?|cojera|costuron(?:es)?)$/u;

/** «Alta, de ojos verdes y pelo negro hasta los hombros» → Constitución: Alta · Ojos: verdes · Pelo: negro hasta los hombros. */
export function splitAppearance(text: string, lang: 'es' | 'en' = 'es'): Array<{ part: TraitPart; trait: string; value: string }> {
  const out = new Map<string, { part: TraitPart; trait: string; value: string }>();
  const nouns = TRAIT_WORDS.filter(row => row.es !== 'Constitución');
  const phrases = text.split(/[.;,\n]+/).flatMap(piece => {
    // «ojos verdes y pelo negro» are two traits; «largo y rizado» is one.
    const bits = piece.split(/\s+(?:y|e|and)\s+/iu), joined: string[] = [];
    for (const bit of bits) {
      if (joined.length && !nouns.some(row => row.word.test(fold(bit)))) joined[joined.length - 1] += ` ${lang === 'es' ? 'y' : 'and'} ${bit}`;
      else joined.push(bit);
    }
    return joined;
  }).map(piece => piece.trim()).filter(Boolean);
  let last: { part: TraitPart; trait: string; value: string } | null = null;
  for (const phrase of phrases) {
    const hit = traitWordIn(phrase);
    let part: TraitPart = 'look', trait: string, value: string;
    if (hit) {
      ({ part } = hit.word); trait = hit.word[lang];
      const whole = phrase.normalize('NFC'), folded = fold(whole);
      // The accents fold to nothing, so the columns are the same as long as the length is.
      const cut = folded.length === whole.length && hit.word.es !== 'Constitución' && !SELF.test(folded.slice(hit.at, hit.at + hit.length));
      const before = cut ? whole.slice(0, hit.at).replace(LEAD, '') : whole, after = cut ? whole.slice(hit.at + hit.length) : '';
      value = `${before.replace(/\s+(?:de|con|un|una|el|la|los|las|su|sus|with|a|an|the|and|y)\s*$/iu, '').replace(LEAD, '')} ${after}`.replace(/\s+/g, ' ').trim();
      if (/^(?:de|con|un|una|el|la|los|las|a|an|the|with|and|y|tiene|has)$/iu.test(value)) value = '';
    } else if (last && phrase.split(/\s+/).length <= 4) { last.value = `${last.value}, ${phrase}`; continue; }
    else { trait = lang === 'es' ? 'Aspecto' : 'Look'; value = phrase; }
    value = value || (lang === 'es' ? 'sí' : 'yes');
    const known = out.get(trait);
    if (known) { known.value = `${known.value}; ${value}`; last = known; } else { last = { part, trait, value }; out.set(trait, last); }
  }
  return [...out.values()].map(row => ({ ...row, value: row.value.slice(0, 400) }));
}
