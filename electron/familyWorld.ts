// ============================================================================
// Writers Hoard — what the other apps have made of a card (main process)
// ============================================================================
//
// The Hub knows which portrait, voice or figure was made from a character, of
// which moment of the story, and which have been left behind. The renderer names
// one of the few routes of `src/services/cardTraits/world.ts`; main checks it and
// makes the call with this app's own bridge token.

import { allowedWorldCall, type WorldAnswer, type WorldPicture } from '../src/services/cardTraits/world';
import { defaultHubUrl } from './familySearch';

export interface FamilyWorldDeps { hubUrl: () => string; token: () => Promise<string>; fetch: typeof fetch }
const deps: FamilyWorldDeps = {
  hubUrl: defaultHubUrl,
  token: async () => (await import('./aibridge/state')).getBridgeToken(),
  fetch: (...args) => fetch(...args),
};
const MAX_PICTURE = 24 * 1024 * 1024;
const down: WorldAnswer = { ok: false, reason: 'hub_unavailable', error: 'The Hub is not running.' };

async function send(path: string, body: Record<string, unknown> | undefined, use: FamilyWorldDeps, timeoutMs: number): Promise<Response | null> {
  try {
    const token = await use.token();
    return await use.fetch(new URL(path, `${use.hubUrl()}/`), {
      method: body ? 'POST' : 'GET', headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(timeoutMs),
    });
  } catch { return null; }
}

export async function familyWorld(raw: unknown, use: FamilyWorldDeps = deps): Promise<WorldAnswer> {
  const request = raw && typeof raw === 'object' ? raw as { path?: unknown; body?: unknown } : {};
  const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? request.body as Record<string, unknown> : undefined;
  if (!allowedWorldCall(request.path, !!body)) return { ok: false, reason: 'bad_request', error: 'That is not one of the routes of the world.' };
  const answer = await send(request.path, body, use, 60_000);
  if (!answer) return down;
  const json = await answer.json().catch(() => null) as WorldAnswer | null;
  if (json && typeof json === 'object') return { ...json, ok: json.ok !== false && answer.ok };
  return { ok: false, reason: 'bad_response', error: `The Hub answered HTTP ${answer.status}.` };
}

export async function familyWorldPicture(uri: unknown, full = false, use: FamilyWorldDeps = deps): Promise<WorldPicture> {
  if (typeof uri !== 'string' || !/^hoard:\/\/[a-z0-9_-]{1,40}\/[^\s#?]{1,300}$/i.test(uri)) return { ok: false };
  const where = encodeURIComponent(uri);
  const answer = await send(full ? `/api/things/material?uri=${where}&type=image%2Fpng,image%2Fjpeg,image%2Fwebp&raw=1` : `/api/things/thumb?uri=${where}`, undefined, use, full ? 60_000 : 20_000);
  const type = answer?.headers.get('content-type') ?? '';
  if (!answer?.ok || !/^image\/(?:png|jpeg|webp|gif|avif)/.test(type)) return { ok: false };
  const bytes = Buffer.from(await answer.arrayBuffer());
  return bytes.length > MAX_PICTURE ? { ok: false } : { ok: true, dataUrl: `data:${type.split(';')[0]};base64,${bytes.toString('base64')}` };
}
