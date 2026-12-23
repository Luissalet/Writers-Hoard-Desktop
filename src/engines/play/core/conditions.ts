// Conditions as a model writes them: "knows hero f3", "not at c2 p4", "time 5:30".
import { HERO } from './state';
import { fold, pick } from './text';
import type { Adventure, Condition } from './types';

export function parseCondition(a: Pick<Adventure, 'places' | 'people' | 'things' | 'facts' | 'threats' | 'start' | 'end' | 'hero'>, line: unknown): Condition | null {
  if (typeof line !== 'string') return null;
  let parts = line.replace(/["«»“”[\]]/g, ' ').trim().split(/\s+/);
  const not = ['not', 'no'].includes(fold(parts[0] ?? ''));
  if (not) parts = parts.slice(1);
  const verb = fold(parts[0] ?? ''), [one, two] = parts.slice(1);
  const who = (said?: string) => (!said ? undefined : ['hero', 'heroe', 'protagonista', 'h'].includes(fold(said)) || fold(said) === fold(a.hero.name.split(' ')[0]) ? HERO : pick(a.people, said)?.id);
  const wrap = (condition: Condition | null): Condition | null => (condition && not ? { ...condition, not: true } : condition);
  switch (verb) {
    case 'at': { const x = who(one), place = pick(a.places, two)?.id; return x && place ? wrap({ is: 'at', who: x, place }) : null; }
    case 'has': { const x = who(one), thing = pick(a.things, two)?.id; return x && thing ? wrap({ is: 'has', who: x, thing }) : null; }
    case 'knows': { const x = who(one), fact = pick(a.facts, two)?.id; return x && fact ? wrap({ is: 'knows', who: x, fact }) : null; }
    case 'alive': { const x = who(one); return x ? wrap({ is: 'alive', who: x }) : null; }
    case 'dead': { const x = who(one); return x ? { is: 'alive', who: x, ...(not ? {} : { not: true }) } : null; }
    case 'together': { const x = who(one); return x && x !== HERO ? wrap({ is: 'together', who: x }) : null; }
    case 'trust': { const x = who(one), min = Number(two); return x && x !== HERO ? wrap({ is: 'trust', who: x, min: Number.isFinite(min) ? Math.max(-3, Math.min(3, min)) : 2 }) : null; }
    case 'full': { const threat = pick(a.threats, one)?.id; return threat ? wrap({ is: 'full', threat }) : null; }
    case 'flag': return one ? wrap({ is: 'flag', flag: parts.slice(1).join('-').slice(0, 60) }) : null;
    case 'time': { const from = clockTime(one ?? '', a.start); return from === null ? null : wrap({ is: 'time', from }); }
    default: return null;
  }
}

/** "23:40" as minutes, on the day it falls after `start`. */
export function clockTime(said: string, start: number): number | null {
  const hit = /(\d{1,2})\s*[:.h]\s*(\d{2})?/.exec(said);
  if (!hit) return null;
  const day = (Number(hit[1]) % 24) * 60 + Math.min(59, Number(hit[2] ?? 0));
  return day >= start ? day : day + 1440;
}
