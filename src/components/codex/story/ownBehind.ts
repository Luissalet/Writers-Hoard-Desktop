import { judgeMade, type TraitContext } from '@/engines/codex/traits/model';
import type { CodexEntry } from '@/types';

/** How many of the things a card keeps by itself have been left behind. */
export function ownBehind(entry: CodexEntry, context: TraitContext | null): number {
  if (!context) return 0;
  return (['portrait', 'reading'] as const).filter(result => (result === 'portrait' ? entry.avatar : entry.readingVoice) && entry.traits?.[result] && judgeMade(entry, result, entry.traits[result]!, context).state !== 'ok').length;
}
