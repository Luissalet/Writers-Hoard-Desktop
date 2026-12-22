/** The document the press sets: `hoard.book/1` (docs/commons/book.md in the Hub). */

export type Inline = string | InlinePiece | Inline[];
export interface InlinePiece {
  em?: Inline; strong?: Inline; sc?: Inline; sup?: Inline; sub?: Inline; u?: Inline; s?: Inline;
  note?: Inline; code?: string; link?: string; c?: Inline; lang?: string; br?: true;
}
export interface BookPicture { src: string; caption?: Inline; alt?: string; focus?: [number, number]; fit?: string; width?: number; w?: number; h?: number }
export interface BookBlock {
  t: 'p' | 'h' | 'break' | 'quote' | 'verse' | 'letter' | 'aside' | 'list' | 'table' | 'image' | 'images' | 'code' | 'space' | 'newpage';
  id?: string; c?: Inline; align?: 'left' | 'right' | 'center'; level?: number; look?: string;
  blocks?: BookBlock[]; source?: Inline; stanzas?: Inline[][]; title?: Inline;
  place?: Inline; greeting?: Inline; signature?: Inline;
  items?: (Inline | { blocks: BookBlock[] })[]; ordered?: boolean; start?: number;
  head?: Inline[]; rows?: Inline[][]; caption?: Inline; text?: string; lines?: number; flush?: boolean;
  src?: string; fit?: string; width?: number; focus?: [number, number]; alt?: string; images?: BookPicture[]; adjust?: BlockAdjust;
}
/** How one paragraph is nudged: letters a hair closer or wider, or other hyphenation. */
export interface BlockAdjust { tracking?: number; hyphenation?: number; hyphenate?: boolean }
export interface BookChapter {
  id: string; kind?: 'chapter' | 'matter' | 'part' | 'plate' | 'sheet' | 'map'; spread?: boolean; title?: Inline; subtitle?: Inline; label?: Inline; number?: number; head?: string;
  epigraph?: { text: Inline; source?: Inline }; image?: BookPicture; blocks: BookBlock[];
}
export const BOOK_DESIGNS = ['aldina', 'meseta', 'bolsillo', 'ensayo', 'lamina'] as const;
export type BookDesign = typeof BOOK_DESIGNS[number];
export interface BookImprint { publisher?: string; city?: string; year?: number | string; edition?: string; copyright?: string; isbn?: string; deposit?: string; rights?: string; credits?: string[] }
export interface BookCover {
  image?: BookPicture; layout?: 'full' | 'band'; background?: string; ink?: string; back?: string; quote?: string;
  paper?: string; grams?: number; bulk?: number; spine?: number; flaps?: number; 'front-flap'?: string; 'back-flap'?: string;
}
export interface PressBook {
  v: 1; title: string; subtitle?: string; author?: string; lang: string; design: BookDesign;
  options?: Record<string, unknown>; front?: { 'half-title'?: boolean; 'title-page'?: boolean; contents?: 'front' | 'back' | 'none' };
  dedication?: Inline; epigraph?: { text: Inline; source?: Inline }; imprint?: BookImprint; colophon?: string | boolean; cover?: BookCover;
  chapters: BookChapter[]; adjust?: Record<string, BlockAdjust>; print?: { bleed?: number; marks?: boolean; black?: 'k' | 'gray' };
}

export interface BookGeometry { width: number; height: number; slug: number; top: number; inside: number; measure: number; lines: number; leading: number; size: number; indent: number }
/** Where a block starts: id, kind, sheet (from 1), and the point on it. */
export type BlockPlace = [id: string, kind: string, page: number, x: number, y: number];
/** `ends`: where each chapter's text stops, as places of kind `end`. */
export interface BookInfo { pages: number; geometry: BookGeometry; places: BlockPlace[]; ends: BlockPlace[] }

export const PROOF_KINDS = [
  'loose', 'tight', 'hyphens', 'bad-break', 'page-break-word', 'syllable-end', 'short-end', 'stack', 'river', 'widow', 'orphan', 'short-page', 'uneven', 'picture',
  'double-space', 'space-before', 'space-after', 'dash-hyphen', 'dash-space', 'dash-stop', 'straight-quotes', 'mixed-quotes', 'unclosed', 'repeated-word', 'dots', 'double-stop',
] as const;
export type ProofKind = typeof PROOF_KINDS[number];
export interface ProofFinding {
  kind: ProofKind;
  /** 1 a matter of taste, 2 a proofreader would mark it, 3 it should not be printed. */
  weight: 1 | 2 | 3;
  /** The block it is in. */
  block?: string;
  /** On the page: sheet and the lines it covers. */
  page?: number; from?: { x: number; y: number }; to?: { x: number; y: number };
  /** The words to look at. */
  text: string;
  /** A figure worth saying: lines in a row, pages apart… */
  count?: number;
  /** The change in the manuscript that settles it, when it is safe. `at` is the offset in the block's text. */
  fix?: { at: number; from: string; to: string };
}
