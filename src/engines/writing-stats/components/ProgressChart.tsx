import { useTranslation } from '@/i18n/useTranslation';
import type { WritingStatsData } from '../types';

interface ProgressChartProps {
  stats: WritingStatsData;
  dailyGoal: number | null;
}

/** Monday-first weekday keys; the labels themselves come from the catalogue. */
const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export default function ProgressChart({ stats, dailyGoal }: ProgressChartProps) {
  const { t } = useTranslation();
  const { last7Days } = stats;

  // Normalised once: the prop is `number | null` and the caller also passes
  // `targetWords || 0`, so every downstream check can just compare `> 0`.
  const goal = dailyGoal ?? 0;

  // Find max to scale bars
  const maxWords = Math.max(
    ...last7Days.map((d) => d.words),
    goal,
    1 // Minimum 1 to avoid division by zero
  );

  // Get day name for each entry
  const getDayLabel = (dateStr: string) => {
    const date = new Date(dateStr + 'T00:00:00');
    const dayIndex = date.getDay() === 0 ? 6 : date.getDay() - 1; // Adjust for Mon-Sun
    return t(`stats.day.${DAY_KEYS[dayIndex]}`);
  };

  const facts: Array<[string, string]> = [
    [t('stats.chart.totalWords'), stats.totalWords.toLocaleString()],
    [t('stats.chart.dailyAvg'), stats.averageDaily.toLocaleString()],
    [t('stats.chart.bestDay'), Math.max(...last7Days.map((d) => d.words)).toLocaleString()],
    [t('stats.chart.daysActive'), String(last7Days.filter((d) => d.words > 0).length)],
  ];
  return (
    <>
      <div className="wh-stats-week">
        {/* `goal > 0`, not truthiness: with no goal set React would print the 0. */}
        {goal > 0 && <span className="wh-stats-goal" style={{ bottom: `${22 + (goal / maxWords) * 120}px` }}>{t('stats.chart.dailyGoal').replace('{count}', goal.toLocaleString())}</span>}
        {last7Days.map((day) => (
          <div key={day.date} data-met={(goal > 0 && day.words >= goal) || undefined}>
            <span>{day.words > 0 ? day.words.toLocaleString() : ''}</span>
            <i style={{ height: `${Math.max(day.words > 0 ? 2 : 0, (day.words / maxWords) * 120)}px` }} />
            <small>{getDayLabel(day.date)}</small>
          </div>
        ))}
      </div>
      <dl className="wh-stats-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </>
  );
}
