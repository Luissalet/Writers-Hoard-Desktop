// What can be told of a translation without a model: sentences left out or
// copied, figures, names and terms that do not match, a line that changed
// mouth, punctuation of the other language, lengths out of place, and one
// sentence of the book said in two ways.
import { nameIndex, readChapter, splitParagraph, type VoiceCharacter } from '@/engines/writings/voice/dialogue';
import type { ChapterCast } from './cast';
import { baseOf, commonHits, QUOTES } from './languages';
import { marksOf, plainOf } from './markup';
import type { Cell } from './match';
import { numbersThatDiffer } from './numbers';
import type { SourceBlock } from './source';
import { hasTarget, termsIn } from './terms';
import type { Segment, Translation } from './types';

export const FINDING_KINDS = ['missing', 'copied', 'number', 'term', 'name', 'speaker', 'dialogue', 'quotes', 'marks', 'length', 'echo'] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];
export interface Finding {
  id: string;
  kind: FindingKind;
  /** wrong: it does not match. look: it may be right, and somebody should see it. */
  level: 'wrong' | 'look';
  segmentId: string;
  block: number;
  /** Which of its cases, and the words to say it with. */
  what: string;
  detail: Record<string, string>;
}

export interface CheckInput {
  translation: Pick<Translation, 'source' | 'target' | 'terms' | 'charter'>;
  blocks: readonly SourceBlock[];
  cells: readonly Cell[];
  cast?: ChapterCast;
  characters?: readonly VoiceCharacter[];
  /** Renderings of each repeated sentence elsewhere in the book, by `echoKey`. */
  echoes?: ReadonlyMap<string, ReadonlySet<string>>;
}

const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
export const allowKey = (finding: Pick<Finding, 'kind' | 'what'>): string => `${finding.kind}:${finding.what}`;
/** A sentence long enough to be a refrain, whatever its punctuation. */
export function echoKey(marked: string): string | null { const list = words(plainOf(marked).toLowerCase()); return list.length >= 4 ? list.join(' ') : null; }

export interface Pair { cells: Cell[]; segment: Segment; source: string; target: string; block: number }
/** Sentences with their translation; the ones that were joined go together. */
export function pairsOf(cells: readonly Cell[]): Pair[] {
  const byId = new Map(cells.flatMap((c) => c.segment && c.state !== 'gone' ? [[c.segment.id, c] as const] : []));
  const groups = new Map<string, Cell[]>();
  for (const cell of cells) {
    if (cell.state === 'gone' || !cell.segment || (!cell.segment.target && !cell.segment.joined)) continue;
    const head = cell.segment.joined && byId.get(cell.segment.joined)?.segment?.target ? cell.segment.joined : cell.segment.id;
    groups.set(head, [...(groups.get(head) ?? []), cell]);
  }
  return [...groups].flatMap(([id, list]) => {
    const head = byId.get(id)!;
    return head.segment?.target ? [{ cells: list, segment: head.segment, source: list.map((c) => plainOf(c.sentence!.text)).join(' '), target: plainOf(head.segment.target), block: head.block }] : [];
  });
}

const USUAL_RATIO: Record<string, number> = { 'es>en': 0.95, 'en>es': 1.08, 'es>fr': 1.05, 'es>de': 1.07, 'es>pt': 0.98, 'es>it': 1.02 };
function usualRatio(pairs: readonly Pair[], source: string, target: string): number {
  const known = pairs.filter((p) => p.source.length >= 40).map((p) => p.target.length / p.source.length).sort((a, b) => a - b);
  return known.length >= 12 ? known[known.length >> 1] : USUAL_RATIO[`${baseOf(source)}>${baseOf(target)}`] ?? 1;
}

const inverted = /[¿¡]/;
/** Marks of the original's page that the other language does not use. */
function quoteTrouble(text: string, opensParagraph: boolean, translation: CheckInput['translation']): Array<{ what: string; mark: string }> {
  const out: Array<{ what: string; mark: string }> = [];
  const target = baseOf(translation.target), style = translation.charter.dialogue, quotes = QUOTES[style];
  const add = (what: string, match: RegExpExecArray | null) => { if (match) out.push({ what, mark: match[0].trim() || '␣' }); };
  if (style !== 'dash') { if (opensParagraph) add('dash', /^\s*[—–―-]\s?(?=[\p{L}¿¡“‘«])/u.exec(text)); if (style !== 'guillemets') add('guillemets', /[«»]/.exec(text)); }
  else if (opensParagraph) add('quoted', /^\s*[“"‘]/.exec(text));
  if (!['es', 'ca', 'gl'].includes(target)) add('inverted', inverted.exec(text));
  add('straight', /"/.exec(text));
  if (quotes.open === '‘' && opensParagraph) add('outer', /^\s*“/.exec(text));
  if (quotes.open === '“' && opensParagraph) add('outer', /^\s*‘(?=\p{Lu})/u.exec(text));
  if (target !== 'fr') add('space', / [,.;:!?](?!\S*\.\.)/.exec(text));
  add('double-space', / {2,}/.exec(text));
  return out;
}

export function checkChapter({ translation, blocks, cells, cast, characters = [], echoes }: CheckInput): Finding[] {
  const out: Finding[] = [];
  const { source, target } = translation;
  const add = (cell: Pick<Cell, 'block'>, segment: Segment, kind: FindingKind, level: Finding['level'], what: string, detail: Record<string, string> = {}) => {
    if (!segment.allowed?.includes(allowKey({ kind, what }))) out.push({ id: `${segment.id}:${kind}:${what}`, kind, level, segmentId: segment.id, block: cell.block, what, detail });
  };
  const pairs = pairsOf(cells), usual = usualRatio(pairs, source, target);
  const started = pairs.length > 0;
  if (started) for (const cell of cells) if (cell.state === 'empty' && cell.segment) add(cell, cell.segment, 'missing', 'wrong', 'sentence', { text: plainOf(cell.sentence!.text) });
  const sourceOf = new Map<number, string>(), targetOf = new Map<number, string>();
  for (const pair of pairs) { sourceOf.set(pair.block, `${sourceOf.get(pair.block) ?? ''} ${pair.source}`); targetOf.set(pair.block, `${targetOf.get(pair.block) ?? ''} ${pair.target}`.trim()); }

  for (const pair of pairs) {
    const at = pair.cells[0], { segment } = pair;
    if (pair.cells.length > 1 && pair.cells.length > 2) add(at, segment, 'missing', 'look', 'joined', { count: String(pair.cells.length) });
    const mine = words(pair.source), theirs = words(pair.target);
    // ---- copied, or still in the first language
    if (baseOf(source) !== baseOf(target) && theirs.length >= 3) {
      const hits = commonHits(pair.target, source), own = commonHits(pair.target, target);
      if (pair.target === pair.source && commonHits(pair.source, source) > 0) add(at, segment, 'copied', 'wrong', 'same');
      else if (hits >= 3 && hits > own * 1.5 && hits / theirs.length > 0.25) add(at, segment, 'copied', 'wrong', 'language');
    }
    // ---- figures
    const { missing, added } = numbersThatDiffer(pair.source, source, pair.target, target);
    if (missing.length || added.length) {
      const level = [...missing, ...added].some((n) => n.figures) ? 'wrong' : 'look';
      add(at, segment, 'number', level, 'differs', { missing: missing.map((n) => n.text).join(', '), added: added.map((n) => n.text).join(', ') });
    }
    // ---- terms and names: the paragraph answers for them, a pronoun may have taken one sentence's place
    const paragraph = targetOf.get(pair.block) ?? pair.target;
    for (const { term, at: places } of termsIn(pair.source, translation.terms, source)) {
      if (!term.target || hasTarget(pair.target, term, target) || hasTarget(paragraph, term, target)) continue;
      const name = term.kind === 'person';
      add(at, segment, name ? 'name' : 'term', name ? 'look' : 'wrong', term.id, { term: places[0].text, target: term.target });
    }
    // ---- length
    if (pair.source.length >= 30 && theirs.length) {
      const ratio = pair.target.length / pair.source.length / usual;
      if (ratio < 0.52 && pair.source.length - pair.target.length > 25) add(at, segment, 'length', 'look', 'short', { from: String(mine.length), to: String(theirs.length) });
      else if (ratio > 1.75 && pair.target.length - pair.source.length > 25) add(at, segment, 'length', 'look', 'long', { from: String(mine.length), to: String(theirs.length) });
    }
    // ---- marks of the original
    const a = pair.cells.map((c) => marksOf(c.sentence!.text)), b = marksOf(segment.target);
    const lost = a.flatMap((m) => m.tags).filter((tag) => !b.tags.includes(tag));
    if (lost.some((tag) => tag.startsWith('x'))) add(at, segment, 'marks', 'wrong', 'object');
    else if (lost.length) add(at, segment, 'marks', 'look', 'format');
    if (a.some((m) => m.italic) && !b.italic) add(at, segment, 'marks', 'look', 'italic');
    // ---- the same words elsewhere
    const key = pair.cells.length === 1 ? echoKey(pair.cells[0].sentence!.text) : null;
    const others = key ? [...(echoes?.get(key) ?? [])].filter((text) => echoKey(text) !== echoKey(pair.target)) : [];
    if (others.length) add(at, segment, 'echo', 'look', 'other', { text: others[0] });
  }

  // ---- paragraph by paragraph: punctuation and who speaks
  const first = new Map<number, Pair>();
  for (const pair of pairs) if (!first.has(pair.block)) first.set(pair.block, pair);
  const body = [...targetOf.keys()].filter((index) => blocks[index]?.role === 'text').sort((a, b) => a - b);
  for (const pair of pairs) for (const { what, mark } of quoteTrouble(pair.target, first.get(pair.block) === pair && pair.cells[0].at === 0, translation)) add(pair.cells[0], pair.segment, 'quotes', 'look', what, { mark });
  const quotes = QUOTES[translation.charter.dialogue];
  body.forEach((index, i) => {
    const text = targetOf.get(index)!, pair = first.get(index)!;
    if (quotes.open !== '‘' && quotes.close !== '’') {
      const open = text.split(quotes.open).length - 1, close = text.split(quotes.close).length - 1;
      const next = targetOf.get(body[i + 1] ?? -1) ?? '';
      // A speech that goes on in the next paragraph is not closed in this one.
      if (open !== close && !(open === close + 1 && next.trimStart().startsWith(quotes.open)) && quotes.open !== quotes.close) add(pair.cells[0], pair.segment, 'quotes', 'look', 'unclosed', { mark: open > close ? quotes.open : quotes.close });
    }
    const line = cast?.lines.find((l) => l.block === index);
    const complete = cells.filter((c) => c.block === index && c.state !== 'gone').every((c) => c.segment && (c.segment.target || c.segment.joined));
    if (line && complete && !splitParagraph(text) && !/^\s*[—–―]/.test(text)) add(pair.cells[0], pair.segment, 'dialogue', 'wrong', 'lost');
    else if (cast && !line && complete && /^\s*[“«]/.test(text) && !/["“«‘—–]/.test(blocks[index].plain)) add(pair.cells[0], pair.segment, 'dialogue', 'look', 'gained');
  });
  if (cast && characters.length && ['en', 'es'].includes(baseOf(target))) {
    const renamed = characters.map((c) => {
      const terms = translation.terms.filter((t) => t.codexId === c.id && t.target);
      return { ...c, name: terms.find((t) => t.source === c.name)?.target ?? c.name, aliases: [...c.aliases, ...terms.map((t) => t.target)] };
    });
    const read = readChapter({ writingId: 't', chapter: null, title: '', text: body.map((index) => targetOf.get(index)!.replace(/\n/g, ' ')).join('\n') }, renamed, nameIndex(renamed));
    const nameOf = new Map(renamed.map((c) => [c.id, c.name]));
    for (const { index, line } of read) {
      const block = body[index], mine = cast.lines.find((l) => l.block === block), pair = first.get(block);
      // Only when both texts name somebody beside the line.
      if (!pair || !mine || !line?.speakerId || line.attribution !== 'tag' || line.confidence < 0.95 || mine.confidence < 0.8 || line.speakerId === mine.speakerId) continue;
      add(pair.cells[0], pair.segment, 'speaker', 'wrong', 'other', { was: nameOf.get(mine.speakerId) ?? '', now: nameOf.get(line.speakerId) ?? '' });
    }
  }
  return out;
}
