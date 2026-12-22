// What colours a passage, for leafing through the drawer: its tone, its way of
// telling, who is in it and where. Read from its words each time, so a character
// renamed today finds what was cut a year ago. Pure.

import { plain, tokensOf, type Block } from './text';

export const TONES = ['tension', 'tenderness', 'humour', 'sadness', 'fear', 'anger', 'calm', 'desire'] as const;
export type Tone = typeof TONES[number];
export type Manner = 'dialogue' | 'description' | 'narration';

/** Beginnings of words. A `=` closes the word: it has to be exactly that one. */
const SIGNS: Record<Tone, string> = {
  tension: 'amenaz pistol revolver escopet cuchillo navaja disparo disparar sangr golpe= golpes= persegu huy= huyo huir huyeron corrio corrieron peligr sirena acech empuj alarma trampa rehen cerradur apret contuvo tenso tensa tension vigila apunto apuntab patrulla escond delat | threat gun= guns= pistol knife blood shot= fired chase chasing ran= fled danger grip siren alarm trap hostage tense tension aimed hide= hid= hiding',
  tenderness: 'caric abraz arrop mejilla carino dulce dulzur mimo cuna= regazo acunar consol ternura tierno tierna beso= besos= besaba despein manta= suavemente cuido cuidab trenza peinab | caress embrac hug= hugged cheek tender gentle gently cradl lap= comfort sooth blanket kissed sweet',
  humour: 'risa risas= rio= rieron carcajad broma chiste ridicul absurd payas gracia= gracioso burl guin= guino sorna ironia disparat bobada tonteria peluca | laugh joke jokes ridicul absurd silly funny grin grinned mock wink prank nonsense',
  sadness: 'llor lagrim pena= triste tristez ausenc funeral entierro ataud viud duelo= luto= murio muert despedi soledad anoranz nostalg llanto sollozo tumba cementerio cenizas | cried crying weep wept tear= tears= sad= sadness sorrow absence funeral coffin widow mourn grief died= dead= farewell lonely loneliness grave= ashes',
  fear: 'miedo temor terror panico tembl escalofr pesadill pavor susto asusta espant aterr crujid helado= sombra= sombras= oscuridad aullid fantasma acurruc grito= | fear afraid terror panic trembl shiver nightmare dread scare fright creak shadow= shadows= darkness howl ghost scream',
  anger: 'rabia ira= furi odio= odia odiab maldi cabron mierda puneta= punetazo insult portazo escupi asco= harto= harta= imbecil desprecio enfad colera gritaba | rage fury furious hate hated damn curse bastard fist= slammed spat= disgust idiot contempt angry anger yelled',
  calm: 'calma sosieg paz= brisa jardin tarde= lentamente despacio siesta tibi tibia serena sereno remanso olas= orilla mecia balance silencioso amanec atardec huerto higuera descans | calm peace= quiet breeze garden slowly nap= mild serene waves= shore rocking still= dawn dusk orchard rested',
  desire: 'desnud desead deseo= deseab muslo cadera labio= labios= jadeo gemid lengua= nuca= desabroch seduc escote excit sabana | naked nude desire thigh hip= hips= lips= gasp moan tongue= nape unbutton seduc arous sheets=',
};
interface Sign { text: string; whole: boolean; tone: Tone }
// By their first four letters, so a book's worth of passages is read in a blink.
const signs = new Map<string, Sign[]>();
for (const tone of TONES) for (const word of SIGNS[tone].split(/[\s|]+/)) {
  if (word.length < 4) continue;
  const text = word.replace(/=$/, ''), key = text.slice(0, 3), list = signs.get(key);
  const sign = { text, whole: word.endsWith('='), tone };
  if (list) list.push(sign); else signs.set(key, [sign]);
}
const PHRASES: Record<string, Tone> = { 'echaba de menos': 'sadness', 'echo de menos': 'sadness', 'hijo de puta': 'anger', 'me cago en': 'anger', 'contuvo el aliento': 'tension', 'held his breath': 'tension', 'held her breath': 'tension', 'a carcajadas': 'humour', 'en la frente': 'tenderness', 'on the forehead': 'tenderness', 'no le llegaba la camisa': 'fear', 'fed up': 'anger' };

export function toneOf(text: string): Tone | null {
  const flat = ` ${plain(text)} `, tokens = tokensOf(text), scores = new Map<Tone, number>();
  if (tokens.length < 5) return null;
  for (const [phrase, tone] of Object.entries(PHRASES)) if (flat.includes(` ${phrase} `)) scores.set(tone, (scores.get(tone) ?? 0) + 2);
  const bag = new Set(tokens);
  for (const token of bag) {
    const told = new Set((signs.get(token.slice(0, 3)) ?? []).filter(sign => sign.whole ? token === sign.text : token.startsWith(sign.text)).map(sign => sign.tone));
    for (const tone of told) scores.set(tone, (scores.get(tone) ?? 0) + 1);
  }
  const [first, second] = [...scores].sort((a, b) => b[1] - a[1]);
  if (!first) return null;
  // One word is enough in a line and nothing in a page.
  if (first[1] < Math.max(1, Math.log2(tokens.length / 12)) || (second && second[1] === first[1])) return null;
  return first[0];
}

const STILL = /^(?:era|eran|estaba|estaban|habia|habian|parecia|parecian|tenia|tenian|olia|sonaba|was|were|had|seemed|looked|smelled|stood|lay)$|(?:aba|aban|ian)$/;
export function mannerOf(blocks: ReadonlyArray<Pick<Block, 't'>>): Manner {
  const spoken = blocks.filter(block => /^\s*(?:[—―–-]|[“"«])/u.test(block.t)).length;
  if (spoken >= Math.max(1, blocks.length / 2)) return 'dialogue';
  const tokens = tokensOf(blocks.map(block => block.t).join(' ')), still = tokens.filter(token => STILL.test(token)).length;
  return tokens.length && still / tokens.length >= 0.07 ? 'description' : 'narration';
}

export interface Named { id: string; kind: 'character' | 'place'; name: string; aliases: string[] }
export interface Finder { find(text: string): string[] }
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SMALL = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'the', 'of', 'don', 'dona', 'san', 'santa', 'sr', 'sra']);

/** Finds the people and places of the book in a text. A first name is enough while only one of them has it. */
export function finderOf(named: readonly Named[]): Finder {
  const owners = new Map<string, Set<string>>();
  const claim = (word: string, id: string) => { const key = word.trim(); if (key.length < 2) return; const set = owners.get(key); if (set) set.add(id); else owners.set(key, new Set([id])); };
  for (const { id, kind, name, aliases } of named) {
    for (const full of [name, ...aliases]) claim(full, id);
    if (kind === 'character') for (const part of name.split(/\s+/)) if (part.length > 2 && !SMALL.has(plain(part))) claim(part, id);
  }
  const words = [...owners].filter(([, ids]) => ids.size === 1).map(([word]) => word).sort((a, b) => b.length - a.length);
  if (!words.length) return { find: () => [] };
  // Proper names keep their capital: «clara» is not Clara.
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  return { find: text => [...new Set([...text.matchAll(pattern)].map(found => [...owners.get(found[0])!][0]))] };
}
