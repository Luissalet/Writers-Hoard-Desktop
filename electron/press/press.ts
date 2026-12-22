/**
 * The press: a book goes in, printed pages come out, and then the work a
 * compositor does by eye. Paragraphs that came out loose, laddered or ending in
 * a syllable are tried again with the letters a hair closer or wider, and the best
 * way of setting each one is kept. Then the pages: a chapter that ends with two
 * lines on a page is pulled back, and facing pages are made to end level.
 */
import { PressPdf, type Inflate, type PrintedLine } from './pdfLines';
import { gather, proofBook, proofParagraph, type SetParagraph } from './proofs';
import type { BlockAdjust, BookBlock, BookInfo, PressBook, ProofFinding } from '../../src/engines/writings/press/types';

/** What the press needs from Typst: one compile of a template over a JSON file. */
export interface TypeSetter {
  set(main: 'main.typ' | 'galley.typ', input: string, data: unknown): { pdf: () => Uint8Array; info: () => BookInfo };
}
export interface SetBook { pdf: Uint8Array; info: BookInfo; findings: ProofFinding[]; lines: PrintedLine[][] }

/** Gentle to less gentle. A thousandth of an em is nothing; twelve can be seen by who looks for it. */
const VARIANTS: readonly BlockAdjust[] = [
  { tracking: -0.003 }, { tracking: 0.003 }, { hyphenation: 25 }, { hyphenation: 110 }, { tracking: -0.006 }, { tracking: 0.006 },
  { tracking: -0.004, hyphenation: 25 }, { tracking: 0.004, hyphenation: 25 }, { tracking: -0.009 }, { tracking: 0.009 }, { tracking: -0.012, hyphenation: 25 }, { tracking: 0.012, hyphenation: 25 },
];
const PARAGRAPH_KINDS = new Set(['loose', 'tight', 'hyphens', 'bad-break', 'syllable-end', 'short-end', 'stack', 'river']);
const cost = (findings: readonly ProofFinding[]): number => findings.reduce((sum, f) => sum + (f.weight === 1 ? 1 : f.weight === 2 ? 4 : 12), 0);
const reach = (a: BlockAdjust): number => Math.abs(a.tracking ?? 0) * 100 + (a.hyphenation === undefined ? 0 : 0.15);

/** The nudges, written on the paragraphs themselves: one that did not change is not set again. */
export function withAdjust({ adjust, ...book }: PressBook): PressBook {
  if (!adjust || !Object.keys(adjust).length) return book;
  return { ...book, chapters: book.chapters.map(chapter => (chapter.blocks ?? []).some(b => b.id && adjust[b.id]) ? { ...chapter, blocks: chapter.blocks.map(b => b.id && adjust[b.id] ? { ...b, adjust: adjust[b.id] } : b) } : chapter) };
}

interface Target { block: BookBlock; first: boolean; flush: boolean }
interface Trial { adjust: BlockAdjust; lines: number; cost: number }

export class Press {
  /** What each paragraph looks like with each variant, by its text: a paragraph is only tried once. */
  private readonly trials = new Map<string, Trial[]>();
  constructor(private readonly typst: TypeSetter, private readonly inflate: Inflate) {}

  read(pdf: Uint8Array): PrintedLine[][] {
    const file = new PressPdf(pdf, this.inflate);
    return file.pages.map((_, i) => file.lines(i));
  }

  set(book: PressBook, proofs = true): SetBook {
    const made = this.typst.set('main.typ', 'book', withAdjust(book)), pdf = made.pdf(), info = made.info();
    const lines = proofs ? this.read(pdf) : [];
    return { pdf, info, lines, findings: proofs ? proofBook(lines, info) : [] };
  }

  /** The paragraphs of the book that can be nudged, by block id. */
  private targets(book: PressBook): Map<string, Target> {
    const out = new Map<string, Target>();
    for (const chapter of book.chapters) {
      let first = true, flush = true;
      for (const block of chapter.blocks ?? []) {
        if (block.t === 'p') { if (block.id && !block.align) out.set(block.id, { block, first, flush: flush || !!block.flush }); first = false; flush = false; }
        else { first = false; flush = true; }
      }
    }
    return out;
  }

  /** Try every variant of these paragraphs on a galley of their own. */
  private tryOut(book: PressBook, targets: readonly Target[], info: BookInfo): void {
    const key = (t: Target): string => JSON.stringify([book.design, info.geometry.size, info.geometry.measure, t.first, t.flush, t.block.c]);
    const fresh = [...new Map(targets.filter(t => !this.trials.has(key(t))).map(t => [key(t), t])).values()];
    if (fresh.length) {
      const items = fresh.flatMap(t => VARIANTS.map(adjust => ({ block: { t: 'p', c: t.block.c, adjust }, first: t.first, flush: t.flush })));
      const pages = this.read(this.typst.set('galley.typ', 'galley', { book: { ...book, chapters: [], cover: undefined }, items }).pdf());
      fresh.forEach((t, i) => this.trials.set(key(t), VARIANTS.map((adjust, v) => {
        const lines = (pages[i * VARIANTS.length + v] ?? []).filter(l => l.size > info.geometry.size * 0.9 && l.size < info.geometry.size * 1.05);
        const found = proofParagraph({ block: 'x', kind: 'p', chapter: '', lines }, info.geometry).filter(f => PARAGRAPH_KINDS.has(f.kind));
        return { adjust, lines: lines.length, cost: cost(found) };
      })));
    }
    for (const t of targets) this.byBlock.set(t.block.id!, this.trials.get(key(t)) ?? []);
  }
  private readonly byBlock = new Map<string, Trial[]>();

  /** Set the book, then do the compositor's work on it. `rounds` limits how many times pages are set again. */
  compose(book: PressBook, { rounds = 8, onStep }: { rounds?: number; onStep?: (done: number, total: number) => void } = {}): SetBook & { adjust: Record<string, BlockAdjust>; before: number; after: number } {
    const targets = this.targets(book);
    const adjust: Record<string, BlockAdjust> = { ...book.adjust };
    let made = this.set({ ...book, adjust });
    const before = cost(made.findings);
    onStep?.(1, rounds + 2);
    // 1. Paragraphs.
    const paragraphs = new Map(gather(made.lines, made.info.places, made.info.ends, made.info.geometry).map(p => [p.block, p]));
    const wrong = [...new Set(made.findings.filter(f => PARAGRAPH_KINDS.has(f.kind) || f.kind === 'page-break-word').map(f => f.block!))].filter(id => targets.has(id));
    this.tryOut(book, wrong.map(id => targets.get(id)!), made.info);
    for (const id of wrong) {
      const now = cost(proofParagraph(paragraphs.get(id)!, made.info.geometry).filter(f => PARAGRAPH_KINDS.has(f.kind)));
      const length = paragraphs.get(id)!.lines.length;
      const best = [...this.byBlock.get(id)!].sort((a, b) => a.cost - b.cost || Math.abs(a.lines - length) - Math.abs(b.lines - length) || reach(a.adjust) - reach(b.adjust))[0];
      if (best && best.cost < now) adjust[id] = best.adjust;
    }
    let best = this.set({ ...book, adjust });
    if (cost(best.findings) > before) { best = made; for (const id of wrong) delete adjust[id]; }
    onStep?.(2, rounds + 2);
    // 2. Pages, one place per chapter and round: what moves on a page moves everything after it in the chapter.
    const refused = new Set<string>();
    for (let round = 0; round < rounds; round += 1) {
      made = best;
      const set = gather(made.lines, made.info.places, made.info.ends, made.info.geometry), inChapter = new Map<string, SetParagraph[]>();
      for (const p of set) { if (!inChapter.has(p.chapter)) inChapter.set(p.chapter, []); inChapter.get(p.chapter)!.push(p); }
      const chapterOf = new Map(set.map(p => [p.block, p.chapter]));
      const plans: { chapter: string; finding: string; change: Record<string, BlockAdjust> }[] = [], busy = new Set<string>();
      const wanted = made.findings.filter(f => ['widow', 'orphan', 'short-page', 'uneven', 'page-break-word'].includes(f.kind)).map(f => ({ f, chapter: chapterOf.get(f.block!) ?? '' }))
        .filter(({ f, chapter }) => chapter && !refused.has(`${f.kind}:${f.block}:${f.page}`));
      const near = wanted.flatMap(({ f, chapter }) => (inChapter.get(chapter) ?? []).filter(p => targets.has(p.block) && p.lines.length > 2 && p.lines[0].page <= f.page! && (f.kind === 'short-page' || p.lines[0].page >= f.page! - 1)));
      this.tryOut(book, [...new Set(near)].map(p => targets.get(p.block)!), made.info);
      for (const { f, chapter } of wanted) {
        if (busy.has(chapter)) continue;
        busy.add(chapter);
        const options = (inChapter.get(chapter) ?? []).filter(p => targets.has(p.block) && this.byBlock.has(p.block) && p.lines.length > 2);
        const here = (p: SetParagraph): number => cost(proofParagraph(p, made.info.geometry).filter(x => PARAGRAPH_KINDS.has(x.kind)));
        const move = (list: readonly SetParagraph[], by: number, count: number): Record<string, BlockAdjust> | undefined => {
          const found = list.flatMap(p => { const t = this.byBlock.get(p.block)!.filter(x => x.lines === p.lines.length + by && x.cost <= here(p) + 1).sort((a, b) => a.cost - b.cost || reach(a.adjust) - reach(b.adjust))[0]; return t ? [{ id: p.block, t, size: p.lines.length }] : []; })
            .sort((a, b) => a.t.cost - b.t.cost || reach(a.t.adjust) / a.size - reach(b.t.adjust) / b.size).slice(0, count);
          return found.length === count ? Object.fromEntries(found.map(x => [x.id, x.t.adjust])) : undefined;
        };
        let change: Record<string, BlockAdjust> | undefined;
        if (f.kind === 'short-page') change = move(options.filter(p => p.lines[p.lines.length - 1].page < f.page!), -1, f.count ?? 1) ?? move(options.filter(p => p.lines[p.lines.length - 1].page < f.page!), 1, Math.max(1, 5 - (f.count ?? 1)));
        else {
          const page = f.kind === 'uneven' ? f.page! : f.page! - (f.kind === 'widow' ? 1 : 0);
          const inside = options.filter(p => p.lines[0].page === page && p.lines[p.lines.length - 1].page === page);
          change = move(inside, 1, 1) ?? move(inside, -1, 1);
        }
        if (change) plans.push({ chapter, finding: `${f.kind}:${f.block}:${f.page}`, change }); else refused.add(`${f.kind}:${f.block}:${f.page}`);
      }
      if (!plans.length) break;
      const next = { ...adjust };
      for (const plan of plans) Object.assign(next, plan.change);
      const tried = this.set({ ...book, adjust: next });
      // Chapter by chapter: keep what helped, put back what did not.
      const costIn = (s: SetBook): Map<string, number> => { const where = new Map(gather(s.lines, s.info.places, s.info.ends, s.info.geometry).map(p => [p.block, p.chapter])); const sum = new Map<string, number>(); for (const f of s.findings) { const c = where.get(f.block!) ?? ''; sum.set(c, (sum.get(c) ?? 0) + cost([f])); } return sum; };
      const was = costIn(made), now = costIn(tried);
      let kept = 0;
      for (const plan of plans) {
        if ((now.get(plan.chapter) ?? 0) < (was.get(plan.chapter) ?? 0)) { Object.assign(adjust, plan.change); kept += 1; } else refused.add(plan.finding);
      }
      best = kept === plans.length ? tried : kept ? this.set({ ...book, adjust }) : made;
      onStep?.(3 + round, rounds + 2);
    }
    return { ...best, adjust, before, after: cost(best.findings) };
  }
}
