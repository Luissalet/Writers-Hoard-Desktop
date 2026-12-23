// What is left to read. A scene whose words are the same is not read again,
// wherever it has moved; one that changed is read again by the same readers with
// what they had in mind then; what came after keeps its notes.
import { resolveAnchor } from '@/services/betaReading/anchor';
import type { StoryBook, StoryScene } from '@/services/upTo';
import { readerHash } from './memory';
import { sharedWords, topicOf } from './topic';
import type { Reader, ReadingEntry, SceneNote, Spot } from './types';

export type SceneState = 'read' | 'changed' | 'unread';
export interface SceneStep {
  scene: StoryScene;
  state: SceneState;
  /** What they noted; of the scene as it was, when it has changed. Paragraphs are the ones of today, -1 when the words are gone. */
  entry?: ReadingEntry;
  /** Their notes lean on something an earlier scene no longer says. */
  shaken?: true;
}
export interface ReaderProgress {
  reader: Reader;
  steps: SceneStep[];
  /** The reader has been edited since they read. */
  outdated: boolean;
}

const spotsOf = (note: SceneNote): Spot[] => [...note.felt, ...note.lost, ...note.doubts, ...note.guesses, ...note.questions, ...note.settled];

/** The note with today's paragraph numbers. */
function settle(entry: ReadingEntry, scene: StoryScene, same: boolean): ReadingEntry {
  const now = scene.paragraphs, note = structuredClone(entry.note);
  if (same) {
    const move = new Map(entry.at.map((index, i) => [index, now[i]?.index ?? -1]));
    for (const spot of spotsOf(note)) spot.paragraph = move.get(spot.paragraph) ?? -1;
    for (const row of note.skipped) { row.from = move.get(row.from) ?? -1; row.to = move.get(row.to) ?? -1; }
    return { ...entry, note };
  }
  const texts = now.map(({ text }) => text.replace(/\s+/g, ' ').trim());
  for (const spot of spotsOf(note)) {
    if (!spot.quote) { spot.paragraph = -1; continue; }
    const match = resolveAnchor(texts, { quote: spot.quote, prefix: '', suffix: '', paragraph: Math.max(0, entry.at.indexOf(spot.paragraph)) });
    spot.paragraph = match.paragraph === null ? -1 : now[match.paragraph].index;
    if (match.paragraph !== null && match.start !== null && match.end !== null) spot.quote = texts[match.paragraph].slice(match.start, match.end);
  }
  note.skipped = [];
  return { ...entry, note };
}

/** Pairs what was read with the book of today: same words first, then what sits in the same place. */
function pair(scenes: readonly StoryScene[], entries: readonly ReadingEntry[]): Map<number, { entry: ReadingEntry; same: boolean }> {
  const n = scenes.length, m = entries.length, long = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) long[i][j] = scenes[i].hash === entries[j].sceneHash ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  const out = new Map<number, { entry: ReadingEntry; same: boolean }>();
  const gap = (from: number, to: number, first: number, last: number) => {
    for (let i = from, j = first; i < to && j < last;) {
      if (scenes[i].writingId === entries[j].writingId) { out.set(i++, { entry: entries[j++], same: false }); continue; }
      if (entries.slice(j, last).some(({ writingId }) => writingId === scenes[i].writingId)) j++; else i++;
    }
  };
  let i = 0, j = 0, from = 0, first = 0;
  while (i < n && j < m) {
    if (scenes[i].hash === entries[j].sceneHash) { gap(from, i, first, j); out.set(i, { entry: entries[j], same: true }); from = ++i; first = ++j; }
    else if (long[i + 1][j] >= long[i][j + 1]) i++; else j++;
  }
  gap(from, n, first, m);
  return out;
}

/** What a scene left in a reader's head, by its words. */
const left = (note: SceneNote): Set<string> => topicOf([note.happened, ...note.kept.map(({ text }) => text), ...note.people.map(({ does }) => does), ...note.questions.map(({ text }) => text), ...note.guesses.map(({ text }) => text)].join(' '));
const pendingIds = (note: SceneNote): string[] => [...note.questions, ...note.guesses].map(({ id }) => id);

/** Where a reader is in the book as it is today. `entries` are theirs, without the replaced ones. */
export function progressOf(book: StoryBook, reader: Reader, entries: readonly ReadingEntry[], replaced: readonly ReadingEntry[] = []): ReaderProgress {
  const mine = [...entries].sort((a, b) => a.order - b.order || a.readAt - b.readAt), hash = readerHash(reader);
  const pairs = pair(book.scenes, mine);
  const steps = book.scenes.map((scene, i): SceneStep => {
    const found = pairs.get(i);
    return found ? { scene, state: found.same ? 'read' : 'changed', entry: settle(found.entry, scene, found.same) } : { scene, state: 'unread' };
  });
  // A later note leans on an earlier scene through what it settled or what it talks about.
  // It is shaken when that scene was read again afterwards and no longer says it.
  const old = new Map(replaced.map((entry) => [entry.id, entry]));
  const renewed: Array<{ at: number; gone: Set<string>; ids: Set<string> }> = [];
  for (const step of steps) {
    const entry = step.entry;
    if (!entry || step.state !== 'read') continue;
    const { note } = entry, since = renewed.filter(({ at }) => at > entry.readAt);
    if (since.length) {
      const said = topicOf([note.happened, ...[...note.lost, ...note.doubts, ...note.guesses, ...note.felt].map(({ text }) => text)].join(' '));
      if (since.some(({ gone, ids }) => note.settled.some(({ ref }) => ids.has(ref)) || sharedWords(gone, said) >= 2)) step.shaken = true;
    }
    const before = entry.before ? old.get(entry.before) : undefined;
    if (!before) continue;
    const gone = left(before.note), ids = new Set(pendingIds(before.note));
    for (const word of left(note)) gone.delete(word);
    for (const id of pendingIds(note)) ids.delete(id);
    if (gone.size > 1 || ids.size) renewed.push({ at: entry.readAt, gone, ids });
  }
  return { reader, steps, outdated: entries.some((entry) => entry.readerHash !== hash) };
}

export type ReadScope =
  /** Whatever is new or has changed, to the last scene. */
  | 'all'
  /** Only what they had read and has changed. */
  | 'changed'
  /** What has changed, and the later notes that leaned on it. */
  | 'shaken'
  /** From the first page, forgetting what they had noted. */
  | 'again';

/** The scenes a reader has to read now, in order. */
export function toRead({ steps, outdated }: ReaderProgress, scope: ReadScope, upToOrder = Infinity): SceneStep[] {
  const inside = steps.filter(({ scene }) => scene.order <= upToOrder);
  if (scope === 'again' || (outdated && scope === 'all')) return inside;
  if (scope === 'all') return inside.filter(({ state }) => state !== 'read');
  const reached = steps.reduce((last, { entry, scene }) => (entry ? scene.order : last), -1);
  return inside.filter(({ state, shaken, scene }) => scene.order <= reached && (state !== 'read' || (scope === 'shaken' && shaken)));
}
