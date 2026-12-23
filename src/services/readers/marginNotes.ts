// The notes of a scene as they go in the margin: whose, what kind and at which words.
import { personId } from './people';
import type { SceneStep } from './plan';
import type { ReadingGroup } from './store';
import type { RoomWords } from './words';

export type NoteKind = 'felt' | 'lost' | 'doubt' | 'guess' | 'question' | 'settled' | 'skipped' | 'left' | 'comment';
export interface MarginNote {
  id: string;
  readerId: string;
  entryId: string;
  kind: NoteKind;
  paragraph: number;
  quote: string;
  /** What happens to them, after their name: «se pierde», «apostaría». */
  lead: string;
  text: string;
}

export function notesOf(view: Pick<ReadingGroup, 'book' | 'group' | 'left' | 'people'>, order: number, words: RoomWords, onlyReader: string): MarginNote[] {
  const out: MarginNote[] = [], scene = view.book.scenes[order];
  for (const { reader, steps } of view.group) {
    if (onlyReader && reader.id !== onlyReader) continue;
    const step: SceneStep | undefined = steps[order], entry = step?.entry;
    if (!entry) continue;
    const { note } = entry;
    const add = (kind: NoteKind, id: string, spot: { paragraph: number; quote: string }, lead: string, text: string) => { if (spot.paragraph >= 0) out.push({ id: `${entry.id}:${id}`, readerId: reader.id, entryId: entry.id, kind, paragraph: spot.paragraph, quote: spot.quote, lead, text }); };
    for (const mark of note.felt) add('felt', mark.id, mark, words.tones[mark.tone], mark.text);
    for (const mark of note.lost) add('lost', mark.id, mark, words.lost, mark.text);
    for (const mark of note.doubts) add('doubt', mark.id, mark, words.doubts(mark.who), mark.text);
    for (const mark of note.guesses) add('guess', mark.id, mark, words.believes[mark.sure], mark.text);
    for (const mark of note.questions) add('question', mark.id, mark, words.asks, mark.text);
    for (const mark of note.settled) {
      const had = [...entry.recall.guesses, ...entry.recall.questions].find(({ id }) => id === mark.ref);
      add('settled', `s${mark.ref}`, mark, words[mark.how], had?.text ?? '');
    }
    for (const row of note.skipped) if (row.text) add('skipped', `k${row.from}`, { paragraph: row.from, quote: '' }, row.by === 'eye' ? words.slides : words.jumps, row.text);
    if (view.left[reader.id] === scene.id) {
      const last = scene.paragraphs.at(-1)!.index;
      add('left', 'left', { paragraph: last, quote: '' }, words.leaves, note.why);
    }
  }
  for (const { commentId, name, sceneId, paragraph, quote, text } of view.people) {
    const readerId = personId(name);
    if (sceneId === scene.id && (!onlyReader || onlyReader === readerId)) out.push({ id: `comment:${commentId}`, readerId, entryId: commentId, kind: 'comment', paragraph, quote, lead: words.comments, text });
  }
  return out.sort((a, b) => a.paragraph - b.paragraph);
}

export interface Piece { text: string; italic: boolean; notes: string[]; kind?: NoteKind }
/** A paragraph cut where a mark or an italic begins or ends. */
export function piecesOf(text: string, notes: readonly MarginNote[], italics: ReadonlyArray<readonly [number, number]> = []): Piece[] {
  const ranges = notes.flatMap((note) => { const at = note.quote ? text.indexOf(note.quote) : -1; return at < 0 ? [] : [{ from: at, to: at + note.quote.length, note }]; });
  if (!ranges.length && !italics.length) return [{ text, italic: false, notes: [] }];
  const cuts = [...new Set([0, text.length, ...ranges.flatMap(({ from, to }) => [from, to]), ...italics.flatMap(([from, to]) => [Math.min(from, text.length), Math.min(to, text.length)])])].sort((a, b) => a - b);
  const rank: NoteKind[] = ['comment', 'lost', 'question', 'guess', 'doubt', 'settled', 'felt'];
  return cuts.slice(0, -1).map((from, i) => {
    const to = cuts[i + 1], here = ranges.filter((range) => range.from <= from && range.to >= to).map(({ note }) => note);
    return { text: text.slice(from, to), italic: italics.some(([a, b]) => a <= from && b >= to), notes: here.map(({ id }) => id), kind: rank.find((kind) => here.some((note) => note.kind === kind)) };
  }).filter((piece) => piece.text);
}
