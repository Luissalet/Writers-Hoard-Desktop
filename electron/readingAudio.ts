// ============================================================================
// Writers Hoard — audio of the reading with a cast (main process)
// ============================================================================
//
// Boltagon speaks the phrases and keeps them; the tools travel through the hub
// (electron/familyCall.ts). The audio is fetched here straight from the address
// the hub gives for that app, because a phrase has to arrive while the previous
// one is still sounding. Only two kinds of path can be asked for: a phrase by
// its id and a file of a finished export.

import { callApp, startApp } from './aibridge/family';
import { defaultHubUrl } from './familySearch';
import type { ReadingAudioRequest, ReadingAudioResponse, ReadingStartResponse } from '../src/services/familyBridge/protocol';

const CLIP = /^[0-9a-f]{40}$/, EXPORT = /^[0-9a-f]{32}$/;
const FILES = new Set(['audio', 'srt', 'labels', 'marks']);
const MAX_WAIT_MS = 60_000;
const ADDRESS_MS = 30_000;

export interface ReadingAudioDeps { fetch?: typeof fetch; hubUrl?: () => string; now?: () => number }

let address: { url: string; at: number } | null = null;

/** Where Boltagon answers: the hub's catalogue, or its own default when the hub does not say. */
async function boltagonUrl(deps: ReadingAudioDeps): Promise<string> {
  if (process.env.HOARD_BOLTAGON_URL) return process.env.HOARD_BOLTAGON_URL;
  const now = (deps.now ?? Date.now)();
  if (address && now - address.at < ADDRESS_MS) return address.url;
  let url = 'http://127.0.0.1:5253';
  try {
    const answer = await (deps.fetch ?? fetch)(new URL('/api/apps/boltagon', `${(deps.hubUrl ?? defaultHubUrl)()}/`), { signal: AbortSignal.timeout(5_000) });
    const body = await answer.json() as { url?: unknown; app?: { url?: unknown } };
    const found = body.url ?? body.app?.url;
    if (typeof found === 'string' && /^https?:/.test(found)) url = found;
  } catch { /* the default */ }
  address = { url, at: now };
  return url;
}

function pathOf(raw: unknown): { path: string; waitMs: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const request = raw as Partial<Record<'clip' | 'waitMs' | 'exportId' | 'file', unknown>>;
  if (typeof request.clip === 'string' && CLIP.test(request.clip)) {
    const waitMs = Math.min(MAX_WAIT_MS, Math.max(0, Math.round(Number(request.waitMs) || 0)));
    return { path: `/api/reading/clips/${request.clip}?wait_ms=${waitMs}`, waitMs };
  }
  if (typeof request.exportId === 'string' && EXPORT.test(request.exportId) && typeof request.file === 'string' && FILES.has(request.file)) {
    return { path: `/api/reading/exports/${request.exportId}/files/${request.file}`, waitMs: MAX_WAIT_MS };
  }
  return null;
}

/** The bytes of one phrase or of one file of an export. Never throws. */
export async function readingAudio(raw: ReadingAudioRequest | unknown, deps: ReadingAudioDeps = {}): Promise<ReadingAudioResponse> {
  const wanted = pathOf(raw);
  if (!wanted) return { ok: false, code: 'bad-request', error: 'Ask for a phrase id or a file of an export.' };
  let answer: Response;
  try {
    answer = await (deps.fetch ?? fetch)(new URL(wanted.path, await boltagonUrl(deps)), { signal: AbortSignal.timeout(wanted.waitMs + 15_000) });
  } catch (error) {
    address = null;
    return { ok: false, code: 'app_unavailable', error: `Boltagon is not answering${error instanceof Error ? ` (${error.message})` : ''}.` };
  }
  if (answer.status === 202) return { ok: false, code: 'pending', error: 'The phrase is still being spoken.' };
  if (!answer.ok) {
    const body = await answer.json().catch(() => null) as { detail?: { message?: string } } | null;
    return { ok: false, code: 'failed', error: body?.detail?.message ?? `Boltagon answered HTTP ${answer.status}.` };
  }
  const name = /filename\*?=(?:utf-8'')?"?([^";]+)"?/i.exec(answer.headers.get('content-disposition') ?? '')?.[1];
  return { ok: true, bytes: await answer.arrayBuffer(), type: answer.headers.get('content-type') ?? 'application/octet-stream', ...(name ? { name: decodeURIComponent(name) } : {}) };
}

/** Open Boltagon through the hub and wait until its reading voices answer. */
export async function startReading(): Promise<ReadingStartResponse> {
  const started = await startApp('boltagon');
  if (!started.ok) return started;
  address = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    const answer = await callApp('boltagon', 'reading_voices', {}, { timeoutS: 5 });
    if (answer.ok) return { ok: true };
    if (answer.code === 'tool_failed' || answer.code === 'unauthorized') return { ok: false, error: answer.error };
    await new Promise((done) => setTimeout(done, 1000));
  }
  return { ok: false, error: 'Boltagon did not answer in time.' };
}
