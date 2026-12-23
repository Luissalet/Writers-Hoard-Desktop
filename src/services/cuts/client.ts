// The window's side of the drawer's thread.

import type { CutsPort } from './worker';
import type { News } from './keeper';

type Remote = { [K in keyof CutsPort]: (...args: Parameters<CutsPort[K]>) => Promise<Awaited<ReturnType<CutsPort[K]>>> } & { renew(projectId: string, ids: string[]): Promise<void> };
const listeners = new Set<(news: News) => void>();
/** Something was filed: a passage, a draft, a change of words. */
export function onCuts(listener: (news: News) => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function tellCuts(news: News): void { for (const listener of [...listeners]) try { listener(news); } catch (error) { console.debug('[cuts]', error); } }

let worker: Worker | undefined, next = 1;
const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
function thread(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'Writer cuts' });
  worker.onmessage = event => {
    const { id, value, error, news } = event.data as { id?: number; value?: unknown; error?: string; news?: News };
    if (news) { tellCuts(news); return; }
    const call = id === undefined ? undefined : waiting.get(id);
    if (!call) return;
    waiting.delete(id!);
    if (error === undefined) call.resolve(value); else call.reject(new Error(error));
  };
  worker.onerror = event => {
    event.preventDefault();
    const failed = [...waiting.values()];
    waiting.clear(); worker?.terminate(); worker = undefined;
    for (const call of failed) call.reject(new Error(event.message || 'The drawer stopped.'));
  };
  return worker;
}
export const cutsWorker: Remote = new Proxy({} as Remote, {
  get: (_, op: string) => (...args: unknown[]) => new Promise((resolve, reject) => {
    const id = next++;
    waiting.set(id, { resolve, reject });
    try { thread().postMessage({ id, op, args }); } catch (error) { waiting.delete(id); reject(error instanceof Error ? error : new Error(String(error))); }
  }),
});
export function stopCutsWorker(): void { worker?.terminate(); worker = undefined; waiting.clear(); }
