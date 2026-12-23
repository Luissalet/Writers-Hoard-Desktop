// ============================================================================
// Where what was cut is kept
// ============================================================================
//
// A database of its own, apart from the manuscript's. Nothing here takes part in
// a save: if this database is slow, full or broken, the chapter never notices.
// Images live once, by content; whole texts are stored compressed.

import Dexie, { type Table } from 'dexie';
import type { FoundCut, FoundDraft, Hand, Turn, Watch } from './engine';
import { fingerprint } from './text';

/** Where a cut was found: while writing, or later, in what Writer already kept. */
export type CutOrigin = 'live' | 'history' | 'deleted';
export interface Cut extends Omit<FoundCut, 'by'> {
  projectId: string; writingId: string; eraId?: string;
  /** Title of the chapter when it was cut. */
  chapter: string;
  by: Hand; origin: CutOrigin;
  /** How many times it has gone. */
  times: number;
  star?: 1; note?: string;
  /** Out of the drawer. It stays here and can come back. */
  dropped?: number;
  /** It is in the book again. */
  returned?: { writingId: string; at: number };
  /** Never offered again while writing. */
  quiet?: 1;
}
export interface TurnRow extends Turn { id: string; projectId: string; writingId: string; eraId?: string }
export interface Draft extends FoundDraft {
  /** `<owner>:<fingerprint>` */
  key: string; owner: string; projectId: string; writingId: string; eraId?: string; title: string; origin: CutOrigin; name?: string;
}
export interface Body { key: string; gz: Uint8Array }
export interface WatchRow { owner: string; projectId: string; writingId: string; eraId?: string; title: string; watch: Watch; gz: Uint8Array }
export interface Seen { owner: string; projectId: string; version: number }
export interface VectorRow { id: string; projectId: string; model: string; v: Int8Array }
/** What was offered at a scene's margin, and what became of it. */
export interface Asked { id: string; projectId: string; writingId: string; hashes: string[]; cutId: string; at: number; outcome: 'shown' | 'left' | 'brought' }
export interface Asset { hash: string; data: string }

export class CutsDB extends Dexie {
  cuts!: Table<Cut, [string, string]>;
  turns!: Table<TurnRow, string>;
  drafts!: Table<Draft, string>;
  bodies!: Table<Body, string>;
  watches!: Table<WatchRow, string>;
  seen!: Table<Seen, string>;
  vectors!: Table<VectorRow, [string, string]>;
  asked!: Table<Asked, string>;
  assets!: Table<Asset, string>;
  meta!: Table<{ key: string; value: unknown }, string>;
  constructor(name = 'WriterCuts') {
    super(name);
    this.version(1).stores({
      cuts: '[projectId+id], projectId, [projectId+writingId], at, *hashes',
      turns: 'id, projectId, [projectId+writingId], [projectId+toHash]',
      drafts: 'key, projectId, owner, [projectId+writingId]',
      bodies: 'key',
      watches: 'owner, projectId',
      seen: 'owner, projectId',
      vectors: '[projectId+id], projectId, model',
      asked: 'id, projectId, [projectId+writingId]',
      assets: 'hash',
      meta: 'key',
    });
  }
}
let opened: CutsDB | undefined;
export const cutsDb = (): CutsDB => (opened ??= new CutsDB());
/** The tests bring their own. */
export function useCutsDb(database: CutsDB | undefined): void { opened = database; }

export const ownerOf = (projectId: string, writingId: string, eraId?: string): string => JSON.stringify(eraId ? [projectId, writingId, eraId] : [projectId, writingId]);

async function through(bytes: BlobPart, stream: TransformStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
}
export const pack = (text: string): Promise<Uint8Array> => through(text, new CompressionStream('gzip') as unknown as TransformStream);
export const unpack = async (gz: Uint8Array): Promise<string> => new TextDecoder().decode(await through(gz as unknown as BlobPart, new DecompressionStream('gzip') as unknown as TransformStream));

const PICTURE = /(["'(])(data:[^"')]{2000,})(["')])/g;
/** Pictures inside a chapter are kept once, however many drafts show them. */
export async function withoutPictures(db: CutsDB, html: string): Promise<string> {
  if (!html.includes('data:')) return html;
  const found = new Map<string, string>();
  const lean = html.replace(PICTURE, (_, open: string, data: string, end: string) => {
    const middle = Math.floor(data.length / 2), hash = fingerprint(`${data.length}:${data.slice(0, 3000)}${data.slice(middle, middle + 3000)}${data.slice(-3000)}`);
    found.set(hash, data);
    return `${open}wh-cut:${hash}${end}`;
  });
  if (found.size) {
    const have = new Set((await db.assets.where('hash').anyOf([...found.keys()]).primaryKeys()) as string[]);
    const missing = [...found].filter(([hash]) => !have.has(hash)).map(([hash, data]) => ({ hash, data }));
    if (missing.length) await db.assets.bulkPut(missing);
  }
  return lean;
}
export async function withPictures(db: CutsDB, html: string): Promise<string> {
  const hashes = [...new Set([...html.matchAll(/wh-cut:([\w]+)/g)].map(found => found[1]))];
  if (!hashes.length) return html;
  const rows = new Map((await db.assets.bulkGet(hashes)).flatMap(row => row ? [[row.hash, row.data] as const] : []));
  return html.replace(/wh-cut:([\w]+)/g, (_, hash: string) => rows.get(hash) ?? '');
}

export async function readDraftBody(db: CutsDB, key: string): Promise<string | null> {
  const row = await db.bodies.get(key);
  return row ? withPictures(db, await unpack(row.gz)) : null;
}

/** File what the engine found. A passage cut twice is one passage, cut twice. */
export async function fileCuts(db: CutsDB, scope: { projectId: string; writingId: string; eraId?: string; title: string; origin: CutOrigin }, cuts: readonly FoundCut[]): Promise<string[]> {
  if (!cuts.length) return [];
  const unique = new Map(cuts.map(cut => [cut.id, cut]));
  const before = await db.cuts.bulkGet([...unique.keys()].map(id => [scope.projectId, id] as [string, string]));
  const rows = [...unique.values()].map((cut, index): Cut => {
    const old = before[index];
    if (old && scope.origin === 'history') return { ...old, at: Math.max(old.at, cut.at), born: Math.min(old.born, cut.born) };
    const row: Cut = {
      ...cut, projectId: scope.projectId, writingId: scope.writingId, ...(scope.eraId ? { eraId: scope.eraId } : {}), chapter: scope.title, origin: scope.origin, times: 1,
    };
    if (!old) return row;
    const kept: Partial<Cut> = { times: old.times + 1, born: Math.min(old.born, cut.born) };
    if (old.star) kept.star = 1;
    if (old.note) kept.note = old.note;
    if (old.quiet) kept.quiet = 1;
    return { ...row, ...kept };
  });
  await db.cuts.bulkPut(rows);
  return rows.map(row => row.id);
}
export async function fileTurns(db: CutsDB, scope: { projectId: string; writingId: string; eraId?: string }, turns: readonly Turn[]): Promise<void> {
  if (!turns.length) return;
  await db.turns.bulkPut(turns.map(turn => ({ ...turn, id: fingerprint(`${scope.writingId}|${turn.fromHash}|${turn.toHash}`), projectId: scope.projectId, writingId: scope.writingId, ...(scope.eraId ? { eraId: scope.eraId } : {}) })));
}
export async function fileDraft(db: CutsDB, scope: { owner: string; projectId: string; writingId: string; eraId?: string; title: string; origin: CutOrigin }, draft: FoundDraft, gz: Uint8Array): Promise<void> {
  const key = `${scope.owner}:${draft.id}`;
  await db.transaction('rw', [db.drafts, db.bodies], async () => {
    const old = draft.replaces ? await db.drafts.get(`${scope.owner}:${draft.replaces}`) : undefined;
    // A draft with a name was kept on purpose: it stays although the next one says everything it said.
    if (old && !old.name) { await db.drafts.delete(old.key); await db.bodies.delete(old.key); }
    const { owner, projectId, writingId, eraId, title, origin } = scope, same = await db.drafts.get(key);
    const { replaces: _replaced, ...kept } = draft; void _replaced;
    await db.drafts.put({ ...kept, key, owner, projectId, writingId, ...(eraId ? { eraId } : {}), title, origin, ...(same ? { origin: same.origin, at: Math.min(same.at, draft.at), ...(same.name ? { name: same.name } : {}) } : {}) });
    await db.bodies.put({ key, gz });
  });
}

/** Passages that are being written again somewhere: they are back in the book. */
export async function markReturned(db: CutsDB, projectId: string, writingId: string, fresh: readonly string[], here: ReadonlySet<string>, at: number): Promise<string[]> {
  if (!fresh.length) return [];
  const rows = await db.cuts.where('hashes').anyOf([...new Set(fresh)]).filter(row => row.projectId === projectId && !row.returned && row.at <= at).toArray();
  const back = rows.filter(row => row.hashes.filter(hash => here.has(hash)).length >= Math.max(1, row.hashes.length * 0.7));
  if (back.length) await db.cuts.bulkPut(back.map(row => ({ ...row, returned: { writingId, at } })));
  return back.map(row => row.id);
}

export async function forgetProject(db: CutsDB, projectId: string): Promise<void> {
  const keys = await db.drafts.where('projectId').equals(projectId).primaryKeys();
  await db.bodies.bulkDelete(keys as string[]);
  for (const table of [db.cuts, db.turns, db.drafts, db.watches, db.seen, db.vectors, db.asked] as Table[]) await table.where('projectId').equals(projectId).delete();
}

/** Bytes it takes, table by table. Text is counted as it is stored, two bytes a letter only when it has to be. */
export async function sizeOf(db: CutsDB, projectId?: string): Promise<Record<string, { rows: number; bytes: number }>> {
  const out: Record<string, { rows: number; bytes: number }> = {};
  const weigh = (value: unknown): number => {
    if (value instanceof Uint8Array || value instanceof Int8Array) return value.byteLength + 8;
    if (typeof value === 'string') return /^[\u0000-\u00ff]*$/.test(value) ? value.length + 2 : value.length * 2 + 2; // eslint-disable-line no-control-regex
    if (Array.isArray(value)) return value.reduce((sum: number, item) => sum + weigh(item) + 2, 4);
    if (value && typeof value === 'object') return Object.entries(value).reduce((sum, [key, item]) => sum + key.length + 2 + weigh(item), 4);
    return 9;
  };
  for (const table of db.tables) {
    let rows = 0, bytes = 0;
    await table.each((row: { projectId?: string }) => { if (projectId && row.projectId !== undefined && row.projectId !== projectId) return; rows++; bytes += weigh(row); });
    out[table.name] = { rows, bytes };
  }
  return out;
}
