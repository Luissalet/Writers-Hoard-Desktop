import { useCallback, useEffect, useMemo, useState } from 'react';
import { db } from '@/db';
import { gamePages, getGame, listGames, trailTo } from '../store';
import { usePlay } from '../runner';
import type { PlayGame, PlayPage } from '../types';

export interface OpenGame { game: PlayGame; pages: PlayPage[]; trail: PlayPage[]; page: PlayPage | null }

/** One game as it is now; read again with every page written, here or by an agent. */
export function useGame(gameId: string | null): { open: OpenGame | null; missing: boolean; reload: () => void } {
  const version = usePlay((state) => state.version);
  const [state, setState] = useState<{ id: string; game: PlayGame | null; pages: PlayPage[] } | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!gameId) return;
    let live = true;
    void Promise.all([getGame(gameId), gamePages(gameId)]).then(([game, pages]) => { if (live) setState({ id: gameId, game: game ?? null, pages }); });
    return () => { live = false; };
  }, [gameId, version, turn]);
  const open = useMemo((): OpenGame | null => {
    if (!state?.game || state.id !== gameId) return null;
    const trail = trailTo(state.pages, state.game.head);
    return { game: state.game, pages: state.pages, trail, page: trail[trail.length - 1] ?? null };
  }, [state, gameId]);
  return { open, missing: Boolean(state && state.id === gameId && !state.game), reload: useCallback(() => setTurn((value) => value + 1), []) };
}

export function useGames(projectId: string): { games: PlayGame[] | null; heads: Record<string, PlayPage> } {
  const version = usePlay((state) => state.version);
  const [state, setState] = useState<{ games: PlayGame[]; heads: Record<string, PlayPage> } | null>(null);
  useEffect(() => {
    let live = true;
    void listGames(projectId).then(async (games) => {
      const heads = (await db.playPages.bulkGet(games.flatMap((game) => (game.head ? [game.head] : [])))).filter((page): page is PlayPage => Boolean(page));
      if (live) setState({ games, heads: Object.fromEntries(heads.map((page) => [page.gameId, page])) });
    });
    return () => { live = false; };
  }, [projectId, version]);
  return { games: state?.games ?? null, heads: state?.heads ?? {} };
}

/** Portraits of the cards behind people and places, by card id. */
export function useAvatars(ids: readonly string[]): Record<string, string> {
  const key = ids.join('|');
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const wanted = key ? key.split('|') : [];
    if (!wanted.length) return;
    void db.codexEntries.bulkGet(wanted).then((rows) => { if (live) setAvatars(Object.fromEntries(rows.flatMap((row) => (row?.avatar ? [[row.id, row.avatar]] : [])))); });
    return () => { live = false; };
  }, [key]);
  return avatars;
}
