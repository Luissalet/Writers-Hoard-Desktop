import { useMemo } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import { allPlaces, exitsFrom } from '../core/state';
import type { PlayGame, PlayPage } from '../types';
import { fill } from './copy';
import { layOut, WIDTH } from './layOut';

export default function Places({ game, page, busy, onGo }: { game: PlayGame; page: PlayPage; busy: boolean; onGo: (text: string) => void }) {
  const { t } = useTranslation();
  const a = game.adventure, s = page.state;
  const spots = useMemo(() => layOut(a), [a]);
  const visited = new Set(s.visited);
  const seen = new Set([...visited, ...s.visited.flatMap((id) => exitsFrom(a, s, id).map((exit) => exit.to))]);
  const shown = allPlaces(a, s).filter((place) => seen.has(place.id) && spots[place.id]);
  const ways = shown.flatMap((place) => (visited.has(place.id) ? exitsFrom(a, s, place.id) : []).filter((exit) => spots[exit.to] && (!visited.has(exit.to) || place.id < exit.to)));
  // Only as tall as what is known of the place.
  const tops = shown.map((place) => spots[place.id].y), top = Math.min(...tops) - 14, bottom = Math.max(...tops) + 24;
  return (
    <svg className="block h-auto w-full rounded-lg bg-elevated" viewBox={`0 ${top} ${WIDTH} ${bottom - top}`} role="group" aria-label={t('play.now.map')}>
      {ways.map((exit) => <line key={`${exit.from}>${exit.to}`} x1={spots[exit.from].x} y1={spots[exit.from].y} x2={spots[exit.to].x} y2={spots[exit.to].y} className="stroke-border-hover" strokeDasharray={exit.closed ? '2 3' : undefined} />)}
      {shown.map((place) => {
        const spot = spots[place.id], here = place.id === s.place, still = here || busy, go = () => { if (!still) onGo(fill(t('play.go'), { place: place.name })); };
        return (
          <g key={place.id} role={still ? undefined : 'button'} tabIndex={still ? undefined : 0} aria-label={place.name} className={still ? undefined : 'group cursor-pointer outline-none'}
            onClick={go} onKeyDown={(event) => { if (!still && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); go(); } }}>
            <circle cx={spot.x} cy={spot.y} r="14" fill="transparent" />
            <circle cx={spot.x} cy={spot.y} r={here ? 5 : 3.5} className={here ? 'fill-accent-gold' : visited.has(place.id) ? 'fill-text-dim' : 'fill-elevated stroke-text-dim'} />
            <text x={spot.x} y={spot.y + 16} textAnchor="middle" fontSize="11" className={here ? 'fill-accent-gold' : 'fill-text-muted group-hover:fill-text-primary group-focus-visible:fill-text-primary group-focus-visible:underline'}>{short(place.name)}</text>
          </g>
        );
      })}
    </svg>
  );
}
const short = (name: string) => { const text = name.replace(/^(?:El|La|Los|Las|The)\s+/i, ''); return text.length > 17 ? `${text.slice(0, 16).trimEnd()}…` : text; };
