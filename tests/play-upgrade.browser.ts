import Dexie from 'dexie';
import { CURRENT_DB_VERSION, db } from '@/db';

/** A library from before the games opens with their tables, and no project has the engine that its author did not add. */
export async function testPlayUpgrade() {
  const schemaBefore = (names: readonly string[]) => Object.fromEntries(db.tables.filter(table => !names.includes(table.name)).map(table => [table.name, [table.schema.primKey.src, ...table.schema.indexes.map(index => index.src)].join(', ')]));
  const name = db.name, all = schemaBefore([]), old = schemaBefore(['playGames', 'playPages']);
  const project = (id: string, engines: string[]) => ({ id, title: id, enabledEngines: engines, engineOrder: [...engines], mode: 'novelist', type: 'standalone', status: 'draft', color: '#555555', description: '', createdAt: 1, updatedAt: 1 });
  const open = async (version: number, schema: Record<string, string>, rows: object[]) => {
    await db.delete();
    const previous = new Dexie(name); previous.version(version).stores(schema); await previous.open();
    await previous.table('projects').bulkAdd(rows); previous.close();
    await db.open();
    const left = await db.projects.toArray();
    if (db.verno !== CURRENT_DB_VERSION || JSON.stringify(left) !== JSON.stringify(rows)) throw new Error(`From ${version}: ${JSON.stringify(left)}`);
    if (await db.playGames.count() !== 0 || await db.playPages.where('gameId').equals('x').count() !== 0) throw new Error(`From ${version}: the tables of the games`);
    db.close();
  };
  await open(49, old, [project('a-novel', ['writings', 'codex', 'timeline']), project('b-notes', ['notes'])]);
  await open(50, all, [project('a-novel', ['writings', 'codex']), project('b-played', ['writings', 'codex', 'play'])]);
  return [`49→${CURRENT_DB_VERSION} adds the tables of the games and no engine to any project`, 'A library already there opens as it was, with the engine where it had been added'];
}
