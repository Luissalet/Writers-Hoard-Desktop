import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { EngineComponentProps } from '@/engines/_types';
import '../i18n';
import '../play.css';
import { CLOSED, showPlay, usePlayView } from '../view';
import Game from './Game';
import Setup from './Setup';
import Shelf from './Shelf';
import { useGames } from './useGame';

export default function PlayEngine({ projectId }: EngineComponentProps) {
  const view = usePlayView((state) => state.byProject[projectId]) ?? CLOSED;
  const { games, heads } = useGames(projectId);
  const [params, setParams] = useSearchParams();
  // An address can name a game (`?play=<id>`), or who to be and after which chapter: it is read once and taken off the address.
  const asked = params.get('play'), hero = params.get('hero') ?? undefined, after = params.get('after') ?? undefined;
  useEffect(() => {
    if (!asked && !hero && !after) return;
    showPlay(projectId, asked ? { game: asked } : { making: true, hero, after });
    setParams((now) => { const next = new URLSearchParams(now); for (const key of ['play', 'hero', 'after']) next.delete(key); return next; }, { replace: true });
  }, [asked, hero, after, projectId, setParams]);

  if (view.game) return <Game key={view.game} projectId={projectId} gameId={view.game} onClose={() => showPlay(projectId, {})} />;
  if (!games) return <div className="wp" aria-busy="true" />;
  if (view.making || !games.length) return <Setup key={`${view.hero ?? ''}|${view.after ?? ''}`} projectId={projectId} asHero={view.hero} after={view.after} onClose={games.length ? () => showPlay(projectId, {}) : undefined} />;
  return <Shelf projectId={projectId} games={games} heads={heads} />;
}
