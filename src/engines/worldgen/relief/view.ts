// A look at the relief before anything is made: the package drawn standing up,
// row by row from the back, in the colours of the model. It takes a few
// milliseconds, so it can follow a brush.

import type { ReliefPackage, ReliefGrid } from './pack';
import type { ReliefTheme } from './types';

export const THEME_COLORS: Record<ReliefTheme, { land: string; water: string; woods: string; rock: string; snow: string; sand: string; mark: string; way: string; fog: string }> = {
  natural: { land: '#C4AE7C', water: '#2C6A86', woods: '#4C6B3C', rock: '#8C8577', snow: '#F4F2EC', sand: '#D9C68F', mark: '#F4F2EC', way: '#A8452F', fog: '#F4F2EC' },
  antique: { land: '#D8C39A', water: '#8FA9A3', woods: '#7D7A4A', rock: '#A88F66', snow: '#F3EBDA', sand: '#E7D5AC', mark: '#6B3F2A', way: '#8A2F2A', fog: '#F3EBDA' },
  winter: { land: '#C9CFCB', water: '#3B5D78', woods: '#35564C', rock: '#7F8686', snow: '#FAFAF8', sand: '#C9CFCB', mark: '#3A3532', way: '#8C2F2B', fog: '#FAFAF8' },
  desert: { land: '#D3A368', water: '#2D7F86', woods: '#6E7F42', rock: '#A4613C', snow: '#F5EDDD', sand: '#E8C88E', mark: '#F5EDDD', way: '#7A2E22', fog: '#F5EDDD' },
  stone: { land: '#CFCBC2', water: '#8E8C86', woods: '#CFCBC2', rock: '#CFCBC2', snow: '#CFCBC2', sand: '#CFCBC2', mark: '#CFCBC2', way: '#A8452F', fog: '#CFCBC2' },
};

export function decodeGrid(grid: ReliefGrid): Int16Array | Uint8Array {
  const text = atob(grid.data), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return grid.type === 'int16' ? new Int16Array(bytes.buffer) : bytes;
}

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Whether a grid cell is part of the piece: inside a ring, or the island and the sea kept round it. */
export function cropMaskOf(pack: ReliefPackage, water: ArrayLike<number>): Uint8Array {
  const { cols: W, rows: H, widthKm, heightKm } = pack.frame, mask = new Uint8Array(W * H), kx = widthKm / W, ky = heightKm / H;
  if (pack.crop.shape !== 'island' || !pack.crop.seed) {
    for (const ring of pack.crop.rings) for (let y = 0; y < H; y += 1) {
      const py = (y + 0.5) * ky, cuts: number[] = [];
      for (let k = 0; k < ring.length; k += 1) { const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % ring.length]; if (ay > py !== by > py) cuts.push(ax + (py - ay) / (by - ay) * (bx - ax)); }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.max(0, Math.ceil(cuts[k] / kx - 0.5)); x <= Math.min(W - 1, Math.floor(cuts[k + 1] / kx - 0.5)); x += 1) mask[y * W + x] = 1;
    }
    return mask;
  }
  const sx = Math.min(W - 1, Math.max(0, Math.floor(pack.crop.seed[0] / kx))), sy = Math.min(H - 1, Math.max(0, Math.floor(pack.crop.seed[1] / ky)));
  let start = -1;
  for (let reach = 0; reach < Math.max(W, H) && start < 0; reach += 1) for (let dy = -reach; dy <= reach && start < 0; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== reach) continue;
    const x = sx + dx, y = sy + dy; if (x >= 0 && y >= 0 && x < W && y < H && water[y * W + x] !== 1) { start = y * W + x; break; }
  }
  if (start < 0) return mask;
  const stack = [start]; mask[start] = 1;
  while (stack.length) { const i = stack.pop()!, x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !mask[j] && water[j] !== 1) { mask[j] = 1; stack.push(j); } }
  const margin = Math.max(1, Math.round(((pack.crop.marginKm ?? 0) / kx))); let edge: number[] = []; const far = new Int32Array(W * H).fill(-1);
  for (let i = 0; i < W * H; i += 1) if (mask[i]) { far[i] = 0; edge.push(i); }
  for (let step = 1; step <= margin; step += 1) { const next: number[] = []; for (const i of edge) { const x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && far[j] < 0) { far[j] = step; mask[j] = 1; next.push(j); } } edge = next; }
  return mask;
}

/** Draw the piece leaning back `tilt` degrees, its highest ground `lift` of its width tall. */
export function drawRelief(canvas: HTMLCanvasElement, pack: ReliefPackage, options: { theme?: ReliefTheme; tilt?: number; lift?: number; forests?: boolean; places?: boolean } = {}): void {
  const { cols: W, rows: H, widthKm, heightKm } = pack.frame, context = canvas.getContext('2d'); if (!context) return;
  const elevation = decodeGrid(pack.elevationM), water = decodeGrid(pack.water), ground = decodeGrid(pack.ground), fog = pack.story?.fog ? decodeGrid(pack.story.fog) : null;
  const mask = cropMaskOf(pack, water), colors = THEME_COLORS[options.theme ?? 'natural'];
  const palette = [colors.land, colors.woods, colors.woods, colors.woods, colors.land, colors.sand, colors.rock, colors.snow, colors.land].map(rgb), sea = rgb(colors.water), cloud = rgb(colors.fog);
  let x0 = W, x1 = 0, y0 = H, y1 = 0; const tops: number[] = [];
  for (let i = 0; i < W * H; i += 1) if (mask[i]) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (water[i] !== 1 && i % 5 === 0) tops.push(elevation[i]); }
  const cw = canvas.width, ch = canvas.height; context.clearRect(0, 0, cw, ch);
  if (x1 <= x0) return;
  tops.sort((a, b) => a - b); const peak = Math.max(1, tops[Math.floor(tops.length * 0.996)] ?? 1);
  const tilt = (options.tilt ?? 48) * Math.PI / 180, lean = Math.sin(tilt), stand = Math.cos(tilt), rise = (options.lift ?? 0.10) * (x1 - x0), base = 0.022 * (x1 - x0);
  const scale = Math.min(cw * 0.96 / (x1 - x0 + 1), ch * 0.94 / ((y1 - y0 + 1) * lean + (rise + base) * stand)), ox = (cw - (x1 - x0 + 1) * scale) / 2, oy = (ch - ((y1 - y0 + 1) * lean + (rise + base) * stand) * scale) / 2 + rise * stand * scale;
  const height = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1) height[i] = water[i] === 1 ? 0 : 0.045 * rise + rise * Math.min(1.25, Math.max(0, elevation[i]) / peak) ** 0.92;
  if (options.forests !== false) for (let i = 0; i < W * H; i += 1) if (ground[i] >= 1 && ground[i] <= 3 && !water[i]) height[i] += 0.05 * rise * (((i * 2654435761) >>> 0) / 4294967296);
  if (fog) for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = y * W + x; if (!fog[i]) height[i] += rise * (0.16 + 0.07 * Math.sin(x * 0.55) * Math.sin(y * 0.6 + 1) + 0.05 * Math.sin(x * 0.23 + y * 0.31)); }
  const picture = context.createImageData(cw, ch), out = picture.data;
  const put = (px: number, from: number, to: number, r: number, g: number, b: number) => { for (let py = Math.max(0, from); py < Math.min(ch, to); py += 1) { const at = (py * cw + px) * 4; out[at] = r; out[at + 1] = g; out[at + 2] = b; out[at + 3] = 255; } };
  // Heights between cells are blended, so the ground reads as ground and not as blocks. Sea never blends into land.
  const blend = (fx: number, fy: number, wet: boolean) => {
    const x = Math.min(W - 1, Math.max(0, fx)), y = Math.min(H - 1, Math.max(0, fy)), xa = Math.floor(x), ya = Math.floor(y), xb = Math.min(W - 1, xa + 1), yb = Math.min(H - 1, ya + 1), u = x - xa, v = y - ya;
    if (wet) return 0;
    return (height[ya * W + xa] * (1 - u) + height[ya * W + xb] * u) * (1 - v) + (height[yb * W + xa] * (1 - u) + height[yb * W + xb] * u) * v;
  };
  const step = scale * lean > 1.2 ? 0.5 : 1;
  for (let px = Math.max(0, Math.floor(ox)); px < Math.min(cw, ox + (x1 - x0 + 1) * scale); px += 1) {
    const fx = x0 + (px + 0.5 - ox) / scale - 0.5, x = Math.min(x1, Math.max(x0, Math.round(fx)));
    // From the front to the back, each strip paints only what still shows above the ones before it.
    let horizon = ch;
    for (let fy = y1 + 0.5 - step / 2; fy >= y0 - 0.5; fy -= step) {
      const y = Math.min(y1, Math.max(y0, Math.round(fy))), i = y * W + x;
      if (!mask[i]) continue;
      const wet = water[i] === 1 && !(fog && !fog[i]), h = blend(fx, fy, wet), foot = oy + (fy - y0 + 0.5 + step / 2) * lean * scale, front = (y === y1 || !mask[i + W]) && fy + step > y + 0.5;
      const top = Math.floor(foot - step * lean * scale - h * stand * scale), slopeX = wet ? 0 : blend(fx + 0.8, fy, false) - blend(fx - 0.8, fy, false), slopeY = wet ? 0 : blend(fx, fy + 0.8, false) - blend(fx, fy - 0.8, false);
      const shade = Math.max(0.55, Math.min(1.2, 1 - slopeX * 0.17 - slopeY * 0.07)), color = fog && !fog[i] ? cloud : water[i] ? sea : options.forests === false && ground[i] <= 3 ? palette[0] : palette[ground[i]] ?? palette[0];
      if (front) horizon = Math.max(top + 1, Math.min(ch, Math.ceil(foot + base * stand * scale)));
      if (top < horizon) {
        const wall = front ? Math.min(horizon, Math.ceil(foot - h * stand * scale + 1)) : horizon;
        if (front) put(px, wall, horizon, sea[0] * 0.62, sea[1] * 0.62, sea[2] * 0.62);
        put(px, top, wall, color[0] * shade, color[1] * shade, color[2] * shade);
        horizon = top;
      }
    }
  }
  context.putImageData(picture, 0, 0);
  const at = (x: number, y: number): [number, number] | null => {
    const gx = Math.floor(x / widthKm * W), gy = Math.floor(y / heightKm * H); if (gx < 0 || gy < 0 || gx >= W || gy >= H || !mask[gy * W + gx] || (fog && !fog[gy * W + gx])) return null;
    return [ox + (gx - x0 + 0.5) * scale, oy + (gy - y0 + 0.5) * lean * scale - height[gy * W + gx] * stand * scale];
  };
  const trace = (points: readonly (readonly [number, number])[], color: string, wide: number) => { context.strokeStyle = color; context.lineWidth = Math.max(1, wide * cw / 900); context.lineJoin = context.lineCap = 'round'; context.beginPath(); let on = false; for (const [x, y] of points) { const spot = at(x, y); if (!spot) { on = false; continue; } if (on) context.lineTo(...spot); else context.moveTo(...spot); on = true; } context.stroke(); };
  for (const river of pack.rivers) if (river.flow > 0.3) trace(river.points, colors.water, 1 + river.flow * 2);
  for (const leg of pack.story?.legs ?? []) trace(leg.points, colors.way, 3);
  if (options.places !== false) for (const place of [...pack.places].sort((a, b) => a.y - b.y)) {
    if (place.size < 0.27 || place.kind === 'volcano') continue;
    const spot = at(place.x, place.y); if (!spot) continue;
    const size = (2 + place.size * 5) * cw / 900; context.fillStyle = colors.mark; context.strokeStyle = 'rgba(20,16,12,.55)'; context.lineWidth = 1;
    context.beginPath(); context.rect(spot[0] - size / 2, spot[1] - size * 1.4, size, size * 1.4); context.fill(); context.stroke();
  }
}
