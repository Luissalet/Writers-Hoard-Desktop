// What the other apps have made of a card, asked to the Hub, and the errands started from here.
import { useCallback, useEffect, useRef, useState } from 'react';
import { followErrand, worldCall, worldPicture, type WorldAnswer, type WorldView } from '@/services/cardTraits/world';

export interface WorldState { view: WorldView | null; down: boolean; loading: boolean; error: string | null; busy: ReadonlySet<string>; reload: () => void; start: (key: string, path: string, body: Record<string, unknown>) => Promise<WorldAnswer | null>; tell: (path: string, body: Record<string, unknown>) => Promise<boolean> }

export function useWorld(uri: string | null, stamp: unknown): WorldState {
  const [held, setHeld] = useState<{ uri: string; view: WorldView | null } | null>(null), [down, setDown] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set()), turn = useRef(0), alive = useRef(true);
  const reload = useCallback(() => {
    if (!uri) return;
    const mine = ++turn.current;
    void worldCall(`/api/world?uri=${encodeURIComponent(uri)}`).then(answer => {
      if (mine !== turn.current || !alive.current) return;
      setLoading(false);
      if (answer.ok) { setHeld({ uri, view: answer as unknown as WorldView }); setDown(false); } else { setDown(answer.reason === 'hub_unavailable' || answer.reason === 'desktop_only'); if (answer.reason !== 'not_found') setHeld(null); }
    });
  }, [uri]);
  useEffect(() => {
    alive.current = true;
    const timer = setTimeout(reload, 80);
    window.addEventListener('focus', reload);
    return () => { alive.current = false; clearTimeout(timer); window.removeEventListener('focus', reload); };
  }, [reload, stamp]);
  const mark = (key: string, on: boolean) => setBusy(now => { const next = new Set(now); if (on) next.add(key); else next.delete(key); return next; });
  /** Starts something that takes a while and waits for it, without holding the page. */
  const start = useCallback(async (key: string, path: string, body: Record<string, unknown>) => {
    mark(key, true); setError(null);
    try {
      let answer = await worldCall(path, body);
      if (answer.ok && typeof answer.id === 'string') answer = await followErrand(answer.id);
      if (!answer.ok || ['failed', 'needs_confirm'].includes(String(answer.state))) setError(String(answer.error ?? answer.reason ?? ''));
      return answer;
    } finally { if (alive.current) { mark(key, false); reload(); } }
  }, [reload]);
  const tell = useCallback(async (path: string, body: Record<string, unknown>) => {
    setError(null);
    const answer = await worldCall(path, body);
    if (!answer.ok) setError(String(answer.error ?? ''));
    reload();
    return answer.ok;
  }, [reload]);
  // What was asked of one card is never shown on the next.
  const view = held?.uri === uri ? held?.view ?? null : null;
  return { view, down, loading, error, busy, reload, start, tell };
}

/** The small picture of a result; null while it is not there or when it has none. */
export function useWorldPicture(uri: string | null, stamp?: unknown): string | null {
  const [picture, setPicture] = useState<{ uri: string; data: string | null } | null>(null);
  useEffect(() => {
    if (!uri) return;
    let live = true;
    void worldPicture(uri).then(data => { if (live) setPicture({ uri, data }); });
    return () => { live = false; };
  }, [uri, stamp]);
  return picture?.uri === uri ? picture.data : null;
}
