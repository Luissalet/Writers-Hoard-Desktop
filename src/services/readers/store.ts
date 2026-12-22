// The readers of a book as the app keeps them, and everything that comes out of
// their notes, ready to look at.
import { db } from '@/db';
import type { BetaCommentRow } from '@/services/betaReading/types';
import { MAIN_MANUSCRIPT } from '@/engines/writings/manuscripts';
import { readManuscriptText } from '@/engines/writings/voice/manuscriptText';
import { languageOf } from '@/services/reading/chapter';
import { normalizeProjectGenres } from '@/services/projectGenres/types';
import { bookChapters, readBook, type StoryBook } from '@/services/upTo';
import { useLocaleStore } from '@/stores/localeStore';
import { generateId } from '@/utils/idGenerator';
import type { Writing } from '@/types';
import { proposeReaders } from './catalog';
import { changesOf, type SceneChange } from './compare';
import { curvesOf, type SceneCurve } from './curves';
import { findingsOf, wouldLeave, type Finding } from './findings';
import { peopleOf, type PersonComment } from './people';
import { progressOf, toRead, type ReaderProgress, type ReadScope } from './plan';
import type { ReadingStore } from './run';
import type { Reader, ReaderTalk, ReaderTraits, ReadersState, ReadingEntry, ReadingLocale } from './types';

export interface BookRef { projectId: string; manuscriptId: string }
export const mainBook = (projectId: string, manuscriptId?: string): BookRef => ({ projectId, manuscriptId: manuscriptId || MAIN_MANUSCRIPT });
const where = ({ projectId, manuscriptId }: BookRef) => ({ projectId, manuscriptId });

export const readersOf = async (ref: BookRef): Promise<Reader[]> => (await db.betaReaders.where(where(ref)).toArray()).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

export async function addReaders(ref: BookRef, list: ReadonlyArray<ReaderTraits & { kind?: string }>): Promise<Reader[]> {
  const now = Date.now(), last = (await readersOf(ref)).reduce((max, { order }) => Math.max(max, order), -1);
  const rows = list.map((traits, i): Reader => ({ ...structuredClone(traits), id: generateId('reader'), ...where(ref), order: last + 1 + i, createdAt: now + i, updatedAt: now }));
  await db.betaReaders.bulkAdd(rows);
  return rows;
}

const TRAITS = ['name', 'about', 'likes', 'dislikes', 'patience', 'memory', 'suspicion', 'experience', 'mixesNames', 'voice', 'resting', 'order'] as const;
export type ReaderChanges = Partial<Pick<Reader, typeof TRAITS[number]>>;
export async function updateReader(id: string, changes: ReaderChanges): Promise<{ before: Reader; after: Reader }> {
  return db.transaction('rw', db.betaReaders, async () => {
    const before = await db.betaReaders.get(id);
    if (!before) throw new Error('reader_missing');
    const picked = Object.fromEntries(TRAITS.flatMap((key) => (changes[key] === undefined ? [] : [[key, changes[key]]])));
    const after: Reader = { ...before, ...picked, updatedAt: Date.now() };
    if (!after.name.trim()) throw new Error('reader_needs_name');
    await db.betaReaders.put(after);
    return { before, after };
  });
}

/** A reader and what they wrote, to put them back. */
export interface GoneReader { reader: Reader; readings: ReadingEntry[]; talks: ReaderTalk[] }
export async function removeReader(id: string): Promise<GoneReader> {
  return db.transaction('rw', db.betaReaders, db.betaReadings, db.betaTalks, async () => {
    const reader = await db.betaReaders.get(id);
    if (!reader) throw new Error('reader_missing');
    const readings = await db.betaReadings.where({ readerId: id }).toArray(), talks = await db.betaTalks.where({ readerId: id }).toArray();
    await Promise.all([db.betaReaders.delete(id), db.betaReadings.where({ readerId: id }).delete(), db.betaTalks.where({ readerId: id }).delete()]);
    return { reader, readings, talks };
  });
}
export async function restoreReader({ reader, readings, talks }: GoneReader): Promise<void> {
  await db.transaction('rw', db.betaReaders, db.betaReadings, db.betaTalks, async () => { await db.betaReaders.put(reader); await db.betaReadings.bulkPut(readings); await db.betaTalks.bulkPut(talks); });
}

export const bookGenres = async (projectId: string): Promise<string[]> => { try { return normalizeProjectGenres((await db.projects.get(projectId))?.genres); } catch { return []; } };
export async function proposeFor(ref: BookRef, size = 5): Promise<Array<ReaderTraits & { kind: string }>> {
  const [genres, have] = await Promise.all([bookGenres(ref.projectId), readersOf(ref)]);
  return proposeReaders(genres, useLocaleStore.getState().locale === 'en' ? 'en' : 'es', { size, without: have.flatMap(({ kind }) => (kind ? [kind] : [])) });
}

/** One row per scene read. What a new reading replaces stays, to compare. */
export const appStore: ReadingStore = {
  async load(readerId) {
    const rows = await db.betaReadings.where({ readerId }).toArray();
    return { entries: rows.filter(({ replacedAt }) => !replacedAt), replaced: rows.filter(({ replacedAt }) => replacedAt) };
  },
  async save(entry, old) {
    await db.transaction('rw', db.betaReaders, db.betaReadings, async () => {
      // Whoever was removed while reading leaves nothing behind.
      if (!(await db.betaReaders.get(entry.readerId))) return;
      await db.betaReadings.put(entry);
      if (!old) return;
      await db.betaReadings.update(old.id, { replacedAt: entry.readAt });
      // Only the last version before this one is worth keeping.
      if (old.before) await db.betaReadings.delete(old.before);
    });
  },
};

export async function stateOf(ref: BookRef): Promise<ReadersState> {
  return (await db.betaReadingStates.where(where(ref)).first()) ?? { id: generateId('readstate'), ...where(ref), dismissed: {}, updatedAt: 0 };
}
export async function changeState(ref: BookRef, change: (state: ReadersState) => Partial<ReadersState>): Promise<{ before: ReadersState; after: ReadersState }> {
  return db.transaction('rw', db.betaReadingStates, async () => {
    const before = await stateOf(ref), after: ReadersState = { ...before, ...change(structuredClone(before)), updatedAt: Date.now() };
    await db.betaReadingStates.put(after);
    return { before, after };
  });
}
/** Put a finding away, with why when there is one; null brings it back. */
export const dismissFinding = (ref: BookRef, findingId: string, note: string | null) => changeState(ref, ({ dismissed }) => {
  const next = { ...dismissed };
  if (note === null) delete next[findingId]; else next[findingId] = note.trim().slice(0, 300);
  return { dismissed: next };
});

export const talksWith = async (readerId: string): Promise<ReaderTalk[]> => (await db.betaTalks.where({ readerId }).toArray()).sort((a, b) => a.createdAt - b.createdAt);

export interface ReadersView extends BookRef {
  locale: ReadingLocale;
  book: StoryBook;
  /** Italic stretches by chapter and paragraph, as columns. */
  italics: Record<string, Italics>;
  titles: Record<string, string>;
  /** All of them, the ones resting too. */
  readers: Reader[];
  group: ReaderProgress[];
  /** What people have written about it, at its place. */
  people: PersonComment[];
  findings: Finding[];
  /** Findings the author has put away. */
  away: Finding[];
  dismissed: Record<string, string>;
  curves: SceneCurve[];
  changes: SceneChange[];
  /** Scene where each one would have put the book down. */
  left: Record<string, string>;
  /** Readings that each scope would take. */
  pending: Record<Exclude<ReadScope, 'again'>, number>;
  state: ReadersState;
}

type Italics = Record<number, Array<[number, number]>>;
const cache = new Map<string, { html: string; scenes: StoryBook['scenes']; italics: Italics }>();
/** The book, cutting again only the chapters whose text has changed. */
export function bookOf(writings: readonly Writing[], manuscriptId: string): StoryBook {
  const scenes: StoryBook['scenes'] = [];
  for (const chapter of bookChapters(writings, manuscriptId)) {
    let known = cache.get(chapter.writingId);
    if (known?.html !== chapter.html) { known = { html: chapter.html, scenes: readBook([chapter]).scenes, italics: readManuscriptText(chapter.html).italics }; cache.set(chapter.writingId, known); }
    for (const scene of known.scenes) scenes.push({ ...scene, title: chapter.title, chapter: chapter.chapter, order: scenes.length });
  }
  return { scenes };
}

const spoken = (scenes: StoryBook['scenes']): string => { let text = ''; for (const scene of scenes) { text += ` ${scene.paragraphs.map((row) => row.text).join(' ')}`; if (text.length > 6000) break; } return text; };

/** The rows a reading is made of. */
export interface ReadingRows { writings: Writing[]; readers: Reader[]; readings: ReadingEntry[]; comments: BetaCommentRow[]; state: ReadersState }
export async function readingRows(ref: BookRef): Promise<ReadingRows> {
  const [writings, readers, readings, comments, state] = await Promise.all([db.writings.where('projectId').equals(ref.projectId).toArray(), readersOf(ref), db.betaReadings.where(where(ref)).toArray(), db.betaComments.where('projectId').equals(ref.projectId).toArray(), stateOf(ref)]);
  return { writings, readers, readings, comments, state };
}

/** The book and where each reader is in it, without working out what it all amounts to. */
export type ReadingGroup = Pick<ReadersView, 'book' | 'readers' | 'group' | 'left' | 'people'>;
export function groupOf({ manuscriptId }: BookRef, { writings, readers, readings, comments }: Omit<ReadingRows, 'state'>): ReadingGroup {
  const book = bookOf(writings, manuscriptId), mine = (id: string, old: boolean) => readings.filter((row) => row.readerId === id && Boolean(row.replacedAt) === old);
  const group = readers.filter(({ resting }) => !resting).map((reader) => progressOf(book, reader, mine(reader.id, false), mine(reader.id, true)));
  return { book, readers, group, people: peopleOf(book, comments), left: Object.fromEntries(group.flatMap((progress) => { const step = wouldLeave(progress); return step ? [[progress.reader.id, step.scene.id]] : []; })) };
}
export const readingGroup = async (ref: BookRef): Promise<ReadingGroup> => groupOf(ref, await readingRows(ref));

export function viewOf(ref: BookRef, rows: ReadingRows): ReadersView {
  const { book, readers, group, left, people } = groupOf(ref, rows), { state } = rows;
  const all = findingsOf(book, group), count = (scope: ReadScope) => group.reduce((sum, progress) => sum + toRead(progress, scope).length, 0);
  return {
    ...where(ref), locale: languageOf(spoken(book.scenes), useLocaleStore.getState().locale === 'en' ? 'en' : 'es'), book,
    titles: Object.fromEntries(book.scenes.map(({ writingId, title }) => [writingId, title])), italics: Object.fromEntries(book.scenes.filter(({ n }) => n === 0).map(({ writingId }) => [writingId, cache.get(writingId)?.italics ?? {}])), readers, group, people,
    findings: all.filter(({ id }) => state.dismissed[id] === undefined), away: all.filter(({ id }) => state.dismissed[id] !== undefined), dismissed: state.dismissed,
    curves: curvesOf(book, group), changes: changesOf(group, new Map(rows.readings.map((row) => [row.id, row]))), left,
    pending: { all: count('all'), changed: count('changed'), shaken: count('shaken') }, state,
  };
}
export const readersView = async (ref: BookRef): Promise<ReadersView> => viewOf(ref, await readingRows(ref));
