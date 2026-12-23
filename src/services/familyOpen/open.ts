// Opening a family URI from the renderer: this app's own items navigate here
// (the destination comes from the table in targets.ts, never from the caller);
// another app's item is opened in that app through the hub, by IPC.

import { db } from '@/db';
import { updateProject } from '@/db/operations';
import { requestPublishingOpen } from '@/engines/publishing/openRequest';
import type { EvidenceDraft } from '@/services/evidenceDraft/types';
import { familyOpenTarget, isOwnFamilyApp, parseFamilyUri, type FamilyOpenTarget, type FamilyRecallRequest, type FamilyRecallResponse } from './targets';

export type FamilyOpenOutcome =
  | { ok: true; where: 'here' | 'hub'; exact: boolean; appName?: string }
  | { ok: false; code: string };

/** The address of one item inside its project, or null when this library does not hold it. */
export async function writerItemPath(target: Extract<FamilyOpenTarget, { kind: 'item' }>): Promise<string | null> {
  const row = await db.table(target.table).get(target.id) as { projectId?: string; content?: string; evidenceDraft?: EvidenceDraft } | undefined;
  if (!row?.projectId) return null;
  const base = `/project/${encodeURIComponent(row.projectId)}`;
  if (target.table === 'citations') return `${base}/overview?panel=research&citation=${encodeURIComponent(target.id)}`;
  // A received section is found by its own first words: they move with it.
  const block = target.block ? row.evidenceDraft?.blocks.find(item => item.id === target.block || item.key === target.block) : undefined;
  const quote = target.quote ?? block?.parts.find(part => part.kind === 'text' && part.text)?.text;
  return `${base}/${target.engine}?${target.param}=${encodeURIComponent(target.id)}${quote ? `&quote=${encodeURIComponent(quote.slice(0, 300))}` : ''}`;
}

/** A place inside an engine the project has off is still that place: the engine is turned on, and its tab stays at the end. */
async function turnOn(projectId: string, engine: string | undefined): Promise<void> {
  if (!engine || engine === 'overview') return;
  const project = await db.projects.get(projectId);
  if (!project || project.enabledEngines.includes(engine)) return;
  await updateProject(projectId, { enabledEngines: [...project.enabledEngines, engine] });
}

/** Go to one of this app's own places. A project that is not in this library is reported, not opened. */
export async function applyFamilyTarget(target: FamilyOpenTarget, navigate: (to: string) => void): Promise<FamilyOpenOutcome> {
  if (target.kind === 'project') {
    const project = await db.projects.get(target.projectId).catch(() => undefined);
    if (!project) return { ok: false, code: 'not-found' };
    await turnOn(target.projectId, target.engine);
    navigate(target.route);
    return { ok: true, where: 'here', exact: true };
  }
  if (target.kind === 'item') {
    const path = await writerItemPath(target).catch(() => null);
    if (!path) return { ok: false, code: 'not-found' };
    const row = await db.table(target.table).get(target.id) as { projectId?: string } | undefined;
    if (row?.projectId) await turnOn(row.projectId, target.engine);
    navigate(path);
    return { ok: true, where: 'here', exact: true };
  }
  if (target.kind === 'library-document' || target.kind === 'library-collections') {
    requestPublishingOpen({ module: target.module, hash: target.hash });
  }
  navigate(target.route);
  return { ok: true, where: 'here', exact: target.exact };
}

/** Open any family URI: here when it is ours, in its own app otherwise. Never throws. */
export async function openFamilyUri(uri: string, locator: string | null | undefined, navigate: (to: string) => void): Promise<FamilyOpenOutcome> {
  const parsed = parseFamilyUri(uri, locator ?? undefined);
  if (!parsed) return { ok: false, code: 'bad-request' };
  if (isOwnFamilyApp(parsed.app)) {
    const target = familyOpenTarget(parsed.uri, parsed.locator);
    return target ? applyFamilyTarget(target, navigate) : { ok: false, code: 'no-place' };
  }
  const bridge = window.electronAPI?.family;
  if (!bridge?.open) return { ok: false, code: 'desktop-only' };
  try {
    const reply = await bridge.open({ uri: parsed.uri, locator: parsed.locator });
    return reply.ok ? { ok: true, where: 'hub', exact: reply.exact, appName: reply.appName } : { ok: false, code: reply.code };
  } catch {
    return { ok: false, code: 'unavailable' };
  }
}

/** What is sent to the memory for a title or a name: one line, at most 200 characters. */
export function recallQuery(title: unknown): string {
  return (typeof title === 'string' ? title : '').replace(/\s+/g, ' ').trim().slice(0, 200);
}

const CACHE_MS = 120_000;
const cache = new Map<string, { at: number; reply: FamilyRecallResponse }>();

/** Ask the family's central memory through main. Good answers are reused for two minutes. Never throws. */
export async function familyRecall(request: FamilyRecallRequest, options: { fresh?: boolean } = {}): Promise<FamilyRecallResponse> {
  const bridge = window.electronAPI?.family;
  if (!bridge?.recall) return { ok: false, code: 'unavailable', error: 'desktop-only' };
  const key = JSON.stringify([request.q, request.limit ?? 8, request.passages === true, request.excludeApps ?? [], request.excludeUri ?? '']);
  const kept = cache.get(key);
  if (!options.fresh && kept && Date.now() - kept.at < CACHE_MS) return kept.reply;
  let reply: FamilyRecallResponse;
  try { reply = await bridge.recall(request); }
  catch { reply = { ok: false, code: 'unavailable', error: 'ipc' }; }
  if (reply.ok && reply.memory === 'up') {
    if (cache.size > 200) cache.clear();
    cache.set(key, { at: Date.now(), reply });
  }
  return reply;
}
