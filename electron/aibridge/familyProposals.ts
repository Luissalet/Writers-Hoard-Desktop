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
import type { RouteTable } from './familyMaterials';
import { callRenderer } from './rpc';

type Json = Record<string, unknown>;
interface Ref { uri: string; kind: string; id: string; path: string; parts: string[]; op: string; after: unknown; change?: Json }
interface Who { write: boolean; agent?: string; session?: string; mode?: string; proposal?: string; reason?: string }
interface Engine {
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
}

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
