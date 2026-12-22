import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Writing } from '@/types';
import { useTranslation } from '@/i18n/useTranslation';
import { shiftLocalDateKey, toLocalDateKey } from '@/engines/writing-stats/date';
import {
  CHANGE_WINDOWS,
  changedInWindow,
  readWordDeltas,
  windowStartMs,
  type ChangeWindow,
} from '../recentChanges';

/** Shared identity for "nothing measured", so a failed read is a no-op re-render. */
const NO_DELTAS: ReadonlyMap<string, number> = new Map();

interface RecentlyChangedProps {
  projectId: string;
  writings: Writing[];
  onOpen: (writing: Writing) => void;
}

/**
 * What moved lately, above the list.
 *
 * The list sorts by manuscript order, which is the right order to write in and
 * the wrong one to come back to on a Monday: nothing in it says which five
 * chapters were touched last week. This does, with the word delta beside each
 * one where version history can supply an honest baseline — and a dash, not a
 * guess, where it cannot.
 */
export default function RecentlyChanged({ projectId, writings, onOpen }: RecentlyChangedProps) {
  const { t, locale } = useTranslation();
  const [activeWindow, setActiveWindow] = useState<ChangeWindow>('week');
  const [expanded, setExpanded] = useState(true);
  const [deltas, setDeltas] = useState<ReadonlyMap<string, number>>(NO_DELTAS);

  // One read of the calendar for both the window bound and the day labels, so
  // the two can never disagree about which day "today" is.
  const { startMs, todayKey, yesterdayKey } = useMemo(() => {
    const today = toLocalDateKey();
    return {
      startMs: windowStartMs(activeWindow, today),
      todayKey: today,
      yesterdayKey: shiftLocalDateKey(today, -1),
    };
  }, [activeWindow]);

  const changed = useMemo(() => changedInWindow(writings, startMs), [writings, startMs]);

  useEffect(() => {
    let cancelled = false;
    void readWordDeltas(projectId, changed, startMs)
      .then((measured) => {
        if (!cancelled) setDeltas(measured);
      })
      .catch((err) => {
        console.error('[writings] could not measure recent word deltas', err);
        if (!cancelled) setDeltas(NO_DELTAS);
      });
    return () => {
      cancelled = true;
    };
  }, [changed, projectId, startMs]);

  if (writings.length === 0) return null;

  // Spelled out rather than composed, so the locale check can see every key.
  const windowLabel = (window: ChangeWindow): string => {
    if (window === 'today') return t('common.today');
    if (window === 'month') return t('writings.recent.window.month');
    return t('writings.recent.window.week');
  };

  const whenLabel = (updatedAt: number): string => {
    const moment = new Date(updatedAt);
    const key = toLocalDateKey(moment);
    const day =
      key === todayKey
        ? t('common.today')
        : key === yesterdayKey
          ? t('writings.recent.yesterday')
          : moment.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
    const time = moment.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    return `${day}, ${time}`;
  };

  return (
    <section className="border-t border-[var(--hoard-linea-suave)] pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="flex items-center gap-1.5 text-sm font-semibold text-text-primary"
        >
          {t('writings.recent.title')}
          <ChevronDown
            size={13}
            className={`text-text-dim transition-transform ${expanded ? '' : '-rotate-90'}`}
          />
        </button>

        {changed.length > 0 && (
          <span className="text-xs text-text-dim">
            {changed.length.toLocaleString(locale)}
          </span>
        )}

        <div className="flex-1" />

        <select className="h-sel h-6! w-auto! text-xs" aria-label={t('writings.recent.title')} value={activeWindow} onChange={(event) => setActiveWindow(event.target.value as ChangeWindow)}>
          {CHANGE_WINDOWS.map((window) => <option key={window} value={window}>{windowLabel(window)}</option>)}
        </select>
      </div>

      {expanded && (
        changed.length === 0 ? (
          <p className="mt-2 text-xs text-text-dim">{t('writings.recent.empty')}</p>
        ) : (
          <div className="-mx-2 mt-1">
            {changed.map((writing) => {
              const delta = deltas.get(writing.id);
              return (
                <button
                  key={writing.id}
                  type="button"
                  onClick={() => onOpen(writing)}
                  title={t('common.open')}
                  className="h-fila"
                >
                  <span className="min-w-0 flex-1 truncate text-text-primary" title={whenLabel(writing.updatedAt)}>
                    {writing.title || t('writings.untitled')}
                  </span>
                  {delta === undefined ? (
                    <span
                      title={t('writings.recent.deltaUnknown')}
                      className="flex-shrink-0 text-xs text-text-dim"
                    >
                      —
                    </span>
                  ) : delta === 0 ? (
                    <span
                      title={t('writings.recent.deltaHint')}
                      className="flex-shrink-0 truncate text-xs text-text-dim"
                    >
                      {t('writings.recent.deltaNone')}
                    </span>
                  ) : (
                    <span
                      title={t('writings.recent.deltaHint')}
                      className="flex-shrink-0 text-xs tabular-nums text-text-muted"
                    >
                      {`${delta > 0 ? '+' : ''}${delta.toLocaleString(locale)}`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )
      )}
    </section>
  );
}
