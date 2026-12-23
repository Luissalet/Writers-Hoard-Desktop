// How much a line sounds like somebody: their words, how long they go on, how
// they punctuate, whether they say tú or usted. Counted from their lines in the
// book and in the scene; no model takes part.
import { addressOf } from '../voice/profile';
import { wordsIn } from './text';
import { turnsOf } from './tree';
import type { Beat, Setup } from './types';

export interface Voice { words: Map<string, number>; total: number; lengths: number[]; marks: number[]; n: number; usted: number; tu: number }
const MARKS = [/[?¿]/, /[!¡]/, /…|\.{3}/, /,/, /^\P{L}*\p{Lu}?\p{L}+[.!?…]*$/u];
export function voiceFrom(lines: readonly string[]): Voice {
  const words = new Map<string, number>(), lengths: number[] = [], marks = MARKS.map(() => 0);
  let total = 0, usted = 0, tu = 0;
  for (const line of lines) {
    const list = wordsIn(line);
    for (const word of list) { words.set(word, (words.get(word) ?? 0) + 1); total++; }
    lengths.push(Math.log(1 + list.length));
    MARKS.forEach((mark, k) => { if (mark.test(line)) marks[k]++; });
    const address = addressOf(line);
    usted += address.usted; tu += address.tu + address.vos;
  }
  return { words, total, lengths, marks: marks.map((n) => (n + 1) / (lines.length + 2)), n: lines.length, usted, tu };
}
export function fits(line: string, voice: Voice, vocabulary: number): number {
  const list = wordsIn(line), mean = voice.lengths.reduce((a, b) => a + b, 0) / Math.max(1, voice.n);
  const sd = Math.max(0.35, Math.sqrt(voice.lengths.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, voice.n)));
  let score = 0;
  for (const word of list) score += Math.log(((voice.words.get(word) ?? 0) + 0.5) / (voice.total + 0.5 * vocabulary));
  score = score / Math.max(1, list.length) * Math.min(4, list.length);
  score -= 0.5 * ((Math.log(1 + list.length) - mean) / sd) ** 2 + Math.log(sd);
  MARKS.forEach((mark, k) => { score += Math.log(mark.test(line) ? voice.marks[k] : 1 - voice.marks[k]); });
  const address = addressOf(line);
  if (address.usted) score += Math.log((voice.usted + 0.5) / (voice.usted + voice.tu + 1));
  if (address.tu + address.vos) score += Math.log((voice.tu + 0.5) / (voice.usted + voice.tu + 1));
  return score;
}


/** Between the people of the scene, how clearly this line is theirs: 0 to 1, and one half when nothing tells. */
export function theirs(setup: Setup, path: readonly Beat[], roleId: string, line: string): number {
  if (wordsIn(line).length < 2) return 0.5;
  const said = turnsOf(path).filter((beat) => beat.says), cast = setup.roles.map((role) => ({ id: role.id, lines: [...role.speech.samples, ...said.filter((beat) => beat.role === role.id).map((beat) => beat.says!)] })).filter(({ lines }) => lines.length >= 2);
  if (cast.length < 2 || !cast.some(({ id }) => id === roleId)) return 0.5;
  const vocabulary = new Set(cast.flatMap(({ lines }) => lines.flatMap(wordsIn))).size;
  const scores = cast.map(({ id, lines }) => ({ id, at: fits(line, voiceFrom(lines), vocabulary) })), top = Math.max(...scores.map(({ at }) => at));
  const all = scores.reduce((sum, { at }) => sum + Math.exp(at - top), 0);
  return Math.exp(scores.find(({ id }) => id === roleId)!.at - top) / all;
}
