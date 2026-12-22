// How a manuscript becomes a book: the interior, its measures, the preliminaries and the cover.
import { BOOK_DESIGNS, type BlockAdjust, type BookBlock, type BookCover, type BookDesign, type BookImprint, type Inline } from '@/engines/writings/press/types';

export const PICTURE_FITS = ['top', 'page', 'spread'] as const;
export type PictureFit = typeof PICTURE_FITS[number];

export interface PressSettings {
  design: BookDesign;
  /** Measures changed from the design's own; absent keeps them. */
  trim?: [number, number];
  size?: number;
  leading?: number;
  open?: 'recto' | 'any';
  dropCap?: boolean;
  /** Scene breaks: the design's, white space, a line, or a sign. */
  scene?: string;
  running?: boolean;
  notes?: 'foot' | 'end';
  halfTitle?: boolean;
  titlePage?: boolean;
  contents?: 'front' | 'back' | 'none';
  /** Where each picture of the manuscript goes, by the key of the picture; absent stays in its place. */
  pictures?: Record<string, PictureFit>;
  /** A map of the project before the first chapter, on one page or across two. */
  map?: { id: string; spread?: boolean };
  /** The header picture of each chapter, from its reading presentation. */
  chapterImages?: boolean;
  language?: 'es' | 'en';
  subtitle?: string;
  dedication?: string;
  epigraph?: { text: string; source?: string };
  imprint?: BookImprint;
  /** The last page: words of the author's, or `true` for the font and its size. */
  colophon?: string | boolean;
  cover?: Omit<BookCover, 'image'> & { picture?: boolean };
  /** Paragraphs nudged by the compositor's pass, by their words: a paragraph that changes is set afresh. */
  adjust?: Record<string, BlockAdjust>;
}
export type PressShelf = Record<string, PressSettings>;

export const TRIMS: Record<BookDesign, [number, number]> = { aldina: [135, 210], meseta: [140, 215], bolsillo: [120, 185], ensayo: [150, 230], lamina: [190, 250] };
export const PAPERS = ['ahuesado80', 'ahuesado70', 'offset80', 'offset90', 'estucado115', 'estucado135'] as const;
export const DEFAULT_PRESS: PressSettings = { design: 'aldina' };

const text = (value: unknown, max: number): string | undefined => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;
const number = (value: unknown, min: number, max: number): number | undefined => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? Math.round(value * 100) / 100 : undefined;
const flag = (value: unknown): boolean | undefined => typeof value === 'boolean' ? value : undefined;
const one = <T extends string>(value: unknown, of: readonly T[]): T | undefined => of.includes(value as T) ? value as T : undefined;
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const clean = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && !(v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length))) as T;

/** Settings from anywhere (a row, an agent) made safe: what is not understood is left out. */
export function normalizePress(raw: unknown): PressSettings {
  const v = record(raw), imprint = record(v.imprint), cover = record(v.cover), epigraph = record(v.epigraph);
  const trim = Array.isArray(v.trim) && v.trim.length === 2 && v.trim.every(n => typeof n === 'number' && n >= 80 && n <= 330) ? v.trim.map(n => Math.round(Number(n) * 10) / 10) as [number, number] : undefined;
  const pictures = Object.fromEntries(Object.entries(record(v.pictures)).flatMap(([key, value]) => { const fit = one(value, PICTURE_FITS); return fit && /^[0-9a-z]{6,20}$/.test(key) ? [[key, fit]] : []; }).slice(0, 500));
  const map = record(v.map), mapId = text(map.id, 120);
  const adjust = Object.fromEntries(Object.entries(record(v.adjust)).flatMap(([key, value]) => {
    const a = record(value), next = clean({ tracking: number((Number(a.tracking) || 0) * 1000, -30, 30), hyphenation: number(a.hyphenation, 0, 1000), hyphenate: flag(a.hyphenate) });
    if (next.tracking !== undefined) next.tracking /= 1000;
    if (!next.tracking) delete next.tracking;
    return /^[0-9a-z]{6,20}$/.test(key) && Object.keys(next).length ? [[key, next as BlockAdjust]] : [];
  }).slice(0, 5000));
  return clean({
    design: one(v.design, BOOK_DESIGNS) ?? DEFAULT_PRESS.design,
    trim, size: number(v.size, 7, 18), leading: number(v.leading, 8, 30), open: one(v.open, ['recto', 'any'] as const), dropCap: flag(v.dropCap),
    scene: text(v.scene, 12), running: flag(v.running), notes: one(v.notes, ['foot', 'end'] as const), halfTitle: flag(v.halfTitle), titlePage: flag(v.titlePage),
    contents: one(v.contents, ['front', 'back', 'none'] as const), chapterImages: flag(v.chapterImages), pictures: Object.keys(pictures).length ? pictures : undefined, map: mapId ? clean({ id: mapId, spread: flag(map.spread) }) : undefined, language: one(v.language, ['es', 'en'] as const),
    subtitle: text(v.subtitle, 200), dedication: text(v.dedication, 600),
    epigraph: text(epigraph.text, 1200) ? clean({ text: text(epigraph.text, 1200)!, source: text(epigraph.source, 200) }) : undefined,
    imprint: clean({
      publisher: text(imprint.publisher, 120), city: text(imprint.city, 80), year: number(imprint.year, 1400, 2200) ?? text(imprint.year, 20), edition: text(imprint.edition, 200),
      copyright: text(imprint.copyright, 300), isbn: text(imprint.isbn, 24), deposit: text(imprint.deposit, 80), rights: text(imprint.rights, 1200),
      credits: Array.isArray(imprint.credits) ? imprint.credits.flatMap(line => text(line, 200) ?? []).slice(0, 20) : undefined,
    }),
    colophon: v.colophon === true ? true : text(v.colophon, 800),
    cover: clean({
      picture: flag(cover.picture), layout: one(cover.layout, ['full', 'band'] as const), background: /^#[0-9a-f]{6}$/i.test(String(cover.background)) ? String(cover.background) : undefined, ink: /^#[0-9a-f]{6}$/i.test(String(cover.ink)) ? String(cover.ink) : undefined,
      back: text(cover.back, 3000), quote: text(cover.quote, 400), paper: one(cover.paper, PAPERS), grams: number(cover.grams, 40, 400), bulk: number(cover.bulk, 0.6, 3), spine: number(cover.spine, 1, 90), flaps: number(cover.flaps, 0, 140),
      'front-flap': text(cover['front-flap'], 2000), 'back-flap': text(cover['back-flap'], 2000),
    }),
    adjust: Object.keys(adjust).length ? adjust : undefined,
  });
}

/** The words of a paragraph as a short key: the same words keep their nudge wherever they move. */
export const wordsKey = (design: BookDesign, block: Pick<BookBlock, 'c'>): string => shortKey(`${design} ${JSON.stringify(block.c satisfies Inline | undefined)}`);
/** A picture by its own bytes: the same one keeps its place in the book when the text around it moves. */
export const pictureKey = (src: string): string => shortKey(`${src.length} ${src.slice(0, 1500)} ${src.slice(src.length >> 1, (src.length >> 1) + 1500)} ${src.slice(-1500)}`);
function shortKey(source: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < source.length; i += 1) { const c = source.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(8, '0');
}
