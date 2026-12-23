// The Hub's view of a card: what every app has made of it. The renderer names a
// route of the world and main makes the call (electron/familyWorld.ts).

export interface WorldMoment { id: string; label: { es: string; en: string }; order: number }
export interface WorldReason { part: string; trait: string; before: string | null; now: string | null; text: { es: string; en: string } }
export interface WorldResult {
  id: number; type: string; state: 'ok' | 'old' | 'until' | 'replaced'; at: WorldMoment | null; why: WorldReason[]; until: { at: string; label: { es: string; en: string }; order: number } | null; can_redo: boolean; made_at: string | null;
  result: { uri: string | null; path: string | null; app: string; app_name: string; title: string; type: string; gone: boolean };
  via: { id: number; title: string; uri: string | null } | null; offer: WorldResult | null; next?: { id: number; at: WorldMoment | null };
}
export interface WorldMake { route: string; to: string; type: string; label: { es: string; en: string }; app: string; app_name: string; does: { es: string; en: string }; time: string; needs: string[]; asks: Array<{ arg: string; label: { es: string; en: string }; required?: boolean }>; ready: boolean; starts: string[]; have: boolean }
export interface WorldView { ok: true; made: WorldResult[]; behind: number; can_make: WorldMake[]; thing: { uri: string; title: string; seen?: string } }
export interface WorldRequest { path: string; body?: Record<string, unknown> }
export type WorldAnswer = Record<string, unknown> & { ok: boolean; reason?: string; error?: string };
/** A picture of a result, as a data URL. */
export type WorldPicture = { ok: true; dataUrl: string } | { ok: false };

/** What may be asked of the Hub from here. Checked again in main. */
export const WORLD_GET = /^\/api\/(?:world(?:\/things)?|materials\/convert)(?:\?[^\s#]{1,2000})?$/;
export const WORLD_POST = /^\/api\/(?:world\/(?:redo|decide|undo|accept|moment|made)|materials\/convert(?:\/resume)?)$/;
export const allowedWorldCall = (path: unknown, post: boolean): path is string => typeof path === 'string' && (post ? WORLD_POST : WORLD_GET).test(path);

type Transport = (request: WorldRequest) => Promise<WorldAnswer>;
let override: Transport | null = null;
/** Tests only: stand in for the Hub. */
export function setWorldTransport(transport: Transport | null): void { override = transport; }

export async function worldCall(path: string, body?: Record<string, unknown>): Promise<WorldAnswer> {
  const send = override ?? (typeof window === 'undefined' ? undefined : window.electronAPI?.family?.world);
  if (!send) return { ok: false, reason: 'desktop_only', error: 'The other apps are reached from the desktop app.' };
  try { return await send({ path, ...(body ? { body } : {}) }); } catch (error) { return { ok: false, reason: 'hub_unavailable', error: error instanceof Error ? error.message : String(error) }; }
}
type PictureTransport = (uri: string, full?: boolean) => Promise<WorldPicture>;
let pictureOverride: PictureTransport | null = null;
export function setWorldPictures(transport: PictureTransport | null): void { pictureOverride = transport; }
/** The small picture of a result, or the whole one with `full`. */
export async function worldPicture(uri: string, full = false): Promise<string | null> {
  const read = pictureOverride ?? (typeof window === 'undefined' ? undefined : window.electronAPI?.family?.worldPicture);
  const got = read ? await read(uri, full).catch(() => null) : null;
  return got?.ok ? got.dataUrl : null;
}
/** Follow an errand of the Hub until it ends. */
export async function followErrand(id: string, onStep?: (answer: WorldAnswer) => void, everyMs = 1200): Promise<WorldAnswer> {
  for (;;) {
    const answer = await worldCall(`/api/materials/convert?id=${encodeURIComponent(id)}`);
    onStep?.(answer);
    if (answer.ok === false || !['running', 'waiting'].includes(String(answer.state))) return answer;
    await new Promise(resolve => { setTimeout(resolve, everyMs); });
  }
}
