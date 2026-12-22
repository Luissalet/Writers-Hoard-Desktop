import type { WritingSession } from '../types';
import { toLocalDateKey } from '../date';
import { useTranslation } from '@/i18n/useTranslation';

interface SessionCardProps {
  session: WritingSession;
}


// `labelKey`, no `label`: es la regla del proyecto para todo objeto de
// configuración, y estas cuatro claves ya existían y las usa `SprintTimer`.
const TYPE_LABEL_KEYS: Record<WritingSession['type'], string> = {
  freewrite: 'stats.type.freewrite',
  sprint: 'stats.type.sprint',
  edit: 'stats.type.edit',
  outline: 'stats.type.outline',
};

export default function SessionCard({ session }: SessionCardProps) {
  const { t } = useTranslation();
  const date = new Date(session.date + 'T00:00:00');
  const today = toLocalDateKey();
  const isToday = session.date === today;

  const dateLabel = isToday
    ? t('common.today')
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  const hours = Math.floor(session.duration / 3600);
  const minutes = Math.floor((session.duration % 3600) / 60);
  const durationLabel =
    hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

  return (
    <div className="wh-stats-row">
      <span>{t(TYPE_LABEL_KEYS[session.type])}</span>
      <span>{session.notes}</span>
      <span>{dateLabel}</span>
      <span>{durationLabel}</span>
      <b>{session.wordCount.toLocaleString()}</b>
    </div>
  );
}
