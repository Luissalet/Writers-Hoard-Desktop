import { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { readersView, type BookRef, type ReadersView } from '@/services/readers/store';
import { runKey, useReadersRun, type RunState } from '@/services/readers/session';

/** The book, its readers and what came out of their notes; follows every change. */
export function useReadersView(ref: BookRef): { view: ReadersView | null; error: string; run: RunState | undefined } {
  const { projectId, manuscriptId } = ref;
  const [view, setView] = useState<ReadersView | null>(null), [error, setError] = useState('');
  useEffect(() => {
    const subscription = liveQuery(() => readersView({ projectId, manuscriptId })).subscribe({ next: (value) => { setView(value); setError(''); }, error: (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)) });
    return () => subscription.unsubscribe();
  }, [projectId, manuscriptId]);
  const key = useMemo(() => runKey({ projectId, manuscriptId }), [projectId, manuscriptId]);
  const run = useReadersRun((state) => state.runs[key]);
  return { view: view?.projectId === projectId && view.manuscriptId === manuscriptId ? view : null, error, run };
}
