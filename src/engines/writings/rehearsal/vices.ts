// What gives away a machine writing dialogue. The list itself is the family's,
// shared with every app that has something written: a line and a gesture are two
// of the kinds of text it knows. Here it takes the shape the rehearsal needs, with
// what only makes sense while a scene is being played.
import { STOCK, STOCK_DEEDS } from './stock';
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
const read = (rows: (typeof STOCK)[Lang]) => rows.map(([id, weight, words]) => ({ id, weight, at: whole(words) }));
const EXTRA = { says: { es: read(STOCK.es), en: read(STOCK.en) }, does: { es: read(STOCK_DEEDS.es), en: read(STOCK_DEEDS.en) } };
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
  for (const { id, weight, at } of EXTRA[part][lang]) for (const match of folded.matchAll(at)) add(id, weight, match.index, match.index + match[0].length);
  for (const phrase of own) {
    const wanted = fold(phrase.trim());
    if (wanted.length < 2) continue;
    for (let at = folded.indexOf(wanted); at >= 0; at = folded.indexOf(wanted, at + wanted.length)) add('mine', 3, at, at + wanted.length);
  }
  return out.sort((a, b) => a.start - b.start);
}
