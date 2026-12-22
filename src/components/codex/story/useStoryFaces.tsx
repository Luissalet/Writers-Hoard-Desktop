// The two faces the story adds to a card: its traits, and what there is of it in the other apps.
import { useTranslation } from '@/i18n/useTranslation';
import { codexKind } from '@/services/familyMaterials/index';
import type { CodexEntry } from '@/types';
import type { ExtraFace } from '../CodexCardFaces';
import { say } from './copy';
import TraitsFace from './TraitsFace';
import { useFindings, useTraitContext } from './useCardStory';
import { useWorld } from './useWorld';
import WorldFace from './WorldFace';
import { ownBehind } from './ownBehind';

export function useStoryFaces(projectId: string, entry: CodexEntry | null | undefined, eraId?: string): ExtraFace[] {
  const { locale } = useTranslation();
  const has = !!entry && ['character', 'location', 'item'].includes(entry.type);
  const context = useTraitContext({ projectId, eraId });
  const findings = useFindings({ projectId, eraId }, { entryId: entry?.type === 'character' ? entry.id : '-' }, entry?.updatedAt);
  const world = useWorld(has && !eraId ? `hoard://writer/${codexKind(entry)}/${encodeURIComponent(entry.id)}` : null, entry?.updatedAt);
  if (!has || !context) return [];
  return [
    { id: 'traits', label: say(locale, 'traits'), badge: findings?.length || undefined, content: <TraitsFace key={entry.id} entry={entry} eraId={eraId} context={context} findings={findings} /> },
    { id: 'world', label: say(locale, 'world'), badge: (world.view?.behind ?? 0) + ownBehind(entry, context) || undefined, content: <WorldFace key={entry.id} entry={entry} eraId={eraId} context={context} world={world} /> },
  ];
}
