// Long work of the window, told to the family's hub: what it is, how far it has
// got and how it ended. The hub lists it with everybody else's.
import type { FamilyJob } from '@/services/familyBridge/protocol';
import { emitFamilyEvent } from './aibridge/family';

const STATES: ReadonlySet<string> = new Set(['started', 'progress', 'paused', 'done', 'failed', 'cancelled']);
const text = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);
const number = (value: unknown, max: number): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : undefined);

export function tellFamilyJob(value: unknown): boolean {
  const job = (value && typeof value === 'object' ? value : {}) as Partial<FamilyJob>, id = text(job.id, 200), title = text(job.title, 200);
  if (!id || !title || !STATES.has(String(job.state))) return false;
  emitFamilyEvent(`writer.job.${job.state}`, { job_id: id, title, kind: text(job.kind, 40), progress: number(job.progress, 1), eta_s: number(job.etaS, 7 * 86_400), uri: text(job.uri, 500), error: text(job.error, 300) });
  return true;
}
