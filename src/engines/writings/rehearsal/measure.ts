// What a take is worth, in figures: whether you can tell who speaks without
// tags, whether anybody knew more than they could, how much repeats, how it
// breathes, and how different it is from the other takes.
import { addressOf } from '../voice/profile';
import { alike } from './engine';
import { fold, grams, jaccard, meaning, wordsIn } from './text';
import { forkOf, pathTo, turnsOf } from './tree';
import type { Beat, Setup } from './types';
import { slipsIn } from './wall';

export interface TakeFigures {
  turns: number;
  words: number;
  /** Share of turns in which nobody says anything. */
  silent: number;
  /** Lines somebody cuts short. */
  cutIns: number;
  /** Of the questions asked, share answered straight. */
  answered: number | null;
  /** Longest run of lines going back and forth without a break. */
  pingPong: number;
  /** Words per line, each character's median. */
  lengths: Record<string, number>;
  /** How often a reader without tags names who speaks, and what guessing would give. */
  blind: { accuracy: number; judged: number; chance: number; missed: string[] } | null;
  /** Lines in which somebody knows more than they could. */
  leaks: Array<{ beatId: string; words: string }>;
  /** Share of lines that repeat four words in a row of an earlier one. */
  repeated: number;
  /** Lines and gestures the reader sent back. */
  returned: number;
}

const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) / 100 : 0);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

interface Voice { words: Map<string, number>; total: number; lengths: number[]; marks: number[]; n: number; usted: number; tu: number }
const MARKS = [/[?¿]/, /[!¡]/, /…|\.{3}/, /,/, /^\P{L}*\p{Lu}?\p{L}+[.!?…]*$/u];
function voiceFrom(lines: readonly string[]): Voice {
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
function fits(line: string, voice: Voice, vocabulary: number): number {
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

/**
 * A reader who has the characters' lines from the book and the rest of the take,
 * and has to say whose each line is. The line judged is never among them.
 */
export function blindTest(setup: Setup, lines: ReadonlyArray<{ id: string; role: string; text: string }>): TakeFigures['blind'] {
  const cast = setup.roles.filter((role) => lines.filter((line) => line.role === role.id).length >= 2);
  const judged = lines.filter((line) => cast.some(({ id }) => id === line.role) && wordsIn(line.text).length >= 2);
  if (cast.length < 2 || judged.length < 4) return null;
  const vocabulary = new Set([...lines.flatMap(({ text }) => wordsIn(text)), ...cast.flatMap((role) => role.speech.samples.flatMap(wordsIn))]).size;
  const missed: string[] = [];
  let right = 0;
  const known = new Map(cast.map((role) => [role.id, [...role.speech.samples.map((text) => ({ id: '', text })), ...lines.filter((line) => line.role === role.id)]]));
  // Every voice is cut to the same size: with fewer words to go by, the one the line was taken out of would win by default.
  const size = Math.max(1, Math.min(...[...known.values()].map((list) => list.length)) - 1);
  const evenly = <T>(list: readonly T[]): T[] => list.length <= size ? [...list] : Array.from({ length: size }, (_, k) => list[Math.floor((k * list.length) / size)]);
  for (const line of judged) {
    const ranked = cast.map((role) => ({ id: role.id, at: fits(line.text, voiceFrom(evenly(known.get(role.id)!.filter(({ id }) => id !== line.id)).map(({ text }) => text)), vocabulary) })).sort((a, b) => b.at - a.at);
    if (ranked[0].id === line.role) right++; else missed.push(line.id);
  }
  return { accuracy: share(right, judged.length), judged: judged.length, chance: share(1, cast.length), missed };
}

const YESNO = /^(?:si|no|claro|que va|para nada|nada|porque|pues (?:si|no|porque)|bueno,? (?:si|no)|yes|no|yeah|nope|because|of course|sure)(?!\p{L})/u;

export function figuresOf(setup: Setup, path: readonly Beat[]): TakeFigures {
  const turns = turnsOf(path), said = turns.filter((beat) => beat.says);
  let questions = 0, answered = 0, run = 0, pingPong = 0, repeated = 0;
  const seen = new Set<string>();
  turns.forEach((beat, k) => {
    const next = turns[k + 1];
    if (beat.says && /\?\s*$/.test(beat.says) && next && next.role !== beat.role) {
      questions++;
      if (next.says && (YESNO.test(fold(next.says)) || meaning(next.says).some((stem) => meaning(beat.says!).includes(stem)))) answered++;
    }
    const previous = turns[k - 1];
    run = beat.says && previous?.says && previous.role !== beat.role && previous.unsaid === undefined ? run + 1 : beat.says ? 1 : 0;
    pingPong = Math.max(pingPong, run);
    const mine = grams(wordsIn(beat.says ?? ''), 4).filter((gram) => meaning(gram).length);
    if (mine.some((gram) => seen.has(gram))) repeated++;
    for (const gram of mine) seen.add(gram);
  });
  const leaks = turns.flatMap((beat) => {
    if (!beat.says || !beat.role) return [];
    const before = path.slice(0, path.indexOf(beat));
    return slipsIn(beat.says, setup, before, beat.role).slice(0, 1).map(({ words }) => ({ beatId: beat.id, words }));
  });
  return {
    turns: turns.length, words: said.reduce((sum, beat) => sum + wordsIn(beat.says!).length, 0), silent: share(turns.length - said.length, turns.length), cutIns: turns.filter((beat) => beat.unsaid !== undefined).length,
    answered: questions ? share(answered, questions) : null, pingPong,
    lengths: Object.fromEntries(setup.roles.map((role) => [role.id, median(said.filter((beat) => beat.role === role.id).map((beat) => wordsIn(beat.says!).length))])),
    blind: blindTest(setup, said.map((beat) => ({ id: beat.id, role: beat.role!, text: beat.says! }))),
    leaks, repeated: share(repeated, said.length), returned: turns.reduce((sum, beat) => sum + (beat.returned?.length ?? 0), 0),
  };
}

/** How different two takes are from where they part, 0 the same, 1 nothing in common. Null while either has too little of its own. */
export function apart(beats: readonly Beat[], a: string | null, b: string | null): number | null {
  const fork = forkOf(beats, a, b), x = turnsOf(pathTo(beats, a).slice(fork.index)), y = turnsOf(pathTo(beats, b).slice(fork.index));
  if (x.length < 2 || y.length < 2) return null;
  const closest = (from: Beat[], to: Beat[]) => from.reduce((sum, beat) => sum + Math.max(...to.map((other) => beat.role === other.role ? alike(beat, other) : 0)), 0) / from.length;
  const lines = (closest(x, y) + closest(y, x)) / 2;
  const moves = jaccard(x.flatMap((beat) => beat.inner?.move ? [`${beat.role}:${beat.inner.move}`] : []), y.flatMap((beat) => beat.inner?.move ? [`${beat.role}:${beat.inner.move}`] : []));
  const talk = jaccard(new Set(x.flatMap((beat) => meaning(beat.says ?? ''))), new Set(y.flatMap((beat) => meaning(beat.says ?? ''))));
  return Math.round((1 - (0.5 * lines + 0.2 * moves + 0.3 * talk)) * 100) / 100;
}
