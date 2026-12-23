// ============================================================================
// Noticing that a chapter has changed, from outside
// ============================================================================
//
// No save path calls anything here. The history already tells, once a write is
// finished, that something moved in a book; the newest rows are then read and
// handed to a worker, which does the rest.
// A chapter is therefore safe on disk before any of this begins, and if all of it
// failed the writer would only miss the drawer.

import Dexie from 'dexie';
import { db } from '@/db';
import { onDataChanged } from '@/engines/_shared/dataChanged';
import { subscribeDocumentHistory } from '@/services/documentHistory/events';
import type { DocumentHistoryEntry } from '@/services/documentHistory/types';
import type { Writing } from '@/types';
import { cutsWorker } from './client';
import type { Hand } from './engine';
import type { Look } from './keeper';
import { cutsDb, forgetProject, ownerOf } from './store';

/** Who wrote is told a moment after the write itself. */
const HAND_MS = 350, LATER_MS = 900, DELETED_MS = 60_000, ORPHAN_MS = 30 * 86_400_000, MAX_FAILURES = 5;
type Row = Pick<Writing, 'id' | 'projectId' | 'title' | 'content' | 'updatedAt'>;
interface Pending { timer: ReturnType<typeof setTimeout>; first: number }

const known = new Set<string>();
const pending = new Map<string, Pending>();
const hands = new Map<string, { by: Hand; tool?: string }>();
let failures = 0, stopped = false, started: Promise<void> | undefined;

const idle = (): Promise<void> => new Promise(resolve => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 2000 }); else setTimeout(resolve, 0); });
/** A run of failures stops the watch for this session. Writing goes on as if it had never existed. */
async function quietly(work: () => Promise<unknown>): Promise<void> {
  if (stopped) return;
  try { await work(); failures = 0; } catch (error) {
    failures += 1;
    console.debug('[cuts]', error);
    if (failures >= MAX_FAILURES) stopped = true;
  }
}

async function send(row: Row, extra: Partial<Look> = {}): Promise<void> {
  const { id, projectId, title, content, updatedAt } = row, owner = ownerOf(projectId, id, extra.eraId), look: Look = { projectId, writingId: id, title, html: content ?? '', at: updatedAt, version: updatedAt, ...extra };
  if (!known.has(owner) && !look.prime) {
    // Seen for the first time already changed: the history holds how it was just before.
    const [last] = extra.eraId ? [] : await earlier(projectId, id, 0, 1);
    await cutsWorker.look(last ? { ...look, html: last.html, at: last.at, version: last.at, prime: true } : { ...look, prime: true });
    known.add(owner);
    if (!last) return;
  }
  await cutsWorker.look(look);
  known.add(owner);
}

/** The texts a chapter had, from the history every save already leaves. Oldest first. */
async function earlier(projectId: string, writingId: string, since: number, limit: number): Promise<Array<{ html: string; at: number }>> {
  const keys: Array<{ id: string; at: number }> = [];
  await db.documentHistory.where('[projectId+kind+entityId]').equals([projectId, 'writings', writingId]).each((row: DocumentHistoryEntry) => { if (row.createdAt > since) keys.push({ id: row.id, at: row.createdAt }); });
  const chosen = keys.sort((a, b) => a.at - b.at).slice(-limit), rows = await db.documentHistory.bulkGet(chosen.map(key => key.id));
  return rows.flatMap((row, index) => row && typeof row.document.root.content === 'string' ? [{ html: row.document.root.content, at: chosen[index].at }] : []);
}

function later(key: string, work: () => Promise<unknown>, ms = LATER_MS): void {
  const now = Date.now(), old = pending.get(key);
  if (old) clearTimeout(old.timer);
  const first = old?.first ?? now;
  // Steady typing saves every second or so; it does not get to put this off for ever.
  const wait = Math.max(0, Math.min(ms, first + Math.max(ms, 5000) - now));
  pending.set(key, { first, timer: setTimeout(() => { pending.delete(key); void idle().then(() => quietly(work)); }, wait) });
}

const sent = new Map<string, number>();
let line: Promise<unknown> = Promise.resolve();
/** Every state that reaches the disk is looked at in its order: what was written and thrown away between two pauses counts too. */
function lookAt(row: Row): void {
  if (sent.get(row.id) === row.updatedAt) return;
  sent.set(row.id, row.updatedAt);
  const wait = new Promise(resolve => setTimeout(resolve, HAND_MS)), before = line;
  line = (async () => { await Promise.all([before, wait]); const hand = hands.get(row.id); hands.delete(row.id); await quietly(() => send(row, hand)); })();
}
/** The chapters that have just been written are the newest of all: the index says which without reading any text. */
async function newest(): Promise<void> {
  const ids: string[] = [];
  await db.writings.orderBy('updatedAt').reverse().limit(8).eachKey((at, cursor) => { const id = String(cursor.primaryKey); if (sent.get(id) !== Number(at)) ids.push(id); });
  if (ids.length) for (const row of await db.writings.bulkGet(ids)) if (row) lookAt(row);
}
const lookAtDeleted = (id: string) => later(`gone:${id}`, async () => {
  // Undo puts a deleted chapter back within half a minute.
  if (await db.writings.get(id)) return;
  const rows = (await cutsDb().seen.toArray()).filter(row => (JSON.parse(row.owner) as string[])[1] === id && (JSON.parse(row.owner) as string[]).length === 2);
  for (const { projectId } of rows) if (await db.projects.get(projectId)) await cutsWorker.look({ projectId, writingId: id, title: '', html: '', at: Date.now(), version: 0, deleted: true });
}, DELETED_MS);
const lookAtEra = (id: string) => later(`era:${id}`, async () => {
  const variant = await db.worldEraVariants.get(id);
  if (variant?.kind !== 'writings' || variant.hidden || !variant.document) return;
  await send(variant.document.root as unknown as Row, { eraId: variant.eraId });
});

type Ranges = Iterable<{ from: unknown; to: unknown }>;
/** Rows added or deleted, which the history does not tell. */
function moved(parts: Record<string, unknown>): void {
  const base = `idb://${db.name}/`;
  if (parts[`${base}writings/`]) changed();
  if (parts[`${base}projects/`]) later('books', follow);
  for (const [name, handle] of [['writings/:dels', lookAtDeleted], ['worldEraVariants/', lookAtEra]] as const) for (const { from, to } of (parts[base + name] as Ranges | undefined) ?? []) if (typeof from === 'string' && from === to) handle(from);
}

let leading = false, asked = false;
const others = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('writer-cuts');
/** Something was written, here or in another window. Whoever is watching goes and sees; nobody waits for it. */
function changed(fromHere = true): void {
  if (fromHere) others?.postMessage(1);
  if (!leading || stopped || asked) return;
  asked = true;
  setTimeout(() => { asked = false; void quietly(newest); }, 0);
}
const followed = new Set<string>();
/** Every book has its history; hear about all of them, the ones begun today included. */
async function follow(): Promise<void> {
  for (const id of await db.projects.toCollection().primaryKeys() as string[]) if (!followed.has(id)) { followed.add(id); subscribeDocumentHistory(id, () => changed()); }
}

/** Every chapter whose text is not the one last looked at: what changed while the app was closing, or was closed. */
async function catchUp(): Promise<void> {
  const seen = new Map((await cutsDb().seen.toArray()).map(row => [row.owner, row.version]));
  for (const owner of seen.keys()) known.add(owner);
  const projects = new Set(await db.projects.toCollection().primaryKeys() as string[]);
  const rows: Array<{ id: string; at: number }> = [];
  await db.writings.orderBy('updatedAt').eachKey((at, cursor) => { rows.push({ id: String(cursor.primaryKey), at: Number(at) }); });
  const byWriting = new Map([...seen].flatMap(([owner, version]) => { const [, writingId, eraId] = JSON.parse(owner) as string[]; return eraId ? [] : [[writingId, version] as const]; }));
  // The most recent first: they are the ones somebody is about to open.
  for (const { id, at } of rows.reverse()) {
    if (stopped) return;
    const version = byWriting.get(id);
    if (version === at) { sent.set(id, at); continue; }
    await idle();
    await quietly(async () => {
      const row = await db.writings.get(id);
      if (!row || !projects.has(row.projectId)) return;
      if (sent.get(id) === row.updatedAt) return;
      sent.set(id, row.updatedAt);
      if (version === undefined) { await send(row, { prime: true }); known.add(ownerOf(row.projectId, id)); return; }
      for (const step of await earlier(row.projectId, id, version, 60)) await cutsWorker.look({ projectId: row.projectId, writingId: id, title: row.title, html: step.html, at: step.at, version });
      await send(row);
    });
  }
  const here = new Set(rows.map(row => row.id));
  for (const owner of seen.keys()) {
    const [projectId, writingId, eraId] = JSON.parse(owner) as string[];
    if (!eraId && !here.has(writingId) && projects.has(projectId)) lookAtDeleted(writingId);
  }
  await quietly(() => sweep(projects));
}

/** The drawer of a deleted book waits a month, in case the book comes back. */
async function sweep(projects: ReadonlySet<string>): Promise<void> {
  const store = cutsDb(), mine = new Set((await store.seen.orderBy('projectId').uniqueKeys()) as string[]);
  for (const key of (await store.cuts.orderBy('projectId').uniqueKeys()) as string[]) mine.add(key);
  for (const projectId of mine) {
    const key = `orphan:${projectId}`, note = await store.meta.get(key);
    if (projects.has(projectId)) { if (note) await store.meta.delete(key); continue; }
    if (!note) await store.meta.put({ key, value: Date.now() });
    else if (Date.now() - Number(note.value) > ORPHAN_MS) { await forgetProject(store, projectId); await store.meta.delete(key); }
  }
}

/** Idempotent. With several windows open, one of them does it; another takes over when it closes. */
export function watchCuts(): Promise<void> {
  started ??= new Promise(resolve => {
    if (typeof indexedDB === 'undefined' || typeof Worker === 'undefined') { resolve(); return; }
    Dexie.on('storagemutated', parts => { if (!stopped) moved(parts as unknown as Record<string, unknown>); });
    others?.addEventListener('message', () => changed(false));
    void quietly(follow);
    const begin = async () => {
      leading = true;
      onDataChanged(({ source, table, entityId, tool }) => {
        if (!entityId || (table && table !== 'writings') || source === 'other') return;
        hands.set(entityId, { by: source === 'import' ? 'import' : source === 'undo' ? 'restore' : 'agent', ...(tool ? { tool } : {}) });
        if (hands.size > 200) hands.delete(hands.keys().next().value!);
      });
      await idle();
      await quietly(catchUp);
      resolve();
    };
    if (navigator.locks) void navigator.locks.request('writer-cuts', () => new Promise<void>(() => { void begin(); })); else void begin();
  });
  return started;
}

/** Look at a chapter at once, without waiting for its turn: before showing its past. */
export async function lookNow(projectId: string, writingId: string, eraId?: string): Promise<void> {
  if (eraId) { const variant = await db.worldEraVariants.where('[projectId+eraId+kind+entityId]').equals([projectId, eraId, 'writings', writingId]).first(); if (variant?.document) await send(variant.document.root as unknown as Row, { eraId }); return; }
  const row = await db.writings.get(writingId);
  if (row?.projectId !== projectId) return;
  if (!known.has(ownerOf(projectId, writingId)) && await cutsDb().seen.get(ownerOf(projectId, writingId))) known.add(ownerOf(projectId, writingId));
  await send(row);
}

/** Everything there is to know about a book's cuts, now: what was still waiting for its turn is looked at first. */
export async function settleNow(projectId: string): Promise<void> {
  await line;
  const seen = new Map((await cutsDb().seen.where('projectId').equals(projectId).toArray()).map(row => [row.owner, row.version]));
  for (const owner of seen.keys()) known.add(owner);
  const late: Row[] = [];
  await db.writings.where('projectId').equals(projectId).each(row => { if (seen.get(ownerOf(projectId, row.id)) !== row.updatedAt) late.push(row); });
  for (const row of late) { const hand = hands.get(row.id); hands.delete(row.id); sent.set(row.id, row.updatedAt); await send(row, hand); }
  await cutsWorker.settle(projectId);
}
