// Effects as a model writes them: one short line each ("trust c2 -1"). Parsed
// against what exists; a line that names nothing known is dropped.
import { allPeople, allPlaces, allThings, HERO } from './state';
import { fold, pick } from './text';
import type { Adventure, Effect, State } from './types';

const HERO_WORDS = new Set(['hero', 'heroe', 'heroina', 'protagonista', 'h']);

export function parseEffect(a: Adventure, s: State, line: unknown): Effect | null {
  if (typeof line !== 'string') return null;
  const quoted = [...line.matchAll(/["«“]([^"»”]+)["»”]/g)].map((hit) => hit[1].trim());
  const parts = line.replace(/["«“][^"»”]+["»”]/g, ' ').trim().split(/\s+/);
  const verb = fold(parts[0] ?? '');
  const rest = parts.slice(1);
  const who = (said?: string): string | undefined => {
    if (!said) return undefined;
    if (HERO_WORDS.has(fold(said)) || fold(said) === fold(a.hero.name) || fold(said) === fold(a.hero.name.split(' ')[0])) return HERO;
    return pick(allPeople(a, s), said)?.id;
  };
  const place = (said?: string) => (said && ['aqui', 'here'].includes(fold(said)) ? s.place : pick(allPlaces(a, s), said)?.id);
  const thing = (said?: string) => pick(allThings(a, s), said)?.id;
  const count = (said?: string) => { const value = Number(String(said ?? '').replace('+', '')); return Number.isFinite(value) && value !== 0 ? value : 1; };
  const [one, two] = rest;
  switch (verb) {
    case 'move': { const x = who(one), to = place(two); return x && to ? { do: 'move', who: x, to } : null; }
    case 'give': { const x = thing(one), to = who(two); return x && to ? { do: 'give', thing: x, to } : null; }
    case 'drop': { const x = thing(one); return x ? { do: 'drop', thing: x, ...(place(two) ? { place: place(two) } : {}) } : null; }
    case 'break': { const x = thing(one); return x ? { do: 'break', thing: x } : null; }
    case 'learn': { const x = who(one), fact = a.facts.find((row) => row.id === two)?.id; return x && fact ? { do: 'learn', who: x, fact } : null; }
    case 'clue': { const clue = a.clues.find((row) => row.id === one)?.id; return clue ? { do: 'clue', clue } : null; }
    case 'trust': { const x = who(one); return x && x !== HERO ? { do: 'trust', who: x, by: count(two) } : null; }
    case 'harm': case 'heal': { const x = who(one), what = quoted[0] ?? rest.slice(1).join(' '); return x ? (verb === 'harm' ? (what ? { do: 'harm', who: x, what } : null) : { do: 'heal', who: x, ...(what ? { what } : {}) }) : null; }
    case 'die': { const x = who(one); return x && x !== HERO ? { do: 'die', who: x } : null; }
    case 'open': case 'close': {
      const from = two ? place(one) : s.place, to = place(two ?? one);
      return from && to && from !== to ? { do: verb, place: from, to } : null;
    }
    case 'show': { const x = thing(one); return x ? { do: 'show', thing: x } : null; }
    case 'new': { const name = quoted[0] ?? rest.filter((word) => !HERO_WORDS.has(fold(word)) && fold(word) !== 'here').join(' '); return name ? { do: 'new', name, to: rest.some((word) => HERO_WORDS.has(fold(word))) ? 'hero' : 'here' } : null; }
    case 'tick': { const threat = pick(a.threats, one)?.id; return threat ? { do: 'tick', threat, by: count(two) } : null; }
    case 'flag': return one ? { do: 'flag', flag: rest.join('-').slice(0, 60) } : null;
    default: return null;
  }
}

export function parseEffects(a: Adventure, s: State, lines: unknown): Effect[] {
  return Array.isArray(lines) ? lines.slice(0, 5).flatMap((line) => parseEffect(a, s, line) ?? []) : [];
}
