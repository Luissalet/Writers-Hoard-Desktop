import type { CodexEntry } from '@/types';

/** The name other apps call this card by. */
export const cardUri = (entry: Pick<CodexEntry, 'id' | 'type'>): string =>
  `hoard://writer/${entry.type === 'character' ? 'character' : entry.type === 'location' ? 'place' : 'codex'}/${encodeURIComponent(entry.id)}`;
