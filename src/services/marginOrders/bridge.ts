import { db } from '@/db';
import { BridgeError, optString, requireString, resolveProjectId, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { authorContext } from '@/services/ghostText/ghostTextService';
import { loadProposalDocument } from '@/services/proposals/documents';
import { readEmphasis } from '@/engines/writings/proposals/emphasis';
import { answerOrder, attend, isOrder, lastWords, leaveOrder, takeOrder, type OrderNote } from './orders';
import { around, type PieceChange } from './passage';
import { adviceFor } from './prose';

async function told(row: OrderNote) {
  const chapter = await db.writings.get(row.sourceEntityId), base = { id: row.id, writingId: row.sourceEntityId, chapter: chapter?.title ?? '', words: lastWords(row), when: row.order.when, waiting: row.order.waiting, createdAt: new Date(row.createdAt).toISOString() };
  const tried = row.order.tries.map(turn => ({ said: turn.said, text: turn.text, proposal: turn.proposal || undefined }));
  try {
    const { passage } = await takeOrder(row.id), near = around(passage, 1200, 600), { notes, style } = await authorContext(row.projectId, passage.pieces.join('\n\n'));
    return { ...base, passage: passage.pieces.map((text, index) => ({ n: index + 1, text })), about: passage.words ?? undefined, before: near.before || undefined, after: near.after || undefined, cards: notes.length ? notes : undefined, style: style || undefined, tried: tried.length ? tried : undefined };
  } catch (error) { return { ...base, problem: error instanceof Error ? error.message : String(error) }; }
}

/** How many times each order has gone back to be corrected. */
const checked = new Map<string, number>(), MOST_ROUNDS = 2;

export const MARGIN_ORDER_HANDLERS = {
  async wh_margin_orders(args: ToolArgs) {
    const writingId = optString(args, 'writingId'), all = args.all === true;
    const rows = (writingId ? await db.annotations.where('[sourceEngineId+sourceEntityId]').equals(['writings', writingId]).toArray() : await db.annotations.where('projectId').equals(resolveProjectId(args)).toArray())
      .filter(isOrder).filter(row => !row.eraId && !row.resolvedAt && (all || row.order.waiting)).sort((a, b) => Number(b.order.waiting) - Number(a.order.waiting) || a.createdAt - b.createdAt).slice(0, 25);
    return { orders: await Promise.all(rows.map(told)) };
  },
  async wh_margin_order_answer(args: ToolArgs) {
    const id = requireString(args, 'id'), changes = (Array.isArray(args.changes) ? args.changes : []) as PieceChange[], note = optString(args, 'note') ?? '';
    if (!changes.length && !note.trim()) throw new BridgeError('bad-args', 'Give the paragraphs that change, or a note.');
    let taken;
    try { taken = await takeOrder(id); } catch (error) { throw new BridgeError('not-found', error instanceof Error ? error.message : String(error)); }
    const beyond = changes.find(change => !Number.isInteger(change.n) || change.n < 1 || change.n > taken.passage.pieces.length);
    if (beyond) throw new BridgeError('bad-args', `The passage has ${taken.passage.pieces.length} paragraphs: there is no number ${beyond.n}.`);
    // Before it reaches the author: what reads as written by a machine goes back to whoever wrote it, twice at most.
    const rounds = checked.get(id) ?? 0, advice = args.asIs === true || rounds >= MOST_ROUNDS ? '' : await adviceFor(changes.map(change => ({ n: change.n, text: String(change.text ?? ''), was: taken.passage.pieces[change.n - 1] ?? '' }))).catch(() => '');
    if (advice) { checked.set(id, rounds + 1); return { id, delivered: false, correct: advice, then: rounds + 1 < MOST_ROUNDS ? 'Correct those places and call this again with every paragraph that changes.' : 'Correct those places and call this again: it will be delivered as it comes.' }; }
    checked.delete(id);
    const made = await answerOrder(taken, { changes: changes.map(change => ({ n: change.n, text: String(change.text ?? ''), why: String(change.why ?? '') })), note }, optString(args, 'agent') ?? 'agent');
    return { id, table: 'annotations', entityId: id, projectId: taken.row.projectId, ...made };
  },
  async wh_margin_order_add(args: ToolArgs) {
    const writingId = requireString(args, 'writingId'), words = requireString(args, 'words'), quote = optString(args, 'quote'), when = args.when === 'now' || args.when === 'tonight' ? args.when : 'later';
    const row = await db.writings.get(writingId), chapter = await loadProposalDocument('writing', writingId);
    if (!row || !chapter) throw new BridgeError('not-found', 'There is no such chapter.');
    const body = String(chapter.text).split('\n\n').map(piece => readEmphasis(piece).text).join('\n'), wanted = quote?.replace(/\n{2,}/g, '\n').trim(), at = wanted ? body.indexOf(wanted) : -1;
    if (wanted && at < 0) throw new BridgeError('not-found', 'The quoted passage is not in the chapter: copy it exactly.');
    const id = await leaveOrder({ projectId: row.projectId, writingId, words, when, fromBridge: true, anchor: wanted ? { type: 'text_range', start: at, end: at + wanted.length, selectedText: wanted, contextBefore: body.slice(Math.max(0, at - 40), at), contextAfter: body.slice(at + wanted.length, at + wanted.length + 40) } : { type: 'entity' } });
    // The answer takes its time and arrives as a proposal: nobody waits for it here.
    if (when !== 'later') void attend(id, when);
    return { id, table: 'annotations', entityId: id, projectId: row.projectId, when };
  },
};
