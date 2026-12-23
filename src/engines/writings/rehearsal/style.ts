// How this author narrates, in figures a model can follow and a program can
// check: length of sentences and paragraphs, how much is said and how it is
// tagged, person and tense. Read from the chapter itself.
import { foldText, splitParagraph } from '../voice/dialogue';
import { sentences, wordsIn } from './text';
import type { Lang, Teller } from './types';

export interface NarrationStyle {
  words: number;
  /** Words per sentence of narration. */
  sentence: number;
  spread: number;
  /** Words per paragraph of narration. */
  paragraph: number;
  /** Share of the words that somebody says. */
  spoken: number;
  /** Share of the lines that carry a tag or an action beside them. */
  tagged: number;
  verbs: string[];
  /** Per hundred words. */
  adverbs: number;
  similes: number;
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const TAGS = /(?<!\p{L})(dijo|dije|dice|digo|pregunto|pregunte|pregunta|contesto|respondio|repitio|anadio|insistio|grito|susurro|murmuro|said|says|asked|asks|answered|replied|whispered|told)(?!\p{L})/gu;

export function styleOf(text: string): NarrationStyle {
  const told: string[] = [], paragraphs: number[] = [];
  let said = 0, lines = 0, tagged = 0;
  const verbs = new Map<string, number>();
  for (const paragraph of text.split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
    const split = splitParagraph(paragraph);
    const narration = split ? split.narration : paragraph;
    if (split) {
      lines++;
      said += wordsIn(split.speech.join(' ')).length;
      if (narration) tagged++;
      for (const [verb] of foldText(narration).matchAll(TAGS)) verbs.set(verb, (verbs.get(verb) ?? 0) + 1);
    } else paragraphs.push(wordsIn(paragraph).length);
    if (narration) told.push(narration);
  }
  const lengths = told.flatMap(sentences).map((s) => wordsIn(s).length).filter(Boolean), m = mean(lengths), words = lengths.reduce((a, b) => a + b, 0);
  const all = foldText(told.join(' '));
  const per100 = (pattern: RegExp) => words ? round((all.match(pattern)?.length ?? 0) * 100 / words) : 0;
  return {
    words, sentence: round(m, 1), spread: round(Math.sqrt(mean(lengths.map((x) => (x - m) ** 2))), 1), paragraph: Math.round(mean(paragraphs)),
    spoken: round(said / Math.max(1, said + words)), tagged: round(tagged / Math.max(1, lines)), verbs: [...verbs].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([verb]) => verb),
    adverbs: per100(/\p{L}{4,}mente(?!\p{L})|\p{L}{4,}ly(?!\p{L})/gu), similes: per100(/como si|como un|as if|as though|like an? /gu),
  };
}

/** The figures in words, for the narrator. Empty when there is too little to go by. */
export function styleInWords(style: NarrationStyle, lang: Lang): string {
  if (style.words < 80) return '';
  const low = Math.max(1, Math.round(style.sentence - style.spread)), high = Math.round(style.sentence + style.spread), es = lang === 'es';
  const accents: Record<string, string> = { pregunto: 'preguntó', pregunte: 'pregunté', contesto: 'contestó', respondio: 'respondió', repitio: 'repitió', anadio: 'añadió', insistio: 'insistió', grito: 'gritó', susurro: 'susurró', murmuro: 'murmuró' };
  const verbs = style.verbs.map((verb) => `«${accents[verb] ?? verb}»`).join(', ');
  return [
    es ? `frases de unas ${Math.round(style.sentence)} palabras, casi todas entre ${low} y ${high}` : `sentences of about ${Math.round(style.sentence)} words, most between ${low} and ${high}`,
    style.paragraph ? es ? `párrafos de unas ${style.paragraph}` : `paragraphs of about ${style.paragraph}` : '',
    style.spoken > 0.05 ? es ? `${Math.round((1 - style.tagged) * 100)} de cada 100 réplicas van solas, sin acotación` : `${Math.round((1 - style.tagged) * 100)} of every 100 lines stand alone, untagged` : '',
    verbs ? es ? `para decir quién habla, ${verbs}` : `to say who speaks, ${verbs}` : '',
    style.adverbs < 0.35 ? es ? 'casi ningún adverbio en -mente' : 'hardly any adverbs in -ly' : '',
    style.similes < 0.25 ? es ? 'casi ninguna comparación' : 'hardly any similes' : '',
  ].filter(Boolean).join('; ') + '.';
}

export interface StyleGap { trait: 'sentence' | 'spread' | 'paragraph' | 'tagged' | 'adverbs' | 'similes'; theirs: number; here: number; off: number }
/** How far a text is from that way of narrating, 0 to 1, trait by trait. */
export function styleGap(text: string, theirs: NarrationStyle): { total: number; traits: StyleGap[] } {
  const here = styleOf(text);
  const ratio = (a: number, b: number, floor: number) => Math.min(1, Math.abs(Math.log((a + floor) / (b + floor))) / Math.log(2.5));
  const traits: StyleGap[] = [
    { trait: 'sentence', theirs: theirs.sentence, here: here.sentence, off: ratio(here.sentence, theirs.sentence, 1) },
    { trait: 'spread', theirs: theirs.spread, here: here.spread, off: ratio(here.spread, theirs.spread, 2) },
    { trait: 'tagged', theirs: theirs.tagged, here: here.tagged, off: Math.min(1, Math.abs(here.tagged - theirs.tagged) / 0.6) },
    { trait: 'adverbs', theirs: theirs.adverbs, here: here.adverbs, off: Math.min(1, Math.max(0, here.adverbs - theirs.adverbs) / 1.5) },
    { trait: 'similes', theirs: theirs.similes, here: here.similes, off: Math.min(1, Math.max(0, here.similes - theirs.similes) / 1.2) },
  ];
  return { total: round(mean(traits.map(({ off }) => off))), traits: traits.map((row) => ({ ...row, off: round(row.off) })) };
}

const FIRST = { es: /(?<!\p{L})(?:yo|conmigo|dije|fui|tuve|hice|pense|supe|quise|estuve|mire|oi|sali|entre|volvi|me (?:di|fui|quede|sente|levante|puse|acerque))(?!\p{L})/gu, en: /(?<!\p{L})(?:i|me|my|mine|myself)(?!\p{L})/gu };
const PAST = { es: /(?<!\p{L})(?:era|habia|estaba|fue|dijo|tenia|hizo|miro|podia|parecia|llevaba|entro|salio|dejo|quedo|sabia|queria|iba|abrio|cerro|puso|volvio)(?!\p{L})/gu, en: /(?<!\p{L})(?:was|were|had|said|did|went|looked|came|took|put|turned|stood|sat|knew|left|opened|closed)(?!\p{L})/gu };
const PRESENT = { es: /(?<!\p{L})(?:es|ha|hay|esta|dice|tiene|hace|mira|puede|parece|lleva|entra|sale|deja|queda|sabe|quiere|va|abre|cierra|pone|vuelve)(?!\p{L})/gu, en: /(?<!\p{L})(?:is|are|has|says|does|goes|looks|comes|takes|puts|turns|stands|sits|knows|leaves|opens|closes)(?!\p{L})/gu };

/** Person and tense of the narration. */
export function tellerOf(text: string, lang: Lang): Pick<Teller, 'person' | 'tense'> {
  const told = foldText(text.split(/\n+/).map((p) => { const split = splitParagraph(p); return split ? split.narration : p; }).join(' '));
  const count = (pattern: RegExp) => told.match(pattern)?.length ?? 0, words = Math.max(1, wordsIn(told).length);
  return { person: count(FIRST[lang]) / words > (lang === 'es' ? 0.006 : 0.015) ? 'first' : 'third', tense: count(PRESENT[lang]) > count(PAST[lang]) * 1.4 ? 'present' : 'past' };
}
