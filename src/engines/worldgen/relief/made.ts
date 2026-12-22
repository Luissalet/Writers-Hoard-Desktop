// Making the solid: the Hub takes the recipe to whoever makes models, keeps
// where each one came from and says when the map has changed since.

import { useLocaleStore } from '@/stores/localeStore';
import { ReliefError } from './store';
import { reliefUri } from './source';

const HUB = '/api/family/hub/api/';

async function hub<T>(path: string, body?: unknown): Promise<T> {
  let answer: Response, data: Record<string, unknown> | null = null;
  try {
    answer = await fetch(HUB + path, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    data = await answer.json().catch(() => null) as Record<string, unknown> | null;
  } catch { throw new ReliefError('unavailable', 'hub'); }
  if (answer.ok && data) return data as T;
  if (!data || data.reason === 'hub_unavailable') throw new ReliefError('unavailable', 'hub');
  throw new ReliefError(answer.status === 404 ? 'not-found' : 'unavailable', String(data.error ?? data.reason ?? `HTTP ${answer.status}`));
}

export interface Making {
  id: string; state: 'waiting' | 'running' | 'done' | 'failed' | 'needs_confirm' | 'needs_input'; error?: string; updated: string;
  from?: { uri?: string }; steps?: { state: string; phase?: unknown }[]; result?: { uri?: string; title?: string } | null;
}
export interface MadeModel { id: number; uri: string; title: string; outdated: boolean; edited: boolean; canRedo: boolean; at: string }
interface MadeRow { id: number; result: { uri: string | null; title: string; gone: boolean }; outdated: boolean; edited: boolean; can_redo: boolean; made_at: string }

export const busy = (making: Making | null | undefined): boolean => making?.state === 'running' || making?.state === 'waiting';

/** What there is of this recipe: the last model made and whether the map has changed since, and one being made. */
export async function madeOf(id: string): Promise<{ made: MadeModel | null; making: Making | null }> {
  const uri = reliefUri(id);
  const [thing, jobs] = await Promise.all([
    hub<{ thing: { made?: MadeRow[] } }>(`things/one?uri=${encodeURIComponent(uri)}`).catch(error => { if (error instanceof ReliefError && error.code === 'not-found') return null; throw error; }),
    hub<{ conversions?: Making[] }>('materials/convert?limit=40'),
  ]);
  const row = (thing?.thing.made ?? []).find(each => each.result.uri && !each.result.gone);
  const job = (jobs.conversions ?? []).find(each => each.from?.uri === uri) ?? null;
  return {
    made: row ? { id: row.id, uri: row.result.uri!, title: row.result.title, outdated: row.outdated, edited: row.edited, canRedo: row.can_redo, at: row.made_at } : null,
    making: job && (busy(job) || (job.state !== 'done' && (!row || job.updated > row.made_at))) ? job : null,
  };
}

/** Make the model of a saved recipe, or make it again after a change (the one there was stays in its app). */
export async function makeRelief(id: string, title: string): Promise<Making> {
  const { made, making } = await madeOf(id);
  if (making && busy(making)) return making;
  if (made?.canRedo) return hub<Making>('materials/redo', { id: made.id });
  return hub<Making>('materials/convert', { uri: reliefUri(id), to: 'vulcan/terrain', title, lang: useLocaleStore.getState().locale === 'es' ? 'es' : 'en' });
}
export const makingState = (job: string): Promise<Making> => hub<Making>(`materials/convert?id=${encodeURIComponent(job)}`);
