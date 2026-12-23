import { useTranslation } from '@/i18n/useTranslation';
import type { Act } from '../core/types';
import { fill } from './copy';

const PIPS: Record<number, Array<[number, number]>> = {
  1: [[8, 8]], 2: [[4.6, 4.6], [11.4, 11.4]], 3: [[4.2, 4.2], [8, 8], [11.8, 11.8]], 4: [[4.6, 4.6], [11.4, 4.6], [4.6, 11.4], [11.4, 11.4]],
  5: [[4.2, 4.2], [11.8, 4.2], [8, 8], [4.2, 11.8], [11.8, 11.8]], 6: [[4.6, 3.8], [11.4, 3.8], [4.6, 8], [11.4, 8], [4.6, 12.2], [11.4, 12.2]],
};
const Die = ({ value }: { value: number }) => <svg className="shrink-0" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x=".5" y=".5" width="15" height="15" rx="3" className="fill-elevated stroke-border-hover" />{PIPS[value].map(([x, y], index) => <circle key={index} cx={x} cy={y} r="1.35" className="fill-text-primary" />)}</svg>;
const TONE: Record<Act['outcome'], string> = { done: '', win: 'text-success', price: 'text-warning', miss: 'text-danger', refused: 'text-danger' };

/** The roll of a page: two dice, what helped, and what it came to. The rest is behind it. */
export default function Dice({ act }: { act: Act }) {
  const { t } = useTranslation();
  const word = act.outcome === 'done' ? '' : t(`play.outcome.${act.outcome}`);
  if (!act.roll) return word ? <p className={`text-xs ${TONE[act.outcome]}`} data-outcome={act.outcome}>{word}</p> : null;
  const { roll } = act, percent = (value: number) => Math.round(value * 100);
  return (
    <details className="text-xs text-text-dim" data-testid="play-roll">
      <summary className="flex w-fit cursor-pointer list-none flex-wrap items-center gap-1 [&::-webkit-details-marker]:hidden" aria-label={`${fill(t('play.dice.label'), { a: roll.dice[0], b: roll.dice[1], total: roll.total })}. ${word}`}>
        <Die value={roll.dice[0]} /><Die value={roll.dice[1]} />{roll.mod !== 0 && <span>{roll.mod > 0 ? `+${roll.mod}` : `−${-roll.mod}`}</span>}<span className={`ml-1 font-semibold ${TONE[act.outcome]}`} data-outcome={act.outcome}>{word}</span>
      </summary>
      <ul className="mt-1 max-w-sm space-y-0.5">{roll.parts.map((part, index) => <li key={index} className="flex justify-between gap-3"><span>{part.text}</span><span>{part.mod > 0 ? `+${part.mod}` : `−${-part.mod}`}</span></li>)}</ul>
      <p className="mt-1">{fill(t('play.dice.odds'), { win: percent(roll.odds.win), price: percent(roll.odds.price), miss: percent(roll.odds.miss) })}</p>
    </details>
  );
}
