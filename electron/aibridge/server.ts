// ============================================================================
// AI bridge — local HTTP port (main process)
// ============================================================================
//
//   GET  /api/health        { ok, appOpen, enabled, writesEnabled, version }
//   GET  /api/tools         { tools: [...] }   — works even with no window open
//   GET  /api/instructions  { instructions }   — briefing for a fresh model
//   POST /api/call          { tool, args } -> { ok, result } | { ok:false, error, code }
//   GET  /api/knowledge     { ok, knowledge? } — the library's read status; never starts a worker
//   POST /api/family/open   { uri, locator? } -> { ok, opened, exact } — show one of this app's items
//
// The Hoard family contract (what the Hoard Hub's proxy, rules and audit
// speak, see HoardLink/docs/FAMILY.md) rides on the same port:
//   GET  /api/health        also answers without a token — only version and
//                           switches, never content — with a `hoard_link` block
//   GET  /api/agent/tools   { tools, instructions }        (alias of /api/tools;
//                           like health, answers loopback/no-Origin without a token)
//   POST /api/agent/call    { name, arguments, caller } -> the tool's result,
//                           4xx with { ok:false, error } when it fails
// and every call posts an `agent.call` event to the hub (family.ts).
//
// Bound to 127.0.0.1 like the media server, but hardened well beyond it,
// because this port can rewrite the user's manuscript:
//
//   • a Bearer token is mandatory on every route except the health probe and
//     the tool catalogue (neither carries project content);
//   • any request carrying an `Origin` header is refused outright. An MCP
//     adapter or a CLI sends none; a web page always does. That single rule
//     closes the "a random site you visited fires blind writes at localhost"
//     hole that CORS alone does not cover for simple requests;
//   • the whole port is off until the user turns it on in Settings, and
//     writing is a second, separate switch.

import http from 'node:http';
import {
  BRIDGE_TOOLS,
  BRIDGE_INSTRUCTIONS,
  getBridgeTool,
  selectTools,
} from '@/services/aiBridge/manifest';
import { callRenderer, pendingCallCount, type BridgeCallResult } from './rpc';
import { executeTool } from './executor';
import { fictionService } from '../fiction/service';
import { publishingService } from '../publishing/service';
import { callPublishingCompat, publishingCompatModule, publishingCompatTools } from '../publishing/compat';
import { emitFamilyEvent, familyHealthBlock } from './family';
import { parseOpenDelivery, type OpenDelivery } from '../familyOpen';
import { installFamilyMaterials, RouteTable } from './familyMaterials';
import { installFamilyProposals, isProposalTool, proposalsEngine, proposalTools, recorded } from './familyProposals';
import {
  appendAudit,
  getAuditRecord,
  getBridgeConfig,
  bridgeKeys,
  readAudit,
  undoneIndices,
} from './state';

const LINK_HEALTH = {
  name: 'writer_link_health',
  description: 'Check the HTTP tool connection. Comprobar la conexión HTTP de herramientas.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
};

const HOST = '127.0.0.1';
const PORT = Number(process.env.WH_AIBRIDGE_PORT || 8766);
/** Carries 64 MiB manuscript imports with base64/JSON overhead. */
const MAX_BODY_BYTES = 96 * 1024 * 1024;

export const AI_BRIDGE_URL = `http://${HOST}:${PORT}`;
export const AI_BRIDGE_PORT = PORT;

/** Routes of the family's shared helpers (things, previews, materials). */
const familyRoutes = new RouteTable();

let server: http.Server | null = null;
let appVersion = '';
/** Set by main so /api/health can report whether a window is actually up. */
let hasWindow: () => boolean = () => false;
/** Set by main: bring the window forward and hand the renderer a family URI to show. */
let openFamily: (delivery: OpenDelivery) => Promise<{ opened: boolean }> = async () => ({ opened: false });

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    // Nothing here is ever meant to be read by a browser.
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function readBinaryBody(req: http.IncomingMessage, limit = MAX_BODY_BYTES): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        req.destroy();
        reject(new Error('body too large'));
        return;
      }
      chunks.push(chunk);
    });
    // Decode once at the end: a multibyte character split across two chunks
    // must not be decoded per-chunk, or each half becomes U+FFFD and accented
    // prose (á, é, í, ñ …) is silently corrupted on the way into the manuscript.
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readBody(req: http.IncomingMessage): Promise<string> { return readBinaryBody(req).then(bytes => bytes.toString('utf8')); }

/**
 * A JSON body for the routes that act on an object. A body that could not be
 * read — over the limit, or the client left — is answered 413 like /api/call
 * and yields `null`: reading it as `{}` ran the self-test (and the cleanup)
 * with its options silently dropped. Malformed JSON still reads as `{}`.
 */
async function readJsonObject(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<Record<string, unknown> | null> {
  let raw: string;
  try {
    raw = await readBody(req);
  } catch {
    sendJson(res, 413, { ok: false, code: 'body-too-large', error: 'Request body too large.' });
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    // `null` here means "already answered": a body of `null` must not say so.
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function isLoopback(req: http.IncomingMessage): boolean {
  const addr = req.socket.remoteAddress ?? '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

/**
 * Bearer token, no Origin, loopback only. Any non-revoked named key opens the
 * door (the legacy token is the default key). Returns an error code, or the
 * key that was presented so the audit can say who made a write.
 */
async function authorize(req: http.IncomingMessage, recordUse = true): Promise<{ denied: string } | { keyLabel: string; keyId: string }> {
  if (!isLoopback(req)) return { denied: 'not-loopback' };
  // A browser cannot omit Origin on a cross-origin request; a tool never sends one.
  if (req.headers.origin) return { denied: 'browser-origin-refused' };
  const header = req.headers.authorization ?? '';
  const presented = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim() ?? '';
  const verdict = await bridgeKeys.authenticate(presented, recordUse);
  return verdict.ok ? { keyLabel: verdict.label, keyId: verdict.id } : { denied: verdict.code };
}

type ToolCallBody = { name?: unknown; tool?: unknown; arguments?: unknown; args?: unknown; caller?: unknown; client?: unknown; mode?: unknown; proposal?: unknown; reason?: unknown };
/** Who is calling and whether the call only proposes (`X-Hoard-Mode`, `X-Hoard-Proposal`, `X-Agent-Session`). */
type CallHeaders = { mode: string; proposal: string; session: string; agent: string };
const NO_HEADERS: CallHeaders = { mode: '', proposal: '', session: '', agent: '' };
const one = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value ?? '').slice(0, 120);
const callHeaders = (req: http.IncomingMessage): CallHeaders => ({ mode: one(req.headers['x-hoard-mode']), proposal: one(req.headers['x-hoard-proposal']), session: one(req.headers['x-agent-session']), agent: one(req.headers['x-agent-id']) });
const said = (value: unknown): string => typeof value === 'string' ? value.slice(0, 500) : '';

/**
 * The family's proposals: its own tools, and any call that comes in propose
 * mode or from a session that has a proposal open. Null: an ordinary call.
 */
async function proposalCall(name: string, parsed: ToolCallBody, headers: CallHeaders, args: Record<string, unknown>): Promise<{ status: number; body: unknown } | null> {
  const agent = headers.agent || said(parsed.client) || said(parsed.caller), session = headers.session;
  const mode = headers.mode || said(parsed.mode), proposal = headers.proposal || said(parsed.proposal);
  const common = isProposalTool(name);
  if (!common && !mode && !proposal && !session && args._mode === undefined && args._proposal === undefined) return null;
  const tool = getBridgeTool(name);
  // The orders of the margin never touch the text: their answer is already a proposal.
  if ((!common && !tool) || /^wh_margin_order/.test(name)) return null;
  const work = common
    ? () => proposalsEngine().callTool(name, args, { agent, session })
    : proposalsEngine().plan(name, args, { write: tool!.writes, agent, session, mode, proposal, reason: said(parsed.reason) });
  if (!work) return null;
  const started = Date.now();
  let answer: { status: number; body: unknown }, problem = '';
  try {
    if ((tool?.writes || /^proposal_(open|add|ready|decide|undo)$/.test(name)) && !(await getBridgeConfig()).writesEnabled) throw Object.assign(new Error('Writing is switched off.'), { code: 'writes-disabled' });
    answer = { status: 200, body: { ok: true, result: await work() } };
  } catch (error) {
    const { code = 'failed', hint } = error as { code?: string; hint?: string };
    problem = error instanceof Error ? error.message : String(error);
    answer = { status: code === 'writes-disabled' ? 403 : 200, body: { ok: false, code, error: hint ? `${problem} ${hint}` : problem } };
  }
  emitFamilyEvent('agent.call', { tool: name, ok: !problem, ms: Date.now() - started, caller: agent, ...(problem ? { error: problem.slice(0, 200) } : {}) });
  return answer;
}

async function handleCall(parsed: ToolCallBody, keyLabel?: string, headers: CallHeaders = NO_HEADERS): Promise<{ status: number; body: unknown }> {
  const toolName = typeof parsed.tool === 'string' ? parsed.tool : '';
  const given = parsed.args && typeof parsed.args === 'object' && !Array.isArray(parsed.args) ? parsed.args as Record<string, unknown> : {};
  const proposed = await proposalCall(toolName, parsed, headers, given);
  if (proposed) return proposed;
  const tool = getBridgeTool(toolName);
  const client = typeof parsed.client === 'string' ? parsed.client.slice(0, 60) : undefined;
  if (!tool) {
    emitFamilyEvent('agent.call', { tool: toolName, ok: false, ms: 0, caller: client ?? '', error: 'unknown tool' });
    return {
      status: 404,
      body: {
        ok: false,
        code: 'unknown-tool',
        error: `Unknown tool "${toolName}". Call GET /api/tools for the catalogue.`,
      },
    };
  }

  const args = given;
  const started = Date.now();

  // The route is a transport. Policy, scope, audit and the relay itself live
  // in the executor, shared with the in-app copilot (tasks/lessons.md #23).
  const run = () => executeTool({ tool: toolName, args }, { origin: 'bridge', clientLabel: client, keyLabel });
  const who = { agent: headers.agent || (client ?? ''), session: headers.session, reason: said(parsed.reason) };
  const { args: _sent, ...outcome } = await (tool.writes && hasWindow() && (await getBridgeConfig()).writesEnabled ? recorded(toolName, args, who, run) : run());
  void _sent;
  const status = outcome.code === 'writes-disabled' ? 403 : 200;
  emitFamilyEvent('agent.call', {
    tool: toolName,
    ok: outcome.ok !== false,
    ms: Date.now() - started,
    caller: client ?? '',
    ...(outcome.ok === false ? { error: String(outcome.error ?? outcome.code ?? 'failed').slice(0, 200) } : {}),
  });
  return { status, body: outcome satisfies BridgeCallResult };
}

/**
 * Turn one logged change back, addressed by its line number in the log.
 *
 * Shared by the HTTP route and the settings panel's undo button so both take
 * exactly the same path, including refusing to undo the same line twice.
 */
export async function undoBridgeChange(index: number, keyLabel?: string): Promise<BridgeCallResult> {
  if (!Number.isInteger(index) || index < 0) {
    return { ok: false, code: 'bad-args', error: 'Pass the audit line number as `index`.' };
  }
  const record = await getAuditRecord(index);
  if (!record) return { ok: false, code: 'not-found', error: `No audit entry #${index}.` };
  if ((await undoneIndices()).includes(index)) {
    return { ok: false, code: 'already-undone', error: `Entry #${index} was already undone.` };
  }

  const outcome = await callRenderer('__undo', { entry: record }, 45_000);
  // The undo is itself a change, so it goes in the log — which is also how the
  // "already undone" check knows.
  await appendAudit({
    at: Date.now(),
    tool: '__undo',
    ...(keyLabel ? { keyLabel } : {}),
    kind: 'undo',
    undoOf: index,
    ok: outcome.ok,
    error: outcome.error,
    entityId: record.entityId,
    projectId: record.projectId,
    summary: outcome.ok ? `undid #${index}: ${record.summary ?? record.tool}` : undefined,
  });
  return outcome;
}

const FAMILY_FIRST_LINE = 110;

/** A first line of at most 110 characters (the first sentence, or a cut at a word), then the full description. */
export function familyDescription(description: string): string {
  const full = String(description ?? '').trim();
  const firstLine = full.split('\n')[0] ?? '';
  if (firstLine.length <= FAMILY_FIRST_LINE) return full;
  const sentence = firstLine.match(/^(.{20,108}?[.!?])\s/)?.[1];
  let head = sentence ?? firstLine.slice(0, FAMILY_FIRST_LINE - 1);
  if (!sentence) {
    const cut = head.lastIndexOf(' ');
    head = (cut > 40 ? head.slice(0, cut) : head).trimEnd() + '…';
  }
  return `${head}\n${full}`;
}

function familyCatalogue(writesEnabled: boolean) {
  return [LINK_HEALTH, ...proposalsEngine().catalog(), ...selectTools({ groups: [], writesEnabled }).map((tool) => ({
    ...tool,
    description: familyDescription(tool.description),
  }))];
}

function linkHealthCall(parsed: ToolCallBody, family: boolean): { status: number; body: unknown } | null {
  const name = family && typeof parsed.name === 'string' ? parsed.name : parsed.tool;
  if (name !== LINK_HEALTH.name) return null;
  const args = family ? parsed.arguments ?? parsed.args : parsed.args;
  if (args != null && (typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length > 0)) {
    return { status: 400, body: { ok: false, code: 'bad-args', error: 'Link health takes no arguments.' } };
  }
  const result = { ok: true, app: 'writer', status: 'ready' };
  return { status: 200, body: family ? result : { ok: true, tool: name, result } };
}

/**
 * The family contract's call: `{ name, arguments, caller }` in, the tool's own
 * result out (the hub's proxy unwraps `{ ok, result }`), a 4xx with
 * `{ ok:false, error, code }` when the tool is unknown or fails. The
 * `agent.call` event is posted by handleCall, once per call whatever the route.
 */
async function handleFamilyCall(parsed: ToolCallBody, keyLabel?: string, headers: CallHeaders = NO_HEADERS): Promise<{ status: number; body: unknown }> {
  const name = typeof parsed.name === 'string' ? parsed.name : typeof parsed.tool === 'string' ? parsed.tool : '';
  const caller = typeof parsed.caller === 'string' ? parsed.caller.slice(0, 60) : 'family';
  if (!getBridgeTool(name) && !isProposalTool(name)) {
    emitFamilyEvent('agent.call', { tool: name, ok: false, ms: 0, caller, error: 'unknown tool' });
    return { status: 404, body: { ok: false, code: 'unknown-tool', error: `Unknown tool "${name}". Call GET /api/agent/tools for the catalogue.` } };
  }
  const args = parsed.arguments ?? parsed.args;
  const { status, body } = await handleCall({ tool: name, args, client: caller, mode: parsed.mode, proposal: parsed.proposal, reason: parsed.reason }, keyLabel, headers);
  const outcome = body as { ok?: boolean; result?: unknown; error?: string; code?: string };
  if (status >= 400 || outcome.ok === false) {
    return { status: status >= 400 ? status : 400, body: { ok: false, code: outcome.code ?? 'failed', error: outcome.error ?? 'The tool failed.' } };
  }
  return { status: 200, body: { ok: true, tool: name, result: outcome.result } };
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const url = (req.url ?? '/').split('?')[0];
  const compatPath = /^\/compat\/([^/]+)\/api\/(health|agent\/tools|agent\/call)$/.exec(url);
  let compatModule = '';
  if (compatPath) {
    try { compatModule = publishingCompatModule(compatPath[1]); }
    catch { sendJson(res, 404, { ok: false, error: 'unknown-module' }); return; }
    if (req.method === 'GET' && isLoopback(req) && !req.headers.origin && compatPath[2] !== 'agent/call') {
      sendJson(res, 200, compatPath[2] === 'health'
        ? { ok: true, service: 'writers-hoard-ai-bridge', module: compatModule, appOpen: hasWindow(), hoard_link: familyHealthBlock() }
        : { tools: publishingCompatTools(compatModule), instructions: 'Incorporated into Writer. Discovery never starts the app or a native module. Enable a module explicitly when requested.' });
      return;
    }
  }

  // Health is the one route the family probes without a token (the hub, Faustus's
  // discovery): loopback and no-Origin still apply, and it says nothing about content.
  if (req.method === 'GET' && url === '/api/health' && isLoopback(req) && !req.headers.origin) {
    const config = await getBridgeConfig();
    sendJson(res, 200, {
      ok: true,
      appOpen: hasWindow(),
      enabled: config.enabled,
      writesEnabled: config.writesEnabled,
      inFlight: pendingCallCount(),
      version: appVersion,
      service: 'writers-hoard-ai-bridge',
      hoard_link: familyHealthBlock(),
    });
    return;
  }

  // The catalogue is public in the family too (the hub's audit and Faustus's discovery
  // read it before they hold a token): same loopback/no-Origin guard, no project content.
  if (req.method === 'GET' && url === '/api/agent/tools' && isLoopback(req) && !req.headers.origin) {
    const config = await getBridgeConfig();
    sendJson(res, 200, {
      ok: true,
      tools: familyCatalogue(config.writesEnabled),
      instructions: BRIDGE_INSTRUCTIONS,
      writesEnabled: config.writesEnabled,
    });
    return;
  }

  const agentCallPath = req.method === 'POST' && /^\/api\/(?:agent\/)?call\/*$/i.test(url);
  const auth = await authorize(req, !agentCallPath);
  if ('denied' in auth) {
    const denied = auth.denied;
    sendJson(res, denied === 'browser-origin-refused' ? 403 : 401, {
      ok: false,
      code: denied,
      error: denied === 'revoked-token'
        ? 'This key was revoked in Writers Hoard → Settings → AI bridge. Create or copy another one there.'
        : 'Unauthorized. The bridge needs a key shown in Writers Hoard → Settings → AI bridge.',
    });
    return;
  }
  const { keyLabel } = auth;

  const config = await getBridgeConfig();
  if (!config.enabled) {
    sendJson(res, 503, {
      ok: false,
      code: 'bridge-disabled',
      error: 'The AI bridge is switched off in Writers Hoard (Settings → AI bridge).',
    });
    return;
  }

  // The library's read status for the family's status panel (`x-family.status_path`).
  // Kept outside /api/publishing/ on purpose: that prefix forwards to the worker and
  // starts it. This route only reads what a worker that is already up reports, and
  // answers without a block otherwise. It never wakes anything.
  if (req.method === 'GET' && url === '/api/knowledge') {
    let block: Awaited<ReturnType<ReturnType<typeof publishingService>['knowledgeBlock']>> = null;
    try { block = await publishingService().knowledgeBlock(); } catch { block = null; }
    sendJson(res, 200, block ? { ok: true, knowledge: block } : { ok: true });
    return;
  }

  // The family asks this app to show one of its own items (`x-family.open_route`):
  // the hub posts the URI here instead of opening a window of its own, which would
  // be another browser profile with an empty library. Only a URI is accepted; the
  // destination is decided by this app's own table. `{}` just brings the window forward.
  if (req.method === 'POST' && url === '/api/family/open') {
    const body = await readJsonObject(req, res);
    if (!body) return;
    const delivery = parseOpenDelivery(body);
    if ('error' in delivery) {
      sendJson(res, 400, { ok: false, code: 'bad_uri', error: delivery.error });
      return;
    }
    const outcome = await openFamily(delivery);
    sendJson(res, outcome.opened ? 200 : 503, outcome.opened
      ? { ok: true, opened: true, exact: delivery.exact }
      : { ok: false, code: 'no-window', opened: false, error: 'The app has no window to show it in.' });
    return;
  }

  if (familyRoutes.has(req.method ?? '', url)) {
    const body = req.method === 'POST' ? await readJsonObject(req, res) : {};
    if (!body) return;
    if (req.method === 'POST' && !config.writesEnabled) { sendJson(res, 403, { ok: false, code: 'writes-disabled', error: 'Writing is switched off.' }); return; }
    await familyRoutes.handle(req, res, body);
    return;
  }

  if (compatModule && req.method === 'POST' && compatPath?.[2] === 'agent/call') {
    const body = await readJsonObject(req, res);
    if (!body) return;
    const name = String(body.name || '');
    const tool = publishingCompatTools(compatModule).find(tool => tool.name === name);
    const readOnly = name === 'borges_modules' || (tool && 'annotations' in tool && tool.annotations?.readOnlyHint === true);
    if (!config.writesEnabled && !readOnly) { sendJson(res, 403, { ok: false, code: 'writes-disabled', error: 'Writing is switched off.' }); return; }
    const identity: Record<string, string> = {};
    for (const key of ['x-agent-id', 'x-agent-session']) if (typeof req.headers[key] === 'string') identity[key] = req.headers[key];
    try {
      const result = await callPublishingCompat(compatModule, body, identity, async (method, route, payload, headers) => {
        if (route === '/modules') return { status: 200, body: method === 'GET' ? await publishingService().status()
          : await publishingService().setModule(String((payload as Record<string, unknown>).module), (payload as { enabled: boolean }).enabled, undefined, (payload as { automatic?: boolean }).automatic) };
        const response = await publishingService().request(method, route, payload === undefined ? '' : JSON.stringify(payload), { 'Content-Type': 'application/json', ...headers });
        return { status: response.status, body: JSON.parse(Buffer.from(response.base64, 'base64').toString('utf8')) };
      });
      sendJson(res, result.status, result.body);
    } catch (error) {
      const uncertain = error instanceof Error && 'outcome_unknown' in error && error.outcome_unknown === true;
      sendJson(res, 503, { ok: false, code: uncertain ? 'outcome_unknown' : 'publishing-unavailable', error: String(error),
        ...(uncertain ? { outcome_unknown: true, reconcile_action: 'read_current_state_before_retry' } : {}) });
    }
    return;
  }

  if (req.method === 'GET' && url === '/api/agent/tools') {
    // Reached with a token when the public branch above did not apply.
    // The family's shape: the whole catalogue plus the briefing, in one answer.
    // A tool index keeps only a description's first line, so it is a short
    // one here (the full text follows on the next lines, untouched).
    sendJson(res, 200, {
      ok: true,
      tools: familyCatalogue(config.writesEnabled),
      instructions: BRIDGE_INSTRUCTIONS,
      writesEnabled: config.writesEnabled,
    });
    return;
  }

  // The complete incorporated REST surface is addressable through Writer's
  // existing listener; it never binds a separate fiction server.
  if (url.startsWith('/api/publishing/')) {
    const mutates = req.method !== 'GET' && req.method !== 'HEAD';
    if (mutates && !config.writesEnabled) { sendJson(res, 403, { ok: false, code: 'writes-disabled', error: 'Writing is switched off.' }); return; }
    try {
      if (url === '/api/publishing/modules') {
        if (req.method === 'GET') sendJson(res, 200, await publishingService().status());
        else { const body = await readJsonObject(req, res); if (!body) return; sendJson(res, 200, await publishingService().setModule(String(body.module), body.enabled as boolean, undefined, body.automatic as boolean | undefined)); }
        return;
      }
      const apiPath = '/' + (req.url ?? '').slice('/api/publishing/'.length);
      const headers: Record<string, string> = { 'Content-Type': String(req.headers['content-type'] || 'application/json') };
      for (const name of ['range', 'if-none-match', 'if-modified-since', 'x-agent-id', 'x-agent-session']) if (typeof req.headers[name] === 'string') headers[name] = req.headers[name];
      const response = await publishingService().request(req.method || 'GET', apiPath, mutates ? (await readBinaryBody(req, Infinity)).toString('base64') : '', headers, true);
      const forwarded: Record<string, string> = { 'Content-Type': response.type, 'Cache-Control': 'no-store' };
      for (const name of ['content-range', 'accept-ranges', 'content-disposition', 'etag', 'last-modified']) if (response.headers?.[name]) forwarded[name] = response.headers[name];
      res.writeHead(response.status, forwarded);
      res.end(Buffer.from(response.base64, 'base64'));
    } catch (error) {
      const uncertain = error instanceof Error && 'outcome_unknown' in error && error.outcome_unknown === true;
      sendJson(res, 503, { ok: false, code: uncertain ? 'outcome_unknown' : 'publishing-unavailable', error: String(error),
        ...(uncertain ? { outcome_unknown: true, reconcile_action: 'read_current_state_before_retry' } : {}) });
    }
    return;
  }
  if (url.startsWith('/api/fiction/')) {
    const mutates = req.method !== 'GET' && req.method !== 'HEAD';
    if (mutates && !config.writesEnabled) {
      sendJson(res, 403, { ok: false, code: 'writes-disabled', error: 'Writing is switched off.' });
      return;
    }
    try {
      if (url === '/api/fiction/modules') {
        if (req.method === 'GET') sendJson(res, 200, await fictionService().status());
        else {
          const body = await readJsonObject(req, res);
          if (!body) return;
          sendJson(res, 200, await fictionService().setModule(String(body.module), body.enabled as boolean, body.dataDir as string | undefined));
        }
        return;
      }
      const apiPath = '/api/' + (req.url ?? '').slice('/api/fiction/'.length);
      const response = await fictionService().request(req.method || 'GET', apiPath, mutates ? await readBody(req) : '', false);
      res.writeHead(response.status, { 'Content-Type': response.type, 'Cache-Control': 'no-store' });
      res.end(Buffer.from(response.base64, 'base64'));
    } catch (error) {
      sendJson(res, 503, { ok: false, code: 'fiction-unavailable', error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (req.method === 'GET' && url === '/api/tools') {
    // ?groups=writing,story narrows the catalogue for a client without tool
    // retrieval. 'core' is always served, so the result is never unusable.
    const query = new URLSearchParams((req.url ?? '').split('?')[1] ?? '');
    const groups = (query.get('groups') ?? '').split(',').filter(Boolean);
    const tools = [...proposalTools().filter(tool => config.writesEnabled || !tool.writes), ...selectTools({ groups, writesEnabled: config.writesEnabled })];
    sendJson(res, 200, {
      ok: true,
      tools,
      writesEnabled: config.writesEnabled,
      total: BRIDGE_TOOLS.length,
      groups: [...new Set(BRIDGE_TOOLS.map((tool) => tool.group).filter(Boolean))],
    });
    return;
  }

  if (req.method === 'GET' && url === '/api/audit') {
    const query = new URLSearchParams((req.url ?? '').split('?')[1] ?? '');
    const limit = Math.max(1, Math.min(500, Number(query.get('limit')) || 30));
    const [entries, undone] = await Promise.all([readAudit(limit), undoneIndices()]);
    sendJson(res, 200, {
      ok: true,
      entries: entries.map((entry) => ({ ...entry, undone: undone.includes(entry.index) })),
    });
    return;
  }

  if (req.method === 'GET' && url === '/api/instructions') {
    sendJson(res, 200, { ok: true, instructions: BRIDGE_INSTRUCTIONS });
    return;
  }

  // Diagnostics, not a model capability: creates its own throwaway project,
  // exercises the whole surface and deletes it again. Safe against a real
  // installation, which is the point — it is how a change gets verified
  // without asking a human to click through the app.
  if (req.method === 'POST' && url === '/api/selftest') {
    if (!config.writesEnabled) {
      sendJson(res, 403, {
        ok: false,
        code: 'writes-disabled',
        error: 'The self-test writes to a scratch project, so it needs writing switched on.',
      });
      return;
    }
    const body = await readJsonObject(req, res);
    if (!body) return;
    const outcome = await callRenderer('__selftest', body, 120_000);
    sendJson(res, 200, outcome);
    return;
  }

  // Remove a scratch project a --keep run left behind. Refuses anything that
  // is not one, so it can never be pointed at real work.
  if (req.method === 'POST' && url === '/api/selftest/cleanup') {
    if (!config.writesEnabled) {
      sendJson(res, 403, {
        ok: false,
        code: 'writes-disabled',
        error: 'The cleanup deletes scratch projects, so it needs writing switched on.',
      });
      return;
    }
    const body = await readJsonObject(req, res);
    if (!body) return;
    const outcome = await callRenderer('__selftest_cleanup', body, 60_000);
    const removed = (outcome.result as { deleted?: unknown[] } | undefined)?.deleted;
    // No `kind`: a cascading multi-project delete has nothing to put back, and
    // a kind would offer the settings panel an undo button that cannot work.
    await appendAudit({
      at: Date.now(),
      tool: '__selftest_cleanup',
      origin: 'bridge',
      keyLabel,
      ok: outcome.ok,
      error: outcome.error,
      summary: outcome.ok
        ? `removed ${Array.isArray(removed) ? removed.length : 0} self-test scratch project(s)`
        : undefined,
    });
    sendJson(res, 200, outcome);
    return;
  }

  // Turn one logged change back. Addressed by its line number in the log, so
  // the caller cannot hand-craft a payload that reverts something else.
  if (req.method === 'POST' && url === '/api/undo') {
    if (!config.writesEnabled) {
      sendJson(res, 403, { ok: false, code: 'writes-disabled', error: 'Writing is switched off.' });
      return;
    }
    const body = await readJsonObject(req, res);
    if (!body) return;
    sendJson(res, 200, await undoBridgeChange(Number(body.index), keyLabel));
    return;
  }

  if (req.method === 'POST' && (url === '/api/call' || url === '/api/agent/call')) {
    let rawBody: string;
    try {
      rawBody = await readBody(req);
    } catch {
      await bridgeKeys.recordUse(auth.keyId);
      sendJson(res, 413, { ok: false, code: 'body-too-large', error: 'Request body too large.' });
      return;
    }
    let parsed: ToolCallBody;
    try {
      parsed = JSON.parse(rawBody || '{}');
      if (!parsed || typeof parsed !== 'object') throw new Error('Expected an object');
    } catch {
      await bridgeKeys.recordUse(auth.keyId);
      sendJson(res, 400, { ok: false, code: 'bad-json', error: 'Body is not valid JSON.' });
      return;
    }
    const family = url === '/api/agent/call';
    const probe = linkHealthCall(parsed, family);
    if (probe) {
      sendJson(res, probe.status, probe.body);
      return;
    }
    await bridgeKeys.recordUse(auth.keyId);
    const { status, body } = await (family ? handleFamilyCall(parsed, keyLabel, callHeaders(req)) : handleCall(parsed, keyLabel, callHeaders(req)));
    sendJson(res, status, body);
    return;
  }

  sendJson(res, 404, { ok: false, code: 'no-route', error: `No route for ${req.method} ${url}.` });
}

export interface StartAiBridgeOptions {
  version: string;
  hasWindow: () => boolean;
  /** Bring the main window forward (creating it when there is none) and deliver the URI to it. */
  openFamily?: (delivery: OpenDelivery) => Promise<{ opened: boolean }>;
  /** The app's faustus-plugin.json, which declares the things the family routes list. */
  manifest?: string;
  /** Tell the window that a proposal arrived or changed. */
  proposalChanged?: (detail: Record<string, unknown>) => void;
}

/** The shared routes, once. The proposals also serve this app's own window, with the bridge on or off. */
export function installFamilyRoutes(options: Pick<StartAiBridgeOptions, 'manifest' | 'proposalChanged'>): void {
  if (options.manifest && !familyRoutes.has('GET', '/api/family/things')) installFamilyMaterials(familyRoutes, options.manifest);
  if (familyRoutes.has('GET', '/api/family/proposals')) return;
  installFamilyProposals(familyRoutes, {
    call: (tool, args) => executeTool({ tool, args }, { origin: 'bridge', clientLabel: 'proposal' }),
    undo: index => undoBridgeChange(index),
    changed: detail => options.proposalChanged?.(detail),
  });
}

/** Resolves once listening. Rejects if the port is taken — non-fatal for the app. */
export function startAiBridge(options: StartAiBridgeOptions): Promise<void> {
  appVersion = options.version;
  hasWindow = options.hasWindow;
  if (options.openFamily) openFamily = options.openFamily;
  installFamilyRoutes(options);
  if (server) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const instance = http.createServer((req, res) => {
      void handle(req, res).catch((err) => {
        console.error('[aibridge] handler failed', err);
        try {
          sendJson(res, 500, { ok: false, code: 'internal', error: String(err) });
        } catch {
          res.destroy();
        }
      });
    });
    // Claimed synchronously: assigning only in the listen callback let two
    // concurrent enable calls both pass the `if (server)` guard, and the
    // loser's error handler then discarded the handle that actually bound.
    server = instance;
    instance.on('error', (err) => {
      if (server === instance) server = null;
      reject(err);
    });
    instance.listen(PORT, HOST, () => {
      console.log(`[aibridge] listening on ${AI_BRIDGE_URL}`);
      resolve();
    });
  });
}

export function stopAiBridge(): void {
  server?.close();
  server = null;
}

/**
 * Bring the listener in line with the user's switch: bound while the bridge is
 * on, absent while it is off. Called at boot and whenever Settings toggles it.
 */
export async function syncAiBridge(options: StartAiBridgeOptions): Promise<void> {
  const { enabled } = await getBridgeConfig();
  if (enabled && !server) {
    await startAiBridge(options);
  } else if (!enabled && server) {
    stopAiBridge();
  }
}

export function isAiBridgeRunning(): boolean {
  return server !== null;
}
