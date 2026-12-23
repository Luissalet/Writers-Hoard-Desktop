import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { EngineComponentProps } from '@/engines/_types';
import { EngineSpinner } from '@/engines/_shared';
import BaseOnlyNote from '@/services/worldEras/BaseOnlyNote';
import '../i18n';
import { CLOSED, showPlay, usePlayView } from '../view';
import Game from './Game';
import Setup from './Setup';
import Shelf from './Shelf';
import { useGames } from './useGame';

export default function PlayEngine({ projectId }: EngineComponentProps) {
  return <div className="space-y-4"><BaseOnlyNote projectId={projectId} /><Games projectId={projectId} /></div>;
}

function Games({ projectId }: { projectId: string }) {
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

  if (view.game) return <Game key={view.game} gameId={view.game} onClose={() => showPlay(projectId, {})} />;
  if (!games) return <EngineSpinner />;
  if (view.making) return <Setup key={`${view.hero ?? ''}|${view.after ?? ''}`} projectId={projectId} asHero={view.hero} after={view.after} onClose={() => showPlay(projectId, {})} />;
  return <Shelf projectId={projectId} games={games} heads={heads} />;
}
