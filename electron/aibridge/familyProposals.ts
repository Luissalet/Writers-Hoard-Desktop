// ============================================================================
// AI bridge — an agent's changes, kept apart until the author decides
// ============================================================================
//
// An agent that works on a chapter or a card does not touch it: its changes are
// kept in `<profile>/proposals.db` and shown in the text, each with its reason,
// for the author to keep or discard one by one. The store, the rules and the
// routes are the family's (hoard-commons/fam-proposals.js); this file says how
// to read and write this app's things, which live in the window.
//
//   GET/POST /api/family/proposals…     the family's routes
//   proposal_*                          the family's tools, in this catalogue
//   any write tool in propose mode      becomes changes (services/proposals/propose.ts)
//                                       or waits whole until it is kept

import { randomUUID } from 'node:crypto';
import { app } from 'electron';
import type { BridgeTool } from '@/services/aiBridge/schema';
import { BRIDGE_TOOLS } from '@/services/aiBridge/manifest';
import { proposalSays } from './proposalWords';
import type { ProposalRequest } from '@/services/proposals/protocol';
// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import * as shared from '../vendor/hoard-commons/fam-proposals.js';
import { emitFamilyEvent } from './family';
import { bringProposals, waitingProposals } from './proposalCopies';
import type { RouteRequest, RouteResponse, RouteTable } from './familyMaterials';
import { callRenderer } from './rpc';

type Json = Record<string, unknown>;
interface Ref { uri: string; kind: string; id: string; path: string; parts: string[]; op: string; after: unknown; change?: Json }
interface Who { write: boolean; agent?: string; session?: string; mode?: string; proposal?: string; reason?: string }
interface Watch { docs: Map<string, unknown> }
interface Changes {
  begin: (name: string, args: Json, more: { session?: string; uris?: string[] }) => Promise<Watch | null>;
  note: (watch: Watch | null, name: string, args: Json, result: unknown, facts: Json) => Promise<Json>;
  looked: (name: string, args: Json, session: string) => void;
  drop: (watch: Watch) => void;
  about: () => Json;
  thing: (uri: string) => Promise<Json>;
  put: (body: Json) => Promise<Json>;
  keep: (row: unknown) => Json;
}
interface Engine {
  db: Parameters<typeof waitingProposals>[0];
  run: <T>(make: () => Generator<unknown, T, unknown>) => Promise<T>;
  norm: (uri: string) => string;
  changes: Changes;
  kind: (name: string, how: Json) => Engine;
  tools: (list: Json[], how: Json) => Engine;
  plan: (name: string, args: Json, who: Who) => (() => Promise<Json>) | null;
  open: (uri: string, request: string, more: Json) => Promise<Json>;
  add: (id: string, changes: Json[]) => Promise<Json>;
  hasTool: (name: string) => boolean;
  callTool: (name: string, args: Json, who: { agent?: string; session?: string }) => Promise<Json>;
  catalog: () => Array<{ name: string; description: string; inputSchema: Json; annotations: { readOnlyHint: boolean } }>;
  list: (query: Json) => Promise<Json>;
  get: (id: string) => Promise<Json>;
  decide: (id: string, choice: Json) => Promise<Json>;
  undo: (id: string, changes?: unknown) => Promise<Json>;
  withdraw: (id: string) => Promise<Json>;
  ready: (id: string, summary?: string) => Promise<Json>;
}
export interface ProposalHost {
  /** Run a stored call with the same checks and the same audit as any other. */
  call: (tool: string, args: Json) => Promise<{ ok: boolean; result?: unknown; error?: string; auditIndex?: number }>;
  undo: (auditIndex: number) => Promise<{ ok: boolean; error?: string }>;
  /** Tell the window that a proposal arrived or changed. */
  changed: (detail: Json) => void;
}

async function ask(tool: string, args: Json): Promise<unknown> {
  const answer = await callRenderer(tool, args, 60_000);
  if (!answer.ok) throw Object.assign(new Error(answer.error ?? 'The window did not answer.'), { code: answer.code ?? 'failed', status: answer.code === 'not-found' ? 404 : 409 });
  return answer.result;
}

const LABELS: Record<string, string> = { title: 'Título', synopsis: 'Sinopsis', text: 'Texto', aliases: 'También llamado' };
let engine: Engine | null = null;
let host: ProposalHost | null = null;

export function proposalsEngine(): Engine {
  if (engine) return engine;
  const made = (shared as { createProposals: (options: Json) => Engine }).createProposals({
    app: 'writer', dataDir: app.getPath('userData'),
    emit: (type: string, data: Json) => { emitFamilyEvent(type, data); host?.changed({ type, ...data }); },
  });
  for (const kind of ['writing', 'character', 'place', 'codex', 'play']) {
    made.kind(kind, {
      load: (id: string) => ask('__proposal_load', { kind, id }),
      apply: (ref: Ref, value: unknown) => ask('__proposal_apply', { kind, id: ref.id, path: ref.path, parts: ref.parts, value, remove: value === undefined }),
      label: (_doc: Json, path: string) => LABELS[path] ?? (path.startsWith('fields/') ? decodeURIComponent(path.slice(7)) : ''),
      url: (id: string) => `/#/open?uri=${encodeURIComponent(`hoard://writer/${kind}/${encodeURIComponent(id)}`)}`,
    });
  }
  made.tools(BRIDGE_TOOLS.filter(tool => tool.writes).map(tool => ({
    name: tool.name, description: tool.description,
    undo: async (record: { result?: { auditIndex?: number } }) => {
      const index = record.result?.auditIndex;
      const outcome = typeof index === 'number' ? await host?.undo(index) : undefined;
      if (!outcome?.ok) throw Object.assign(new Error(outcome?.error ?? `${tool.name} cannot be undone.`), { code: 'conflict' });
    },
  })), {
    call: async (name: string, args: Json) => {
      const outcome = await host?.call(name, args);
      if (!outcome?.ok) throw new Error(outcome?.error ?? 'The call could not be made.');
      return { ...(outcome.result && typeof outcome.result === 'object' ? outcome.result as Json : { result: outcome.result }), auditIndex: outcome.auditIndex };
    },
    propose: (name: string, args: Json) => ask('__proposal_propose', { name, args }),
    says: proposalSays,
  });
  engine = made;
  return made;
}

/** The family's tools as this bridge lists its own. */
export function proposalTools(): BridgeTool[] {
  return proposalsEngine().catalog().map(tool => ({ name: tool.name, description: tool.description, writes: !tool.annotations.readOnlyHint, group: 'core', schema: tool.inputSchema as unknown as BridgeTool['schema'] }));
}
export const isProposalTool = (name: string): boolean => /^proposal_[a-z]+$/.test(name) && proposalsEngine().hasTool(name);

export function installFamilyProposals(table: RouteTable, given: ProposalHost): void {
  host = given;
  (shared as { installProposals: (app: RouteTable, proposals: Engine) => void }).installProposals(table, proposalsEngine());
  installChanges(table);
}

// What an agent wrote straight away, place by place, so that the author can see it and take it back from the Hub
// (docs/commons/undo.md there). This app keeps the record and reads and writes one place; the Hub works the undo out.
function installChanges(table: RouteTable): void {
  const { changes } = proposalsEngine();
  const reply = (work: (request: RouteRequest) => unknown) => async (request: RouteRequest, response: RouteResponse) => {
    response.set('Cache-Control', 'no-store');
    try { response.json(await work(request) as Json); } catch (error) {
      const { status = 500, code = 'internal' } = error as { status?: number; code?: string };
      response.status(status).json({ ok: false, error: error instanceof Error ? error.message : String(error), code });
    }
  };
  const body = (request: RouteRequest): Json => (request.body && typeof request.body === 'object' ? request.body as Json : {});
  table.get('/api/agent/changes', reply(() => changes.about()));
  table.get('/api/agent/changes/thing', reply(request => changes.thing(String(request.query.uri ?? ''))));
  table.post('/api/agent/changes/put', reply(request => changes.put(body(request))));
  table.post('/api/agent/changes/note', reply(request => changes.keep(body(request).row)));
}

/** The ids in the arguments or the answer of a tool, at most one level down. */
function idsIn(value: unknown, deep = true): string[] {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, one]) => {
    if (/^ids?$|Ids?$/.test(key)) return (Array.isArray(one) ? one : [one]).filter((id): id is string => typeof id === 'string' && id.length > 0);
    return deep && one && typeof one === 'object' ? (Array.isArray(one) ? one.slice(0, 40) : [one]).flatMap(row => idsIn(row, false)) : [];
  });
}
/** Which chapters and cards those ids are, and when each was made. */
const thingsOf = async (value: unknown): Promise<Array<{ uri: string; at: number }>> => {
  const ids = [...new Set(idsIn(value))].slice(0, 40);
  return ids.length ? await ask('__proposal_things', { ids }) as Array<{ uri: string; at: number }> : [];
};

/** The record waits this long for the window, and then the call goes on without it. */
const RECORD_MS = 6_000;
const soon = async <T>(work: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  try { return await Promise.race([work, new Promise<never>((_done, fail) => { timer = setTimeout(() => fail(new Error('The window took too long.')), RECORD_MS); })]); } finally { clearTimeout(timer); }
};

/** Run a write of an agent and write down what it changed. The record never fails a call, nor holds it for long. */
export async function recorded<T extends { ok?: boolean; result?: unknown; error?: string }>(name: string, args: Json, who: { agent: string; session: string; reason: string }, run: () => Promise<T>): Promise<T> {
  const { changes } = proposalsEngine(), started = Date.now();
  const told = (error: unknown) => console.error(`[aibridge] the changes of ${name} could not be recorded`, error);
  let watch: Watch | null = null, outcome: T | undefined;
  const begun = thingsOf(args).then(things => changes.begin(name, args, { session: who.session || who.agent, uris: things.map(thing => thing.uri) }));
  try { watch = await soon(begun); } catch (error) { told(error); void begun.then(late => { if (late) changes.drop(late); }, () => undefined); }
  try { return outcome = await run(); } finally {
    try {
      const fine = !!outcome && outcome.ok !== false;
      if (watch && fine) for (const { uri, at } of await soon(thingsOf(outcome?.result))) if (!watch.docs.has(uri) && at >= started - 1000) watch.docs.set(uri, undefined);
      await soon(changes.note(watch, name, args, fine ? outcome?.result ?? null : null, { ...who, ok: fine, error: outcome?.error ?? '', ms: Date.now() - started }));
    } catch (error) { if (watch) changes.drop(watch); told(error); }
  }
}

/** An agent read something: its next write may name only a part of it. */
export const looked = (name: string, args: Json, session: string): void => { proposalsEngine().changes.looked(name, args, session); };

/** A proposal the window has written: opened, filled and handed over in one go, or not at all. */
async function makeWhole(made: Engine, request: Extract<ProposalRequest, { op: 'make' }>): Promise<Json> {
  const { id } = await made.open(request.uri, request.request, { title: request.title ?? '', agent: request.agent ?? '' }) as { id: string };
  try {
    for (const item of request.items) {
      if ('tool' in item) await made.plan(item.tool, { ...item.arguments }, { write: true, mode: 'propose', proposal: id, reason: item.reason })?.();
      else await made.add(id, [{ ...item }]);
    }
    await made.ready(id, request.summary);
  } catch (error) { await made.withdraw(id); throw error; }
  return made.get(id);
}

/** One more operation of the store, after the ones before it. */
function* inTurn<T>(work: () => T): Generator<unknown, T, unknown> { yield undefined; return work(); }

/** What the window asks about its own proposals (`proposals:call`). */
export async function proposalRequest(raw: unknown): Promise<unknown> {
  const request = (raw && typeof raw === 'object' ? raw : {}) as ProposalRequest;
  const made = proposalsEngine();
  try {
    switch (request.op) {
      case 'list': {
        const listed = await made.list({ uri: request.uri ?? '', limit: 50, check: true }) as { proposals: Array<{ id: string }> };
        return { ok: true, proposals: request.full ? await Promise.all(listed.proposals.map(row => made.get(row.id))) : listed.proposals };
      }
      case 'get': return await made.get(String(request.id));
      case 'make': return await makeWhole(made, request);
      case 'decide': return await made.decide(String(request.id), { keep: request.keep, discard: request.discard, by: 'person' });
      case 'undo': return await made.undo(String(request.id), request.changes);
      case 'withdraw': return await made.withdraw(String(request.id));
      // For a backup and from one, between two operations of the store.
      case 'copy': return { ok: true, copies: await made.run(() => inTurn(() => waitingProposals(made.db))) };
      case 'bring': {
        const known = { thing: (uri: string) => { try { return made.norm(uri) === uri; } catch { return false; } }, tool: (name: string) => BRIDGE_TOOLS.some(tool => tool.writes && tool.name === name) };
        const uris = await made.run(() => inTurn(() => bringProposals(made.db, Array.isArray(request.copies) ? request.copies : [], known)));
        for (const uri of new Set(uris)) host?.changed({ type: 'proposal.ready', uri });
        return { ok: true, brought: uris.length };
      }
      // The window's own proposals: what the author asked for at the margin of a chapter.
      case 'open': return { ok: true, ...await made.callTool('proposal_open', { uri: String(request.uri), request: String(request.request), ...(request.title ? { title: String(request.title) } : {}) }, { agent: String(request.agent ?? ''), session: `margin-${randomUUID()}` }) };
      case 'add': return { ok: true, ...await made.callTool('proposal_add', { proposal: String(request.id), changes: request.changes }, {}) };
      case 'ready': return { ok: true, ...await made.callTool('proposal_ready', { proposal: String(request.id), ...(request.summary ? { summary: String(request.summary) } : {}) }, {}) };
      default: return { ok: false, error: 'Unknown request.', code: 'invalid_arguments' };
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), code: (error as { code?: string }).code ?? 'internal' };
  }
}
