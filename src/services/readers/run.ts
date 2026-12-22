// The group reads: each one in order and on their own, several at a time.
// Everything is kept scene by scene, so stopping costs nothing.
import { leakGuard, placeOf, until, type StoryBook } from '@/services/upTo';
import { progressOf, toRead, type ReadScope } from './plan';
import { LeakedPage, readScene, UnreadableNote, type AskModel } from './reading';
import type { Reader, ReadingEntry, ReadingLocale } from './types';

export interface ReadingStore {
  load(readerId: string): Promise<{ entries: ReadingEntry[]; replaced: ReadingEntry[] }>;
  /** Keep a note. `old` is the one it takes the place of. */
  save(entry: ReadingEntry, old?: ReadingEntry): Promise<void>;
}
/** The model cannot answer now: there is no point in going on. */
export class ModelDown extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = 'ModelDown'; this.code = code; }
}

export interface RunOptions {
  locale: ReadingLocale;
  scope?: ReadScope;
  /** Stop after this scene or chapter. */
  upTo?: { sceneId: string } | { writingId: string };
  /** Readings at the same time. */
  lanes?: number;
  signal?: AbortSignal;
  onRead?: (entry: ReadingEntry, readers: { calls: number; dropped: number }) => void;
  onStuck?: (readerId: string, sceneId: string, why: string) => void;
  /** Whether a line reads as written by a machine: it is not kept. */
  machine?: (text: string) => boolean;
  now?: () => number;
  newId?: () => string;
}
export interface RunReport {
  read: number;
  calls: number;
  /** Readers who stopped at a scene, and why. */
  stuck: Array<{ readerId: string; sceneId: string; why: string }>;
  stopped?: 'cancelled' | 'model';
  error?: string;
}

/** A few at a time, first come first served, so everybody moves forward together. */
export function lanesOf(limit: number) {
  let free = Math.max(1, limit);
  const waiting: Array<() => void> = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (free > 0) free--; else await new Promise<void>((go) => { waiting.push(go); });
    try { return await work(); } finally { const next = waiting.shift(); if (next) next(); else free++; }
  };
}

export const pendingFor = (book: StoryBook, reader: Reader, entries: readonly ReadingEntry[], replaced: readonly ReadingEntry[], scope: ReadScope, upTo?: RunOptions['upTo']) =>
  toRead(progressOf(book, reader, entries, replaced), scope, upTo ? placeOf(book, upTo).order : Infinity);

export async function readTogether(book: StoryBook, group: readonly Reader[], store: ReadingStore, model: AskModel, options: RunOptions): Promise<RunReport> {
  const { scope = 'all', upTo, lanes = 3, signal, onRead, onStuck, locale, machine, now, newId } = options;
  const report: RunReport = { read: 0, calls: 0, stuck: [] };
  if (!book.scenes.length) return report;
  const guard = leakGuard(book), lane = lanesOf(lanes), halt = new AbortController();
  const stop = signal ? AbortSignal.any([signal, halt.signal]) : halt.signal;
  const ask: AskModel = (messages, rest) => lane(async () => {
    stop.throwIfAborted();
    report.calls++;
    try { return await model(messages, { ...rest, signal: stop }); } catch (error) {
      // Before the lane is free: whoever waits must not try as well.
      if (error instanceof ModelDown && !report.stopped) { report.stopped = 'model'; report.error = error.message; halt.abort(); }
      throw error;
    }
  });

  const one = async (reader: Reader) => {
    const loaded = await store.load(reader.id);
    let { entries } = loaded;
    const replaced = [...loaded.replaced];
    for (const { scene } of pendingFor(book, reader, entries, replaced, scope, upTo)) {
      if (stop.aborted) return;
      const { steps } = progressOf(book, reader, entries, replaced);
      const previous = steps.slice(0, scene.order).flatMap(({ entry }) => (entry ? [entry] : [])), mine = steps[scene.order].entry;
      const before = mine && entries.find(({ id }) => id === mine.id);
      try {
        const { entry, calls, dropped } = await readScene({
          reader, past: until(book, { sceneId: scene.id }), previous, before, leaks: (text, known) => guard.leaks(text, { sceneId: scene.id }, known),
        }, ask, { locale, signal: stop, machine, now, newId });
        await store.save(entry, before);
        entries = [...entries.filter(({ id }) => id !== before?.id), entry];
        if (before) replaced.push(before);
        report.read++;
        onRead?.(entry, { calls, dropped });
      } catch (error) {
        if (stop.aborted) return;
        const why = error instanceof UnreadableNote ? 'unreadable' : error instanceof LeakedPage ? 'later-page' : error instanceof Error ? error.message : String(error);
        report.stuck.push({ readerId: reader.id, sceneId: scene.id, why });
        onStuck?.(reader.id, scene.id, why);
        return;
      }
    }
  };
  await Promise.all(group.map(one));
  if (signal?.aborted) report.stopped = 'cancelled';
  return report;
}

/** Notes kept in memory, for trials and checks. */
export function memoryStore(): ReadingStore & { all: () => ReadingEntry[] } {
  const rows = new Map<string, ReadingEntry>();
  return {
    all: () => [...rows.values()],
    async load(readerId) { const mine = [...rows.values()].filter((row) => row.readerId === readerId); return { entries: mine.filter(({ replacedAt }) => !replacedAt), replaced: mine.filter(({ replacedAt }) => replacedAt) }; },
    async save(entry, old) { rows.set(entry.id, structuredClone(entry)); if (old) rows.set(old.id, { ...old, replacedAt: entry.readAt }); },
  };
}
