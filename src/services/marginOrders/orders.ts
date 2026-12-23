// ============================================================================
// Orders at the margin
// ============================================================================
//
// The author marks a passage and says what should change. The order is a note
// anchored to its words, so it survives a restart, moves with the text and goes
// with the project. Whoever attends it (the app's model at once, the family's
// night shift, an agent through the bridge) answers with a proposal: nothing
// in the chapter changes until the author keeps it. «Not like this» is one more
// line of the same order, and the next attempt sees the ones before.

import { db } from '@/db';
import { createAnnotation, deleteAnnotation, getAnnotationsForEntity } from '@/engines/annotations/operations';
import type { Annotation, AnnotationAnchor, MarginOrder } from '@/engines/annotations/types';
import { mutateAnnotationThread } from '@/engines/annotations/threads';
import { t } from '@/i18n/useTranslation';
import { callAi } from '@/services/aiService';
import { authorContext } from '@/services/ghostText/ghostTextService';
import { loadProposalDocument } from '@/services/proposals/documents';
import type { Proposal, ProposalRequest } from '@/services/proposals/protocol';
import { proposalPort } from '@/services/proposals/store';
import { useAiStore } from '@/stores/aiStore';
import { askFor, readAnswer, type OrderAnswer } from './ask';
import { changesOf, overMeanwhile, passageAt, type Passage, type PieceChange } from './passage';

export type OrderNote = Annotation & { order: MarginOrder };
export const isOrder = (row: Annotation): row is OrderNote => !!row.order;
export const chapterUri = (writingId: string): string => `hoard://writer/writing/${encodeURIComponent(writingId)}`;

/** The order's last words: the note, or the last «not like this». */
export const lastWords = (row: Annotation): string => row.replies?.at(-1)?.body ?? row.noteBody ?? '';
/** Orders of one chapter that still show at its margin. */
export async function ordersOf(writingId: string): Promise<OrderNote[]> {
  return (await getAnnotationsForEntity('writings', writingId)).filter(isOrder).filter(row => !row.resolvedAt);
}

async function setOrder(id: string, patch: Partial<MarginOrder>, more: Partial<Annotation> = {}): Promise<void> {
  const row = await db.annotations.get(id);
  if (row?.order) await db.annotations.update(id, { ...more, order: { ...row.order, ...patch }, updatedAt: Math.max(Date.now(), row.updatedAt + 1) });
}

export interface NewOrder { projectId: string; writingId: string; anchor: AnnotationAnchor; words: string; when: MarginOrder['when']; tries?: MarginOrder['tries']; fromBridge?: boolean }

export async function leaveOrder(given: NewOrder): Promise<string> {
  const words = given.words.trim(), now = Date.now(), id = `ann-${crypto.randomUUID()}`;
  if (!words) throw new Error('annotation_body_required');
  await createAnnotation({
    id, projectId: given.projectId, sourceEngineId: 'writings', sourceEntityId: given.writingId, anchor: given.anchor, noteType: 'text', noteBody: words,
    order: { when: given.when, waiting: true, tries: given.tries ?? [] }, isOrphaned: false, position: 0, createdAt: now, updatedAt: now, ...(given.fromBridge ? { readAt: 0 } : {}),
  });
  return id;
}

/** «Not like this»: one more line of the order. */
export async function sayAgain(id: string, words: string, when: MarginOrder['when']): Promise<void> {
  const row = await db.annotations.get(id);
  if (!row?.order || !words.trim()) return;
  await mutateAnnotationThread({ projectId: row.projectId, eraId: row.eraId }, id, row.revision ?? 0, { kind: 'reply', body: words.trim() });
  await setOrder(id, { when, waiting: true, note: undefined, error: undefined }, { resolvedAt: undefined });
}

// ---- answering -------------------------------------------------------------

async function toProposals<T>(request: ProposalRequest): Promise<T> {
  const port = proposalPort();
  if (!port) throw new Error(t('writings.orders.desktop'));
  const answer = await port.call(request) as T & { ok: boolean; error?: string };
  if (!answer.ok) throw new Error(answer.error || t('writings.orders.failed'));
  return answer;
}

export interface OrderInHand { row: OrderNote; passage: Passage; title: string }
/** The order with its passage as the chapter reads now. */
export async function takeOrder(id: string): Promise<OrderInHand> {
  const row = await db.annotations.get(id);
  if (!row?.order) throw new Error(t('writings.orders.gone'));
  const chapter = await loadProposalDocument('writing', row.sourceEntityId), passage = chapter && passageAt(String(chapter.text), row.anchor);
  if (!passage) throw new Error(t('writings.orders.lost'));
  return { row: row as OrderNote, passage, title: String(chapter.title) };
}

/** Puts an answer in the chapter as a proposal and marks the order answered. */
export async function answerOrder(taken: OrderInHand, answer: OrderAnswer, agent: string, open?: string): Promise<{ proposal: string | null; changes: number }> {
  const { row, passage } = taken, changes = changesOf(passage, answer.changes), said = lastWords(row);
  if (!changes.length) {
    if (open) await toProposals({ op: 'withdraw', id: open }).catch(() => undefined);
    if (!answer.note) throw new Error(t('writings.orders.nothing'));
    await setOrder(row.id, { waiting: false, note: answer.note.slice(0, 2000), error: undefined });
    return { proposal: null, changes: 0 };
  }
  const proposal = open ?? (await openFor(taken, agent)).id;
  await toProposals({ op: 'add', id: proposal, changes });
  await toProposals({ op: 'ready', id: proposal, summary: said });
  const text = answer.changes.map(change => change.text).join('\n\n').slice(0, 6000);
  await setOrder(row.id, { waiting: false, note: answer.note || undefined, error: undefined, tries: [...(await db.annotations.get(row.id))?.order?.tries ?? [], { proposal, said, text }].slice(-6) });
  return { proposal, changes: changes.length };
}

async function openFor({ row, title }: OrderInHand, agent: string): Promise<{ id: string; taste: string }> {
  const opened = await toProposals<{ proposal?: Proposal | string; id?: string; preferences?: unknown }>({ op: 'open', uri: chapterUri(row.sourceEntityId), title, request: lastWords(row), agent });
  const id = typeof opened.proposal === 'string' ? opened.proposal : opened.proposal?.id ?? opened.id;
  if (!id) throw new Error(t('writings.orders.failed'));
  return { id, taste: Array.isArray(opened.preferences) ? opened.preferences.join('\n') : typeof opened.preferences === 'string' ? opened.preferences : '' };
}

// ---- now, by the app's own model -------------------------------------------

const working = new Map<string, { stopped: boolean }>(), listeners = new Set<() => void>();
let busy: ReadonlySet<string> = new Set();
const announce = () => { busy = new Set(working.keys()); for (const listener of [...listeners]) listener(); };
export const workingOrders = { subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, snapshot: () => busy };

export function stopOrder(id: string): void {
  const run = working.get(id);
  if (!run) return;
  run.stopped = true;
  working.delete(id);
  announce();
}

export async function attendNow(id: string): Promise<void> {
  if (working.has(id)) return;
  const run = { stopped: false };
  working.set(id, run);
  announce();
  await setOrder(id, { when: 'now', waiting: true, error: undefined });
  let open = '';
  try {
    const taken = await takeOrder(id), text = taken.passage.pieces.join('\n\n');
    const opened = await openFor(taken, 'model');
    open = opened.id;
    const { notes, style } = await authorContext(taken.row.projectId, text);
    const question = askFor({ passage: taken.passage, title: taken.title, words: lastWords(taken.row), tries: taken.row.order.tries, notes, style, taste: opened.taste });
    const raw = await callAi(question.system, question.user, useAiStore.getState().config);
    if (run.stopped) throw null;
    const answer = await polished(readAnswer(raw, taken.passage.pieces.length), taken.passage, question);
    if (run.stopped) throw null;
    // The author may have gone on writing meanwhile: the answer goes where the passage is now.
    const fresh = await takeOrder(id), { pieces } = fresh.passage;
    if (pieces.length !== taken.passage.pieces.length) throw new Error(t('writings.orders.lost'));
    const changes = answer.changes.map(change => {
      const before = taken.passage.pieces[change.n - 1], over = before === undefined ? change.text : overMeanwhile(before.trim(), change.text.trim(), pieces[change.n - 1].trim());
      if (over === null) throw new Error(t('writings.orders.lost'));
      return { ...change, text: over };
    });
    await answerOrder(fresh, { ...answer, changes }, 'model', open);
    open = '';
  } catch (error) {
    if (open) await toProposals({ op: 'withdraw', id: open }).catch(() => undefined);
    if (!run.stopped) await setOrder(id, { error: error instanceof Error && error.message ? error.message : t('writings.orders.failed') });
  } finally {
    if (working.get(id) === run) { working.delete(id); announce(); }
  }
}

/** One second look at what reads as written by a machine; the better of the two stays. */
async function polished(answer: OrderAnswer, passage: Passage, question: { system: string; user: string }): Promise<OrderAnswer> {
  if (!answer.changes.length) return answer;
  try {
    const { adviceFor } = await import('./prose');
    const advice = await adviceFor(answer.changes.map(change => ({ ...change, was: passage.pieces[change.n - 1] ?? '' })));
    if (!advice) return answer;
    const written = answer.changes.map(change => `<change n="${change.n}">\n<why>${change.why}</why>\n<text>${change.text}</text>\n</change>`).join('\n');
    const again = readAnswer(await callAi(question.system, `${question.user}\n\nYOUR ANSWER\n${written}\n\nWHAT READS AS WRITTEN BY A MACHINE\n${advice}\n\nGive the whole answer again with that corrected.`, useAiStore.getState().config), passage.pieces.length);
    const numbers = (list: readonly PieceChange[]) => list.map(change => change.n).join();
    return numbers(again.changes) === numbers(answer.changes) && again.changes.every((change, index) => !change.text === !answer.changes[index].text) ? { ...answer, changes: again.changes.map((change, index) => ({ ...change, why: change.why || answer.changes[index].why })) } : answer;
  } catch { return answer; }
}

// ---- tonight, by the family's night shift ----------------------------------

/** Nobody there to take it now: not a failure of the order, which waits and is taken along later. */
class Away extends Error {}

async function hub<T>(path: string, body: unknown): Promise<T> {
  let answer: Response;
  try { answer = await fetch(`/api/family/hub${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) }); }
  catch { throw new Away(t('writings.orders.noHub')); }
  const read = await answer.json().catch(() => null) as (T & { ok?: boolean; code?: string; error?: string; message?: string }) | null;
  if (read?.code === 'faustus_unavailable' || answer.status >= 502) throw new Away(t('writings.orders.noHub'));
  if (!answer.ok || !read || read.ok === false) throw new Error(!read ? t('writings.orders.noHub') : read.error || read.message || t('writings.orders.failed'));
  return read;
}

const ends = (text: string): string => { const words = text.split(/\s+/); return words.length <= 60 ? text : `${words.slice(0, 25).join(' ')} […] ${words.slice(-25).join(' ')}`; };

const leaving = new Set<string>();
export async function leaveForTonight(id: string): Promise<void> {
  if (leaving.has(id)) return;
  leaving.add(id);
  try {
    const { row, passage, title } = await takeOrder(id), before = row.order.tries.at(-1);
    const where = passage.whole ? '' : `\n\n${t('writings.orders.nightWhere')}\n«${ends(passage.words ?? passage.pieces.join('\n\n'))}»`;
    const instruction = `${lastWords(row)}${where}${before ? `\n\n${t('writings.orders.nightBefore')}\n«${ends(before.text)}»` : ''}`;
    const queued = await hub<{ mark?: { id?: string } }>('/api/night/queue', { uri: chapterUri(row.sourceEntityId), title, instruction });
    await setOrder(id, { when: 'tonight', waiting: true, error: undefined, mark: queued.mark?.id });
  } catch (error) { await setOrder(id, { when: 'tonight', waiting: true, mark: undefined, error: error instanceof Away ? undefined : error instanceof Error ? error.message : t('writings.orders.failed') }); }
  finally { leaving.delete(id); }
}

/** Left for tonight, and not in the night's list yet because nobody was there to take it. */
export const unsent = (row: OrderNote): boolean => row.order.when === 'tonight' && row.order.waiting && !row.order.mark && !row.order.error && !row.resolvedAt;

/** Takes to the night's list what could not be left there before. Stops at the first that finds nobody. */
export async function takeAlong(): Promise<number> {
  const rows = (await db.annotations.filter(row => isOrder(row) && unsent(row)).toArray()).filter(isOrder);
  let taken = 0;
  for (const row of rows) {
    await leaveForTonight(row.id);
    const after = await db.annotations.get(row.id);
    if (!after?.order?.mark && !after?.order?.error) break;
    taken++;
  }
  return taken;
}

/** Looks now, when the window is looked at again and every five minutes. */
export function keepTakingAlong(every = 300_000): () => void {
  let last = 0;
  const look = () => { if (Date.now() - last < 30_000) return; last = Date.now(); void takeAlong().catch(() => undefined); };
  const first = setTimeout(look, 0), clock = setInterval(look, every);
  window.addEventListener('focus', look);
  return () => { clearTimeout(first); clearInterval(clock); window.removeEventListener('focus', look); };
}

async function unmark(row: Annotation | undefined): Promise<void> {
  if (row?.order?.mark) await hub(`/api/night/queue/${encodeURIComponent(row.order.mark)}/remove`, {}).catch(() => undefined);
}

/** A proposal that arrived for an order nobody marked as answered: the night shift's, or an agent's that did it by hand. */
export async function matchProposals(rows: readonly OrderNote[], proposals: readonly Proposal[]): Promise<void> {
  const known = new Set(rows.flatMap(row => row.order.tries.map(item => item.proposal)));
  for (const row of rows) {
    if (!row.order.waiting || busy.has(row.id)) continue;
    const said = lastWords(row), found = proposals.find(proposal => !known.has(proposal.id) && proposal.status !== 'open' && proposal.changes.length > 0 && proposal.request.includes(said.slice(0, 200)) && Date.parse(proposal.created_at) >= row.createdAt - 1000);
    if (!found) continue;
    known.add(found.id);
    await setOrder(row.id, { waiting: false, error: undefined, mark: undefined, tries: [...row.order.tries, { proposal: found.id, said, text: found.changes.map(change => String(change.after ?? '')).join('\n\n').slice(0, 6000) }] });
  }
}

export async function attend(id: string, when: MarginOrder['when']): Promise<void> {
  const row = await db.annotations.get(id);
  if (when !== 'tonight') { await unmark(row); await setOrder(id, { when, mark: undefined }); }
  if (when === 'now') await attendNow(id);
  else if (when === 'tonight') await leaveForTonight(id);
}

/** Its changes are decided: the order is done, and stays with the chapter's resolved notes. */
export async function closeOrder(id: string, done: boolean): Promise<void> {
  const row = await db.annotations.get(id);
  if (row?.order && !!row.resolvedAt !== done) await db.annotations.update(id, { resolvedAt: done ? Date.now() : undefined });
}

export async function dropOrder(id: string): Promise<void> {
  stopOrder(id);
  await unmark(await db.annotations.get(id));
  await deleteAnnotation(id);
}

/** What this author has asked for before, the last first: one touch to ask again. */
export async function recentWords(projectId: string, limit = 4): Promise<string[]> {
  const rows = (await db.annotations.where('projectId').equals(projectId).toArray()).filter(isOrder).sort((a, b) => b.createdAt - a.createdAt);
  return [...new Set(rows.map(row => (row.noteBody ?? '').trim()).filter(words => words && words.length <= 60))].slice(0, limit);
}
