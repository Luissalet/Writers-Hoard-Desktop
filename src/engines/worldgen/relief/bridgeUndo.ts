import { BridgeError } from '@/services/aiBridge/tools/shared';
import type { UndoResult } from '@/services/aiBridge/undo';
import { changeRelief, type ReliefChange } from './store';

export async function undoReliefAudit(entry: Record<string, unknown>): Promise<UndoResult> {
  const { projectId, entityId, eraId, before } = entry, change = (before as { __relief?: ReliefChange } | null | undefined)?.__relief;
  if (typeof projectId !== 'string' || typeof entityId !== 'string' || typeof change?.id !== 'string') throw new BridgeError('cannot-undo', 'The relief model change has no undo receipt.');
  try {
    await changeRelief({ kind: 'world', id: entityId }, { projectId, eraId: typeof eraId === 'string' ? eraId : undefined }, { id: change.id, before: change.after, after: change.before });
  } catch (error) { throw new BridgeError('cannot-undo', error instanceof Error ? error.message : String(error)); }
  return { undone: true, kind: 'update', entityId, what: String(entry.summary ?? 'relief model change') };
}
