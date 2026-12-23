// Two dice and what they decide. The model never rolls: it says beforehand what
// is at stake, and this says which of the three things happens.
import type { Roll, State } from './types';

/** One step of a small seeded generator: the same game replayed gives the same dice. */
export function nextRandom(seed: number): { value: number; seed: number } {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next };
}

export function odds(mod: number): Roll['odds'] {
  let win = 0, price = 0, miss = 0;
  for (let a = 1; a <= 6; a += 1) for (let b = 1; b <= 6; b += 1) {
    const total = a + b + mod;
    if (total >= 10) win += 1; else if (total >= 7) price += 1; else miss += 1;
  }
  return { win: win / 36, price: price / 36, miss: miss / 36 };
}

/** Rolls, and leaves the state with the next seed. 10 or more: it works. 7 to 9: it works and costs. 6 or less: what could go wrong does. */
export function roll(state: State, parts: Roll['parts']): Roll & { outcome: 'win' | 'price' | 'miss' } {
  const first = nextRandom(state.dice), second = nextRandom(first.seed);
  state.dice = second.seed;
  const dice: [number, number] = [1 + Math.floor(first.value * 6), 1 + Math.floor(second.value * 6)];
  const mod = Math.max(-3, Math.min(4, parts.reduce((sum, part) => sum + part.mod, 0)));
  const total = dice[0] + dice[1] + mod;
  return { dice, mod, total, parts, odds: odds(mod), outcome: total >= 10 ? 'win' : total >= 7 ? 'price' : 'miss' };
}
