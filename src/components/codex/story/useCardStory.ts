// The story of one card, kept up to date: its stages, and what the text says that it does not.
import { useCallback, useEffect, useRef, useState } from 'react';
import { onDataChanged } from '@/engines/_shared/dataChanged';
import type { TraitContext } from '@/engines/codex/traits/model';
import type { TraitFinding } from '@/engines/codex/traits/detect';
import { traitFindings } from '@/services/cardTraits/findings';
import { traitContext, type TraitScope } from '@/services/cardTraits/store';
import { undoTraits, type TraitReceipt } from '@/services/cardTraits/ops';

export function useTraitContext({ projectId, eraId }: TraitScope): TraitContext | null {
  const [context, setContext] = useState<TraitContext | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => { void traitContext({ projectId, eraId }).then(value => { if (live) setContext(value); }, () => undefined); };
    load();
    const stop = onDataChanged(detail => { if (!detail.projectId || detail.projectId === projectId) load(); });
    return () => { live = false; stop(); };
  }, [projectId, eraId]);
  return context;
}

/** What the manuscript says that the cards do not, for a character or for a chapter. `stamp` asks again when the card changes. */
export function useFindings({ projectId, eraId }: TraitScope, filter: { entryId?: string; writingId?: string }, stamp: unknown): TraitFinding[] | null {
  const [findings, setFindings] = useState<TraitFinding[] | null>(null);
  const { entryId, writingId } = filter, turn = useRef(0);
  useEffect(() => {
    const load = () => { const mine = ++turn.current; void traitFindings({ projectId, eraId }, { entryId, writingId }).then(report => { if (mine === turn.current) setFindings(report.findings); }, () => { if (mine === turn.current) setFindings([]); }); };
    const timer = setTimeout(load, 60);
    const stop = onDataChanged(detail => { if (!detail.projectId || detail.projectId === projectId) load(); });
    return () => { clearTimeout(timer); turn.current += 1; stop(); };
  }, [projectId, eraId, entryId, writingId, stamp]);
  return findings;
}

export interface Act { run: (label: string, work: () => Promise<TraitReceipt | void>) => Promise<void>; undo: { label: string; run: () => Promise<void> } | null; error: string | null; busy: boolean }
/** Runs a write, keeps how to undo the last one and says what went wrong. */
export function useActs(projectId: string): Act {
  const [undo, setUndo] = useState<Act['undo']>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const run = useCallback(async (label: string, work: () => Promise<TraitReceipt | void>) => {
    setBusy(true); setError(null);
    try {
      const receipt = await work();
      setUndo(receipt ? { label, run: async () => { try { await undoTraits(projectId, receipt); setUndo(null); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); } } } : null);
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); } finally { setBusy(false); }
  }, [projectId]);
  return { run, undo, error, busy };
}
