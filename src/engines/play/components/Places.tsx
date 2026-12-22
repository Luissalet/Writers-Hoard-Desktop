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
  return <svg className="wp-map" viewBox={`0 ${top} ${WIDTH} ${bottom - top}`} role="group" aria-label={t('play.now.map')} data-look="data">
    {ways.map((exit) => <line key={`${exit.from}>${exit.to}`} x1={spots[exit.from].x} y1={spots[exit.from].y} x2={spots[exit.to].x} y2={spots[exit.to].y} data-closed={exit.closed || undefined} />)}
    {shown.map((place) => { const spot = spots[place.id], here = place.id === s.place; return <g key={place.id} data-here={here || undefined} data-visited={visited.has(place.id) || undefined} role={here || busy ? undefined : 'button'} tabIndex={here || busy ? undefined : 0} aria-label={place.name}
      onClick={() => { if (!here && !busy) onGo(fill(t('play.go'), { place: place.name })); }} onKeyDown={(event) => { if (!here && !busy && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onGo(fill(t('play.go'), { place: place.name })); } }}>
      <circle cx={spot.x} cy={spot.y} r="14" className="wp-map-hit" /><circle cx={spot.x} cy={spot.y} r={here ? 5 : 3.5} /><text x={spot.x} y={spot.y + 16} textAnchor="middle">{short(place.name)}</text></g>; })}
  </svg>;
}
const short = (name: string) => { const text = name.replace(/^(?:El|La|Los|Las|The)\s+/i, ''); return text.length > 17 ? `${text.slice(0, 16).trimEnd()}…` : text; };
