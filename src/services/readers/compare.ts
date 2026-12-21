// The same scene before and after the author changed it, read by the same people
// with the same things in mind.
import type { StoryScene } from '@/services/upTo';
import { followedOf, interestOf } from './curves';
import type { ReaderProgress } from './plan';
import { overlap, topicOf } from './topic';
import { COLD, type Pull, type ReadingEntry, type SceneNote } from './types';

export interface MarkLine { quote: string; text: string; paragraph: number }
export interface ReaderChange {
  readerId: string;
  before: { pull: Pull; interest: number; followed: number; readAt: number };
  now: { pull: Pull; interest: number; followed: number; readAt: number };
  /** What stopped them then and no longer does. */
  gone: MarkLine[];
  /** What still stops them. */
  still: MarkLine[];
  /** What stops them now and did not then. */
  fresh: MarkLine[];
}
export interface SceneChange { sceneId: string; writingId: string; order: number; readers: ReaderChange[]; interest: number; followed: number }

const snags = (note: SceneNote): MarkLine[] => [...note.lost, ...note.felt.filter(({ tone }) => COLD.has(tone))].map(({ quote, text, paragraph }) => ({ quote, text, paragraph }));
const alike = (a: MarkLine, b: MarkLine) => (a.quote && a.quote === b.quote) || overlap(topicOf(`${a.text} ${a.quote}`), topicOf(`${b.text} ${b.quote}`)) >= 0.5;

export function changesOf(group: readonly ReaderProgress[], replaced: ReadonlyMap<string, ReadingEntry>): SceneChange[] {
  const scenes = new Map<string, { scene: StoryScene; readers: ReaderChange[] }>();
  for (const { reader, steps } of group) for (const { scene, entry, state } of steps) {
    const old = entry?.before && state === 'read' ? replaced.get(entry.before) : undefined;
    // Read again without a change in its words: there is nothing to compare.
    if (!entry || !old || old.sceneHash === entry.sceneHash) continue;
    const then = snags(old.note), now = snags(entry.note);
    const past = { ...scene, words: old.words };
    const row = scenes.get(scene.id) ?? { scene, readers: [] };
    row.readers.push({
      readerId: reader.id,
      before: { pull: old.note.pull, interest: interestOf(past, { ...old, note: { ...old.note, skipped: [] } }), followed: followedOf(past, { ...old, note: { ...old.note, skipped: [] } }), readAt: old.readAt },
      now: { pull: entry.note.pull, interest: interestOf(scene, entry), followed: followedOf(scene, entry), readAt: entry.readAt },
      gone: then.filter((a) => !now.some((b) => alike(a, b))), still: now.filter((a) => then.some((b) => alike(a, b))), fresh: now.filter((a) => !then.some((b) => alike(a, b))),
    });
    scenes.set(scene.id, row);
  }
  const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
  return [...scenes.values()].map(({ scene, readers }) => ({
    sceneId: scene.id, writingId: scene.writingId, order: scene.order, readers,
    interest: mean(readers.map(({ before, now }) => now.interest - before.interest)), followed: mean(readers.map(({ before, now }) => now.followed - before.followed)),
  })).sort((a, b) => a.order - b.order);
}
