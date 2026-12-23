// The manuscript and its translation side by side, ready to be read by the
// runner, the checks, the bridge and the screen. Pure over what it is given.
import type { DialogueLine, VoiceCharacter } from '@/engines/writings/voice/dialogue';
import type { VoiceProfile } from '@/engines/writings/voice/profile';
import type { CodexEntry, Project, Writing } from '@/types';
import { castOf, type ChapterCast } from './cast';
import { checkChapter, echoKey, type Finding } from './checks';
import { plainOf } from './markup';
import { lineUp, type Cell } from './match';
import { readBlocks, type SourceBlock } from './source';
import { termsIn } from './terms';
import type { TranslatedChapter, Translation } from './types';

export interface BookChapter { writing: Writing; blocks: SourceBlock[]; cells: Cell[]; row?: TranslatedChapter; cast: ChapterCast }
export interface Book {
  project: Project;
  translation: Translation;
  chapters: BookChapter[];
  characters: VoiceCharacter[];
  names: Record<string, string>;
  codex: CodexEntry[];
}

export interface VoiceFacts { characters: VoiceCharacter[]; profiles: VoiceProfile[]; lines: DialogueLine[]; descriptions: Record<string, string> }

export function chapterOf(writing: Writing, row: TranslatedChapter | undefined, translation: Pick<Translation, 'source'>, characters: readonly VoiceCharacter[], narratorId?: string): BookChapter {
  const blocks = readBlocks(writing, translation.source);
  return { writing, blocks, row, cells: lineUp(blocks, row?.segments ?? []), cast: castOf(blocks, writing, characters, narratorId) };
}

/** Every repeated sentence of the book with the renderings it has. */
export function echoesOf(chapters: ReadonlyArray<Pick<BookChapter, 'cells'>>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const { cells } of chapters) for (const { state, segment, sentence } of cells) {
    if (state !== 'done' || !segment?.target) continue;
    const key = echoKey(sentence!.text);
    if (key) out.set(key, (out.get(key) ?? new Set()).add(plainOf(segment.target)));
  }
  for (const [key, texts] of out) if (texts.size < 2) out.delete(key);
  return out;
}

const checked = new WeakMap<object, { stamp: string; findings: Finding[] }>();
/** What the rules see, chapter by chapter; a chapter nothing touched is not read again. */
export function checkBook(book: Book, only?: string): Map<string, Finding[]> {
  const echoes = echoesOf(book.chapters), { translation } = book;
  const stamp = JSON.stringify([translation.target, translation.charter.dialogue, translation.terms.map((t) => [t.id, t.source, t.forms, t.target, t.accepts, t.kind]), [...echoes].map(([key, texts]) => [key, [...texts]])]);
  return new Map(book.chapters.filter((c) => !only || c.writing.id === only).map((c) => {
    const known = checked.get(c.cells);
    if (known?.stamp === stamp) return [c.writing.id, known.findings];
    const findings = checkChapter({ translation, blocks: c.blocks, cells: c.cells, cast: c.cast, characters: book.characters, echoes });
    checked.set(c.cells, { stamp, findings });
    return [c.writing.id, findings];
  }));
}

const counted = new WeakMap<object, { stamp: string; times: Map<string, number> }>();
/** How many sentences of the original each decided word is in. */
export function countTerms(book: Pick<Book, 'translation' | 'chapters'>): Map<string, number> {
  const { terms, source } = book.translation, stamp = JSON.stringify(terms.map((t) => [t.id, t.source, t.forms, t.kind])), sum = new Map<string, number>();
  for (const { blocks } of book.chapters) {
    let known = counted.get(blocks);
    if (known?.stamp !== stamp) {
      const times = new Map<string, number>();
      for (const block of blocks) for (const sentence of block.sentences) for (const { term } of termsIn(sentence.plain, terms, source)) times.set(term.id, (times.get(term.id) ?? 0) + 1);
      counted.set(blocks, known = { stamp, times });
    }
    for (const [id, n] of known.times) sum.set(id, (sum.get(id) ?? 0) + n);
  }
  return sum;
}

export interface Progress { total: number; done: number; stale: number; /** Of those, the ones nobody has offered a new version of. */ waiting: number; empty: number; gone: number; offers: number; doubts: number; words: number; wordsDone: number }
const words = (text: string) => (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;
export function progressOf(cells: readonly Cell[]): Progress {
  const out: Progress = { total: 0, done: 0, stale: 0, waiting: 0, empty: 0, gone: 0, offers: 0, doubts: 0, words: 0, wordsDone: 0 };
  for (const { state, segment, sentence } of cells) {
    if (segment?.offer) out.offers++;
    if (state === 'gone') { out.gone++; continue; }
    const count = words(sentence!.plain);
    out.total++; out.words += count; out[state]++;
    if (state === 'stale' && segment?.offer?.source === undefined) out.waiting++;
    if (state !== 'empty') out.wordsDone += count;
    out.doubts += segment?.doubts?.filter((d) => !d.settled).length ?? 0;
  }
  return out;
}
export const sumProgress = (list: readonly Progress[]): Progress => list.reduce((sum, p) => Object.fromEntries(Object.entries(sum).map(([key, value]) => [key, value + p[key as keyof Progress]])) as unknown as Progress, progressOf([]));
