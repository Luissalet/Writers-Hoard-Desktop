// What a translator needs in front of them for one piece of the book: the
// letter, the words already decided, who talks to whom and how, what was just
// translated, and where the book has said this before.
import type { Book, BookChapter } from './book';
import { echoKey } from './checks';
import { languageName } from './languages';
import { plainOf } from './markup';
import type { Cell } from './match';
import { unitsOf, type Unit } from './source';
import { findForms, termsIn } from './terms';
import type { AddressForm, Term } from './types';

export interface BriefLine {
  n: number;
  cell: Cell;
  /** The original, with its light marks. */
  text: string;
  /** First sentence of its paragraph. */
  opens: boolean;
  speaker?: string;
  to?: string;
  sure?: boolean;
  form?: AddressForm;
}
export interface Brief {
  chapter: BookChapter;
  unit: Unit;
  units: number;
  lines: BriefLine[];
  terms: Term[];
  people: string[];
  before: { source: string; target: string };
  after: string;
  echoes: Array<{ source: string; target: string }>;
}

const tail = (text: string, words: number) => { const list = text.split(/(?<=\s)/); return list.length > words ? `…${list.slice(-words).join('')}` : text; };
const head = (text: string, words: number) => { const list = text.split(/(?<=\s)/); return list.length > words ? `${list.slice(0, words).join('')}…` : text; };

/** Paragraphs of a chapter in the other language, as far as they go. */
function translated(chapter: BookChapter, until: number): string {
  const rows = new Map<number, string>();
  for (const cell of chapter.cells) if (cell.state !== 'gone' && cell.block < until && chapter.blocks[cell.block].role === 'text' && cell.segment?.target) rows.set(cell.block, `${rows.get(cell.block) ?? ''} ${plainOf(cell.segment.target)}`.trim());
  return [...rows.values()].join('\n\n');
}

const GRAM = 5;
const gramsOf = (text: string): string[] => { const list = plainOf(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []; return list.slice(0, Math.max(0, list.length - GRAM + 1)).map((_, i) => list.slice(i, i + GRAM).join(' ')); };

/** Sentences of the book already translated that say the same, or a good part of it. */
function echoesFor(book: Book, lines: readonly BriefLine[]): Brief['echoes'] {
  const wanted = new Set(lines.flatMap((l) => gramsOf(l.text))), keys = new Set(lines.flatMap((l) => echoKey(l.text) ?? []));
  const mine = new Set(lines.map((l) => l.cell));
  const found: Array<{ source: string; target: string; weight: number }> = [];
  if (wanted.size || keys.size) for (const { cells } of book.chapters) for (const cell of cells) {
    if (cell.state !== 'done' || !cell.segment?.target || mine.has(cell)) continue;
    const key = echoKey(cell.segment.source), weight = key && keys.has(key) ? 100 : gramsOf(cell.segment.source).filter((gram) => wanted.has(gram)).length;
    if (weight) found.push({ source: plainOf(cell.segment.source), target: plainOf(cell.segment.target), weight });
  }
  const seen = new Set<string>();
  return found.sort((a, b) => b.weight - a.weight).filter((row) => !seen.has(row.source) && seen.add(row.source)).slice(0, 8).map(({ source, target }) => ({ source, target }));
}

export function briefFor(book: Book, writingId: string, n: number): Brief | null {
  const at = book.chapters.findIndex((c) => c.writing.id === writingId), chapter = book.chapters[at];
  const units = chapter ? unitsOf(chapter.blocks) : [], unit = units.find((u) => u.n === n);
  if (!chapter || !unit) return null;
  const body = chapter.blocks.filter((b) => b.role === 'text'), inUnit = new Set(unit.blocks.map((b) => b.index));
  const firstParagraph = Math.max(0, body.findIndex((b) => inUnit.has(b.index)));
  const order = new Map(book.chapters.map((c, i) => [c.writing.id, i]));
  const formOf = (from: string, to: string): AddressForm | undefined => book.translation.charter.address.find((a) => a.from === from && a.to === to)?.stages
    .filter((s) => { const i = order.get(s.writingId); return i !== undefined && (i < at || (i === at && s.paragraph <= firstParagraph + unit.blocks.length)); }).at(-1)?.form;
  const lines = chapter.cells.filter((cell) => cell.state !== 'gone' && inUnit.has(cell.block)).map((cell, i): BriefLine => {
    const cast = chapter.cast.of(cell.block, cell.at), form = cast.speakerId && cast.toId ? formOf(cast.speakerId, cast.toId) : undefined;
    return {
      n: i + 1, cell, text: cell.sentence!.text, opens: cell.at === 0,
      ...(cast.kind !== 'narration' && cast.speakerId ? { speaker: cast.speakerId, sure: cast.sure } : {}), ...(cast.toId ? { to: cast.toId } : {}), ...(form ? { form } : {}),
    };
  });
  const text = unit.blocks.map((b) => b.plain).join('\n'), firstBlock = unit.blocks[0].index;
  const previous = book.chapters[at - 1];
  const own = translated(chapter, firstBlock), target = own || (previous ? translated(previous, previous.blocks.length) : '');
  const next = chapter.blocks.filter((b) => b.role === 'text' && b.index > unit.blocks.at(-1)!.index).slice(0, 3).map((b) => b.plain).join('\n\n');
  return {
    chapter, unit, units: units.length, lines,
    terms: termsIn(text, book.translation.terms, book.translation.source).map(({ term }) => term),
    people: book.characters.filter((c) => lines.some((l) => l.sure && (l.speaker === c.id || l.to === c.id)) || findForms(text, [c.name, ...c.aliases]).length > 0).map((c) => c.id),
    before: { source: tail(chapter.blocks.filter((b) => b.role === 'text' && b.index < firstBlock).slice(-2).map((b) => b.plain).join('\n\n'), 90), target: tail(target, 220) },
    after: head(next, 90), echoes: echoesFor(book, lines),
  };
}

const FORM: Record<AddressForm, string> = { tu: 'informal «tú»', usted: 'formal «usted»', vos: 'informal «vos»' };

/** The brief in words, for a model or for a person. */
export function briefText(book: Book, brief: Brief): string {
  const { translation, names } = book, { charter } = translation, out: string[] = [];
  const section = (title: string, lines: ReadonlyArray<string | false | undefined>) => { const kept = lines.filter((l): l is string => Boolean(l && l.trim())); if (kept.length) out.push(`# ${title}\n${kept.join('\n')}`); };
  section('The charter', [
    charter.narrator && `Narrator: ${charter.narrator}`, charter.tense && `Tense: ${charter.tense}`, charter.units && `Measures: ${charter.units}`,
    charter.keep && `Left in ${languageName(translation.source, 'en')}: ${charter.keep}`, charter.notes && `Also: ${charter.notes}`,
  ]);
  section('Decided words (always these, inflected as the sentence needs)', brief.terms.map((term) => term.target
    ? `${term.source} → ${term.target}${term.accepts?.length ? ` (also: ${term.accepts.join(', ')})` : ''}${term.rule === 'keep' ? ' — stays' : ''}${term.why ? ` — ${term.why}` : ''}`
    : `${term.source} → not decided yet: choose, use it every time and list it under <terms>${term.why ? ` — ${term.why}` : ''}`));
  const present = new Set(brief.people);
  section('Who speaks here', [
    ...charter.voices.filter((v) => present.has(v.characterId)).map((v) => `${names[v.characterId] ?? '?'}: ${v.source}${v.target ? ` In the translation: ${v.target}` : ''}`),
    ...charter.address.filter((a) => present.has(a.from) && present.has(a.to)).map((a) => `${names[a.from]} to ${names[a.to]}: ${a.target}`),
  ]);
  // A guess about who talks would weigh as much as a fact: the rest is read in the scene.
  const said = brief.lines.filter((l) => l.speaker && l.sure).map((l) => `${l.n}: ${names[l.speaker!] ?? '?'}${l.to && l.form ? ` to ${names[l.to]}, ${FORM[l.form]}` : ''}`);
  section('Whose line it is, where the text says so', said.length ? [said.join('; ')] : []);
  section('The book has said this before', brief.echoes.map((e) => `${e.source} → ${e.target}`));
  section('Just before, already translated', [brief.before.target]);
  if (!brief.before.target) section('Just before, in the original', [brief.before.source]);
  section('Right after, in the original (context only)', [brief.after]);
  return out.join('\n\n');
}

const ROLE: Partial<Record<string, string>> = { title: '(chapter title) ', kicker: '(line above the title) ', note: '(footnote) ' };
/** The original with its marks, paragraph by paragraph. */
export function passageText(lines: readonly BriefLine[], roleOf: (line: BriefLine) => string): string {
  let out = '';
  for (const line of lines) out += `${line.opens || !out ? out ? '\n\n' : '' : ' '}${line.opens ? ROLE[roleOf(line)] ?? '' : ''}⟦${line.n}⟧ ${line.text}`;
  return out;
}
