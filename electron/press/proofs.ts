/**
 * What a proofreader marks on the printed page: loose and tight lines, ladders
 * of hyphens, words cut badly, paragraphs that end in a syllable, words stacked
 * at the margin, lanes of white, short last pages and facing pages that do not
 * end level. Everything is read from the page itself, never guessed.
 */
import type { PrintedLine } from './pdfLines';
import type { BlockPlace, BookGeometry, BookInfo, ProofFinding, ProofKind } from '../../src/engines/writings/press/types';

export interface SetParagraph { block: string; kind: string; lines: PrintedLine[]; chapter: string }

const hyphenated = (line: PrintedLine): boolean => /\p{L}[-\u2010\u00ad]$/u.test(line.text);
const firstWord = (text: string): string => /^[^\p{L}\p{N}]*([\p{L}\p{N}]+)/u.exec(text)?.[1]?.toLocaleLowerCase() ?? '';
const lastWord = (text: string): string => /([\p{L}\p{N}]+)[^\p{L}\p{N}]*$/u.exec(text)?.[1]?.toLocaleLowerCase() ?? '';
const letters = (text: string): number => (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
/** Pieces no one wants to read alone at a margin. */
const RUDE = new Set(['ano', 'anos', 'caca', 'coño', 'cono', 'culo', 'culos', 'mear', 'mierda', 'pedo', 'pedos', 'pis', 'polla', 'pollas', 'puta', 'putas', 'puto', 'putos', 'teta', 'tetas',
  'anal', 'arse', 'cock', 'crap', 'cunt', 'dick', 'fag', 'piss', 'shit', 'tit', 'tits']);

/** Sort the lines of every page into the blocks they belong to; furniture, notes and captions stay out. */
export function gather(pages: readonly PrintedLine[][], places: readonly BlockPlace[], ends: readonly BlockPlace[], geometry: BookGeometry): SetParagraph[] {
  const top = geometry.slug + geometry.top - 1, foot = geometry.slug + geometry.top + geometry.lines * geometry.leading + 1;
  const body = (line: PrintedLine): boolean => line.y > top && line.y < foot && line.size > geometry.size * 0.905 && line.size < geometry.size * 1.03;
  const starts = new Map<number, { y: number; block: string; kind: string; chapter: string }[]>();
  let chapter = '';
  for (const [id, kind, page, , y] of [...places, ...ends]) {
    if (kind === 'chapter') { chapter = id; continue; }
    if (!starts.has(page)) starts.set(page, []);
    // What follows the end of a chapter, or stands on a part page, is not running text.
    starts.get(page)!.push({ y: kind === 'end' ? y + 0.1 : y, block: kind === 'end' || kind === 'part' ? '' : id, kind, chapter });
  }
  const out: SetParagraph[] = [];
  let open: SetParagraph | undefined;
  pages.forEach((lines, index) => {
    const here = (starts.get(index + 1) ?? []).slice().sort((a, b) => a.y - b.y);
    for (const line of lines) {
      if (!body(line)) continue;
      while (here.length && here[0].y <= line.y + 1.5) { const next = here.shift()!; open = { block: next.block, kind: next.kind, chapter: next.chapter, lines: [] }; out.push(open); }
      open?.lines.push(line);
    }
    for (const next of here) { open = { block: next.block, kind: next.kind, chapter: next.chapter, lines: [] }; out.push(open); }
  });
  return out.filter(p => p.lines.length && p.block);
}

const mark = (kind: ProofKind, weight: 1 | 2 | 3, block: string, lines: readonly PrintedLine[], text: string, count?: number): ProofFinding => {
  const first = lines[0], last = lines[lines.length - 1];
  return { kind, weight, block, page: first.page, from: { x: first.x, y: first.y }, to: { x: last.right, y: last.page === first.page ? last.y : first.y }, text, ...(count === undefined ? {} : { count }) };
};

/** The marks of one paragraph, which depend on nothing but how it was broken into lines. */
export function proofParagraph(p: SetParagraph, geometry: BookGeometry): ProofFinding[] {
  const out: ProofFinding[] = [], { lines, block } = p, size = geometry.size;
  if (p.kind !== 'p') return out;
  const last = lines.length - 1;
  const wide = Math.max(...lines.map(l => l.right - l.x));
  lines.forEach((line, i) => {
    if (i === last || line.gaps.length < 2 || line.right - line.x < wide * 0.6) return;
    if (line.stretch > 1.75) out.push(mark('loose', line.stretch > 2.3 ? 3 : 2, block, [line], line.text, Math.round(line.stretch * 100)));
    else if (line.stretch < 0.68) out.push(mark('tight', 2, block, [line], line.text, Math.round(line.stretch * 100)));
  });
  for (let i = 0; i <= last;) {
    if (!hyphenated(lines[i])) { i += 1; continue; }
    let j = i;
    while (j < last && hyphenated(lines[j + 1])) j += 1;
    if (j - i >= 2) out.push(mark('hyphens', 3, block, lines.slice(i, j + 1), lines.slice(i, j + 1).map(l => /\S+$/.exec(l.text)?.[0] ?? '').join(' '), j - i + 1));
    i = j + 1;
  }
  for (let i = 0; i < last; i += 1) {
    if (!hyphenated(lines[i])) continue;
    const left = /([\p{L}]+)[-\u2010\u00ad]$/u.exec(lines[i].text)?.[1] ?? '', right = /^[^\p{L}]*(\p{L}+)/u.exec(lines[i + 1].text)?.[1] ?? '';
    const before = lines[i].text.slice(0, -left.length - 1).trimEnd();
    const name = /^\p{Lu}/u.test(left) && before !== '' && !/[.!?…:«“¿¡—]$/.test(before);
    if (left.length < 2 || right.length < 2 || RUDE.has(left.toLowerCase()) || RUDE.has(right.toLowerCase())) out.push(mark('bad-break', 2, block, [lines[i]], `${left}-${right}`));
    else if (name || right.length < 3) out.push(mark('bad-break', 1, block, [lines[i]], `${left}-${right}`));
    if (lines[i + 1].page !== lines[i].page) out.push(mark('page-break-word', lines[i].page % 2 === 1 ? 2 : 1, block, [lines[i]], `${left}-${right}`));
  }
  if (last > 0) {
    const tail = lines[last], cut = hyphenated(lines[last - 1]);
    if (cut && !/\s/.test(tail.text)) out.push(mark('syllable-end', letters(tail.text) < 5 ? 3 : 2, block, [tail], tail.text));
    else if (tail.right - tail.x < Math.max(geometry.indent * 1.1, size * 1.6) || letters(tail.text) < 4) out.push(mark('short-end', 2, block, [tail], tail.text));
  }
  for (const [edge, word] of [['start', firstWord], ['end', lastWord]] as const) {
    for (let i = 0; i < last;) {
      const w = word(lines[i].text);
      let j = i;
      while (j < last && w && word(lines[j + 1].text) === w && !(edge === 'end' && hyphenated(lines[j]))) j += 1;
      if (j - i >= 2 || (j - i === 1 && w.length >= 6)) out.push(mark('stack', j - i >= 2 ? 2 : 1, block, lines.slice(i, j + 1), w, j - i + 1));
      i = j + 1;
    }
  }
  for (let i = 0; i < last - 2; i += 1) for (const start of lines[i].gaps) {
    let x = start, j = i;
    while (j + 1 < last && lines[j + 1].stretch > 1.1 && lines[j].stretch > 1.1) { const next = lines[j + 1].gaps.find(g => Math.abs(g - x) < size * 0.32); if (next === undefined) break; x = next; j += 1; }
    if (j - i >= 4) { out.push(mark('river', 2, block, lines.slice(i, j + 1), lines[i].text, j - i + 1)); i = j; break; }
  }
  return out;
}

/** The marks that depend on where the pages turn. */
export function proofPages(paragraphs: readonly SetParagraph[], pages: readonly PrintedLine[][], places: readonly BlockPlace[], geometry: BookGeometry): ProofFinding[] {
  const out: ProofFinding[] = [];
  const byPage = new Map<number, { block: string; kind: string; chapter: string; line: PrintedLine }[]>();
  for (const p of paragraphs) {
    for (const line of p.lines) { if (!byPage.has(line.page)) byPage.set(line.page, []); byPage.get(line.page)!.push({ block: p.block, kind: p.kind, chapter: p.chapter, line }); }
    if (p.kind !== 'p' || p.lines.length < 2) continue;
    const { lines } = p, last = lines.length - 1;
    if (lines[last].page !== lines[last - 1].page) out.push(mark('widow', 3, p.block, [lines[last]], lines[last].text));
    if (lines[0].page !== lines[1].page) out.push(mark('orphan', 2, p.block, [lines[0]], lines[0].text));
  }
  const special = new Set(places.filter(([, kind]) => kind !== 'p').map(([, , page]) => page));
  const opens = new Set(places.filter(([, kind]) => kind === 'chapter' || kind === 'part').map(([, , page]) => page));
  const lastOf = new Map<string, number>();
  for (const [page, rows] of byPage) for (const row of rows) lastOf.set(row.chapter, Math.max(lastOf.get(row.chapter) ?? 0, page));
  const foot = geometry.slug + geometry.top + geometry.lines * geometry.leading;
  const notes = (page: number): boolean => pages[page - 1].some(l => l.y < foot && l.y > geometry.slug + geometry.top && l.size < geometry.size * 0.9);
  for (const [page, rows] of byPage) {
    const chapter = rows[0].chapter, deep = Math.max(...rows.map(r => r.line.y));
    if (lastOf.get(chapter) === page && !opens.has(page) && rows.length < 5) out.push(mark('short-page', rows.length < 3 ? 3 : 2, rows[0].block, rows.map(r => r.line), rows[0].line.text, rows.length));
    // Facing pages in the run of a chapter end on the same line, unless a figure or a note says otherwise.
    const other = byPage.get(page + 1);
    if (page % 2 || !other || other[0].chapter !== chapter || lastOf.get(chapter) === page + 1 || notes(page) || notes(page + 1) || special.has(page) || special.has(page + 1)) continue;
    const gap = Math.round((deep - Math.max(...other.map(r => r.line.y))) / geometry.leading);
    if (gap) { const short = gap > 0 ? other : rows; out.push(mark('uneven', Math.abs(gap) > 1 ? 2 : 1, short[short.length - 1].block, [short[short.length - 1].line], short[short.length - 1].line.text, Math.abs(gap))); }
  }
  return out;
}

export function proofBook(pages: readonly PrintedLine[][], info: Pick<BookInfo, 'places' | 'ends' | 'geometry'>): ProofFinding[] {
  const { places, geometry } = info, paragraphs = gather(pages, places, info.ends, geometry);
  return [...paragraphs.flatMap(p => proofParagraph(p, geometry)), ...proofPages(paragraphs, pages, places, geometry)]
    .sort((a, b) => a.page! - b.page! || a.from!.y - b.from!.y);
}
