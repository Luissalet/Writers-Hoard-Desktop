import { useState } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import type { PlaceSnapshot } from '../../history/compare';
import { fill } from '../../history/i18n';
import { eventText, type HistoryNames } from '../../history/text';
import type { HistoryEvent, WorldHistory } from '../../history/types';
import type { WorldHistoryLens } from '../../history/useWorldHistory';

const button = 'rounded bg-white/10 px-2 py-1 hover:bg-white/20 focus-visible:outline-amber-300';

function YearInput({ value, label, history, onPick }: {
  value: number; label: string; history: WorldHistory; onPick: (year: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const commit = () => {
    const n = Number(draft);
    if (draft && Number.isInteger(n) && n >= history.startYear && n <= history.endYear) onPick(n);
    setDraft(undefined);
  };
  return (
    <label className="flex min-w-0 flex-1 items-center gap-1">
      {label}
      <input type="number" min={history.startYear} max={history.endYear} value={draft ?? value}
        className="min-w-0 flex-1 rounded bg-black/30 px-1 py-1 tabular-nums"
        onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
    </label>
  );
}

export function HistoryComparison({ lens, history, names, onFocus, onEvent, stop }: {
  lens: WorldHistoryLens; history: WorldHistory; names: HistoryNames;
  onFocus: (key: string) => void; onEvent: (key: string, event: HistoryEvent) => void; stop: () => void;
}) {
  const { t, locale } = useTranslation();
  const { comparison, year, setYear, setReference } = lens;
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(30);
  const title = t('worldgen.history.compare');
  if (!comparison) {
    return <button type="button" className={button} data-testid="history-compare" aria-expanded={false}
      onClick={() => { stop(); setReference(year === history.startYear ? history.endYear : history.startYear); }}>{title}</button>;
  }
  const format = (snap: PlaceSnapshot) => snap.state === 'held' ? names.polity(snap.realm) : t(`worldgen.history.${snap.state}`);
  const places = comparison.places;
  const q = query.trim().toLowerCase();
  const filtered = !q ? places : places.filter(p => [p.name, format(p.before), format(p.after)].some(s => s.toLowerCase().includes(q)));
  const fromLabel = t('worldgen.history.fromYear');
  const pickStart = (n: number) => { stop(); setReference(n); };
  return (
    <section className="flex flex-col gap-1.5 rounded border border-amber-300/30 bg-black/20 p-2" data-testid="history-comparison">
      <button type="button" className="flex items-center justify-between gap-1 text-left text-amber-200" aria-expanded
        data-testid="history-compare" onClick={() => { setReference(null); setQuery(''); setLimit(30); }}>
        {title} <span aria-hidden="true">×</span>
      </button>
      <div className="flex items-center gap-1">
        <YearInput history={history} label={fromLabel} value={comparison.year} onPick={pickStart} />
        <button type="button" className={button} title={t('worldgen.history.swap')} aria-label={t('worldgen.history.swap')}
          data-testid="history-swap" onClick={() => { pickStart(year); setYear(comparison.year); }}>⇄</button>
        <YearInput history={history} label={t('worldgen.history.toYear')} value={year} onPick={n => { stop(); setYear(n); }} />
      </div>
      <input type="range" min={history.startYear} max={history.endYear} step={1} value={comparison.year}
        data-testid="history-reference" aria-label={fromLabel} onChange={(e) => pickStart(Number(e.target.value))} />
      <p className="text-amber-100">{names.year(comparison.year)} → {names.year(year)}</p>
      <p role="status" data-testid="history-differences">
        {places.length || comparison.changedCells
          ? fill(t('worldgen.history.differences'), { places: places.length, cells: comparison.changedCells })
          : t('worldgen.history.noDifference')}
      </p>
      {comparison.changedCells > 0 && <p className="text-white/70">
        <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#ffb22a]" />{t('worldgen.history.legend')}
      </p>}
      {places.length > 0 && <>
        <input type="search" className="min-w-0 rounded bg-black/30 px-2 py-1" value={query} data-testid="history-search"
          aria-label={t('worldgen.history.findPlace')} placeholder={t('worldgen.history.findPlace')}
          onChange={e => { setQuery(e.target.value); setLimit(30); }} />
        {!filtered.length && <p>{t('worldgen.history.noMatches')}</p>}
        <ol className="max-h-56 divide-y divide-white/10 overflow-y-auto" data-testid="history-changes">
          {filtered.slice(0, limit).map(place => (
            <li key={place.key} className="py-1">
              <button type="button" className="block w-full rounded px-1 text-left hover:bg-white/10"
                title={t('worldgen.history.showPlace')} onClick={() => { stop(); onFocus(place.key); }}>
                <strong className="text-white">{place.name}</strong>
                <span className="block">{format(place.before)} → {format(place.after)}</span>
              </button>
              {place.events.length > 0 && <details className="pl-1">
                <summary className="cursor-pointer text-amber-200">{t('worldgen.history.relatedEvents')} ({place.events.length})</summary>
                {place.events.map(event => (
                  <button type="button" key={event.id} onClick={() => { stop(); onEvent(place.key, event); }}
                    className="block w-full rounded px-1 py-0.5 text-left hover:bg-white/10">
                    {names.year(event.year)} · {eventText(event, names, locale === 'en' ? 'en' : 'es')}
                  </button>
                ))}
              </details>}
            </li>
          ))}
        </ol>
        {filtered.length > limit && <button type="button" className={button} onClick={() => setLimit(n => n + 30)}>
          {t('worldgen.history.moreChanges')}
        </button>}
      </>}
    </section>
  );
}
