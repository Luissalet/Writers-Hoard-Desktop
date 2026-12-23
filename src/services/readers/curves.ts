// How much each scene pulled and how much of it was followed. Neither is a mark
// somebody gave: they come from what each reader did (carry on, slide over a
// page, get lost, take one person for another).
import { countStoryWords, type StoryBook, type StoryScene } from '@/services/upTo';
import { mentions } from './names';
import type { ReaderProgress } from './plan';
import { COLD, type Pull, type ReadingEntry } from './types';

const BASE: Record<Pull, number> = { stop: 0.06, drags: 0.27, goes: 0.5, wants: 0.74, hooked: 0.94 };
const clamp = (value: number, low = 0.03) => Math.min(1, Math.max(low, value));

const share = (scene: StoryScene, entry: ReadingEntry): number => {
  const slid = scene.paragraphs.filter(({ index }) => entry.note.skipped.some(({ from, to }) => index >= from && index <= to)).reduce((sum, { text }) => sum + countStoryWords(text), 0);
  return scene.words ? slid / scene.words : 0;
};

export function interestOf(scene: StoryScene, entry: ReadingEntry): number {
  const { note } = entry, cold = note.felt.filter(({ tone }) => COLD.has(tone)).length, warm = note.felt.length - cold;
  return clamp(BASE[note.pull] + Math.min(0.09, warm * 0.03) - Math.min(0.15, cold * 0.05) - 0.25 * share(scene, entry));
}

export function followedOf(scene: StoryScene, entry: ReadingEntry): number {
  const { note, recall } = entry, text = scene.paragraphs.map((row) => row.text).join('\n');
  const mixed = recall.mixed.filter(({ names }) => names.some((name) => mentions(text, name))).length;
  return clamp(1 - Math.min(0.55, note.lost.length * 0.19) - Math.min(0.24, recall.forgotten.length * 0.12) - Math.min(0.3, mixed * 0.15) - 0.2 * share(scene, entry));
}

export interface CurvePoint { mean: number; low: number; high: number; by: Record<string, number> }
export interface SceneCurve {
  sceneId: string;
  writingId: string;
  order: number;
  /** Words of the book before it, and its own. */
  start: number;
  words: number;
  /** Null while nobody has read it. */
  interest: CurvePoint | null;
  followed: CurvePoint | null;
  /** The scene has changed since; these are of the one before. */
  old: boolean;
}

const point = (by: Record<string, number>): CurvePoint | null => {
  const values = Object.values(by);
  return values.length ? { mean: values.reduce((sum, value) => sum + value, 0) / values.length, low: Math.min(...values), high: Math.max(...values), by } : null;
};

export function curvesOf(book: StoryBook, group: readonly ReaderProgress[]): SceneCurve[] {
  let start = 0;
  return book.scenes.map((scene, i) => {
    const read = group.flatMap(({ reader, steps }) => (steps[i]?.entry ? [{ id: reader.id, entry: steps[i].entry!, state: steps[i].state }] : []));
    const curve: SceneCurve = {
      sceneId: scene.id, writingId: scene.writingId, order: scene.order, start, words: scene.words, old: read.length > 0 && read.every(({ state }) => state === 'changed'),
      interest: point(Object.fromEntries(read.map(({ id, entry }) => [id, interestOf(scene, entry)]))), followed: point(Object.fromEntries(read.map(({ id, entry }) => [id, followedOf(scene, entry)]))),
    };
    start += scene.words;
    return curve;
  });
}

/** The same two lines inside a scene, paragraph by paragraph: where it lifts and where it is lost. */
export function pulseOf(scene: StoryScene, entries: readonly ReadingEntry[]): Array<{ paragraph: number; words: number; interest: number; followed: number }> {
  if (!entries.length) return [];
  const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const base = mean(entries.map((entry) => BASE[entry.note.pull]));
  return scene.paragraphs.map(({ index, text }) => {
    let interest = base, followed = 1;
    for (const { note } of entries) {
      const weigh = (paragraph: number, reach: number) => { const far = Math.abs(paragraph - index); return paragraph < 0 || far > reach ? 0 : 1 - far / (reach + 1); };
      for (const mark of note.felt) interest += (COLD.has(mark.tone) ? -0.32 : 0.26) * weigh(mark.paragraph, 2) / entries.length;
      for (const mark of [...note.questions, ...note.guesses]) interest += 0.14 * weigh(mark.paragraph, 1) / entries.length;
      for (const mark of note.lost) { followed -= 0.8 * weigh(mark.paragraph, 1) / entries.length; interest -= 0.1 * weigh(mark.paragraph, 1) / entries.length; }
      if (note.skipped.some(({ from, to }) => index >= from && index <= to)) { interest -= 0.4 / entries.length; followed -= 0.5 / entries.length; }
    }
    return { paragraph: index, words: countStoryWords(text), interest: clamp(interest), followed: clamp(followed) };
  });
}
