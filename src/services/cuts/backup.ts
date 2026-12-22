// The drawer travels with its book in a backup, although it lives in a database
// of its own. A backup made before the drawer existed simply brings none.

import Dexie from 'dexie';
import { readJson, registerBackupStrategy, type ImportContext } from '@/engines/_shared/backupRegistry';
import { base64ToBytes, bytesToBase64 } from './bytes';
import { cutsDb, type Asset, type Cut, type Draft, type TurnRow } from './store';

interface Portable { v: 1; cuts: Cut[]; turns: TurnRow[]; drafts: Array<Draft & { gz: string }>; assets: Asset[] }
const pathOf = (projectDir: string) => `${projectDir}/cuts/drawer.json`;

export async function exportDrawer(projectId: string): Promise<Portable | null> {
  const store = cutsDb();
  const [cuts, turns, drafts] = await Promise.all([store.cuts.where('projectId').equals(projectId).toArray(), store.turns.where('projectId').equals(projectId).toArray(), store.drafts.where('projectId').equals(projectId).toArray()]);
  if (!cuts.length && !turns.length && !drafts.length) return null;
  const bodies = await store.bodies.bulkGet(drafts.map(draft => draft.key));
  // Pictures are few and shared; carrying them all is simpler than unpacking every draft to know which ones it shows.
  const assets = await store.assets.toArray();
  return { v: 1, cuts, turns, drafts: drafts.flatMap((draft, index) => bodies[index] ? [{ ...draft, gz: bytesToBase64(bodies[index].gz) }] : []), assets };
}

const list = (value: unknown): Array<Record<string, unknown>> => Array.isArray(value) ? value.filter(row => row && typeof row === 'object') : [];
/** Only rows of this project get in, whatever the file says. */
export async function importDrawer(projectId: string, raw: unknown): Promise<void> {
  const data = raw as Partial<Portable> | null;
  if (!data || data.v !== 1) return;
  const store = cutsDb(), mine = (row: Record<string, unknown>) => row.projectId === projectId;
  const cuts = list(data.cuts).filter(row => mine(row) && typeof row.id === 'string' && Array.isArray(row.paragraphs) && Array.isArray(row.hashes)) as unknown as Cut[];
  const turns = list(data.turns).filter(row => mine(row) && typeof row.id === 'string') as unknown as TurnRow[];
  const drafts = list(data.drafts).filter(row => mine(row) && typeof row.key === 'string' && typeof row.gz === 'string') as unknown as Array<Draft & { gz: string }>;
  const assets = list(data.assets).filter(row => typeof row.hash === 'string' && typeof row.data === 'string') as unknown as Asset[];
  await store.transaction('rw', [store.cuts, store.turns, store.drafts, store.bodies, store.assets], async () => {
    await store.cuts.bulkPut(cuts); await store.turns.bulkPut(turns); await store.assets.bulkPut(assets);
    await store.bodies.bulkPut(drafts.map(({ key, gz }) => ({ key, gz: base64ToBytes(gz) })));
    await store.drafts.bulkPut(drafts.map(({ gz: _gz, ...draft }) => { void _gz; return draft; }));
  });
}

registerBackupStrategy({
  engineId: 'cuts',
  tables: [],
  async exportProject({ zip, projectId, projectDir }) {
    // A broken drawer must not cost anybody the backup of the book.
    const data = await exportDrawer(projectId).catch(error => { console.warn('[cuts] the drawer is not in this backup', error); return null; });
    if (data) zip.file(pathOf(projectDir), JSON.stringify(data));
  },
  async inspectImport() { return []; },
  async importProject({ zip, projectId, projectDir }: ImportContext) {
    const data = await readJson<Portable>(zip, pathOf(projectDir));
    if (!data) return;
    const write = () => Dexie.ignoreTransaction(() => { void importDrawer(projectId, data).catch(error => console.warn('[cuts] the drawer of this backup could not be read', error)); });
    // Another database, another transaction: it is written once the book is safely in.
    let transaction = Dexie.currentTransaction;
    if (!transaction) { write(); return; }
    while (transaction.parent) transaction = transaction.parent;
    transaction.on('complete', write);
  },
});
