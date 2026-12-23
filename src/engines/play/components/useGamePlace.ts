import { useEffect, useRef } from 'react';
import { trackPlace } from '@/services/familyGestures/place';
import { placeById } from '../core/state';
import { clip, clock } from '../core/text';
import { gameUri } from '../take';
import type { PlayGame, PlayPage } from '../types';

/** Tells the family where a game is left: what was done last and what is still open in it. */
export function useGamePlace(game: PlayGame | null, page: PlayPage | null): void {
  const now = useRef<{ game: PlayGame | null; page: PlayPage | null }>({ game, page });
  useEffect(() => { now.current = { game, page }; }, [game, page]);
  const id = game?.id;
  useEffect(() => {
    if (!id) return;
    const from = now.current.page?.id;
    return trackPlace(gameUri(id), {
      title: () => now.current.game?.title ?? '',
      where: () => { const { game: g, page: p } = now.current; return g && p ? placeById(g.adventure, p.state, p.state.place)?.name : undefined; },
      did: () => {
        const { game: g, page: p } = now.current;
        if (!g || !p || p.id === from) return null;
        const over = p.state.over, last = p.input ? `: «${clip(p.input, 90)}»` : '', at = clock(p.state.at, g.adventure.style.lang);
        return { text: over ? { es: `Final de la partida: ${over.title}`, en: `The game ended: ${over.title}` } : { es: `Página ${p.n}, ${at}${last}`, en: `Page ${p.n}, ${at}${last}` } };
      },
      left: () => {
        const { game: g, page: p } = now.current;
        if (!g || !p || p.state.over) return [];
        return g.adventure.facts.filter((fact) => fact.secret && fact.question && !(fact.id in p.state.known) && g.adventure.clues.some((clue) => clue.fact === fact.id && clue.id in p.state.clues)).slice(0, 3).map((fact) => fact.question!);
      },
    });
  }, [id]);
}
