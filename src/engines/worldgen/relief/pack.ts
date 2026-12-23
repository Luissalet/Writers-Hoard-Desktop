// ============================================
// Printed relief — the piece of a world, ready to be modelled
// ============================================
// What leaves Writer for a 3D model of a map: heights, water and cover as grids,
// and everything with a name or a line as vectors, in kilometres from the
// north-west corner of the frame. It knows nothing of millimetres or nozzles;
// that is the modeller's business. Pure data in, pure data out, no DOM.

import { Biome, type WorldData } from '../core/types';
import type { HumanGeography } from '../core/settlements';
import type { WorldEdit } from '../core/edits';
import { fogMask, FOG_HIDDEN, FOG_HEARD, type ReaderStart } from '../core/readerFog';
import { storyEventsFrom, storyKnownBy } from '../core/storyEvents';
import { generateRegion } from '../region/generate';
import { kmPerWorldCell } from '../region/terrain';
import { Cover, type RegionData } from '../region/types';
import { cropFrame, cropRings, type ReliefCrop } from './crop';

export const RELIEF_FORMAT = 'hoard-relief-map';

/** What covers the ground, in the words a model can use. */
export const Ground = { Open: 0, Wood: 1, Conifer: 2, Jungle: 3, Marsh: 4, Sand: 5, Rock: 6, Snow: 7, Field: 8 } as const;

export interface ReliefGrid { type: 'int16' | 'uint8'; data: string }
export type KmPoint = [number, number];
export interface ReliefPlace { name: string; kind: string; x: number; y: number; size: number; walls: boolean; port: boolean; population?: number; key?: string }
export interface ReliefLabel { text: string; kind: string; x: number; y: number; angle: number; extentKm: number; weight: number }
export interface ReliefStory {
  chapter: number | null;
  events: { title: string; type: string; chapter: number | null; x: number; y: number }[];
  /** The way travelled, one line per leg, along the ground the travellers took. */
  legs: { points: KmPoint[]; chapter: number | null }[];
  /** 0 not known, 1 heard of, 2 seen. */
  fog?: ReliefGrid;
}
export interface ReliefPackage {
  format: typeof RELIEF_FORMAT; v: 1;
  title: string; subtitle: string; lang: 'es' | 'en';
  source: { uri: string; revision: string; world: string };
  frame: { widthKm: number; heightKm: number; cols: number; rows: number; /** Size of a world cell: finer shapes than this are invented detail. */ coarseKm?: number };
  /** Rings to cut; an island has none: `seed` is a point on it and `marginKm` the sea kept round it. */
  crop: { shape: ReliefCrop['shape']; rings: KmPoint[][]; seed?: KmPoint; marginKm?: number };
  elevationM: ReliefGrid; water: ReliefGrid; ground: ReliefGrid;
  rivers: { points: KmPoint[]; flow: number; name?: string }[];
  roads: { points: KmPoint[]; major: boolean }[];
  borders: { points: KmPoint[] }[];
  places: ReliefPlace[];
  labels: ReliefLabel[];
  story?: ReliefStory;
  /** How the author wants the model made (the parameters of the modeller). */
  model?: Record<string, unknown>;
}

export interface PackOptions {
  title: string; subtitle?: string; lang: 'es' | 'en'; uri: string; revision: string;
  crop: ReliefCrop;
  /** Cells along the longer side. */
  cells?: number;
  edits?: readonly WorldEdit[];
  /** The story as it stands at the end of a chapter; null = all of it; absent = no story. */
  story?: { chapter: number | null; fog: boolean; readerStart: ReaderStart; legs?: (from: { x: number; y: number }, to: { x: number; y: number }) => { x: number; y: number }[] | null };
  onProgress?: (stage: string, t: number) => void;
  /** Regional sheet for the frame, when a worker made it already. */
  region?: RegionData;
}

const CONIFER = new Set<number>([Biome.BorealForest, Biome.MontaneForest, Biome.Tundra, Biome.AlpineMeadow]);
const JUNGLE = new Set<number>([Biome.TropicalForest, Biome.TropicalRainforest, Biome.MonsoonForest, Biome.CloudForest, Biome.Mangrove, Biome.Bamboo]);
const SAND = new Set<number>([Biome.Desert, Biome.Erg, Biome.Beach, Biome.SaltFlat, Biome.FogDesert, Biome.CrystalFlats]);
const SNOW = new Set<number>([Biome.Glacier, Biome.IceCap]);
const ROCK = new Set<number>([Biome.Badlands, Biome.Volcanic, Biome.Reg]);

function groundOf(cover: number, biome: number): number {
  switch (cover) {
    case Cover.Wood: case Cover.Coppice: return CONIFER.has(biome) ? Ground.Conifer : JUNGLE.has(biome) ? Ground.Jungle : Ground.Wood;
    case Cover.Marsh: return Ground.Marsh;
    case Cover.Arable: case Cover.Orchard: case Cover.Vineyard: return Ground.Field;
    case Cover.Rock: case Cover.Scree: return Ground.Rock;
    case Cover.Snow: return Ground.Snow;
    case Cover.Dune: case Cover.Beach: return Ground.Sand;
    case Cover.Waste: return SNOW.has(biome) ? Ground.Snow : ROCK.has(biome) ? Ground.Rock : Ground.Sand;
    default:
      if (SNOW.has(biome)) return Ground.Snow;
      if (SAND.has(biome)) return Ground.Sand;
      return ROCK.has(biome) ? Ground.Rock : Ground.Open;
  }
}

export function encodeBytes(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}
export const gridOf = (data: Int16Array | Uint8Array): ReliefGrid => ({
  type: data instanceof Int16Array ? 'int16' : 'uint8', data: encodeBytes(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)),
});

const PLACE_SIZE: Record<string, number> = { capital: 1, city: 0.75, town: 0.5, village: 0.28 };
const round = (value: number, places = 3) => Math.round(value * 10 ** places) / 10 ** places;

/** A line thinned to what a printed line can show (`tol` km). */
export function thin(points: readonly KmPoint[], tol: number): KmPoint[] {
  if (points.length < 3) return points.map(([x, y]) => [round(x), round(y)]);
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = points[a], [bx, by] = points[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let far = -1, most = tol;
    for (let k = a + 1; k < b; k += 1) {
      const [px, py] = points[k];
      const d = len < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs((px - ax) * dy - (py - ay) * dx) / len;
      if (d > most) { most = d; far = k; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return points.filter((_, k) => keep[k]).map(([x, y]) => [round(x), round(y)]);
}

export function buildReliefPackage(world: WorldData, geo: HumanGeography, options: PackOptions): ReliefPackage {
  const { crop, edits = [] } = options;
  const kmCell = kmPerWorldCell(world);
  const frame = cropFrame(world, crop, kmCell);
  const aspect = frame.widthKm / frame.heightKm;
  const longest = Math.max(160, Math.min(900, Math.round(options.cells ?? 560)));
  // The regional generator sizes a sheet by its width; a tall crop gets its cells down the page instead.
  const res = Math.round(aspect >= 1 ? longest : longest * aspect);
  const region = options.region ?? generateRegion(world, geo, { cx: frame.cx, cy: frame.cy, spanKm: frame.widthKm }, {
    params: { res, aspect, detail: 0.8, sites: 'auto' }, sitesPolicy: world.painted?.sitesPolicy, onProgress: options.onProgress,
  });
  const cols = region.width - region.margin * 2, rows = region.height - region.margin * 2;
  const kmX = region.metresPerCell / 1000, widthKm = cols * kmX, heightKm = rows * kmX;
  const n = cols * rows, m = region.margin;
  const elevation = new Int16Array(n), water = new Uint8Array(n), ground = new Uint8Array(n);
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
    const from = (y + m) * region.width + x + m, to = y * cols + x;
    elevation[to] = Math.max(-12000, Math.min(12000, Math.round(region.elevation[from] * 1000)));
    water[to] = region.water[from];
    ground[to] = region.water[from] ? 0 : groundOf(region.cover[from], region.biome[from]);
  }
  // World cell → km from the frame's corner. x is brought to the sheet's side of the seam.
  const wrap = world.domain?.topology !== 'finite';
  const x0 = region.originX + m * region.worldPerCellX, y0 = region.originY + m * region.worldPerCellY;
  const toKm = (wx: number, wy: number): KmPoint => {
    let dx = wx - x0;
    const middle = cols * region.worldPerCellX / 2;
    if (wrap) { while (dx - middle > world.width / 2) dx -= world.width; while (dx - middle < -world.width / 2) dx += world.width; }
    return [dx / region.worldPerCellX * kmX, (wy - y0) / region.worldPerCellY * kmX];
  };
  const inFrame = ([x, y]: KmPoint, pad = 0) => x >= -pad && y >= -pad && x <= widthKm + pad && y <= heightKm + pad;
  const fromSheet = (p: { x: number; y: number }): KmPoint => [(p.x - m + 0.5) * kmX, (p.y - m + 0.5) * kmX];
  const pad = widthKm * 0.02, tol = kmX * 0.35;
  /** The runs of a line that fall in the frame. */
  const runs = (points: KmPoint[]): KmPoint[][] => {
    const out: KmPoint[][] = []; let run: KmPoint[] = [];
    for (const point of points) {
      if (inFrame(point, pad)) run.push(point);
      else { if (run.length > 1) out.push(run); run = []; }
    }
    if (run.length > 1) out.push(run);
    return out.map(line => thin(line, tol)).filter(line => line.length > 1);
  };

  const rivers = region.streams.flatMap(stream => runs(stream.pts.map(fromSheet))
    .map(points => ({ points, flow: round(stream.trunk ? Math.max(0.35, stream.worldFlow ?? stream.flow) : stream.flow * 0.34, 3), ...(stream.name ? { name: stream.name } : {}) })));

  const worldLine = (cells: ArrayLike<number>): KmPoint[] => Array.from(cells as ArrayLike<number>, cell => toKm((cell % world.width) + 0.5, Math.floor(cell / world.width) + 0.5));
  // Regional tracks follow the ground; without any (a whole continent) the world's own roads do.
  const sheetRoads = region.tracks.filter(track => track.kind !== 'path');
  const roads = (sheetRoads.length ? sheetRoads.map(track => ({ line: track.pts.map(fromSheet), major: track.kind === 'road' }))
    : geo.roads.map(road => ({ line: smooth(worldLine(road.cells)), major: road.major })))
    .flatMap(({ line, major }) => runs(line).map(points => ({ points, major })));

  const places: ReliefPlace[] = [];
  for (const place of geo.settlements) {
    const at = toKm(place.x + 0.5, place.y + 0.5);
    if (!inFrame(at)) continue;
    places.push({ name: place.name, kind: place.rank, x: round(at[0]), y: round(at[1]), size: PLACE_SIZE[place.rank] ?? 0.3, walls: place.rank === 'capital' || place.rank === 'city', port: place.port, population: place.population, ...(place.sourceKey ? { key: place.sourceKey } : {}) });
  }
  for (const ruin of geo.ruins) {
    const at = toKm(ruin.x + 0.5, ruin.y + 0.5);
    if (inFrame(at)) places.push({ name: ruin.name, kind: `ruin:${ruin.kind}`, x: round(at[0]), y: round(at[1]), size: 0.3, walls: false, port: false });
  }
  for (const mark of world.painted?.stamps ?? []) {
    const at = toKm(mark.x + 0.5, mark.y + 0.5);
    if (inFrame(at)) places.push({ name: mark.name ?? '', kind: `stamp:${mark.glyph}`, x: round(at[0]), y: round(at[1]), size: mark.size === 'L' ? 0.5 : 0.35, walls: false, port: false });
  }
  for (const mark of world.landmarks) if (mark.type === 'volcano') {
    const at = toKm(mark.x + 0.5, mark.y + 0.5);
    if (inFrame(at)) places.push({ name: '', kind: 'volcano', x: round(at[0]), y: round(at[1]), size: round(0.3 + mark.strength * 0.5, 2), walls: false, port: false });
  }
  if (sheetRoads.length || widthKm < 400) for (const place of region.places) {
    if (place.worldId !== undefined || !['village', 'hamlet', 'abbey', 'tower', 'mill', 'inn', 'mine', 'bridge'].includes(place.kind)) continue;
    const at = fromSheet(place);
    if (inFrame(at)) places.push({ name: place.name, kind: place.kind, x: round(at[0]), y: round(at[1]), size: place.kind === 'village' ? 0.28 : 0.16, walls: false, port: false });
  }

  const labels: ReliefLabel[] = [];
  for (const feature of geo.features) {
    const at = toKm(feature.x + 0.5, feature.y + 0.5);
    if (!inFrame(at) || !feature.name) continue;
    labels.push({ text: feature.name, kind: feature.kind, x: round(at[0]), y: round(at[1]), angle: round(feature.angle ?? 0), extentKm: round(feature.extent * kmCell, 1), weight: round(feature.importance ?? 0.5) });
  }
  for (const label of world.painted?.labels ?? []) {
    const at = toKm(label.x, label.y);
    if (inFrame(at)) labels.push({ text: label.text, kind: `painted:${label.style}`, x: round(at[0]), y: round(at[1]), angle: round(label.angle ?? 0), extentKm: 0, weight: 1.2 });
  }

  const pack: ReliefPackage = {
    format: RELIEF_FORMAT, v: 1, title: options.title, subtitle: options.subtitle ?? '', lang: options.lang,
    source: { uri: options.uri, revision: options.revision, world: options.title },
    frame: { widthKm: round(widthKm), heightKm: round(heightKm), cols, rows, coarseKm: round(kmCell) },
    crop: { shape: crop.shape, rings: cropRings(crop, { widthKm, heightKm }).map(ring => ring.map(([x, y]): KmPoint => [round(x), round(y)])),
      ...(crop.shape === 'island' ? { seed: toKm(crop.x, crop.y).map(value => round(value)) as KmPoint, marginKm: crop.marginKm } : {}) },
    elevationM: gridOf(elevation), water: gridOf(water), ground: gridOf(ground),
    rivers, roads, borders: borderLines(world, geo, toKm, inFrame, tol), places, labels,
  };
  if (options.story) pack.story = storyLayer(world, edits, options.story, { cols, rows, kmX, x0, y0, perX: region.worldPerCellX, perY: region.worldPerCellY, toKm, runs, inFrame });
  return pack;
}

/** Two passes of corner cutting: cell-by-cell routes become drawn lines. */
export function smooth(points: KmPoint[], passes = 2): KmPoint[] {
  let line = points;
  for (let pass = 0; pass < passes && line.length > 2; pass += 1) {
    const next: KmPoint[] = [line[0]];
    for (let k = 0; k + 1 < line.length; k += 1) {
      const [ax, ay] = line[k], [bx, by] = line[k + 1];
      next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    next.push(line[line.length - 1]); line = next;
  }
  return line;
}

/** Where one realm meets another on land, as smoothed lines. */
function borderLines(world: WorldData, geo: HumanGeography, toKm: (x: number, y: number) => KmPoint, inFrame: (p: KmPoint, pad?: number) => boolean, tol: number): { points: KmPoint[] }[] {
  const { width: W, height: H } = world, realm = geo.realmOf;
  if (!geo.realms.length || realm.length !== W * H) return [];
  const next = new Map<string, string[]>();
  const link = (a: string, b: string) => { (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a); };
  const finite = world.domain?.topology === 'finite';
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const here = realm[y * W + x];
    if (here < 0) continue;
    if (!inFrame(toKm(x + 0.5, y + 0.5), 60)) continue;
    const rx = x + 1 < W ? x + 1 : finite ? -1 : 0;
    if (rx > 0) { const right = realm[y * W + rx]; if (right >= 0 && right !== here) link(`${x + 1},${y}`, `${x + 1},${y + 1}`); }
    if (y + 1 < H) { const down = realm[(y + 1) * W + x]; if (down >= 0 && down !== here) link(`${x},${y + 1}`, `${x + 1},${y + 1}`); }
  }
  const out: { points: KmPoint[] }[] = [];
  const take = (from: string): string[] => {
    const path = [from]; let at = from;
    for (;;) {
      const on = next.get(at)?.pop();
      if (!on) return path;
      const back = next.get(on)!; back.splice(back.indexOf(at), 1);
      path.push(on); at = on;
    }
  };
  const starts = [...next.keys()].sort((a, b) => next.get(a)!.length % 2 === next.get(b)!.length % 2 ? 0 : next.get(a)!.length % 2 ? -1 : 1);
  for (const start of starts) while (next.get(start)?.length) {
    const path = take(start);
    if (path.length < 4) continue;
    const line = smooth(path.map(key => { const [x, y] = key.split(',').map(Number); return toKm(x, y); }), 3);
    out.push({ points: thin(line, tol) });
  }
  return out;
}

interface StoryFrame {
  cols: number; rows: number; kmX: number; x0: number; y0: number; perX: number; perY: number;
  toKm: (x: number, y: number) => KmPoint; runs: (points: KmPoint[]) => KmPoint[][]; inFrame: (p: KmPoint, pad?: number) => boolean;
}
function storyLayer(world: WorldData, edits: readonly WorldEdit[], story: NonNullable<PackOptions['story']>, frame: StoryFrame): ReliefStory {
  const known = storyKnownBy(storyEventsFrom(edits), story.chapter);
  const events = known.map(event => { const [x, y] = frame.toKm(event.x, event.y); return { title: event.title, type: event.type, chapter: event.chapter ?? null, x: round(x), y: round(y) }; });
  const way = known.filter(event => event.chapter !== undefined);
  const legs: ReliefStory['legs'] = [];
  for (let k = 1; k < way.length; k += 1) {
    const from = way[k - 1], to = way[k];
    if (Math.hypot(from.x - to.x, from.y - to.y) < 0.05) continue;
    const cells = story.legs?.(from, to) ?? null;
    const line = cells && cells.length > 1 ? smooth([frame.toKm(from.x, from.y), ...cells.slice(1, -1).map(cell => frame.toKm(cell.x, cell.y)), frame.toKm(to.x, to.y)]) : [frame.toKm(from.x, from.y), frame.toKm(to.x, to.y)];
    for (const points of frame.runs(line)) legs.push({ points, chapter: to.chapter ?? null });
  }
  const out: ReliefStory = { chapter: story.chapter, events: events.filter(event => frame.inFrame([event.x, event.y])), legs };
  if (story.fog) {
    const mask = fogMask(edits, world.width, world.height, story.readerStart, story.chapter, world.elevation, world.domain?.topology !== 'finite');
    const fog = new Uint8Array(frame.cols * frame.rows);
    let hidden = false;
    for (let y = 0; y < frame.rows; y += 1) {
      const wy = Math.min(world.height - 1, Math.max(0, Math.floor(frame.y0 + (y + 0.5) * frame.perY)));
      for (let x = 0; x < frame.cols; x += 1) {
        const wx = ((Math.floor(frame.x0 + (x + 0.5) * frame.perX) % world.width) + world.width) % world.width;
        const state = mask[wy * world.width + wx];
        fog[y * frame.cols + x] = state === FOG_HIDDEN ? 0 : state === FOG_HEARD ? 1 : 2;
        if (state === FOG_HIDDEN || state === FOG_HEARD) hidden = true;
      }
    }
    if (hidden) out.fog = gridOf(fog);
  }
  return out;
}
