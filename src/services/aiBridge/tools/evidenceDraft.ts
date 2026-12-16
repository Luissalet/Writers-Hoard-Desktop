// AI bridge — sections received with their sources (draft_from_evidence and
// what the author and an agent do with them afterwards). The work is in
// services/evidenceDraft, shared with the panel beside the chapter.

import { dropPending, moveSection, takePending, viewDraft, type EvidenceEdit } from '@/services/evidenceDraft/edit';
import { deliveryStatus, receiveEvidenceDraft } from '@/services/evidenceDraft/receive';
import { sendChapter } from '@/services/evidenceDraft/send';
import { DeliveryProblem } from '@/services/evidenceDraft/types';
import { writingForEditorial } from './editorialDocument';
import { BridgeError, optNumber, optString, requireString, withAudit, type ToolArgs } from './shared';

async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); } catch (error) {
    if (error instanceof DeliveryProblem) throw new BridgeError(error.code === 'writing_changed' ? 'conflict' : error.retryable ? 'unavailable' : 'bad-args', `The chapter could not be handled: ${error.code}.`);
    throw error;
  }
}

/** `undefined` fields are named in `__absent`, so undo takes them away again. */
const recorded = (before: EvidenceEdit['before']): Record<string, unknown> => ({ ...before, ...(before.evidenceDraft ? {} : { __absent: ['evidenceDraft'] }) });

async function draftFromEvidence(args: ToolArgs): Promise<unknown> {
  const { reply, change } = await receiveEvidenceDraft(args);
  if (!change) return reply;
  const what = change.created ? 'received a chapter' : 'renewed a chapter';
  return withAudit(reply, change.created
    ? { projectId: change.projectId, entityId: change.writingId, entityIds: [change.writingId, ...change.sourceIds], table: 'writings', kind: 'create', summary: `${what} with its sources` }
    : { projectId: change.projectId, entityId: change.writingId, table: 'writings', kind: 'update', before: recorded(change.before!), summary: `${what} with its sources` });
}

async function getEvidenceDraft(args: ToolArgs): Promise<unknown> {
  const writing = await writingForEditorial(args, false);
  return { id: writing.id, projectId: writing.projectId, title: writing.title, updatedAt: writing.updatedAt, sections: viewDraft(writing), sent: writing.familySent ?? [] };
}

async function editEvidenceDraft(args: ToolArgs): Promise<unknown> {
  const writing = await writingForEditorial(args, true);
  const section = requireString(args, 'section'), part = optString(args, 'part'), version = optNumber(args, 'expectedUpdatedAt');
  const result = await guarded(() => args.action === 'move' ? moveSection(writing.id, section, optString(args, 'before') ?? null, version)
    : args.action === 'take' ? takePending(writing.id, section, part, version)
    : args.action === 'keep' ? dropPending(writing.id, section, part, version)
    : Promise.reject(new BridgeError('bad-args', 'action is move, take or keep.')));
  const answer = { id: writing.id, changed: result.changed, updatedAt: result.writing.updatedAt, sections: viewDraft(result.writing) };
  return result.changed ? withAudit(answer, { projectId: writing.projectId, entityId: writing.id, table: 'writings', kind: 'update', before: recorded(result.before), summary: `${String(args.action)} received section` }) : answer;
}

async function sendChapterTool(args: ToolArgs): Promise<unknown> {
  const writing = await writingForEditorial(args, false);
  const destination = args.destination;
  if (destination !== 'cicero' && destination !== 'kafka') throw new BridgeError('bad-args', 'destination is cicero or kafka.');
  const sent = await guarded(() => sendChapter(writing.id, { destination, title: optString(args, 'title'), atlasProject: optString(args, 'atlasProject'), dossier: optString(args, 'dossier'), newDossier: optString(args, 'newDossier') }));
  if (sent.status === 'failed') throw new BridgeError('tool-error', `${destination} did not take the chapter: ${sent.code ?? 'refused'}.`);
  return withAudit({ ...sent, writing: { id: writing.id, title: writing.title } }, { projectId: writing.projectId, summary: `sent chapter "${writing.title}" to ${destination}` });
}

export const EVIDENCE_DRAFT_HANDLERS = {
  draft_from_evidence: draftFromEvidence,
  family_delivery_get: (args: ToolArgs): Promise<unknown> => deliveryStatus(requireString(args, 'request_id')),
  wh_get_evidence_draft: getEvidenceDraft,
  wh_edit_evidence_draft: editEvidenceDraft,
  wh_send_chapter: sendChapterTool,
};
