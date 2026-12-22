// ============================================
// Printed relief — a relief read from a drawn map
// ============================================
// A picture of a map says where the mountains are the way a person draws them:
// little peaks, blue for water, green for woods, brown for high ground. This
// reads those signs into a proposal of heights, water and cover, and then
// applies what the author painted over it. The picture itself is never changed.
// Pure: pixels in, grids out, no DOM.

import { Ground, gridOf, RELIEF_FORMAT, thin, type KmPoint, type ReliefLabel, type ReliefPackage, type ReliefPlace } from './pack';
import { cropRings, type ReliefCrop } from './crop';
import type { MapFeature, MapPin } from '@/types';

export interface Picture { data: ArrayLike<number>; width: number; height: number }
export interface Peak { x: number; y: number; size: number; score: number }
/** One stroke of correction, in picture fractions (0–1 across, 0–1 down); `radius` is a share of the width. */
export interface ReliefStroke { op: ReliefBrush; points: [number, number][]; radius: number; strength: number }
export type ReliefBrush = 'raise' | 'lower' | 'mountain' | 'flatten' | 'land' | 'sea' | 'wood' | 'clear';
export const RELIEF_BRUSHES: ReliefBrush[] = ['raise', 'lower', 'mountain', 'flatten', 'land', 'sea', 'wood', 'clear'];

export interface PictureRelief {
  cols: number; rows: number;
  /** 0–1 above the sea. */
  height: Float32Array;
  /** 0 land, 1 sea, 2 lake. */
  water: Uint8Array;
  ground: Uint8Array;
  rivers: [number, number][][];
  peaks: Peak[];
  /** How the water was told from the land. */
  coast: 'colour' | 'line' | 'none';
}

/** The size pictures are read at: enough for a printed map, small enough to answer at once. */
export const READ_SIDE = 560;
/** A picture without a scale is given the usual size of a story's country. */
export const PICTURE_KM = 400;
const TOP_M = 2600;

const blur = (src: Float32Array, W: number, H: number, radius: number, passes = 2): Float32Array => {
  let a = src; const r = Math.max(1, Math.round(radius));
  for (let pass = 0; pass < passes; pass += 1) {
    const b = new Float32Array(W * H), c = new Float32Array(W * H), k = 1 / (2 * r + 1);
    for (let y = 0; y < H; y += 1) {
      let sum = 0; const at = y * W;
      for (let x = -r; x <= r; x += 1) sum += a[at + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x += 1) { b[at + x] = sum * k; sum += a[at + Math.min(W - 1, x + r + 1)] - a[at + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < W; x += 1) {
      let sum = 0;
      for (let y = -r; y <= r; y += 1) sum += b[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y += 1) { c[y * W + x] = sum * k; sum += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x]; }
    }
    a = c;
  }
  return a;
};

/** 4-connected pieces of a mask: label per cell (0 = none), and each one's size and whether it reaches the border. */
function pieces(mask: Uint8Array, W: number, H: number): { label: Int32Array; size: number[]; border: boolean[]; box: [number, number, number, number][] } {
  const label = new Int32Array(W * H), size = [0], border = [false], box: [number, number, number, number][] = [[0, 0, 0, 0]], stack = new Int32Array(W * H);
  for (let start = 0; start < W * H; start += 1) {
    if (!mask[start] || label[start]) continue;
    const id = size.length; let top = 0, count = 0, edge = false, x0 = W, y0 = H, x1 = 0, y1 = 0;
    stack[top++] = start; label[start] = id;
    while (top) {
      const i = stack[--top], x = i % W, y = (i / W) | 0;
      count += 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (!x || !y || x === W - 1 || y === H - 1) edge = true;
      if (x && mask[i - 1] && !label[i - 1]) { label[i - 1] = id; stack[top++] = i - 1; }
      if (x < W - 1 && mask[i + 1] && !label[i + 1]) { label[i + 1] = id; stack[top++] = i + 1; }
      if (y && mask[i - W] && !label[i - W]) { label[i - W] = id; stack[top++] = i - W; }
      if (y < H - 1 && mask[i + W] && !label[i + W]) { label[i + W] = id; stack[top++] = i + W; }
    }
    size.push(count); border.push(edge); box.push([x0, y0, x1, y1]);
  }
  return { label, size, border, box };
}

function grow(mask: Uint8Array, W: number, H: number, by: number): Uint8Array {
  let a = mask;
  for (let pass = 0; pass < Math.abs(by); pass += 1) {
    const b = a.slice(), want = by > 0 ? 1 : 0;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      if (a[i] === want) continue;
      if ((x && a[i - 1] === want) || (x < W - 1 && a[i + 1] === want) || (y && a[i - W] === want) || (y < H - 1 && a[i + W] === want)) b[i] = want;
    }
    a = b;
  }
  return a;
}

/** Drawn peaks: two strokes that meet at the top, nothing above them and paper on their lit side. */
export function findPeaks(ink: Float32Array, W: number, H: number, land: Uint8Array): Peak[] {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : ink[y * W + x]);
  // The strongest ink a pixel or two to the sides: a hand does not draw a straight line.
  const wider = (src: Float32Array) => { const out = new Float32Array(W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = y * W + x; out[i] = Math.max(src[i], x ? src[i - 1] : 0, x < W - 1 ? src[i + 1] : 0); } return out; };
  const one = wider(ink), two = wider(one);
  const near = (x: number, y: number, slack: number) => { const cx = Math.round(x), cy = Math.round(y); return cx < 0 || cy < 0 || cx >= W || cy >= H ? 0 : (slack > 1 ? two : one)[cy * W + cx]; };
  const found: Peak[] = [];
  const sizes = [7, 9, 12, 16, 21, 28, 37, 48], wide = [0.55, 0.8, 1.1];
  for (let y = 3; y < H - 8; y += 1) for (let x = 6; x < W - 6; x += 1) {
    if (!land[y * W + x] || at(x, y) < 0.35 || Math.max(at(x, y - 2), at(x - 1, y - 3), at(x + 1, y - 3)) > 0.3) continue;
    let best = 0, bestSize = 0;
    for (const size of sizes) {
      if (y + size >= H) break;
      const slack = size > 14 ? 2 : 1, n = Math.max(6, Math.min(14, Math.round(size * 0.7)));
      const sides = [-1, 1].map(side => wide.map(w => { let sum = 0, gaps = 0; for (let k = 1; k <= n && gaps <= n * 0.25; k += 1) { const t = k / n, v = near(x + side * w * size * t, y + size * t, slack); sum += v; if (v < 0.25) gaps += 1; } return gaps > n * 0.25 ? 0 : sum / n; }));
      const left = Math.max(...sides[0]), right = Math.max(...sides[1]);
      if (Math.min(left, right) < 0.42) continue;
      let above = 0, inside = 0, count = 0;
      for (let k = 2; k <= 5; k += 1) above += near(x, y - k * size * 0.1 - 2, 1) / 4;
      const w = wide[sides[0].indexOf(left)];
      for (let k = 3; k <= n; k += 1) for (const f of [0.35, 0.6]) { inside += at(Math.round(x - w * size * (k / n) * f), Math.round(y + size * (k / n))); count += 1; }
      const score = 0.7 * Math.min(left, right) + 0.3 * Math.max(left, right) - 0.55 * above - 0.6 * inside / Math.max(1, count);
      if (score > 0.4 && score * Math.sqrt(size) > best * Math.sqrt(bestSize || 1)) { best = score; bestSize = size; }
    }
    if (bestSize) found.push({ x, y, size: bestSize, score: best });
  }
  found.sort((a, b) => b.score * Math.sqrt(b.size) - a.score * Math.sqrt(a.size));
  const kept: Peak[] = [];
  for (const peak of found) if (!kept.some(other => Math.abs(other.x - peak.x) < 0.8 * Math.max(other.size, peak.size * 0.6) && Math.abs(other.y + other.size / 2 - peak.y - peak.size / 2) < 0.75 * Math.max(other.size, peak.size))) kept.push(peak);
  // Lettering has small slanted strokes too: beside real peaks, what is far smaller is not one.
  if (kept.length > 3) {
    const sizes_ = kept.map(peak => peak.size).sort((a, b) => a - b), all = sizes_.reduce((sum, size) => sum + size * size, 0);
    let sum = 0, usual = sizes_[sizes_.length - 1];
    for (const size of sizes_) { sum += size * size; if (sum >= all / 2) { usual = size; break; } }
    return kept.filter(peak => peak.size >= usual * 0.42);
  }
  return kept;
}

/** The middle line of thin shapes, as drawn lines. */
function traceThin(mask: Uint8Array, W: number, H: number): [number, number][][] {
  const a = mask.slice();
  for (let x = 0; x < W; x += 1) a[x] = a[(H - 1) * W + x] = 0;
  for (let y = 0; y < H; y += 1) a[y * W] = a[y * W + W - 1] = 0;
  const around = (i: number) => [a[i - W], a[i - W + 1], a[i + 1], a[i + W + 1], a[i + W], a[i + W - 1], a[i - 1], a[i - W - 1]];
  for (let changed = true, round = 0; changed && round < 40; round += 1) {
    changed = false;
    for (const step of [0, 1]) {
      const gone: number[] = [];
      for (let i = W; i < W * (H - 1); i += 1) {
        if (!a[i]) continue;
        const p = around(i), count = p.reduce((sum, v) => sum + v, 0);
        if (count < 2 || count > 6) continue;
        let turns = 0; for (let k = 0; k < 8; k += 1) if (!p[k] && p[(k + 1) % 8]) turns += 1;
        if (turns !== 1) continue;
        if (step ? p[0] * p[2] * p[6] || p[0] * p[4] * p[6] : p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) continue;
        gone.push(i);
      }
      for (const i of gone) a[i] = 0;
      if (gone.length) changed = true;
    }
  }
  const next = (i: number) => [i - W, i + 1, i + W, i - 1, i - W + 1, i + W + 1, i + W - 1, i - W - 1].filter(j => a[j]);
  const lines: [number, number][][] = [], degree = new Map<number, number>();
  for (let i = W; i < W * (H - 1); i += 1) if (a[i]) degree.set(i, next(i).length);
  const starts = [...degree.keys()].sort((p, q) => (degree.get(p) === 1 ? 0 : 1) - (degree.get(q) === 1 ? 0 : 1));
  for (const start of starts) {
    if (!a[start]) continue;
    const line: [number, number][] = []; let at: number | undefined = start;
    while (at !== undefined) { line.push([at % W + 0.5, ((at / W) | 0) + 0.5]); a[at] = 0; at = next(at)[0]; }
    if (line.length > 9) lines.push(line.map((_, k): [number, number] => { const from = Math.max(0, k - 3), to = Math.min(line.length - 1, k + 3), part = line.slice(from, to + 1); return k && k < line.length - 1 ? [part.reduce((sum, p) => sum + p[0], 0) / part.length, part.reduce((sum, p) => sum + p[1], 0) / part.length] : line[k]; }));
  }
  return lines;
}

function noiseField(W: number, H: number, cell: number, seed: number): Float32Array {
  const out = new Float32Array(W * H);
  const rand = (x: number, y: number) => { let n = Math.imul(x * 374761393 + y * 668265263 + seed * 1442695041, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const ease = (t: number) => t * t * (3 - 2 * t);
  for (let octave = 0, size = cell, weight = 0.5; octave < 4 && size > 1.5; octave += 1, size /= 2, weight /= 2) for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v), s = ease(u - i), t = ease(v - j);
    const value = (rand(i, j) * (1 - s) + rand(i + 1, j) * s) * (1 - t) + (rand(i, j + 1) * (1 - s) + rand(i + 1, j + 1) * s) * t;
    out[y * W + x] += weight * (1 - Math.abs(2 * value - 1));
  }
  return out;
}

/** The value that best parts a field in two, and the middle of each part. */
function halves(field: Float32Array): { cut: number; low: number; high: number } {
  const bins = new Float64Array(128), lo = -0.5, span = 1.2; let total = 0, sum = 0;
  for (const value of field) { const at = Math.min(127, Math.max(0, Math.floor((value - lo) / span * 128))); bins[at] += 1; total += 1; sum += at; }
  let below = 0, sumBelow = 0, best = -1, cut = 64, low = 0, high = 0;
  for (let at = 0; at < 127; at += 1) {
    below += bins[at]; sumBelow += at * bins[at];
    if (!below || below === total) continue;
    const a = sumBelow / below, b = (sum - sumBelow) / (total - below), spread = below * (total - below) * (a - b) ** 2;
    if (spread > best) { best = spread; cut = at + 1; low = a; high = b; }
  }
  const back = (at: number) => lo + at / 128 * span;
  return { cut: back(cut), low: back(low), high: back(high) };
}

const hsv = (r: number, g: number, b: number): [number, number, number] => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, max ? d / max : 0, max / 255];
};

/** What the drawing says, before anyone corrects it. */
export function readPicture(picture: Picture): PictureRelief {
  const { data, width: W, height: H } = picture, n = W * H;
  const light = new Float32Array(n), cold = new Float32Array(n), hue = new Float32Array(n), sat = new Float32Array(n), val = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const alpha = data[i * 4 + 3] / 255, r = data[i * 4] * alpha + 255 * (1 - alpha), g = data[i * 4 + 1] * alpha + 255 * (1 - alpha), b = data[i * 4 + 2] * alpha + 255 * (1 - alpha);
    light[i] = 0.3 * r + 0.59 * g + 0.11 * b;
    [hue[i], sat[i], val[i]] = hsv(r, g, b);
    // How cold the colour is. Green ground is not water, however little red it has.
    cold[i] = g > b * 1.07 && g > r * 1.02 ? -0.12 : (b - r) / Math.max(30, r, g, b);
  }
  const paper = blur(light, W, H, W * 0.02), ink = new Float32Array(n);
  for (let i = 0; i < n; i += 1) ink[i] = Math.min(1, Math.max(0, (paper[i] - light[i] - 9) / 42));

  // Water: by its colour, or by the line of the coast when the map has none.
  const water = new Uint8Array(n); let coast: PictureRelief['coast'] = 'none', rivers: [number, number][][] = [];
  const cool = blur(cold, W, H, 1, 1), split = halves(cool), blue = new Uint8Array(n); let blues = 0;
  if (split.high > -0.02 && split.high - split.low > 0.09) for (let i = 0; i < n; i += 1) if (cool[i] > split.cut) { blue[i] = 1; blues += 1; }
  if (blues > n * 0.02 && blues < n * 0.97) {
    coast = 'colour';
    const closed = grow(grow(blue, W, H, 2), W, H, -2), dry = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) dry[i] = closed[i] ? 0 : 1;
    const specks = pieces(dry, W, H);                                       // lettering and ships in the sea
    for (let i = 0; i < n; i += 1) if (dry[i] && !specks.border[specks.label[i]] && specks.size[specks.label[i]] < n * 0.0009) closed[i] = 1;
    // Lettering at sea is thin and all ink: what is left of it after thinning is nothing.
    for (let i = 0; i < n; i += 1) dry[i] = closed[i] ? 0 : 1;
    const isles = pieces(dry, W, H), core = grow(dry, W, H, -5), inked = new Float64Array(isles.size.length), kept = new Uint8Array(isles.size.length);
    for (let i = 0; i < n; i += 1) if (dry[i]) { inked[isles.label[i]] += ink[i] > 0.3 ? 1 : 0; if (core[i]) kept[isles.label[i]] = 1; }
    for (let i = 0; i < n; i += 1) if (dry[i]) { const id = isles.label[i]; if (!isles.border[id] && (!kept[id] || inked[id] > isles.size[id] * 0.6)) closed[i] = 1; }
    const wide = grow(grow(closed, W, H, -3), W, H, 4), body = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) body[i] = wide[i] && closed[i] ? 1 : 0;
    const seas = pieces(body, W, H);
    for (let i = 0; i < n; i += 1) if (body[i]) { const id = seas.label[i]; water[i] = seas.border[id] || seas.size[id] > n * 0.02 ? 1 : seas.size[id] > n * 0.0002 ? 2 : 0; }
    const thinBlue = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) thinBlue[i] = closed[i] && !wide[i] ? 1 : 0;
    const strokes = pieces(thinBlue, W, H);
    for (let i = 0; i < n; i += 1) if (thinBlue[i] && strokes.size[strokes.label[i]] < 14) thinBlue[i] = 0;
    rivers = traceThin(thinBlue, W, H);
  } else {
    const open = new Uint8Array(n), wall = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) wall[i] = ink[i] > 0.4 ? 1 : 0;
    const thick = grow(wall, W, H, 1);
    for (let i = 0; i < n; i += 1) open[i] = thick[i] ? 0 : 1;
    const rooms = pieces(open, W, H);
    // The sea is the empty room that reaches round the drawing, just inside its frame if it has one.
    let sea = 0;
    for (let id = 1; id < rooms.size.length; id += 1) { const [x0, y0, x1, y1] = rooms.box[id]; if (x1 - x0 > W * 0.75 && y1 - y0 > H * 0.7 && rooms.size[id] > n * 0.08 && (!sea || rooms.size[id] > rooms.size[sea])) sea = id; }
    if (sea && rooms.size[sea] < n * 0.9) {
      const wet = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) wet[i] = rooms.label[i] === sea || (rooms.border[rooms.label[i]] && open[i]) ? 1 : 0;
      const full = grow(grow(wet, W, H, 3), W, H, -2), dry = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) dry[i] = full[i] ? 0 : 1;
      const lands = pieces(dry, W, H), most = Math.max(...lands.size);
      if (most > n * 0.04) { coast = 'line'; for (let i = 0; i < n; i += 1) water[i] = full[i] || lands.size[lands.label[i]] < n * 0.0012 ? 1 : 0; }
    }
  }
  const land = new Uint8Array(n); let lands = 0;
  for (let i = 0; i < n; i += 1) if (!water[i]) { land[i] = 1; lands += 1; }

  // Cover, by colour: a colour the whole country is painted in says nothing about any part of it.
  const share = (test: (i: number) => boolean) => { let count = 0; for (let i = 0; i < n; i += 1) if (land[i] && ink[i] < 0.5 && test(i)) count += 1; return count / Math.max(1, lands); };
  const isGreen = (i: number) => hue[i] >= 62 && hue[i] <= 170 && sat[i] > 0.16, greens = share(isGreen);
  let greenLight = 0, greenCount = 0; for (let i = 0; i < n; i += 1) if (land[i] && isGreen(i)) { greenLight += val[i]; greenCount += 1; }
  greenLight /= Math.max(1, greenCount);
  const isWood = (i: number) => isGreen(i) && (greens < 0.5 || val[i] < greenLight - 0.07);
  const isSnow = (i: number) => val[i] > 0.9 && sat[i] < 0.07, snowy = share(isSnow) < 0.35;
  const isSand = (i: number) => hue[i] >= 34 && hue[i] <= 58 && sat[i] > 0.42 && val[i] > 0.75, sandy = share(isSand) < 0.45;
  const field = (test: (i: number) => boolean, radius: number) => { const f = new Float32Array(n); for (let i = 0; i < n; i += 1) if (land[i] && test(i)) f[i] = 1; return blur(f, W, H, radius); };
  const wood = field(isWood, W * 0.007), snow = snowy ? field(isSnow, W * 0.007) : null, sand = sandy ? field(isSand, W * 0.01) : null;
  const ground = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) if (land[i]) ground[i] = wood[i] > 0.34 ? Ground.Wood : snow && snow[i] > 0.6 ? Ground.Snow : sand && sand[i] > 0.6 ? Ground.Sand : Ground.Open;

  // High ground: the drawn peaks, and brown that is darker than the rest of the land.
  const bare = new Uint8Array(n); for (let i = 0; i < n; i += 1) bare[i] = land[i] && wood[i] < 0.3 ? 1 : 0;
  // The line of the coast makes corners of its own.
  const shore = grow(water.map(v => (v ? 1 : 0)), W, H, Math.round(W * 0.007)), inner = ink.slice(); for (let i = 0; i < n; i += 1) if (shore[i]) inner[i] = 0;
  const peaks = findPeaks(inner, W, H, bare);
  const samples: number[] = []; for (let i = 0; i < n; i += 7) if (land[i] && ink[i] < 0.2) samples.push(paper[i]);
  samples.sort((a, b) => a - b);
  const usual = samples[samples.length >> 1] ?? 200, dark = new Float32Array(n);
  for (let i = 0; i < n; i += 1) if (land[i] && hue[i] >= 8 && hue[i] <= 48 && sat[i] > 0.12) dark[i] = Math.min(1, Math.max(0, (usual - 14 - paper[i]) / 75));
  const browns = blur(dark, W, H, W * 0.012), height = new Float32Array(n);
  for (let i = 0; i < n; i += 1) if (land[i]) height[i] = 0.34 * browns[i] + (ground[i] === Ground.Snow ? 0.3 : 0);
  raisePeaks(height, W, H, peaks);
  finishGround(height, water, W, H);
  return { cols: W, rows: H, height, water, ground, rivers, peaks, coast };
}

/** Mountains where the peaks are: each its own summit, the ones side by side a range. */
function raisePeaks(height: Float32Array, W: number, H: number, peaks: readonly Pick<Peak, 'x' | 'y' | 'size'>[]): void {
  if (!peaks.length) return;
  const biggest = Math.max(...peaks.map(peak => peak.size)), tops = new Float32Array(W * H), mass = new Float32Array(W * H);
  for (const peak of peaks) {
    const tall = 0.42 + 0.58 * (peak.size / biggest) ** 0.8, rx = peak.size * 1.15, ry = peak.size * 0.85, cx = peak.x, cy = peak.y + peak.size * 0.55;
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(H - 1, cy + ry); y += 1) for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(W - 1, cx + rx); x += 1) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (d < 1) { const i = y * W + x; tops[i] = Math.max(tops[i], tall * (1 - d) ** 1.1); mass[i] = Math.max(mass[i], tall); }
    }
  }
  const base = blur(mass, W, H, biggest * 0.32), rough = noiseField(W, H, Math.max(6, biggest * 0.7), 11), soft = blur(tops, W, H, 1, 1);
  for (let i = 0; i < W * H; i += 1) { const lift = 0.40 * base[i] + 0.72 * soft[i]; height[i] = Math.max(height[i], lift * (0.70 + 0.52 * rough[i])); }
}

/** Plains with a breath of slope from the coast inland, and nothing under the water. */
function finishGround(height: Float32Array, water: Uint8Array, W: number, H: number): void {
  const inland = new Float32Array(W * H); for (let i = 0; i < W * H; i += 1) inland[i] = water[i] === 1 ? 0 : 1;
  const far = blur(inland, W, H, W * 0.05), swell = noiseField(W, H, W * 0.12, 5);
  for (let i = 0; i < W * H; i += 1) height[i] = water[i] === 1 ? 0 : height[i] + 0.012 + 0.05 * Math.max(0, far[i] - 0.45) + 0.035 * swell[i] * far[i];
}

/** The author's corrections, in the order they were painted. */
export function applyStrokes(relief: PictureRelief, strokes: readonly ReliefStroke[]): PictureRelief {
  if (!strokes.length) return relief;
  const { cols: W, rows: H } = relief, height = relief.height.slice(), water = relief.water.slice(), ground = relief.ground.slice(), extra: Peak[] = [];
  for (const stroke of strokes) {
    const r = Math.max(1.5, stroke.radius * W), cover = new Float32Array(W * H), pts = stroke.points.map(([x, y]): [number, number] => [x * W, y * H]);
    const dab = (cx: number, cy: number) => {
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y += 1) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x += 1) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
        if (d < 1) cover[y * W + x] = Math.max(cover[y * W + x], (1 - d * d) ** 2 * 0.65 + (d < 0.6 ? 0.35 : 0.35 * (1 - d) / 0.4));
      }
    };
    const along: [number, number][] = [];
    pts.forEach(([x, y], k) => { if (!k) { along.push([x, y]); return; } const [px, py] = pts[k - 1], steps = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / (r * 0.35))); for (let s = 1; s <= steps; s += 1) along.push([px + (x - px) * s / steps, py + (y - py) * s / steps]); });
    for (const [x, y] of along) dab(x, y);
    if (stroke.op === 'mountain') {
      let last: [number, number] | null = null;
      for (const [x, y] of along) { if (last && Math.hypot(x - last[0], y - last[1]) < r * 0.85) continue; last = [x, y]; extra.push({ x, y: y - r * 0.55, size: r * (0.8 + 0.25 * stroke.strength), score: 1 }); }
      raisePeaks(height, W, H, extra.splice(0));
      for (let i = 0; i < W * H; i += 1) if (cover[i] > 0.3 && water[i]) water[i] = 0;
      continue;
    }
    const mean = stroke.op === 'flatten' ? blur(height, W, H, r * 0.8) : null;
    for (let i = 0; i < W * H; i += 1) {
      const c = cover[i] * stroke.strength;
      if (!cover[i]) continue;
      if (stroke.op === 'raise') { if (!water[i]) height[i] = Math.min(1.4, height[i] + 0.22 * c); }
      else if (stroke.op === 'lower') { if (!water[i]) height[i] = Math.max(0.012, height[i] - 0.22 * c - height[i] * 0.3 * c); }
      else if (stroke.op === 'flatten') height[i] = height[i] * (1 - c) + (water[i] ? 0 : Math.min(mean![i], 0.08 + mean![i] * 0.4)) * c;
      else if (cover[i] > 0.3) {
        if (stroke.op === 'land') { if (water[i]) { water[i] = 0; height[i] = 0.03; } }
        else if (stroke.op === 'sea') { water[i] = 1; height[i] = 0; ground[i] = 0; }
        else if (stroke.op === 'wood') { if (!water[i]) ground[i] = Ground.Wood; }
        else if (stroke.op === 'clear') ground[i] = 0;
      }
    }
  }
  return { ...relief, height, water, ground };
}

const PIN_KIND: Partial<Record<MapPin['icon'], string>> = { city: 'city', castle: 'city', port: 'town', village: 'village', ruins: 'ruin:city', temple: 'abbey' };
const PIN_SIZE = { S: 0.7, M: 1, L: 1.35 } as const;

export interface PictureMapInput {
  title: string; subtitle?: string; lang: 'es' | 'en'; uri: string; revision: string;
  /** Real width; without one, PICTURE_KM. */
  widthKm?: number;
  features: readonly MapFeature[]; pins: readonly MapPin[];
  crop?: ReliefCrop | null;
  /** The party's path in picture percent and what it has explored (cells, 1 = seen), for a map that keeps them. */
  trail?: readonly { x: number; y: number }[]; explored?: { cols: number; rows: number; seen: Uint8Array } | null;
}

/** The proposal and its corrections as a map to model, with everything the author pinned and drew on it. */
export function packPicture(relief: PictureRelief, input: PictureMapInput): ReliefPackage {
  const { cols: W, rows: H } = relief, widthKm = input.widthKm && input.widthKm > 0 ? input.widthKm : PICTURE_KM, km = widthKm / W;
  const water = relief.water.slice(), ground = relief.ground.slice(), height = relief.height.slice();
  const at = (x: number, y: number): KmPoint => [Math.round(x / 100 * W * km * 1000) / 1000, Math.round(y / 100 * H * km * 1000) / 1000];
  const summits = input.pins.filter(pin => pin.icon === 'mountain').map(pin => { const size = W * 0.035 * PIN_SIZE[pin.size ?? 'M']; return { x: pin.position.x / 100 * W, y: pin.position.y / 100 * H - size * 0.55, size }; });
  raisePeaks(height, W, H, summits);
  for (const pin of input.pins) if (pin.icon === 'forest') {
    const r = W * 0.04 * PIN_SIZE[pin.size ?? 'M'], cx = pin.position.x / 100 * W, cy = pin.position.y / 100 * H;
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y += 1) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x += 1) if (Math.hypot(x - cx, y - cy) < r && !water[y * W + x]) ground[y * W + x] = Ground.Wood;
  }
  const metres = new Int16Array(W * H);
  for (let i = 0; i < W * H; i += 1) metres[i] = water[i] === 1 ? -200 : Math.round(height[i] * TOP_M);
  const places: ReliefPlace[] = input.pins.flatMap(pin => {
    const kind = PIN_KIND[pin.icon]; if (!kind) return [];
    const [x, y] = at(pin.position.x, pin.position.y), big = pin.size === 'L', rank = kind === 'city' && big ? 'capital' : kind;
    return [{ name: pin.name, kind: rank, x, y, size: rank === 'capital' ? 1 : kind === 'city' ? 0.75 : kind === 'town' ? 0.5 : 0.28, walls: kind === 'city', port: pin.icon === 'port' }];
  });
  const labels: ReliefLabel[] = [
    ...input.features.filter(feature => feature.kind === 'label' || (feature.kind === 'region' && feature.name)).map((feature): ReliefLabel => {
      const n = feature.points.length || 1, cx = feature.points.reduce((sum, p) => sum + p.x, 0) / n, cy = feature.points.reduce((sum, p) => sum + p.y, 0) / n, [x, y] = at(cx, cy);
      const wet = water[Math.min(H - 1, Math.floor(cy / 100 * H)) * W + Math.min(W - 1, Math.floor(cx / 100 * W))] === 1;
      return { text: feature.name, kind: wet ? 'painted:water' : 'painted:region', x, y, angle: 0, extentKm: widthKm * 0.1, weight: feature.kind === 'label' ? 1.2 : 0.8 };
    }),
    ...input.pins.filter(pin => (pin.icon === 'mountain' || pin.icon === 'forest' || pin.icon === 'cave') && pin.name).map((pin): ReliefLabel => { const [x, y] = at(pin.position.x, pin.position.y); return { text: pin.name, kind: pin.icon === 'forest' ? 'forest' : 'peak', x, y, angle: 0, extentKm: widthKm * 0.05, weight: 0.8 }; }),
  ];
  const paths = input.features.filter(feature => feature.kind === 'path' && feature.points.length > 1).map(feature => ({ feature, points: thin(feature.points.map(p => at(p.x, p.y)), km * 0.4) }));
  const heightKm = H * km, crop: ReliefCrop = input.crop ?? { shape: 'rect', x: W / 2, y: H / 2, widthKm, heightKm };
  const frame = { widthKm: Math.round(widthKm * 1000) / 1000, heightKm: Math.round(heightKm * 1000) / 1000, cols: W, rows: H, coarseKm: Math.round(km * 1500) / 1000 };
  // A picture has no world around it: a smaller piece is a window over the same grids, placed where it was drawn.
  const shift = crop.shape === 'rect' ? [crop.x * km - crop.widthKm / 2, crop.y * km - crop.heightKm / 2] : crop.shape === 'circle' ? [crop.x * km - crop.widthKm / 2, crop.y * km - crop.widthKm / 2] : [0, 0];
  let rings = crop.shape === 'island' ? [] : cropRings(crop, crop.shape === 'rect' ? { widthKm: crop.widthKm, heightKm: crop.heightKm } : { widthKm: (crop as { widthKm: number }).widthKm, heightKm: (crop as { widthKm: number }).widthKm });
  if (crop.shape === 'hexes') { const xs = crop.hexes.map(([q, r]) => q + r / 2), ys = crop.hexes.map(([, r]) => r * Math.sqrt(3) / 2); shift[0] = crop.x * km + (Math.min(...xs) - 0.5) * crop.widthKm; shift[1] = crop.y * km + (Math.min(...ys) - 1 / Math.sqrt(3)) * crop.widthKm; }
  rings = rings.map(ring => ring.map(([x, y]): KmPoint => [Math.min(widthKm, Math.max(0, x + shift[0])), Math.min(heightKm, Math.max(0, y + shift[1]))]));
  const pack: ReliefPackage = {
    format: RELIEF_FORMAT, v: 1, title: input.title, subtitle: input.subtitle ?? '', lang: input.lang,
    source: { uri: input.uri, revision: input.revision, world: input.title }, frame,
    crop: { shape: crop.shape, rings, ...(crop.shape === 'island' ? { seed: [crop.x * km, crop.y * km] as KmPoint, marginKm: crop.marginKm } : {}) },
    elevationM: gridOf(metres), water: gridOf(water), ground: gridOf(ground),
    rivers: [...relief.rivers.map(line => ({ points: thin(line.map(([x, y]): KmPoint => [x * km, y * km]), km * 0.5), flow: 0.45 })),
      ...paths.filter(path => path.feature.pathStyle === 'river').map(path => ({ points: path.points, flow: 0.6, ...(path.feature.name ? { name: path.feature.name } : {}) }))],
    roads: paths.filter(path => path.feature.pathStyle !== 'river').map(path => ({ points: path.points, major: path.feature.pathStyle !== 'trail' })),
    borders: [], places, labels,
  };
  if (input.trail && input.trail.length > 1) {
    const points = input.trail.map(step => at(step.x, step.y)); pack.story = { chapter: null, events: [], legs: [{ points, chapter: null }] };
  }
  if (input.explored) {
    const { cols, rows, seen } = input.explored, fog = new Uint8Array(W * H);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) fog[y * W + x] = seen[Math.min(rows - 1, Math.floor(y / H * rows)) * cols + Math.min(cols - 1, Math.floor(x / W * cols))] ? 2 : 0;
    pack.story = { ...(pack.story ?? { chapter: null, events: [], legs: [] }), fog: gridOf(fog) };
  }
  return pack;
}
