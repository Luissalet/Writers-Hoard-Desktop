// One piece of the book through its passes: translated, compared with the
// original, read by somebody who has never seen it, and settled. Each pass is
// saved as it ends, so a stop or a crash loses one answer, not the work.
import { adviceFor } from '@/services/marginOrders/prose';
import type { Book } from './book';
import { briefFor, type Brief, type BriefLine } from './brief';
import { checkChapter, type Finding } from './checks';
import { baseOf } from './languages';
import { marksOf, plainOf } from './markup';
import type { Cell } from './match';
import { alternativesPrompt, contrastPrompt, draftPrompt, fillPrompt, readDoubts, readerPrompt, readFixes, readMarks, readReader, readTerms, readVerdicts, settlePrompt, type Locale, type Mark, type Prompt } from './prompts';
import { unitsOf } from './source';
import { setMarks } from './typography';
import type { Doubt, Stage } from './types';

export type Step = 'draft' | 'contrast' | 'reading' | 'settle';
export interface AskOptions { maxTokens: number; temperature: number; step: Step; signal?: AbortSignal }
export type Ask = (prompt: Prompt, options: AskOptions) => Promise<string>;

/** One sentence as a pass leaves it. */
export interface SavedLine {
  block: number;
  at: number;
  /** The original it was made from. */
  source: string;
  text?: string;
  /** Place of the sentence whose words include this one. */
  joinTo?: { block: number; at: number };
  stage: Stage;
  why?: string;
  doubts?: Doubt[];
}
export interface NewTerm { source: string; target: string; why: string }
export interface UnitHooks {
  ask: Ask;
  save: (lines: SavedLine[], terms: NewTerm[]) => Promise<void>;
  locale: Locale;
  /** Only a first version, for a quick look. */
  draftOnly?: boolean;
  onStep?: (step: Step) => void;
  signal?: AbortSignal;
}
export class StoppedError extends Error { constructor() { super('stopped'); } }
export class UnmarkedError extends Error {}

const LONGEST = 3.2;

export async function translateUnit(book: Book, writingId: string, n: number, hooks: UnitHooks): Promise<{ lines: number; changed: { contrast: number; reading: number } } | null> {
  const brief = briefFor(book, writingId, n);
  if (!brief) return null;
  const { translation } = book, { locale } = hooks;
  const wanted = brief.lines.filter((line) => line.cell.state === 'empty'), all = wanted.length === brief.lines.length;
  if (!wanted.length) return null;
  const texts = new Map<number, string>(), joined = new Map<number, number>(), touched = new Set(wanted.map((l) => l.n));
  for (const line of brief.lines) if (!touched.has(line.n) && line.cell.segment?.target) texts.set(line.n, line.cell.segment.target);

  const ask = async (prompt: Prompt, step: Step, maxTokens: number, temperature: number) => {
    if (hooks.signal?.aborted) throw new StoppedError();
    hooks.onStep?.(step);
    const answer = await hooks.ask(prompt, { maxTokens, temperature, step, signal: hooks.signal });
    if (hooks.signal?.aborted) throw new StoppedError();
    return answer;
  };
  const tidy = () => {
    const blocks = new Map<number, BriefLine[]>();
    for (const line of brief.lines) blocks.set(line.cell.block, [...(blocks.get(line.cell.block) ?? []), line]);
    for (const lines of blocks.values()) {
      const mine = lines.filter((line) => texts.has(line.n));
      setMarks(mine.map((line) => texts.get(line.n)!), translation.target, translation.charter.dialogue).forEach((text, i) => { if (touched.has(mine[i].n)) texts.set(mine[i].n, text); });
    }
  };
  const textOf = (line: BriefLine) => texts.get(line.n) ?? (joined.has(line.n) ? `(said together with ⟦${joined.get(line.n)}⟧)` : '(nothing)');
  const save = async (stage: Stage, reasons: ReadonlyMap<number, string>, doubts: ReadonlyArray<{ n: number; doubt: Doubt }> = [], terms: NewTerm[] = []) => {
    const place = (k: number) => { const line = brief.lines.find((l) => l.n === k)!; return { block: line.cell.block, at: line.cell.at }; };
    await hooks.save(brief.lines.filter((line) => touched.has(line.n) && (texts.has(line.n) || joined.has(line.n))).map((line) => {
      const found = doubts.filter((d) => (joined.get(d.n) ?? d.n) === line.n).map((d) => d.doubt), why = reasons.get(line.n);
      return {
        block: line.cell.block, at: line.cell.at, source: line.text, stage, ...(texts.has(line.n) ? { text: texts.get(line.n) } : { joinTo: place(joined.get(line.n)!) }),
        ...(why ? { why } : {}), ...(found.length ? { doubts: found } : {}),
      };
    }), terms);
  };
  /** A pass may rewrite a sentence, never empty it, blow it up or lose a note. */
  const rewrite = (marks: readonly Mark[], reasons: Map<number, string>): number => {
    let count = 0;
    for (const mark of marks) {
      const target = joined.get(mark.n) ?? mark.n, now = texts.get(target);
      if (!now || !touched.has(target) || mark.text === now) continue;
      if (joined.has(mark.n) && marks.some((m) => m.n === target)) continue;
      const lost = marksOf(now).tags.filter((tag) => tag.startsWith('x') && !marksOf(mark.text).tags.includes(tag));
      if (plainOf(mark.text).length > Math.max(60, plainOf(now).length * LONGEST)) continue;
      texts.set(target, mark.text + lost.map((tag) => `<${tag}/>`).join(''));
      if (mark.why) reasons.set(target, mark.why);
      count++;
    }
    return count;
  };
  const room = Math.min(12000, Math.max(3000, brief.unit.words * 5));

  // ---- The translation -------------------------------------------------------
  const first = await ask(all ? draftPrompt(book, brief, locale) : fillPrompt(book, brief, wanted.map((line) => ({ line })), locale), 'draft', room, 0.6);
  const take = (answer: string) => {
    const read = readMarks(answer, brief.lines.length);
    for (const [k, text] of read.texts) if (touched.has(k)) { texts.set(k, text); joined.delete(k); }
    for (const [k, head] of read.joined) if (touched.has(k) && !texts.has(k) && texts.has(head)) joined.set(k, head);
  };
  take(first);
  const left = () => wanted.filter((line) => !texts.has(line.n) && !joined.has(line.n));
  if (left().length === wanted.length) throw new UnmarkedError('The model did not return the passage with its marks.');
  const answers = [first];
  if (left().length) {
    const again = await ask(fillPrompt(book, brief, left().map((line) => ({ line })), locale), 'draft', room, 0.4);
    take(again);
    answers.push(again);
  }
  tidy();
  await save('draft', new Map(), answers.flatMap(readDoubts), answers.flatMap(readTerms));
  if (hooks.draftOnly) return { lines: wanted.length, changed: { contrast: 0, reading: 0 } };

  // ---- Against the original ----------------------------------------------------
  const contrast = await ask(contrastPrompt(book, brief, textOf, findingsOf(book, brief, texts, joined), locale), 'contrast', room, 0.2);
  const why = new Map<number, string>();
  const fixed = rewrite(readFixes(contrast), why);
  tidy();
  await save('checked', why, readDoubts(contrast));

  // ---- On its own ----------------------------------------------------------------
  // The rules know the tics of machine prose in two languages; what the original does too is the author's.
  const signs = ['en', 'es'].includes(baseOf(translation.target)) ? await adviceFor(brief.lines.filter((line) => texts.has(line.n) && touched.has(line.n)).map((line) => ({ n: line.n, text: plainOf(texts.get(line.n)!), was: plainOf(line.text) }))) : '';
  const marks = readReader(await ask(readerPrompt(book, brief, (line) => texts.get(line.n) ?? '', locale, signs), 'reading', room, 0.4)).filter((m) => texts.has(m.n) && touched.has(m.n) && m.text !== texts.get(m.n));
  const reasons = new Map<number, string>();
  let read = 0;
  if (marks.length) {
    const verdicts = readVerdicts(await ask(settlePrompt(book, brief, textOf, marks, locale), 'settle', room, 0.2));
    read = rewrite(verdicts.filter((v) => v.take !== 'current').flatMap((v): Mark[] => {
      const mark = marks.find((m) => m.n === v.n);
      return mark ? [{ ...mark, text: v.take === 'own' ? v.text : mark.text, why: mark.why || v.why }] : [];
    }), reasons);
    tidy();
  }
  await save('read', reasons);
  return { lines: wanted.length, changed: { contrast: fixed, reading: read } };
}

/** What the rules see in a piece before it is saved, by line. */
export function findingsOf(book: Book, brief: Brief, texts: ReadonlyMap<number, string>, joined: ReadonlyMap<number, number>): Array<{ n: number; finding: Finding }> {
  const cells = brief.lines.map((line): Cell => ({ ...line.cell, state: texts.has(line.n) || joined.has(line.n) ? 'done' : 'empty', segment: { id: String(line.n), role: brief.chapter.blocks[line.cell.block].role, source: line.text, target: texts.get(line.n) ?? '', ...(joined.has(line.n) ? { joined: String(joined.get(line.n)) } : {}) } }));
  return checkChapter({ translation: book.translation, blocks: brief.chapter.blocks, cells, cast: brief.chapter.cast, characters: book.characters }).map((finding) => ({ n: Number(finding.segmentId), finding }));
}

/** New versions of the sentences the author has changed, to be offered beside the ones there are. */
export async function refreshUnit(book: Book, writingId: string, n: number, hooks: Pick<UnitHooks, 'ask' | 'locale' | 'signal' | 'onStep'>): Promise<Array<{ block: number; at: number; source: string; text: string; /** It reads as it did. */ same: boolean }>> {
  const brief = briefFor(book, writingId, n);
  const wanted = brief?.lines.filter((line) => line.cell.state === 'stale' && line.cell.segment?.offer?.source !== line.text) ?? [];
  if (!brief || !wanted.length) return [];
  if (hooks.signal?.aborted) throw new StoppedError();
  hooks.onStep?.('draft');
  const answer = await hooks.ask(fillPrompt(book, brief, wanted.map((line) => ({ line, was: { source: line.cell.segment!.source, target: line.cell.segment!.target || '(it was part of the sentence before)' } })), hooks.locale), { maxTokens: 6000, temperature: 0.4, step: 'draft', signal: hooks.signal });
  if (hooks.signal?.aborted) throw new StoppedError();
  const { texts } = readMarks(answer, brief.lines.length);
  if (!wanted.some((line) => texts.has(line.n))) throw new UnmarkedError('The model did not return the sentences with their marks.');
  return wanted.flatMap((line) => {
    const answer = texts.get(line.n), text = answer && setMarks([answer], book.translation.target, book.translation.charter.dialogue)[0].trim();
    return text ? [{ block: line.cell.block, at: line.cell.at, source: line.text, text, same: text === line.cell.segment!.target }] : [];
  });
}

/** Three other ways of saying a sentence, as a doubt the author asked for. */
export async function alternativesFor(book: Book, writingId: string, segmentId: string, wish: string, hooks: Pick<UnitHooks, 'ask' | 'locale' | 'signal'>): Promise<Doubt | null> {
  const chapter = book.chapters.find((c) => c.writing.id === writingId), cell = chapter?.cells.find((c) => c.segment?.id === segmentId);
  const unit = chapter && cell && unitsOf(chapter.blocks).find((u) => u.blocks.some((b) => b.index === cell.block)), brief = unit && briefFor(book, writingId, unit.n);
  const line = brief?.lines.find((l) => l.cell.segment?.id === segmentId);
  if (!brief || !line) return null;
  const answer = await hooks.ask(alternativesPrompt(book, brief, line, (l) => l.cell.segment?.target || '…', wish, hooks.locale), { maxTokens: 3000, temperature: 0.9, step: 'draft', signal: hooks.signal });
  const found = readDoubts(answer)[0]?.doubt;
  if (!found) throw new UnmarkedError('The model gave no other version.');
  const { target, charter } = book.translation;
  return { ...found, kind: 'other', options: found.options.map((o) => ({ ...o, text: setMarks([o.text], target, charter.dialogue)[0] })).filter((o) => o.text !== line.cell.segment?.target) };
}
