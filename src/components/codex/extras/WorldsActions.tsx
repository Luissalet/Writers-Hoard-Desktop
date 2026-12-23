// From a card to a game played as it.
import { useNavigate } from 'react-router-dom';
import { DoorOpen } from 'lucide-react';
import { useProject } from '@/hooks/useProjects';
import { useTranslation } from '@/i18n/useTranslation';
import type { CardContext } from './types';

/** Only for a character, and in a project that has the engine. */
export default function WorldsActions({ projectId, eraId, entry }: CardContext) {
  const { t } = useTranslation(), navigate = useNavigate(), { project } = useProject(projectId);
  if (eraId || entry.type !== 'character' || !project?.enabledEngines.includes('play')) return null;
  return <button type="button" data-testid="card-play" onClick={() => navigate(`/project/${encodeURIComponent(projectId)}/play?hero=${encodeURIComponent(entry.id)}`)} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-text-primary transition hover:border-accent-gold"><DoorOpen size={16} aria-hidden="true" />{t('play.asCard')}</button>;
}
