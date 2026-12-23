import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { contentStamp } from '@/services/familyMaterials';
import { mapPinOps, worldMapOps } from '@/engines/maps/operations';
import { scopedTableOps } from '@/services/worldEras/tableOps';
import type { WorldEraScope } from '@/services/worldEras/types';
import type { MapPin, WorldMap } from '@/types';
import { deserializeEdits, type WorldEdit } from '../core/edits';
import { kmPerWorldCell } from '../region/terrain';
import { stableStringify } from '../region/workerProtocol';
import { worldgenScopeOperations } from '../era';
import type { GeneratedWorld } from '../types';
import { normalizeCrop, type ReliefCrop } from './crop';
import { RELIEF_BRUSHES } from './fromPicture';
import { RELIEF_THEMES, type ReliefModel, type ReliefOptions, type ReliefOwner } from './types';

export class ReliefError extends Error {
  readonly code: 'bad-args' | 'not-found' | 'conflict' | 'pending' | 'unavailable';
  constructor(code: ReliefError['code'], message: string) { super(message); this.code = code; }
}
export const MAX_STROKES = 400;

const CHOICES = {
  places: ['auto', 'all', 'towns', 'cities', 'none'], names: ['raised', 'engraved', 'none'], base: ['plinth', 'frame', 'none'], trail: ['cord', 'pins', 'both', 'none'],
  color: ['color', 'mono'], theme: RELIEF_THEMES, tiles: ['auto', 'one'], joint: ['keys', 'pins', 'none'],
} as const;
const RANGES = { size_mm: [40, 1200], relief_mm: [0, 80], river_detail: [0, 1], max_colors: [2, 16], nozzle_mm: [0.15, 1] } as const;
const SWITCHES = ['forests', 'rivers', 'roads', 'borders', 'compass', 'sea_lines', 'scale_bar', 'expand'] as const;
const TEXTS = { title: 80, subtitle: 120 } as const;

export function normalizeOptions(input: unknown): ReliefOptions {
  if (input === undefined || input === null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) throw new ReliefError('bad-args', 'options must be an object.');
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    if (key in CHOICES) {
      const allowed = CHOICES[key as keyof typeof CHOICES] as readonly string[];
      if (typeof value !== 'string' || !allowed.includes(value)) throw new ReliefError('bad-args', `options.${key} must be one of ${allowed.join(', ')}.`);
    } else if (key in RANGES) {
      const [min, max] = RANGES[key as keyof typeof RANGES];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new ReliefError('bad-args', `options.${key} must be a number from ${min} to ${max}.`);
    } else if ((SWITCHES as readonly string[]).includes(key)) {
      if (typeof value !== 'boolean') throw new ReliefError('bad-args', `options.${key} must be true or false.`);
    } else if (key in TEXTS) {
      if (typeof value !== 'string' || value.length > TEXTS[key as keyof typeof TEXTS]) throw new ReliefError('bad-args', `options.${key} must be text of at most ${TEXTS[key as keyof typeof TEXTS]} characters.`);
    } else throw new ReliefError('bad-args', `Unknown option: ${key}.`);
    out[key] = value;
  }
  return out as ReliefOptions;
}

export function normalizeModel(input: ReliefModel): ReliefModel {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!input.id || !title || title.length > 120) throw new ReliefError('bad-args', 'A model needs a title of at most 120 characters.');
  let crop: ReliefCrop;
  try { crop = normalizeCrop(input.crop); } catch (error) { throw new ReliefError('bad-args', error instanceof Error ? error.message : String(error)); }
  const story = input.story;
  if (story && (typeof story.fog !== 'boolean' || (story.chapter !== null && !(Number.isInteger(story.chapter) && (story.chapter as number) >= 0)))) throw new ReliefError('bad-args', 'story must be {chapter: whole number or null, fog: true or false}.');
  const strokes = input.strokes ?? [];
  if (!Array.isArray(strokes) || strokes.length > MAX_STROKES || !strokes.every(stroke => stroke && RELIEF_BRUSHES.includes(stroke.op) && Array.isArray(stroke.points) && stroke.points.length > 0 && stroke.points.length <= 2000
    && stroke.points.every(point => Array.isArray(point) && point.length === 2 && point.every(value => typeof value === 'number' && value >= -0.1 && value <= 1.1))
    && stroke.radius > 0 && stroke.radius <= 0.5 && stroke.strength > 0 && stroke.strength <= 1)) throw new ReliefError('bad-args', `strokes must be up to ${MAX_STROKES} {op, points: [[x, y]] from 0 to 1, radius up to 0.5, strength up to 1}; op is one of ${RELIEF_BRUSHES.join(', ')}.`);
  return { id: input.id, title, crop, options: normalizeOptions(input.options), ...(story ? { story: { chapter: story.chapter, fog: story.fog } } : {}), ...(strokes.length ? { strokes } : {}),
    createdAt: input.createdAt, updatedAt: input.updatedAt };
}

export type ReliefRow = GeneratedWorld | WorldMap;
const tableOf = (owner: ReliefOwner): 'worldMaps' | 'generatedWorlds' => owner.kind === 'map' ? 'worldMaps' : 'generatedWorlds';
const eraRows = (owner: ReliefOwner, scope: WorldEraScope) => owner.kind === 'map' ? scopedTableOps<WorldMap>(scope, 'worldMaps', 'projectId', worldMapOps) : worldgenScopeOperations(scope).worlds;
export async function readOwner(owner: ReliefOwner, scope?: WorldEraScope): Promise<ReliefRow | null> {
  const row = scope?.eraId ? await eraRows(owner, scope).getOne(owner.id) : owner.kind === 'map' ? await db.worldMaps.get(owner.id) : await db.generatedWorlds.get(owner.id);
  return row ?? null;
}
export const pinsOf = (mapId: string, scope?: WorldEraScope): Promise<MapPin[]> => scopedTableOps<MapPin>(scope, 'mapPins', 'mapId', mapPinOps).getAll(mapId);

export interface ReliefChange { id: string; before: ReliefModel | null; after: ReliefModel | null }

/** Save, replace or remove one recipe. Refused when it is no longer what the caller last saw. */
export async function changeRelief(owner: ReliefOwner, scope: WorldEraScope, change: ReliefChange): Promise<void> {
  const table = tableOf(owner);
  await db.transaction('rw', scope.eraId ? db.tables : [db.table(table)], async () => {
    const row = await readOwner(owner, scope);
    if (!row || row.projectId !== scope.projectId) throw new ReliefError('not-found', 'The map is not there any more.');
    const current = row.reliefModels ?? [], found = current.find(model => model.id === change.id) ?? null;
    if (stableStringify(found) !== stableStringify(change.before)) throw new ReliefError('conflict', 'The model was changed somewhere else.');
    const reliefModels = found ? current.flatMap(model => model.id === change.id ? (change.after ? [change.after] : []) : [model]) : [...current, ...(change.after ? [change.after] : [])];
    // The map itself has not changed, so its own date stays.
    if (scope.eraId) await eraRows(owner, scope).update(owner.id, { reliefModels });
    else await db.table(table).update(owner.id, { reliefModels });
  });
  notifyDataChanged({ source: 'other', table, projectId: scope.projectId, entityId: owner.id });
}

export interface FoundRelief { model: ReliefModel; owner: ReliefOwner; row: ReliefRow; scope: WorldEraScope }
/** Every recipe of the library, or the one with this id. An era's own copy of a map answers only for the recipes the map itself does not have. */
export async function allReliefs(id?: string): Promise<FoundRelief[]> {
  const out: FoundRelief[] = [], known = new Set<string>();
  const take = (kind: ReliefOwner['kind'], row: ReliefRow, scope: WorldEraScope) => {
    for (const model of row.reliefModels ?? []) if ((!id || model.id === id) && !known.has(model.id)) { known.add(model.id); out.push({ model, owner: { kind, id: row.id }, row, scope }); }
  };
  const has = (row: { reliefModels?: ReliefModel[] }) => !!row.reliefModels?.length;
  await Promise.all([db.generatedWorlds.filter(has).each(row => take('world', row, { projectId: row.projectId })), db.worldMaps.filter(has).each(row => take('map', row, { projectId: row.projectId }))]);
  if (id && out.length) return out;
  const eras = await db.worldEraVariants.filter(variant => (variant.kind === 'worldgen' || variant.kind === 'maps') && !variant.hidden && !variant.archived && has((variant.document?.root ?? {}) as { reliefModels?: ReliefModel[] })).toArray();
  for (const variant of eras) {
    const owner: ReliefOwner = { kind: variant.kind === 'maps' ? 'map' : 'world', id: variant.entityId }, scope = { projectId: variant.projectId, eraId: variant.eraId }, row = await readOwner(owner, scope).catch(() => null);
    if (row) take(owner.kind, row, scope);
  }
  return out;
}

/** World edits that say something about a piece of the map: strokes and marks that fall in it, and everything that has no one place. */
export function editsInCrop(edits: readonly WorldEdit[], row: GeneratedWorld, crop: ReliefCrop, story: boolean): WorldEdit[] {
  if (crop.shape === 'island') return edits.filter(edit => story || (edit.kind !== 'fog' && edit.kind !== 'story' && edit.kind !== 'storyRemove'));
  const width = row.params.width ?? 2048, km = kmPerWorldCell({ width, params: row.params }), across = crop.shape === 'hexes' ? crop.widthKm * (2 + 2 * Math.max(0, ...crop.hexes.flat().map(Math.abs))) : Math.max(crop.widthKm, 'heightKm' in crop ? crop.heightKm : 0);
  const reach = across / km / 2 + 24;
  const near = (x: number, y: number, pad = 0) => { let dx = Math.abs(x - crop.x) % width; if (dx > width / 2) dx = width - dx; return dx <= reach + pad && Math.abs(y - crop.y) <= reach + pad; };
  return edits.filter(edit => {
    if (edit.kind === 'fog' || edit.kind === 'story' || edit.kind === 'storyRemove') return story;
    if (edit.kind === 'zone' || edit.kind === 'zoneRemove' || edit.kind === 'lock' || edit.kind === 'crossing') return false;
    if ('stroke' in edit && edit.stroke) return edit.stroke.pts.some(point => near(point.x, point.y, edit.stroke.radius));
    if ('pts' in edit && Array.isArray(edit.pts)) return edit.pts.some(point => near(point.x, point.y));
    if ('x' in edit && typeof edit.x === 'number' && 'y' in edit && typeof edit.y === 'number' && edit.kind !== 'move') return near(edit.x, edit.y, 'radius' in edit && typeof edit.radius === 'number' ? edit.radius : 0);
    const spot = 'key' in edit && typeof edit.key === 'string' ? /:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(edit.key) : null;
    return spot ? near(Number(spot[1]), Number(spot[2])) || (edit.kind === 'move' && near(edit.x, edit.y)) : true;
  });
}

const cut = (data: string | undefined) => data ? `${data.length}:${data.slice(0, 48)}:${data.slice(-64)}` : '';
/** What makes a model out of date: the piece of map it is cut from, and what was asked of it. Its own name in the list is not. */
export function reliefRevision(model: Pick<ReliefModel, 'crop' | 'options' | 'story' | 'strokes'>, owner: ReliefOwner, row: ReliefRow, pins: readonly MapPin[] = []): string {
  const recipe = [model.crop, model.options, model.story ?? null, model.strokes ?? []];
  if (owner.kind === 'map') {
    const map = row as WorldMap;
    return contentStamp(map.title, cut(map.backgroundImage), map.widthKm ?? 0, map.features ?? [], pins.map(pin => [pin.id, pin.name, pin.icon, pin.position, pin.size ?? 'M']).sort(), model.story ? map.exploration ?? null : null, recipe);
  }
  const world = row as GeneratedWorld;
  let edits: unknown = world.edits ?? '';
  try { edits = editsInCrop(deserializeEdits(world.edits ?? '[]'), world, model.crop, !!model.story); } catch { /* an unreadable list counts whole */ }
  return contentStamp(world.title, world.params, world.mapWidthKm ?? 0, world.domainRevision ?? 0, edits, model.story?.fog ? world.presentation?.readerStart ?? '' : '', recipe);
}
