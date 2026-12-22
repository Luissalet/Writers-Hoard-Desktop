// ============================================
// Printed relief — which piece of the map
// ============================================

import type { WorldData } from '../core/types';

/** Centres are world cells (continuous); sizes are kilometres on the ground. */
export type ReliefCrop =
  | { shape: 'rect'; x: number; y: number; widthKm: number; heightKm: number }
  | { shape: 'circle'; x: number; y: number; widthKm: number }
  /** Hexagons that fit together: `widthKm` is one of them side to side, `hexes` their places ([0,0] at the centre). */
  | { shape: 'hexes'; x: number; y: number; widthKm: number; hexes: [number, number][] }
  /** The island (or the land) under the point, cut along its coast with `marginKm` of sea. */
  | { shape: 'island'; x: number; y: number; marginKm: number };

export const CROP_SHAPES = ['rect', 'circle', 'hexes', 'island'] as const;
export const CROP_KM = { min: 8, max: 12000 } as const;
export const MAX_HEXES = 19;

export interface CropFrame { cx: number; cy: number; widthKm: number; heightKm: number }

/** Centre of a hexagon of the honeycomb, in units of its side-to-side width; pointed ends north and south. */
export const hexCentre = ([q, r]: readonly [number, number]): [number, number] => [q + r / 2, r * Math.sqrt(3) / 2];
export function hexCorners(q: number, r: number): [number, number][] {
  const [cx, cy] = hexCentre([q, r]), radius = 1 / Math.sqrt(3);
  return Array.from({ length: 6 }, (_, k): [number, number] => {
    const angle = Math.PI / 6 + k * Math.PI / 3;
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
  });
}

/** The island under a cell: its box in cells, unwrapped round the seam. Null at sea. */
export function islandBox(world: WorldData, x: number, y: number): { x0: number; y0: number; x1: number; y1: number; cells: number } | null {
  const { width: W, height: H, elevation } = world, wrap = world.domain?.topology !== 'finite';
  const start = nearestLand(world, x, y);
  if (!start) return null;
  const seen = new Uint8Array(W * H), stack: [number, number][] = [start];
  let x0 = start[0], x1 = start[0], y0 = start[1], y1 = start[1], cells = 0;
  seen[start[1] * W + ((start[0] % W) + W) % W] = 1;
  while (stack.length) {
    const [px, py] = stack.pop()!;
    cells += 1; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = px + dx, ny = py + dy;
      if (ny < 0 || ny >= H || (!wrap && (nx < 0 || nx >= W))) continue;
      const at = ny * W + ((nx % W) + W) % W;
      if (seen[at] || elevation[at] <= 0) continue;
      seen[at] = 1; stack.push([nx, ny]);
    }
  }
  return { x0, y0, x1: x1 + 1, y1: y1 + 1, cells };
}

function nearestLand(world: WorldData, x: number, y: number): [number, number] | null {
  const { width: W, height: H, elevation } = world, cx = Math.floor(x), cy = Math.floor(y);
  for (let reach = 0; reach <= 6; reach += 1) for (let dy = -reach; dy <= reach; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== reach) continue;
    const py = cy + dy, px = cx + dx;
    if (py >= 0 && py < H && elevation[py * W + ((px % W) + W) % W] > 0) return [px, py];
  }
  return null;
}

/** The box of ground a crop needs. */
export function cropFrame(world: WorldData, crop: ReliefCrop, kmCell: number): CropFrame {
  if (crop.shape === 'rect') return { cx: crop.x, cy: crop.y, widthKm: crop.widthKm, heightKm: crop.heightKm };
  if (crop.shape === 'circle') return { cx: crop.x, cy: crop.y, widthKm: crop.widthKm, heightKm: crop.widthKm };
  if (crop.shape === 'hexes') {
    const corners = crop.hexes.flatMap(([q, r]) => hexCorners(q, r));
    const xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { cx: crop.x + (x0 + x1) / 2 * crop.widthKm / kmCell, cy: crop.y + (y0 + y1) / 2 * crop.widthKm / kmCell, widthKm: (x1 - x0) * crop.widthKm, heightKm: (y1 - y0) * crop.widthKm };
  }
  const box = islandBox(world, crop.x, crop.y);
  if (!box) throw new Error('There is no land at that point.');
  const margin = crop.marginKm + kmCell;
  return { cx: (box.x0 + box.x1) / 2, cy: (box.y0 + box.y1) / 2, widthKm: (box.x1 - box.x0) * kmCell + margin * 2, heightKm: (box.y1 - box.y0) * kmCell + margin * 2 };
}

/** The same piece moved so that it does not hang over the poles, where there is no ground to show. */
export function insideWorld(world: WorldData, crop: ReliefCrop, kmCell: number): ReliefCrop {
  if (crop.shape === 'island') return crop;
  const frame = cropFrame(world, crop, kmCell), half = frame.heightKm / kmCell / 2, off = frame.cy - crop.y;
  const cy = half * 2 >= world.height ? world.height / 2 : Math.min(world.height - half, Math.max(half, frame.cy));
  return cy === frame.cy ? crop : { ...crop, y: Math.min(world.height, Math.max(0, cy - off)) };
}

/** The outline in km from the frame's corner; an island is cut by the modeller from the water itself. */
export function cropRings(crop: ReliefCrop, frame: { widthKm: number; heightKm: number }): [number, number][][] {
  const { widthKm: W, heightKm: H } = frame;
  if (crop.shape === 'rect') return [[[0, 0], [W, 0], [W, H], [0, H]]];
  if (crop.shape === 'circle') {
    const r = Math.min(W, H) / 2;
    return [Array.from({ length: 180 }, (_, k): [number, number] => [W / 2 + r * Math.cos(k * Math.PI / 90), H / 2 + r * Math.sin(k * Math.PI / 90)])];
  }
  if (crop.shape === 'hexes') {
    const corners = crop.hexes.flatMap(([q, r]) => hexCorners(q, r));
    const x0 = Math.min(...corners.map(([x]) => x)), y0 = Math.min(...corners.map(([, y]) => y));
    return crop.hexes.map(([q, r]) => hexCorners(q, r).map(([x, y]): [number, number] => [(x - x0) * crop.widthKm, (y - y0) * crop.widthKm]));
  }
  return [];
}

/** Read a crop that came from outside, or say what is wrong with it. */
export function normalizeCrop(input: unknown): ReliefCrop {
  const raw = (input ?? {}) as Record<string, unknown>;
  const num = (key: string, min: number, max: number) => {
    const value = raw[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`crop.${key} must be a number from ${min} to ${max}.`);
    return value;
  };
  if (!CROP_SHAPES.includes(raw.shape as ReliefCrop['shape'])) throw new Error(`crop.shape must be one of ${CROP_SHAPES.join(', ')}.`);
  const x = num('x', -1e6, 1e6), y = num('y', 0, 1e6);
  if (raw.shape === 'rect') return { shape: 'rect', x, y, widthKm: num('widthKm', CROP_KM.min, CROP_KM.max), heightKm: num('heightKm', CROP_KM.min, CROP_KM.max) };
  if (raw.shape === 'circle') return { shape: 'circle', x, y, widthKm: num('widthKm', CROP_KM.min, CROP_KM.max) };
  if (raw.shape === 'island') return { shape: 'island', x, y, marginKm: raw.marginKm === undefined ? 0 : num('marginKm', 0, 500) };
  const hexes = Array.isArray(raw.hexes) && raw.hexes.length ? raw.hexes : [[0, 0]];
  if (hexes.length > MAX_HEXES || !hexes.every(hex => Array.isArray(hex) && hex.length === 2 && hex.every(v => Number.isInteger(v) && Math.abs(v as number) <= 12))) throw new Error(`crop.hexes must be up to ${MAX_HEXES} pairs [q, r] of whole numbers.`);
  const unique = new Map((hexes as [number, number][]).map(hex => [hex.join(), hex]));
  return { shape: 'hexes', x, y, widthKm: num('widthKm', CROP_KM.min, CROP_KM.max), hexes: [...unique.values()] };
}
