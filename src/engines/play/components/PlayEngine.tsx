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
  // An address can name a game (`?play=<id>`): it is opened once and taken off the address.
  const asked = params.get('play');
  useEffect(() => {
    if (!asked) return;
    showPlay(projectId, { game: asked });
    setParams((now) => { const next = new URLSearchParams(now); next.delete('play'); return next; }, { replace: true });
  }, [asked, projectId, setParams]);

  if (view.game) return <Game key={view.game} projectId={projectId} gameId={view.game} onClose={() => showPlay(projectId, {})} />;
  if (!games) return <div className="wp" aria-busy="true" />;
  if (view.making || !games.length) return <Setup projectId={projectId} onClose={games.length ? () => showPlay(projectId, {}) : undefined} />;
  return <Shelf projectId={projectId} games={games} heads={heads} />;
}
