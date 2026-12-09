// ============================================================================
// Writers Hoard — family URIs in the main process
// ============================================================================
//
// Two directions, one grammar (src/services/familyOpen/targets.ts):
//
//   • IN: the hub hands this app a URI to show (`POST /api/family/open` on the
//     bridge). `parseOpenDelivery` decides whether it names a place in this app;
//     the route never accepts a path or a URL, only a URI this table knows.
//   • OUT: the renderer asks the hub to open another app's item
//     (`familyOpenInHub`) or asks the family's central memory a question
//     (`familyRecall`). Both go through the local hub with this app's own bridge
//     token, like the library search (electron/familySearch.ts). The renderer
//     never builds a request: it names a URI or a query and main builds the one
//     call that is allowed.
//
// Everything fails softly: a hub that is not running answers `hub_unreachable`,
// never an exception. Nothing here logs a URI, a title or a query.

import http from 'node:http';
import https from 'node:https';
import {
  FAMILY_RECALL_MAX_LIMIT, FAMILY_RECALL_MAX_QUERY, familyOpenTarget, isOwnFamilyApp, parseFamilyUri,
  type FamilyHubFailure, type FamilyOpenResponse, type FamilyRecallHit, type FamilyRecallResponse,
} from '../src/services/familyOpen/targets';
import { defaultHubUrl } from './familySearch';

const TIMEOUT_MS = 8_000;
/** Starting a stopped app before opening it can take a while. */
const OPEN_TIMEOUT_MS = 150_000;
const MAX_BODY_BYTES = 1024 * 1024;
const APP_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export interface HubReply { status: number | null; body: string; failure?: 'refused' | 'timeout' | 'too-large'; message?: string }

export interface FamilyHubDeps {
  hubUrl: () => string;
  token: () => Promise<string>;
  send: (method: 'GET' | 'POST', url: URL, headers: Record<string, string>, body: string, timeoutMs: number) => Promise<HubReply>;
}

export function nodeSend(method: 'GET' | 'POST', url: URL, headers: Record<string, string>, body: string, timeoutMs: number): Promise<HubReply> {
  return new Promise(resolve => {
    const transport = url.protocol === 'https:' ? https : http;
    let settled = false;
    const finish = (result: HubReply) => { if (!settled) { settled = true; resolve(result); } };
    const req = transport.request({
      protocol: url.protocol, hostname: url.hostname, port: url.port || undefined, path: `${url.pathname}${url.search}`, method, timeout: timeoutMs,
      headers: method === 'POST' ? { ...headers, 'Content-Length': Buffer.byteLength(body) } : headers,
    }, res => {
      const chunks: Buffer[] = [];
      let received = 0;
      res.on('data', (chunk: Buffer) => {
        received += chunk.length;
        if (received > MAX_BODY_BYTES) { finish({ status: res.statusCode ?? null, body: '', failure: 'too-large' }); req.destroy(); return; }
        chunks.push(chunk);
      });
      res.on('end', () => finish({ status: res.statusCode ?? null, body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', error => finish({ status: null, body: '', failure: 'refused', message: error.message }));
    });
    req.on('timeout', () => { finish({ status: null, body: '', failure: 'timeout' }); req.destroy(); });
    req.on('error', error => finish({ status: null, body: '', failure: 'refused', message: error.message }));
    req.end(method === 'POST' ? body : undefined);
  });
}

function makeDefaultDeps(): FamilyHubDeps {
  return {
    hubUrl: defaultHubUrl,
    // Imported lazily: state.ts reads the bridge token from userData, which the tests of this module must not touch.
    token: async () => (await import('./aibridge/state')).getBridgeToken(),
    send: nodeSend,
  };
}

// ---- IN: what the hub may ask this window to show ---------------------------

export type OpenDelivery =
  /** Bring the window to the front, nothing else. */
  | { focusOnly: true; exact: false }
  | { focusOnly: false; uri: string; locator: string | null; exact: boolean };

/**
 * What `POST /api/family/open` accepts: `{}` (focus only) or `{uri, locator?}`
 * with a URI this app has a place for. Anything else is an error string; a
 * route, a path or a URL is never taken from the caller.
 */
export function parseOpenDelivery(raw: unknown): OpenDelivery | { error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'The request must be an object.' };
  const request = raw as Record<string, unknown>;
  if (request.uri === undefined || request.uri === null || request.uri === '') {
    return request.locator ? { error: 'A locator needs a URI.' } : { focusOnly: true, exact: false };
  }
  if (request.locator !== undefined && request.locator !== null && typeof request.locator !== 'string') return { error: 'The locator must be text.' };
  const parsed = parseFamilyUri(request.uri, request.locator);
  if (!parsed) return { error: 'Not a family URI (hoard://<app>/<type>/<id>).' };
  if (!isOwnFamilyApp(parsed.app)) return { error: 'This URI belongs to another app.' };
  const target = familyOpenTarget(parsed.uri, parsed.locator);
  if (!target) return { error: 'This app has no place for that URI.' };
  return { focusOnly: false, uri: parsed.uri, locator: parsed.locator, exact: target.exact };
}

// ---- OUT: through the hub ----------------------------------------------------

type Failure = { ok: false; code: FamilyHubFailure; error: string };

async function ask(method: 'GET' | 'POST', path: string, body: unknown, deps: FamilyHubDeps, timeoutMs: number): Promise<{ status: number; json: unknown } | Failure> {
  let hub: URL;
  try { hub = new URL(path, `${deps.hubUrl()}/`); }
  catch { return { ok: false, code: 'hub_unreachable', error: 'The hub address is not a valid URL (HOARD_HUB_URL).' }; }
  if (hub.protocol !== 'http:' && hub.protocol !== 'https:') return { ok: false, code: 'hub_unreachable', error: 'The hub address must be http or https (HOARD_HUB_URL).' };
  let token = '';
  try { token = await deps.token(); }
  catch { return { ok: false, code: 'unauthorized', error: 'This app has no bridge token to identify itself to the hub with.' }; }
  const headers: Record<string, string> = { Accept: 'application/json', Authorization: `Bearer ${token}` };
  if (method === 'POST') headers['Content-Type'] = 'application/json';
  const reply = await deps.send(method, hub, headers, method === 'POST' ? JSON.stringify(body) : '', timeoutMs);
  if (reply.failure === 'timeout') return { ok: false, code: 'timeout', error: `The hub did not answer within ${Math.round(timeoutMs / 1000)} s.` };
  if (reply.failure === 'too-large') return { ok: false, code: 'too-large', error: 'The hub answered with far more than expected.' };
  if (reply.status === null) return { ok: false, code: 'hub_unreachable', error: `The hub is not running at ${hub.origin}.` };
  if (reply.status === 401 || reply.status === 403) return { ok: false, code: 'unauthorized', error: 'The hub refused this app\'s token.' };
  let json: unknown;
  try { json = JSON.parse(reply.body) as unknown; }
  catch { return { ok: false, code: 'bad_response', error: 'The hub answered with something that is not JSON.' }; }
  return { status: reply.status, json };
}

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');

/**
 * Open another app's item in that app, through the hub (`POST <hub>/api/open`).
 * A stopped app is started first: nothing is asked in between.
 * A URI of this app never comes here; the renderer navigates on its own.
 */
export async function familyOpenInHub(raw: unknown, deps: FamilyHubDeps = makeDefaultDeps()): Promise<FamilyOpenResponse> {
  const request = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  if (request.locator !== undefined && request.locator !== null && typeof request.locator !== 'string') return { ok: false, code: 'bad-request', error: 'The locator must be text.' };
  const parsed = parseFamilyUri(request.uri, request.locator);
  if (!parsed) return { ok: false, code: 'bad-request', error: 'Not a family URI (hoard://<app>/<type>/<id>).' };
  if (isOwnFamilyApp(parsed.app)) return { ok: false, code: 'bad-request', error: 'This app opens its own items itself.' };
  const answer = await ask('POST', '/api/open', { uri: parsed.uri, ...(parsed.locator ? { locator: parsed.locator } : {}), start: true }, deps, OPEN_TIMEOUT_MS);
  if ('ok' in answer) return answer;
  const body = answer.json && typeof answer.json === 'object' ? answer.json as Record<string, unknown> : {};
  if (answer.status === 404) return { ok: false, code: 'not_found', error: 'The hub does not know the app this URI belongs to.' };
  if (answer.status >= 400 || body.ok === false) return { ok: false, code: 'unavailable', error: text(body.error, 300) || `The hub answered HTTP ${answer.status}.` };
  return {
    ok: true, opened: body.opened !== false, exact: body.exact === true,
    app: text(body.app, 64) || parsed.app, appName: text(body.app_name, 80) || text(body.app, 64) || parsed.app, started: Boolean(body.started),
  };
}

/** The one question allowed, or an error string. Exported for the security tests. */
export function buildRecall(raw: unknown): { path: string; limit: number; excludeApps: string[]; excludeUri: string } | { error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'The request must be an object.' };
  const request = raw as Record<string, unknown>;
  const q = typeof request.q === 'string' ? request.q.replace(/\s+/g, ' ').trim() : '';
  if (!q || q.length > FAMILY_RECALL_MAX_QUERY) return { error: `The query must be 1 to ${FAMILY_RECALL_MAX_QUERY} characters.` };
  const limit = request.limit === undefined ? 8 : request.limit;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > FAMILY_RECALL_MAX_LIMIT) return { error: `The limit must be a whole number from 1 to ${FAMILY_RECALL_MAX_LIMIT}.` };
  const excluded = request.excludeApps === undefined ? [] : request.excludeApps;
  if (!Array.isArray(excluded) || excluded.length > 8 || excluded.some(app => typeof app !== 'string' || !APP_ID.test(app))) return { error: 'excludeApps must be a short list of app ids.' };
  let excludeUri = '';
  if (request.excludeUri !== undefined && request.excludeUri !== null && request.excludeUri !== '') {
    const parsed = parseFamilyUri(request.excludeUri);
    if (!parsed) return { error: 'excludeUri is not a family URI.' };
    excludeUri = parsed.uri;
  }
  // Leaving items out costs hits: ask for a few more, within the hub's own ceiling.
  const asked = Math.min(FAMILY_RECALL_MAX_LIMIT, excluded.length || excludeUri ? limit * 2 + 2 : limit);
  const params = new URLSearchParams({ q, limit: String(asked), passages: request.passages === true ? '1' : '0' });
  return { path: `/api/open/recall?${params.toString()}`, limit, excludeApps: excluded as string[], excludeUri };
}

/**
 * Ask the family's central memory (`GET <hub>/api/open/recall`). The memory is
 * never started from here: when it is not running the answer is `memory: "down"`.
 */
export async function familyRecall(raw: unknown, deps: FamilyHubDeps = makeDefaultDeps()): Promise<FamilyRecallResponse> {
  const built = buildRecall(raw);
  if ('error' in built) return { ok: false, code: 'bad-request', error: built.error };
  const answer = await ask('GET', built.path, undefined, deps, TIMEOUT_MS);
  if ('ok' in answer) return answer;
  const body = answer.json && typeof answer.json === 'object' ? answer.json as Record<string, unknown> : null;
  if (!body || answer.status >= 400 || body.ok === false) return { ok: false, code: 'unavailable', error: text(body?.error, 300) || `The hub answered HTTP ${answer.status}.` };
  const memory = body.memory === 'up' || body.memory === 'down' ? body.memory : 'error';
  const hits: FamilyRecallHit[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(body.hits) ? body.hits : []) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const parsed = parseFamilyUri(row.uri, typeof row.locator === 'string' ? row.locator : undefined);
    if (!parsed) continue;
    if (built.excludeApps.includes(parsed.app) || parsed.uri === built.excludeUri) continue;
    const key = `${parsed.uri}#${parsed.locator ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const open = row.open && typeof row.open === 'object' ? row.open as Record<string, unknown> : {};
    hits.push({
      uri: parsed.uri, locator: parsed.locator, app: parsed.app, kind: text(row.kind, 40) || parsed.kind,
      title: text(row.title, 200), snippet: text(row.snippet, 400), date: text(row.date, 40),
      appName: text(open.guest_name, 80) || text(open.app_name, 80) || parsed.app,
      exact: isOwnFamilyApp(parsed.app) ? familyOpenTarget(parsed.uri, parsed.locator)?.exact === true : open.exact === true,
    });
    if (hits.length >= built.limit) break;
  }
  return { ok: true, memory, hits };
}
