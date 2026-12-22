// Turns of phrase that give a machine away in narration, and what a game has
// already worn out. Counted, never hidden: the next page is told to avoid them.
// @ts-expect-error The shared module is plain JavaScript.
import { check } from '../../../../electron/vendor/hoard-commons/prose.js';
import { fold } from './text';
import type { Adventure, Lang, Page } from './types';

interface Finding { id: string; quote: string }
/** Measured by the family's own checker, as a page of a novel. */
export function vicesIn(text: string, lang: Lang): Array<{ name: string; quote: string }> {
  return (check(text, { genre: 'novel', lang, min: 'check' }) as { findings: Finding[] }).findings.map(({ id, quote }) => ({ name: id, quote }));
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
