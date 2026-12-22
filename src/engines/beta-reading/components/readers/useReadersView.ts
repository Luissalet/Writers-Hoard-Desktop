import { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { readingRows, viewOf, type BookRef, type ReadersView, type ReadingRows } from '@/services/readers/store';
import { runKey, useReadersRun, type RunState } from '@/services/readers/session';

/** While they read, a note comes in every few seconds: the whole book is not gone over again for each. */
const CALM_MS = 2_500;

/** The book, its readers and what came out of their notes; follows every change. */
export function useReadersView(ref: BookRef): { view: ReadersView | null; error: string; run: RunState | undefined } {
  const { projectId, manuscriptId } = ref;
  const [view, setView] = useState<ReadersView | null>(null), [error, setError] = useState('');
  const key = useMemo(() => runKey({ projectId, manuscriptId }), [projectId, manuscriptId]);
  useEffect(() => {
    let latest: ReadingRows | null = null, timer = 0, last = 0;
    const failed = (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason));
    const show = () => { timer = 0; last = Date.now(); if (latest) try { setView(viewOf({ projectId, manuscriptId }, latest)); setError(''); } catch (reason) { failed(reason); } };
    const subscription = liveQuery(() => readingRows({ projectId, manuscriptId })).subscribe({
      next: (rows) => {
        latest = rows;
        if (timer) return;
        const busy = useReadersRun.getState().runs[key]?.status === 'reading';
        timer = window.setTimeout(show, busy ? Math.max(0, CALM_MS - (Date.now() - last)) : 0);
      },
      error: failed,
    });
    // The last notes are shown as soon as they stop.
    const ended = useReadersRun.subscribe(({ runs }, before) => { if (before.runs[key]?.status === 'reading' && runs[key]?.status !== 'reading' && timer) { window.clearTimeout(timer); show(); } });
    return () => { subscription.unsubscribe(); ended(); window.clearTimeout(timer); };
  }, [projectId, manuscriptId, key]);
  const run = useReadersRun((state) => state.runs[key]);
  return { view: view?.projectId === projectId && view.manuscriptId === manuscriptId ? view : null, error, run };
}
