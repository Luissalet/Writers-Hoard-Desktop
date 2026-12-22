// Turns of phrase that give a machine away in narration, and what a game has
// already worn out. Counted, never hidden: the next page is told to avoid them.
import { fold } from './text';
import type { Adventure, Lang, Page } from './types';

const VICES: Record<Lang, Array<[string, RegExp]>> = {
  es: [
    ['no era X, era Y', /\bno (?:era|es|fue|son|eran) [^.,;]{2,40}[,;.] ?(?:era|es|fue|sino|son|eran)\b/giu],
    ['algo en su…', /\balgo (?:en su|en la|en el|en aquel|parecido a|que no)\b/giu],
    ['el silencio que hace cosas', /\b(?:el|un) silencio (?:se|que|pes|llen|ca|era|cort|espes)/giu],
    ['el aliento contenido', /\b(?:contuvo|contiene|contenía|soltó|suelta|aguantó) (?:el aliento|la respiración|el aire)\b/giu],
    ['tragó saliva', /\btrag(?:ó|a|aba) saliva\b/giu],
    ['el corazón', /\bel corazón (?:le |se |me )?(?:lat|martill|dio un vuelco|golpe|encog|aceler)/giu],
    ['un escalofrío', /\bescalofrío/giu],
    ['como si el tiempo / el mundo', /\bcomo si (?:el tiempo|el mundo|el aire|la noche|todo)\b/giu],
    ['por un instante', /\bpor un (?:instante|momento|segundo)\b/giu],
    ['de repente', /\bde (?:repente|pronto)\b/giu],
    ['apenas un susurro', /\bapenas un (?:susurro|murmullo|hilo)\b/giu],
    ['una mezcla de', /\buna mezcla de\b/giu],
    ['no pudo evitar', /\bno (?:pudo|puede|podía) evitar\b/giu],
    ['se dio cuenta de que', /\bse (?:dio|da) cuenta de que\b/giu],
    ['miradas que se clavan', /\b(?:ojos|mirada) (?:se )?(?:clav|brill|perdid|cansad)/giu],
    ['esbozó una sonrisa', /\besboz(?:ó|a) (?:una|media)\b/giu],
    ['el eco', /\beco (?:de|del) (?:sus|los|las|la|el|su)\b/giu],
    ['había algo', /\bhabía algo\b/giu],
    ['dos puntos de efecto', /: (?:un|una) (?:advertencia|promesa|amenaza|confesión|despedida)\b/giu],
  ],
  en: [
    ["it wasn't X, it was Y", /\b(?:it|he|she|that|this) (?:was|is)(?:n't| not) [^.,;]{2,40}[,;.] ?(?:it|but) (?:was|is)?\b/giu],
    ['something in his…', /\bsomething (?:in (?:his|her|the|their)|like|about (?:him|her|the))\b/giu],
    ['silence that does things', /\b(?:the|a) silence (?:fell|stretched|hung|filled|settled|between|that|was)\b/giu],
    ['held breath', /\b(?:held|let out|released) (?:his|her|a|their|the) breath\b/giu],
    ['swallowed hard', /\bswallowed(?: hard)?\b/giu],
    ['the heart', /\bheart (?:pounded|raced|skipped|hammered|sank|leapt)\b/giu],
    ['a shiver', /\bshiver(?:ed)?\b/giu],
    ['as if time / the world', /\bas if (?:time|the world|the air|the night|everything)\b/giu],
    ['for a moment', /\bfor a (?:moment|second|heartbeat)\b/giu],
    ['suddenly', /\bsuddenly\b/giu],
    ['barely a whisper', /\bbarely (?:a whisper|audible|above)\b/giu],
    ['a mix of', /\ba (?:mix|mixture|blend) of\b/giu],
    ["couldn't help but", /\bcould(?:n't| not) help but\b/giu],
    ['realised that', /\breali[sz]ed that\b/giu],
    ['there was something', /\bthere was something\b/giu],
  ],
};

export function vicesIn(text: string, lang: Lang): Array<{ name: string; quote: string }> {
  return VICES[lang].flatMap(([name, pattern]) => [...text.matchAll(pattern)].map((hit) => ({ name, quote: hit[0] })));
}

const COMMON = new Set('que los las una unos con por para del como pero sin sobre entre hasta desde donde cuando esta este esto ese esa eso ella ellos ellas otra otro otras otros todo toda nada algo muy mas menos dos tres vez era fue son estaba habia tenia dijo dice hace hay cada casa mano manos puerta noche ahora aqui alli ya aun luego antes despues the and with from that this was were had has have his her their into over under then than but not one two said says out down back hand hands door night here there'.split(' '));

/** What the last pages have leaned on too much: repeated images, and the vices they fell into. */
export function spent(a: Adventure, pages: readonly Page[]): string[] {
  const recent = pages.slice(-5);
  const names = new Set([a.hero.name, ...a.people.map((row) => row.name), ...a.places.map((row) => row.name), ...a.things.map((row) => row.name)].flatMap((name) => fold(name).split(' ')));
  const seenIn = new Map<string, number>();
  for (const page of recent) for (const word of new Set(fold(page.text).split(' '))) if (word.length > 4 && !COMMON.has(word) && !names.has(word)) seenIn.set(word, (seenIn.get(word) ?? 0) + 1);
  const tired = [...seenIn].filter(([, count]) => count >= 3).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([word]) => word);
  const original = recent.map((page) => page.text).join(' ').split(/[^\p{L}]+/u);
  const spelled = tired.map((word) => original.find((item) => fold(item) === word) ?? word);
  const habits = [...new Set(recent.slice(-3).flatMap((page) => vicesIn(page.text, a.style.lang).map((hit) => `«${hit.quote}»`)))].slice(0, 5);
  return [...habits, ...spelled];
}
