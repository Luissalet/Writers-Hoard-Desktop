// From the rehearsal to the chapter: each paragraph goes in as a proposed
// change, after the paragraph the scene went on from, to be kept or thrown away
// one by one like any other change in the text.
import { mapManuscript } from '@/engines/writings/voice/navigation';
import { proposeRevision } from '@/engines/writings/revisions';
import type { Draft, DraftParagraph, Rehearsal } from '@/engines/writings/rehearsal/types';
import { createWritingEditor } from '@/services/aiBridge/tools/editorialDocument';
import { eraWritingOperations } from '@/services/worldEras/writings';
import { countWords } from '@/utils/text';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import { findSpot } from './brief';

export type ChapterTrouble = 'gone' | 'moved' | 'place';
export class ToChapterError extends Error {
  readonly code: ChapterTrouble;
  constructor(code: ChapterTrouble, message: string) { super(message); this.name = 'ToChapterError'; this.code = code; }
}

export const REVISION_SOURCE = 'rehearsal';

export interface SentToChapter {
  projectId: string;
  writingId: string;
  title: string;
  eraId?: string;
  /** One change per paragraph. */
  revisionIds: string[];
  updatedAt?: number;
  before: { content: string; wordCount: number };
}

/** Put paragraphs into a chapter's document as proposals. Returns the new text and the changes, without saving anything. */
export function proposeParagraphs(content: string, spot: Rehearsal['spot'], paragraphs: readonly string[], author: string): { content: string; ids: string[] } {
  const editor = createWritingEditor(content);
  try {
    const map = mapManuscript(editor.state.doc), written = map.paragraphs.filter(({ text }) => text), index = findSpot(map.paragraphs.map(({ text }) => text), spot), after = map.paragraphs[index];
    let end = written.length && after?.text ? map.positions[after.offset + after.text.length - 1] + 1 : 1;
    const ids: string[] = [];
    for (const [k, text] of paragraphs.entries()) {
      // The page's own words lend nothing but their paragraph: an italic that ends there does not run on.
      editor.view.dispatch(editor.state.tr.setStoredMarks([]));
      const result = proposeRevision(editor, { from: end, to: end, text: !written.length && k === 0 ? text : `\n${text}`, author, source: REVISION_SOURCE });
      if (!result.ok) throw new ToChapterError('place', result.message ?? 'The scene does not fit there.');
      ids.push(...result.ids);
      end = editor.state.selection.to;
    }
    return { content: sanitizeRichHtml(editor.getHTML()), ids };
  } finally { editor.destroy(); }
}

export async function toChapter(rehearsal: Rehearsal, paragraphs: readonly string[]): Promise<SentToChapter> {
  const { projectId, writingId, eraId, spot, setup } = rehearsal, ops = eraWritingOperations({ projectId, eraId }), writing = await ops.getWriting(writingId);
  if (!writing) throw new ToChapterError('gone', 'That chapter is not there any more.');
  const text = paragraphs.map((paragraph) => paragraph.trim()).filter(Boolean), { content, ids } = proposeParagraphs(writing.content, spot, text, setup.lang === 'es' ? 'Ensayo' : 'Rehearsal');
  const saved = await ops.replaceWritingWithSnapshot(writing.id, { content, wordCount: countWords(content) }, writing.updatedAt);
  if (saved.status === 'gone') throw new ToChapterError('gone', 'That chapter is not there any more.');
  if (saved.status !== 'applied') throw new ToChapterError('moved', 'The chapter changed meanwhile.');
  return { projectId, writingId, title: writing.title, ...(eraId ? { eraId } : {}), revisionIds: ids, updatedAt: saved.version, before: { content: writing.content, wordCount: writing.wordCount } };
}

/** The version of a draft on show, with the paragraphs the author has not thrown away. */
export const draftParagraphs = (draft: Draft, out: ReadonlySet<number> = new Set()): DraftParagraph[] => draft.paragraphs.filter((_, index) => !out.has(index));
