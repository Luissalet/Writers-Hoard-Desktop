// ============================================================================
// AI bridge tools — another name for a document
// ============================================================================

import { makeTableOps } from '@/engines/_shared';
import { scopedTableOps } from '@/services/worldEras/tableOps';
import { worldEraToolScope } from '@/services/worldEras/toolScope';
import { eraAdapterForTable } from '@/services/worldEras/adapters';
import { assertEngineEnabled, assertRowInScope, BridgeError, optEnum, requireString, withAudit, type ToolArgs } from './shared';

interface Named { id: string; projectId: string; [field: string]: unknown }

/** The documents a tool keeps in a row, and where each one has its name. */
export const RENAMABLE: Record<string, { table: string; engine: string; field?: string }> = {
  outline: { table: 'outlines', engine: 'outline' },
  timeline: { table: 'timelines', engine: 'timeline' },
  map: { table: 'worldMaps', engine: 'maps' },
  board: { table: 'boards', engine: 'board' },
  storyboard: { table: 'storyboards', engine: 'storyboard' },
  biography: { table: 'biographies', engine: 'biography', field: 'subjectName' },
  'generated-world': { table: 'generatedWorlds', engine: 'worldgen' },
};

export async function whRename(args: ToolArgs): Promise<unknown> {
  const type = optEnum(args, 'type', Object.keys(RENAMABLE));
  if (!type) throw new BridgeError('bad-args', `"type" is required: ${Object.keys(RENAMABLE).join(', ')}.`);
  const id = requireString(args, 'id'), title = requireString(args, 'title').trim(), { table, engine, field = 'title' } = RENAMABLE[type];
  const base = makeTableOps<Named>({ tableName: table, scopeField: 'projectId' });
  // Tools without versions by era keep one document for all of them.
  const ops = eraAdapterForTable(table) ? scopedTableOps(worldEraToolScope(args), table, 'projectId', base) : base;
  const row = await ops.getOne(id);
  if (!row) throw new BridgeError('not-found', `No ${type} with id "${id}".`);
  await assertEngineEnabled(row.projectId, engine);
  assertRowInScope(args, row.projectId);
  const was = String(row[field] ?? '');
  if (was !== title) await ops.update(id, { [field]: title });
  return withAudit({ id, type, title, was }, {
    projectId: row.projectId, entityId: id, kind: 'update', summary: `renamed ${type} "${was}" to "${title}"`, before: { [field]: was }, ...(was === title ? { reversible: false as const } : {}),
  });
}
