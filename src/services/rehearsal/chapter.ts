// From the rehearsal to the chapter: the pages go in as a proposal, after the
// paragraph the scene went on from, and stay apart from the text until the
// author keeps them. Where there are no proposals (the web build, a chapter of
// another era) they go in as tracked insertions, one per paragraph.
import { chapterPlainText } from '@/engines/writings/proposals/chapterText';
import { PARAGRAPH_BREAK } from '@/engines/writings/proposals/textMap';
import { mapManuscript } from '@/engines/writings/voice/navigation';
import { proposeRevision } from '@/engines/writings/revisions';
import type { Rehearsal } from '@/engines/writings/rehearsal/types';
import { createWritingEditor } from '@/services/aiBridge/tools/editorialDocument';
import { proposalStore } from '@/services/proposals/store';
import type { Proposal, ProposalAnchor, ProposalRequest } from '@/services/proposals/protocol';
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

const AROUND = 60;
/** The end of the paragraph the scene goes on from, as a place in the chapter's text that is found again by what is around it. */
export function anchorAfter(text: string, spot: Rehearsal['spot']): ProposalAnchor {
  const blocks: Array<{ text: string; end: number }> = [];
  let at = 0;
  for (const block of text.split(PARAGRAPH_BREAK)) { blocks.push({ text: block, end: at + block.length }); at += block.length + PARAGRAPH_BREAK.length; }
  const written = blocks.filter((block) => block.text.trim()), place = written[findSpot(written.map((block) => block.text), spot)]?.end ?? text.length;
  return { quote: '', prefix: text.slice(Math.max(0, place - AROUND), place), suffix: text.slice(place, place + AROUND), start: place };
}

export type Sent = { kind: 'proposal'; id: string; projectId: string; writingId: string; title: string } | ({ kind: 'revisions' } & SentToChapter);

/** Take the pages to the chapter for the author to decide there. */
export async function sendToChapter(rehearsal: Rehearsal, paragraphs: readonly string[]): Promise<Sent> {
  const { projectId, writingId, eraId, setup, spot, takes, active, title } = rehearsal, es = setup.lang === 'es';
  const port = typeof window === 'undefined' ? undefined : window.electronAPI?.proposals;
  if (!port || eraId) return { kind: 'revisions', ...await toChapter(rehearsal, paragraphs) };
  const writing = await eraWritingOperations({ projectId }).getWriting(writingId);
  if (!writing) throw new ToChapterError('gone', 'That chapter is not there any more.');
  const text = chapterPlainText(writing.content), pages = paragraphs.map((paragraph) => paragraph.trim()).filter(Boolean).join(PARAGRAPH_BREAK), take = takes.find(({ id }) => id === (rehearsal.draft?.takeId ?? active))?.name ?? '';
  const uri = `hoard://writer/writing/${encodeURIComponent(writingId)}`, asked = [title, take.toLocaleLowerCase(setup.lang)].filter(Boolean).join(', ');
  type Answer = { ok?: boolean; error?: string; id?: string; proposal?: Proposal | string };
  const call = async (request: ProposalRequest): Promise<Answer> => { const answer = await port.call(request) as Answer; if (answer.ok === false) throw new ToChapterError('place', answer.error ?? 'The scene does not fit there.'); return answer; };
  const opened = await call({ op: 'open', uri, title: writing.title, agent: 'rehearsal', request: asked }), id = typeof opened.proposal === 'string' ? opened.proposal : opened.proposal?.id ?? opened.id;
  if (!id) throw new ToChapterError('place', 'The scene does not fit there.');
  try {
    const reason = es ? `La escena de ${asked}` : `The scene from ${asked}`;
    await call({ op: 'add', id, changes: [text.trim() ? { path: 'text', anchor: anchorAfter(text, spot), after: PARAGRAPH_BREAK + pages, reason } : { path: 'text', after: pages, reason }] });
    await call({ op: 'ready', id, summary: asked });
  } catch (error) { await port.call({ op: 'withdraw', id }).catch(() => undefined); throw error; }
  void proposalStore(uri).refresh();
  return { kind: 'proposal', id, projectId, writingId, title: writing.title };
}
