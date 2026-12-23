// What people of flesh and blood wrote about the book, at its place in the text
// of now: it goes in the same margin as the notes of the readers.
import { resolveAnchor, type AnchorMatch } from '@/services/betaReading/anchor';
import { normalizeText } from '@/services/betaReading/text';
import type { BetaCommentRow } from '@/services/betaReading/types';
import type { StoryBook } from '@/services/upTo';

const PERSON = 'person:';
export const personId = (name: string): string => PERSON + name;
export const isPerson = (readerId: string): boolean => readerId.startsWith(PERSON);
/** The name behind a note, whether somebody made up wrote it or not. */
export const nameOf = (readers: ReadonlyArray<{ id: string; name: string }>, readerId: string): string => (isPerson(readerId) ? readerId.slice(PERSON.length) : readers.find(({ id }) => id === readerId)?.name ?? '');

export interface PersonComment { commentId: string; name: string; writingId: string; sceneId: string; paragraph: number; quote: string; text: string }

const known = new Map<string, { of: string; match: AnchorMatch }>();
/** The comments still open whose place is in the book, in its order. */
export function peopleOf(book: StoryBook, comments: readonly BetaCommentRow[]): PersonComment[] {
  const chapters = new Map<string, Array<{ sceneId: string; index: number; text: string }>>();
  for (const scene of book.scenes) chapters.set(scene.writingId, [...(chapters.get(scene.writingId) ?? []), ...scene.paragraphs.map(({ index, text }) => ({ sceneId: scene.id, index, text: normalizeText(text) }))]);
  return comments.flatMap((comment): PersonComment[] => {
    const lines = chapters.get(comment.writingId);
    if (comment.resolved || !lines?.length || !comment.text.trim()) return [];
    const mine = { commentId: comment.id, name: comment.reader, writingId: comment.writingId, text: comment.text.trim() };
    // About the chapter as a whole: where it begins.
    if (!comment.anchor.quote) return [{ ...mine, sceneId: lines[0].sceneId, paragraph: lines[0].index, quote: '' }];
    const of = lines.map(({ text }) => text).join('\n');
    let found = known.get(comment.id);
    if (found?.of !== of) { found = { of, match: resolveAnchor(lines.map(({ text }) => text), comment.anchor) }; known.set(comment.id, found); }
    const { paragraph, start, end } = found.match, line = paragraph === null ? undefined : lines[paragraph];
    return line ? [{ ...mine, sceneId: line.sceneId, paragraph: line.index, quote: start === null || end === null ? '' : line.text.slice(start, end) }] : [];
  }).sort((a, b) => a.paragraph - b.paragraph);
}
