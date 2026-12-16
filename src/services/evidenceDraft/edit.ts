// Evidence drafts — reading the received sections of a chapter and working on them:
// what is still as delivered, what the author changed, what waits, and the order.

import { createWritingEditor } from '@/services/aiBridge/tools/editorialDocument';
import { updateWritingAtVersion } from '@/engines/writings/operations';
import { takeSnapshot } from '@/engines/writings/snapshots';
import { db } from '@/db';
import type { Writing } from '@/types';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import { countWords } from '@/utils/text';
import { blockOrder, blockRange, findCitation, findPart, isEdited, moveBlock, partMark, replaceWords, wordsOf } from './document';
import { DeliveryProblem, type EvidenceBlock, type EvidenceBlockCitation, type EvidenceDraft, type FamilyRef } from './types';

export interface PartView { id: string; kind: 'text' | 'figure'; state: 'delivered' | 'edited' | 'removed'; words: string; pending?: string; file?: FamilyRef }
export interface CitationView extends EvidenceBlockCitation { present: boolean }
export interface BlockView {
  id: string; key: string; heading: string; origin: FamilyRef; receivedAt: number;
  present: boolean; parts: PartView[]; citations: CitationView[]; opening: string;
}

/** The sections in the order they are in the chapter now. Pass the editor's text to see unsaved edits too. */
export function viewDraft(writing: Pick<Writing, 'content' | 'evidenceDraft'>, content = writing.content): BlockView[] {
  const blocks = writing.evidenceDraft?.blocks ?? [];
  if (!blocks.length) return [];
  const editor = createWritingEditor(content);
  try {
    const { doc } = editor.state;
    return blockOrder(doc, blocks).map(block => {
      const parts = block.parts.map((part): PartView => {
        const found = findPart(doc, block, part);
        return {
          id: part.id, kind: part.kind, state: !found ? 'removed' : isEdited(found, part) ? 'edited' : 'delivered', words: found ? wordsOf(found.node) : part.text ?? '',
          ...(part.pending && found ? { pending: part.pending.text } : {}), ...(part.file ? { file: part.file } : {}),
        };
      });
      return {
        id: block.id, key: block.key, heading: block.heading || block.key, origin: block.origin, receivedAt: block.receivedAt,
        present: parts.some(part => part.state !== 'removed'), parts, opening: parts.find(part => part.kind === 'text' && part.state !== 'removed' && part.words)?.words ?? '',
        citations: block.citations.map(citation => ({ ...citation, present: findCitation(doc, citation.id) !== null })),
      };
    });
  } finally { editor.destroy(); }
}

export interface EvidenceEdit { writing: Writing; before: Pick<Writing, 'content' | 'wordCount' | 'evidenceDraft'>; changed: boolean }

async function edit(writingId: string, work: (editor: ReturnType<typeof createWritingEditor>, draft: EvidenceDraft, pick: (id: string) => EvidenceBlock) => boolean, expectedVersion?: number): Promise<EvidenceEdit> {
  const writing = await db.writings.get(writingId);
  if (!writing?.evidenceDraft?.blocks.length) throw new DeliveryProblem('no_sections');
  if (expectedVersion !== undefined && expectedVersion !== writing.updatedAt) throw new DeliveryProblem('writing_changed', true);
  const before = { content: writing.content, wordCount: writing.wordCount, evidenceDraft: writing.evidenceDraft };
  const draft = structuredClone(writing.evidenceDraft);
  const editor = createWritingEditor(writing.content);
  let content: string;
  let changed: boolean;
  try {
    changed = work(editor, draft, id => { const block = draft.blocks.find(item => item.id === id || item.key === id); if (!block) throw new DeliveryProblem('section_missing'); return block; });
    content = sanitizeRichHtml(editor.getHTML());
  } finally { editor.destroy(); }
  if (!changed) return { writing, before, changed };
  await takeSnapshot(writing, 'manual');
  await updateWritingAtVersion(writingId, { content, wordCount: countWords(content), evidenceDraft: draft }, writing.updatedAt);
  return { writing: (await db.writings.get(writingId))!, before, changed };
}

/** Put a section before another one, or at the end. Its citations, figures and added paragraphs go with it. */
export function moveSection(writingId: string, section: string, before: string | null, expectedVersion?: number): Promise<EvidenceEdit> {
  return edit(writingId, (editor, draft, pick) => {
    const moving = pick(section), next = before ? pick(before) : null;
    if (next?.id === moving.id) return false;
    if (!blockRange(editor.state.doc, moving, draft.blocks)) throw new DeliveryProblem('section_removed');
    return moveBlock(editor, moving, next, draft.blocks);
  }, expectedVersion);
}

/** Take the newer wording that arrived for paragraphs the author had edited (one part, or every one of the section). */
export function takePending(writingId: string, section: string, partId?: string, expectedVersion?: number): Promise<EvidenceEdit> {
  return edit(writingId, (editor, _draft, pick) => {
    const block = pick(section);
    const quotes = new Map(block.citations.map(item => [item.id, { excerpt: item.excerpt }]));
    let changed = false;
    for (const part of block.parts.filter(item => item.pending && (!partId || item.id === partId))) {
      const found = findPart(editor.state.doc, block, part);
      if (!found) continue;
      replaceWords(editor, found, part.pending!.html, partMark(block, part), quotes);
      const now = findPart(editor.state.doc, block, part);
      part.text = now ? wordsOf(now.node) : part.pending!.text;
      delete part.pending;
      changed = true;
    }
    return changed;
  }, expectedVersion);
}

/** Keep the author's words for good: the newer wording stops waiting. */
export function dropPending(writingId: string, section: string, partId?: string, expectedVersion?: number): Promise<EvidenceEdit> {
  return edit(writingId, (_editor, _draft, pick) => {
    let changed = false;
    for (const part of pick(section).parts.filter(item => item.pending && (!partId || item.id === partId))) { delete part.pending; changed = true; }
    return changed;
  }, expectedVersion);
}
