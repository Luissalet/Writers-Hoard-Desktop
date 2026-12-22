import type { Adventure } from '../core/types';

export const WIDTH = 280, HEIGHT = 190, SPACE = 54;

/** Where each place falls on the little map: near what it is near to. The same for the whole game, whatever has been seen of it. */
export function layOut(adventure: Adventure): Record<string, { x: number; y: number }> {
  const places = adventure.places, at = places.map((_, index) => { const turn = index * 2.399963; const far = 26 * Math.sqrt(index + 0.5); return { x: Math.cos(turn) * far, y: Math.sin(turn) * far }; });
  const index = new Map(places.map((place, i) => [place.id, i]));
  const links = places.flatMap((place, i) => place.exits.flatMap((exit) => { const j = index.get(exit.to); return j !== undefined && i < j ? [{ i, j, length: 34 + Math.min(40, exit.minutes) * 1.3 }] : []; }));
  for (let step = 0; step < 260; step += 1) {
    const cool = 1 - step / 260;
    for (let i = 0; i < at.length; i += 1) for (let j = i + 1; j < at.length; j += 1) {
      const dx = at[j].x - at[i].x || 0.1, dy = at[j].y - at[i].y || 0.1, d = Math.hypot(dx, dy), push = (SPACE * SPACE * 0.09 * cool) / d;
      at[i].x -= (dx / d) * push; at[i].y -= (dy / d) * push; at[j].x += (dx / d) * push; at[j].y += (dy / d) * push;
    }
    for (const { i, j, length } of links) {
      const dx = at[j].x - at[i].x, dy = at[j].y - at[i].y, d = Math.hypot(dx, dy) || 1, pull = (d - length) * 0.12 * cool;
      at[i].x += (dx / d) * pull; at[i].y += (dy / d) * pull; at[j].x -= (dx / d) * pull; at[j].y -= (dy / d) * pull;
    }
  }
  const xs = at.map((p) => p.x), ys = at.map((p) => p.y), left = Math.min(...xs), top = Math.min(...ys), wide = Math.max(...xs) - left || 1, high = Math.max(...ys) - top || 1;
  return Object.fromEntries(places.map((place, i) => [place.id, { x: 38 + ((at[i].x - left) / wide) * (WIDTH - 76), y: 18 + ((at[i].y - top) / high) * (HEIGHT - 44) }]));
}
