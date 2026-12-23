import { useTranslation } from '@/i18n/useTranslation';
import { useWorldEraScope } from './hooks';

/** In a named era, over what only knows the shared base of the project: it says so. In the base it draws nothing. */
export default function BaseOnlyNote({ projectId }: { projectId: string }) {
  const { eraId } = useWorldEraScope(projectId), { locale } = useTranslation();
  if (!eraId) return null;
  return <p role="note" data-testid="base-only" className="text-xs text-text-muted">{locale === 'es' ? 'Aquí se trabaja con la base compartida, no con esta era.' : 'This works with the shared base, not with this era.'}</p>;
}
