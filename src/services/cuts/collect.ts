// ============================================================================
// What was cut before anybody was keeping it
// ============================================================================
//
// Writer already keeps a lot: a version of the chapter for every save, one for
// every sitting, the ones taken before an agent wrote, and the chapters that
// were deleted. Read in order they tell what was lost on the way. It is done
// when the author asks, chapter by chapter, and it can be stopped.

import { db } from '@/db';
import type { DocumentHistoryEntry } from '@/services/documentHistory/types';
import type { DocumentArchive } from '@/services/documentArchive/types';
import type { WritingSnapshot } from '@/engines/writings/snapshotTypes';
import type { Writing } from '@/types';
import { cutsWorker, tellCuts } from './client';
import type { Hand } from './engine';
import { cutsDb } from './store';
import { lookNow } from './watch';

interface Step { at: number; from: 'history' | 'snapshot' | 'archive'; id: string; by?: Hand }
export interface PastChapter { writingId: string; title: string; steps: Step[]; gone?: number }
export interface Past { chapters: PastChapter[]; versions: number; since: number | null; /** Chapters already read, with nothing new since. */ done: number }
export interface Collected { cuts: number; turns: number; drafts: number; chapters: number; stopped: boolean }

const MARK = 'collected:';
const markOf = (projectId: string, writingId: string) => `${MARK}${projectId}:${writingId}`;

/** What there is to read, without reading it. */
export async function pastOfBook(projectId: string, writingId?: string): Promise<Past> {
  const chapters = new Map<string, PastChapter>(), times = new Map<string, number>();
  const chapter = (id: string, title = ''): PastChapter => { let row = chapters.get(id); if (!row) chapters.set(id, row = { writingId: id, title, steps: [] }); if (!row.title) row.title = title; return row; };
  const alive = new Set(await db.writings.where('projectId').equals(projectId).primaryKeys() as string[]);
  // The dates come from the index: the texts, which are most of the database, stay where they are.
  await db.documentHistory.orderBy('createdAt').eachKey((at, cursor) => { times.set(String(cursor.primaryKey), Number(at)); });
  const compound = db.documentHistory.where('[projectId+kind+entityId]').between([projectId, 'writings', writingId ?? ''], [projectId, 'writings', writingId ?? '\uffff'], true, true);
  await compound.eachKey((key, cursor) => {
    const id = String(cursor.primaryKey), owner = String((key as unknown as string[])[2]);
    chapter(owner).steps.push({ at: times.get(id) ?? 0, from: 'history', id });
  });
  await db.writingSnapshots.where('projectId').equals(projectId).each((row: WritingSnapshot) => {
    if (row.kind !== undefined || (writingId && row.writingId !== writingId)) return;
    chapter(row.writingId, row.title).steps.push({ at: row.createdAt, from: 'snapshot', id: row.id, ...(row.reason === 'pre-ai' ? { by: 'agent' as const } : row.reason === 'pre-restore' ? { by: 'restore' as const } : {}) });
  });
  await db.documentArchives.where('projectId').equals(projectId).filter((row: DocumentArchive) => row.kind === 'writings' && !alive.has(row.sourceId) && (!writingId || row.sourceId === writingId)).each((row: DocumentArchive) => {
    const lost = chapter(row.sourceId, row.title);
    lost.gone = Math.max(lost.gone ?? 0, row.archivedAt);
    lost.steps.push({ at: row.archivedAt - 1, from: 'archive', id: row.id });
  });
  let versions = 0, since: number | null = null, done = 0;
  const meta = new Map((await cutsDb().meta.where('key').startsWith(`${MARK}${projectId}:`).toArray()).map(row => [row.key, Number(row.value)]));
  for (const row of [...chapters.values()]) {
    row.steps.sort((a, b) => a.at - b.at);
    if (!alive.has(row.writingId) && row.gone === undefined) row.gone = row.steps[row.steps.length - 1].at + 1;
    if (!row.steps.length) { chapters.delete(row.writingId); continue; }
    versions += row.steps.length; since = Math.min(since ?? Infinity, row.steps[0].at);
    if (meta.get(markOf(projectId, row.writingId)) === row.steps.length) done += 1;
  }
  return { chapters: [...chapters.values()], versions, since, done };
}

async function textOf(step: Step, writingId: string): Promise<{ html: string; at: number } | null> {
  if (step.from === 'snapshot') { const row = await db.writingSnapshots.get(step.id); return row ? { html: row.content, at: row.createdAt } : null; }
  if (step.from === 'history') {
    const row = await db.documentHistory.get(step.id) as DocumentHistoryEntry | undefined, root = row?.document.root as Partial<Writing> | undefined;
    // The entry is dated when the next save replaced it; the text is from before.
    return typeof root?.content === 'string' ? { html: root.content, at: Math.min(step.at, Number(root.updatedAt) || step.at) } : null;
  }
  const archive = await db.documentArchives.get(step.id), content = (archive?.mutations.find(row => row.table === 'writings' && row.key === writingId)?.beforeRow as Partial<Writing> | undefined)?.content;
  return typeof content === 'string' ? { html: content, at: step.at } : null;
}

export interface CollectOptions { writingId?: string; onProgress?: (done: number, total: number, chapter: string) => void; signal?: AbortSignal }

export async function collectPast(projectId: string, { writingId, onProgress, signal }: CollectOptions = {}): Promise<Collected> {
  const past = await pastOfBook(projectId, writingId), total = past.versions, out: Collected = { cuts: 0, turns: 0, drafts: 0, chapters: 0, stopped: false };
  // To tell a passage thrown away from one that moved, every chapter has to be known as it is today.
  const living = await db.writings.where('projectId').equals(projectId).primaryKeys() as string[];
  for (const id of living) { if (signal?.aborted) break; await lookNow(projectId, id); }
  let read = 0;
  for (const chapter of past.chapters) {
    if (signal?.aborted) { out.stopped = true; break; }
    const row = await db.writings.get(chapter.writingId), title = row?.title ?? chapter.title, id = await cutsWorker.replayOpen({ projectId, writingId: chapter.writingId, title });
    let by: Hand | undefined, stopped = false;
    for (const step of chapter.steps) {
      if (signal?.aborted) { stopped = true; break; }
      const text = await textOf(step, chapter.writingId);
      if (text) await cutsWorker.replayStep(id, text.html, text.at, by);
      by = step.by;
      read += 1;
      if (read % 5 === 0 || read === total) onProgress?.(read, total, title);
    }
    if (row && !stopped) await cutsWorker.replayStep(id, row.content ?? '', row.updatedAt, by);
    const found = await cutsWorker.replayEnd(id, row || stopped ? undefined : chapter.gone);
    out.cuts += found.cuts.length; out.turns += found.turns; out.drafts += found.drafts; out.chapters += 1;
    if (stopped) { out.stopped = true; break; }
    await cutsDb().meta.put({ key: markOf(projectId, chapter.writingId), value: chapter.steps.length });
    tellCuts({ projectId, writingId: chapter.writingId, cuts: found.cuts, turns: found.turns, draft: found.drafts > 0, returned: [] });
  }
  return out;
}
