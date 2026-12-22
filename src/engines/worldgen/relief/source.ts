import { fogOf } from '@/components/maps/mapExploration';
import { useLocaleStore } from '@/stores/localeStore';
import type { WorldEraScope } from '@/services/worldEras/types';
import type { WorldMap } from '@/types';
import { generateRegionAsync } from '../region/client';
import { kmPerWorldCell } from '../region/terrain';
import { resolvePresentation } from '../presentation';
import { openCartographerSource, type CartographerSource } from '../inWorldMaps/source';
import type { RegionData } from '../region/types';
import type { GeneratedWorld } from '../types';
import { cropFrame, insideWorld, islandBox, type ReliefCrop } from './crop';
import { applyStrokes, packPicture, PICTURE_KM, READ_SIDE, readPicture, type PictureRelief } from './fromPicture';
import { buildReliefPackage, type ReliefPackage } from './pack';
import { pinsOf, ReliefError, reliefRevision } from './store';
import type { ReliefModel, ReliefOwner } from './types';

export const reliefUri = (id: string) => `hoard://writer/relief/${encodeURIComponent(id)}`;
const spanish = () => useLocaleStore.getState().locale === 'es';

export async function openReliefWorld(row: GeneratedWorld, scope: WorldEraScope): Promise<CartographerSource> {
  const opened = await openCartographerSource(row, scope);
  if (!opened.ok) throw new ReliefError('pending', opened.message);
  return opened.source;
}

/** The land the largest town stands on, or the largest land of a world without towns; a rectangle over it when it is most of the world. */
export function firstCrop(source: CartographerSource): ReliefCrop {
  const { data, geo } = source.world, km = kmPerWorldCell(data);
  const town = [...geo.settlements].sort((a, b) => b.population - a.population)[0];
  const home = town ? { x: town.x + 0.5, y: town.y + 0.5 } : largestLand(data), box = home ? islandBox(data, home.x, home.y) : null;
  if (home && box && (box.x1 - box.x0) < data.width * 0.6) return { shape: 'island', x: home.x, y: home.y, marginKm: Math.round((box.x1 - box.x0) * km * 0.02) };
  const widthKm = Math.min(12000, data.width * km * 0.5);
  return insideWorld(data, { shape: 'rect', x: home?.x ?? data.width / 2, y: home?.y ?? data.height / 2, widthKm, heightKm: widthKm * 0.7 }, km);
}

function largestLand(world: CartographerSource['world']['data']): { x: number; y: number } | null {
  let best: { x: number; y: number; cells: number } | null = null; const seen: { x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let row = 0; row < 24; row += 1) for (let col = 0; col < 48; col += 1) {
    const x = Math.floor((col + 0.5) * world.width / 48), y = Math.floor((row + 0.5) * world.height / 24);
    if (world.elevation[y * world.width + x] <= 0 || seen.some(box => x >= box.x0 && x < box.x1 && y >= box.y0 && y < box.y1)) continue;
    const box = islandBox(world, x + 0.5, y + 0.5);
    if (!box) continue;
    seen.push(box);
    if (!best || box.cells > best.cells) best = { x: x + 0.5, y: y + 0.5, cells: box.cells };
  }
  return best;
}

const sheets: { world: object; key: string; region: Promise<RegionData> }[] = [];
/** The ground of a piece, kept for as long as only the look of the model changes. */
function groundOf(source: CartographerSource, crop: ReliefCrop, cells: number, onProgress?: (stage: string, t: number) => void): Promise<RegionData> {
  const { data, geo } = source.world, frame = cropFrame(data, crop, kmPerWorldCell(data)), aspect = frame.widthKm / frame.heightKm;
  const key = [frame.cx, frame.cy, frame.widthKm, frame.heightKm, cells].map(value => value.toFixed(3)).join();
  const known = sheets.find(sheet => sheet.world === data && sheet.key === key);
  if (known) return known.region;
  const res = Math.round(aspect >= 1 ? cells : cells * aspect);
  // Over a kilometre and a half to the cell a hamlet is smaller than the grid: only the world's own towns stand.
  const region = generateRegionAsync(data, geo, { cx: frame.cx, cy: frame.cy, spanKm: frame.widthKm }, {
    params: { res, aspect, detail: 0.8, sites: 'auto', ...(frame.widthKm / res > 1.5 ? { habitation: 0 } : {}) }, sitesPolicy: data.painted?.sitesPolicy, onProgress,
  });
  const sheet = { world: data, key, region };
  region.catch(() => { const at = sheets.indexOf(sheet); if (at >= 0) sheets.splice(at, 1); });
  sheets.unshift(sheet); sheets.length = Math.min(sheets.length, 3);
  return region;
}

export interface PackSettings { cells?: number; source?: CartographerSource; onProgress?: (stage: string, t: number) => void; /** What the package says it comes from, when it is not a saved recipe. */ uri?: string; revision?: string }
const FULL_CELLS = (sizeMm = 180) => Math.min(720, Math.max(420, sizeMm * 3));

export async function packWorldRelief(row: GeneratedWorld, scope: WorldEraScope, model: ReliefModel, options: PackSettings = {}): Promise<ReliefPackage> {
  const source = options.source ?? await openReliefWorld(row, scope), { data, geo } = source.world;
  const region = await groundOf(source, model.crop, Math.round(options.cells ?? FULL_CELLS(model.options.size_mm)), options.onProgress);
  const { planRoute, normalizeTravelProfile } = await import('../core/travel');
  const profile = normalizeTravelProfile(row.travelProfile);
  const legs = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const stop = (point: { x: number; y: number }) => ({ x: Math.floor(point.x), y: Math.floor(point.y), name: '' });
    for (const mode of ['horse', 'ship'] as const) {
      try {
        const route = planRoute(data, geo, stop(from) as never, stop(to) as never, { mode, season: 'summer', ...(Object.keys(profile).length ? { profile } : {}) }, spanish() ? 'es' : 'en');
        if (!route.impossible && route.cells.length > 1) return Array.from(route.cells, cell => ({ x: cell % data.width + 0.5, y: Math.floor(cell / data.width) + 0.5 }));
      } catch { /* a stop off the sheet: the straight way */ }
    }
    return null;
  };
  return withModel(buildReliefPackage(data, geo, {
    title: model.options.title || row.title, subtitle: model.options.subtitle ?? (model.story && model.story.chapter !== null ? (spanish() ? `Hasta el capítulo ${model.story.chapter}` : `Up to chapter ${model.story.chapter}`) : ''),
    lang: spanish() ? 'es' : 'en', uri: options.uri ?? reliefUri(model.id), revision: options.revision ?? reliefRevision(model, { kind: 'world', id: row.id }, row), crop: model.crop, edits: source.edits, region,
    ...(model.story ? { story: { ...model.story, readerStart: resolvePresentation(row.presentation).readerStart, legs } } : {}),
  }), model);
}

/** The picture at the size it is read at. */
export async function pictureOf(map: Pick<WorldMap, 'backgroundImage'>): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  if (!map.backgroundImage) throw new ReliefError('unavailable', 'This map has no picture to read a relief from.');
  const image = new Image(); image.src = map.backgroundImage; await image.decode();
  const scale = READ_SIDE / Math.max(image.naturalWidth, image.naturalHeight), width = Math.max(32, Math.round(image.naturalWidth * scale)), height = Math.max(32, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!; context.imageSmoothingQuality = 'high'; context.drawImage(image, 0, 0, width, height);
  return { data: context.getImageData(0, 0, width, height).data, width, height };
}

const readings = new Map<string, PictureRelief>();
/** The proposal for a picture, kept while the app is open: painting over it must not read it again. */
export async function readMapRelief(map: Pick<WorldMap, 'id' | 'backgroundImage'>): Promise<PictureRelief> {
  const key = `${map.id}:${map.backgroundImage?.length ?? 0}:${map.backgroundImage?.slice(-48) ?? ''}`, known = readings.get(key);
  if (known) return known;
  const relief = readPicture(await pictureOf(map));
  readings.set(key, relief); if (readings.size > 3) readings.delete(readings.keys().next().value!);
  return relief;
}

export async function packMapRelief(map: WorldMap, scope: WorldEraScope, model: ReliefModel, options: PackSettings = {}): Promise<ReliefPackage> {
  const base = applyStrokes(await readMapRelief(map), model.strokes ?? []), pins = await pinsOf(map.id, scope);
  let trail: { x: number; y: number }[] | undefined, explored: { cols: number; rows: number; seen: Uint8Array } | null = null;
  if (model.story && map.exploration) {
    trail = map.exploration.trail?.map(step => ({ x: step.x, y: step.y }));
    const fog = model.story.fog ? fogOf({ ...map.exploration, enabled: true }) : null;
    if (fog) explored = { cols: fog.cols, rows: fog.rows, seen: fog.cells };
  }
  return withModel(packPicture(base, {
    title: model.options.title || map.title, subtitle: model.options.subtitle, lang: spanish() ? 'es' : 'en', uri: options.uri ?? reliefUri(model.id), revision: options.revision ?? reliefRevision(model, { kind: 'map', id: map.id }, map, pins),
    widthKm: map.widthKm, features: map.features ?? [], pins, crop: model.crop, ...(trail ? { trail } : {}), explored,
  }), model);
}

/** The recipe travels with the map, so whoever makes the model makes this one. */
function withModel(pack: ReliefPackage, model: ReliefModel): ReliefPackage {
  const { title: _t, subtitle: _s, ...options } = model.options; void _t; void _s;
  return { ...pack, model: { ...options, ...(model.story ? { fog: model.story.fog } : {}) } };
}

/** The world may have to be made on this machine first: worth waiting for when another app has asked for it. */
export async function patiently<T>(work: () => Promise<T>, limitMs = 100_000): Promise<T> {
  const until = Date.now() + limitMs;
  for (;;) {
    try { return await work(); } catch (error) { if (!(error instanceof ReliefError) || error.code !== 'pending' || Date.now() > until) throw error; }
    await new Promise(resolve => window.setTimeout(resolve, 1500));
  }
}

export function packRelief(owner: ReliefOwner, scope: WorldEraScope, row: GeneratedWorld | WorldMap, model: ReliefModel, options: PackSettings = {}): Promise<ReliefPackage> {
  return owner.kind === 'map' ? packMapRelief(row as WorldMap, scope, model, options) : packWorldRelief(row as GeneratedWorld, scope, model, options);
}

/** The recipe of a map nobody has said anything about yet. */
export function plainModel(id: string, title: string, crop: ReliefCrop, now = Date.now()): ReliefModel {
  return { id, title, crop, options: {}, createdAt: now, updatedAt: now };
}
export const wholePicture = (map: Pick<WorldMap, 'widthKm'>, picture: Pick<PictureRelief, 'cols' | 'rows'>): ReliefCrop => {
  const widthKm = map.widthKm && map.widthKm > 0 ? map.widthKm : PICTURE_KM;
  return { shape: 'rect', x: picture.cols / 2, y: picture.rows / 2, widthKm, heightKm: widthKm * picture.rows / picture.cols };
};
