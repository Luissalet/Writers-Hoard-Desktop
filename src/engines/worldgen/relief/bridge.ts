import { worldEraToolScope } from '@/services/worldEras/toolScope';
import { assertEngineEnabled, assertRowInScope, BridgeError, optBoolean, optString, requireString, type ToolArgs, withAudit } from '@/services/aiBridge/tools/shared';
import { generateId } from '@/utils/idGenerator';
import { worldgenScopeOperations } from '../era';
import { kmPerWorldCell } from '../region/terrain';
import { insideWorld, normalizeCrop, type ReliefCrop } from './crop';
import { madeOf, makeRelief } from './made';
import { firstCrop, openReliefWorld } from './source';
import { changeRelief, normalizeModel, normalizeOptions, ReliefError, type ReliefChange } from './store';
import type { ReliefModel } from './types';

async function context(args: ToolArgs, writes = false) {
  const worldId = requireString(args, 'worldId'), requested = worldEraToolScope(args), row = await worldgenScopeOperations(requested).worlds.getOne(worldId);
  if (!row) throw new BridgeError('not-found', 'No generated world with that ID.');
  assertRowInScope(args, row.projectId);
  const projectId = optString(args, 'projectId');
  if (projectId && projectId !== row.projectId) throw new BridgeError('scope', 'The world belongs to a different project.');
  if (writes) await assertEngineEnabled(row.projectId, 'worldgen');
  return { row, scope: { projectId: row.projectId, eraId: requested?.eraId } };
}
const fail = (error: unknown): never => { throw error instanceof ReliefError ? new BridgeError(error.code, error.code === 'unavailable' && error.message === 'hub' ? 'The Hoard hub does not answer: it is what takes the map to the app that makes models.' : error.message) : error; };

async function whListReliefModels(args: ToolArgs) {
  const { row } = await context(args), models = row.reliefModels ?? [];
  if (!optBoolean(args, 'state')) return { worldId: row.id, models };
  try { return { worldId: row.id, models: await Promise.all(models.map(async model => ({ ...model, ...await madeOf(model.id) }))) }; } catch (error) { return fail(error); }
}

async function whSaveReliefModel(args: ToolArgs) {
  const { row, scope } = await context(args, true), id = optString(args, 'modelId') ?? generateId('relief'), before = row.reliefModels?.find(model => model.id === id) ?? null;
  if (args.modelId !== undefined && !before) throw new BridgeError('not-found', 'No relief model with that ID in this world.');
  try {
    let crop: ReliefCrop | undefined = before?.crop;
    if (args.crop || !crop) {
      const source = await openReliefWorld(row, scope), asked = { ...(args.crop ?? {}) } as Record<string, unknown>;
      const fallback = crop ?? firstCrop(source);
      if (typeof asked.place === 'string') {
        const wanted = asked.place.trim().toLocaleLowerCase(), place = source.world.geo.settlements.find(each => each.name.toLocaleLowerCase() === wanted);
        if (!place) throw new ReliefError('not-found', `No town called ${asked.place} in this world.`);
        asked.x = place.x + 0.5; asked.y = place.y + 0.5;
      }
      delete asked.place;
      try { crop = insideWorld(source.world.data, normalizeCrop(args.crop ? { x: fallback.x, y: fallback.y, ...asked } : fallback), kmPerWorldCell(source.world.data)); } catch (error) { throw new ReliefError('bad-args', error instanceof Error ? error.message : String(error)); }
    }
    const now = Date.now(), given = (args.options ?? {}) as Record<string, unknown>, options = { ...before?.options, ...normalizeOptions(given) } as Record<string, unknown>;
    for (const key of Object.keys(given)) if (given[key] === null) delete options[key];
    const story = args.story === undefined ? before?.story : (args.story ?? undefined) as ReliefModel['story'];
    const after = normalizeModel({ id, title: optString(args, 'title') ?? before?.title ?? row.title, crop, options, ...(story ? { story } : {}), ...(before?.strokes ? { strokes: before.strokes } : {}), createdAt: before?.createdAt ?? now, updatedAt: now });
    const change: ReliefChange = { id, before, after };
    await changeRelief({ kind: 'world', id: row.id }, scope, change);
    return withAudit({ worldId: row.id, modelId: id, model: after }, { projectId: scope.projectId, entityId: row.id, table: 'generatedWorlds', kind: 'update', summary: 'saved a relief model', before: { __relief: change } });
  } catch (error) {
    if (error instanceof ReliefError && error.code === 'pending') return { worldId: row.id, pending: true, message: error.message };
    return fail(error);
  }
}

async function saved(args: ToolArgs, writes = false) {
  const found = await context(args, writes), id = requireString(args, 'modelId'), model = found.row.reliefModels?.find(each => each.id === id);
  if (!model) throw new BridgeError('not-found', 'No relief model with that ID in this world.');
  return { ...found, model };
}

async function whMakeReliefModel(args: ToolArgs) {
  const { row, model } = await saved(args);
  try { return { worldId: row.id, modelId: model.id, making: await makeRelief(model.id, model.title) }; } catch (error) { return fail(error); }
}

async function whRemoveReliefModel(args: ToolArgs) {
  const { row, scope, model } = await saved(args, true), change: ReliefChange = { id: model.id, before: model, after: null };
  try { await changeRelief({ kind: 'world', id: row.id }, scope, change); } catch (error) { return fail(error); }
  return withAudit({ worldId: row.id, modelId: model.id }, { projectId: scope.projectId, entityId: row.id, table: 'generatedWorlds', kind: 'update', summary: 'removed a relief model', before: { __relief: change } });
}

export const RELIEF_HANDLERS = {
  wh_list_relief_models: whListReliefModels,
  wh_save_relief_model: whSaveReliefModel,
  wh_make_relief_model: whMakeReliefModel,
  wh_remove_relief_model: whRemoveReliefModel,
};
