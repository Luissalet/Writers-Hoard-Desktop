/**
 * The lines of a book as they were printed, read back from the PDF the press
 * just made: every glyph's place and size, and how wide the spaces came out.
 *
 * It reads the files our own press writes (plain objects, Flate streams, fonts
 * with a ToUnicode map), not PDFs in general.
 */

export interface PrintedLine {
  /** 1-based sheet. */
  page: number;
  /** Baseline, in points from the top of the sheet. */
  y: number;
  /** First and last ink, in points from the left of the sheet. */
  x: number;
  right: number;
  size: number;
  text: string;
  /** Middle of every space, for lanes of white running down the page. */
  gaps: number[];
  /** How wide the spaces are against the font's own: 1 is the design's, 1.5 half as much again. */
  stretch: number;
}

type PdfValue = number | string | boolean | null | PdfName | PdfRef | PdfValue[] | PdfDict;
interface PdfName { name: string }
interface PdfRef { ref: number }
interface PdfDict { dict: Record<string, PdfValue> }

const isRef = (v: PdfValue | undefined): v is PdfRef => !!v && typeof v === 'object' && 'ref' in v;
const isDict = (v: PdfValue | undefined): v is PdfDict => !!v && typeof v === 'object' && 'dict' in v;
const isName = (v: PdfValue | undefined): v is PdfName => !!v && typeof v === 'object' && 'name' in v;

class Reader {
  at: number;
  constructor(readonly s: string, at = 0) { this.at = at; }
  private space(): void {
    for (;;) {
      const c = this.s.charCodeAt(this.at);
      if (c === 37) { while (this.at < this.s.length && this.s[this.at] !== '\n') this.at += 1; } else if (c <= 32) this.at += 1; else return;
    }
  }
  value(): PdfValue | undefined {
    this.space();
    const { s } = this, c = s[this.at];
    if (c === undefined) return undefined;
    if (c === '<' && s[this.at + 1] === '<') {
      this.at += 2;
      const dict: Record<string, PdfValue> = {};
      for (;;) {
        this.space();
        if (s[this.at] === '>') { this.at += 2; return { dict }; }
        const key = this.value();
        if (!isName(key)) throw Error('press_pdf_dict');
        dict[key.name] = this.value() ?? null;
      }
    }
    if (c === '[') {
      this.at += 1;
      const list: PdfValue[] = [];
      for (;;) { this.space(); if (s[this.at] === ']') { this.at += 1; return list; } const v = this.value(); if (v === undefined) return list; list.push(v); }
    }
    if (c === '/') { const m = /[^\s/<>[\](){}%]*/y; m.lastIndex = this.at + 1; const name = m.exec(s)![0]; this.at += 1 + name.length; return { name }; }
    if (c === '(') return this.string();
    if (c === '<') { const end = s.indexOf('>', this.at); const hex = s.slice(this.at + 1, end).replace(/\s/g, ''); this.at = end + 1; let out = ''; for (let i = 0; i < hex.length; i += 2) out += String.fromCharCode(parseInt((hex.slice(i, i + 2) + '0').slice(0, 2), 16)); return out; }
    const word = /[^\s/<>[\](){}%]+/y; word.lastIndex = this.at;
    const m = word.exec(s);
    if (!m) { this.at += 1; return null; }
    this.at += m[0].length;
    if (/^[+-]?[\d.]+$/.test(m[0])) {
      const ref = /\s+(\d+)\s+R(?![A-Za-z])/y; ref.lastIndex = this.at;
      if (/^\d+$/.test(m[0]) && ref.test(s)) { this.at = ref.lastIndex; return { ref: Number(m[0]) }; }
      return Number(m[0]);
    }
    return m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'null' ? null : m[0];
  }
  private string(): string {
    const { s } = this;
    let out = '', depth = 1, i = this.at + 1;
    for (; i < s.length; i += 1) {
      const c = s[i];
      if (c === '\\') {
        const n = s[i += 1];
        if (n >= '0' && n <= '7') { const oct = /[0-7]{1,3}/y; oct.lastIndex = i; const m = oct.exec(s)![0]; out += String.fromCharCode(parseInt(m, 8) & 255); i += m.length - 1; }
        else if (n === '\n') { /* a line continued */ } else out += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as Record<string, string>)[n] ?? n;
      } else if (c === '(') { depth += 1; out += c; } else if (c === ')') { depth -= 1; if (!depth) break; out += c; } else out += c;
    }
    this.at = i + 1;
    return out;
  }
}

interface Font { unicode: Map<number, string>; width: (cid: number) => number; space: number }

export type Inflate = (bytes: Uint8Array) => Uint8Array;
const latin = (bytes: Uint8Array): string => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1');

/** A read-only view of one PDF of the press. */
export class PressPdf {
  private readonly text: string;
  private readonly offsets = new Map<number, number>();
  private readonly objects = new Map<number, PdfValue>();
  private readonly fonts = new Map<number, Font>();
  readonly pages: { width: number; height: number; dict: PdfDict; number: number }[] = [];

  constructor(private readonly bytes: Uint8Array, private readonly inflate: Inflate) {
    this.text = latin(bytes);
    for (const m of this.text.matchAll(/(?:^|[\r\n])(\d+) 0 obj/g)) this.offsets.set(Number(m[1]), m.index + m[0].length);
    const catalog = [...this.offsets.keys()].map(n => this.object(n)).find(v => isDict(v) && isName(v.dict.Type) && v.dict.Type.name === 'Catalog') as PdfDict | undefined;
    if (catalog) this.walk(catalog.dict.Pages, new Set());
  }
  private object(n: number): PdfValue {
    if (!this.objects.has(n)) this.objects.set(n, this.offsets.has(n) ? new Reader(this.text, this.offsets.get(n)).value() ?? null : null);
    return this.objects.get(n)!;
  }
  private get(v: PdfValue | undefined): PdfValue | undefined { return isRef(v) ? this.object(v.ref) : v; }
  private walk(node: PdfValue | undefined, seen: Set<number>): void {
    if (isRef(node)) { if (seen.has(node.ref)) return; seen.add(node.ref); }
    const v = this.get(node);
    if (!isDict(v)) return;
    const kids = this.get(v.dict.Kids);
    if (Array.isArray(kids)) { for (const kid of kids) this.walk(kid, seen); return; }
    const box = this.get(v.dict.MediaBox);
    if (Array.isArray(box)) this.pages.push({ width: Number(box[2]), height: Number(box[3]), dict: v, number: isRef(node) ? node.ref : 0 });
  }
  private stream(ref: PdfValue | undefined): string {
    if (Array.isArray(ref)) return ref.map(r => this.stream(r)).join('\n');
    if (!isRef(ref)) return '';
    const dict = this.object(ref.ref), start = this.offsets.get(ref.ref)!;
    const open = /stream\r?\n/g; open.lastIndex = start;
    const m = open.exec(this.text);
    if (!m || !isDict(dict)) return '';
    const from = m.index + m[0].length, length = this.get(dict.dict.Length);
    const raw = this.bytes.subarray(from, typeof length === 'number' ? from + length : this.text.indexOf('endstream', from));
    return latin(dict.dict.Filter ? this.inflate(raw) : raw);
  }
  private font(ref: PdfValue | undefined): Font | undefined {
    if (!isRef(ref)) return undefined;
    const known = this.fonts.get(ref.ref);
    if (known) return known;
    const dict = this.object(ref.ref);
    if (!isDict(dict)) return undefined;
    const unicode = new Map<number, string>();
    const chars = (hex: string): string => { let out = ''; for (let i = 0; i < hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16)); return out; };
    const map = this.stream(dict.dict.ToUnicode);
    for (const part of map.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of part[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) unicode.set(parseInt(m[1], 16), chars(m[2]));
    for (const part of map.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const m of part[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      const lo = parseInt(m[1], 16), first = chars(m[3]);
      for (let c = lo; c <= parseInt(m[2], 16); c += 1) unicode.set(c, first.slice(0, -1) + String.fromCharCode(first.charCodeAt(first.length - 1) + c - lo));
    }
    const kids = this.get(dict.dict.DescendantFonts), kid = Array.isArray(kids) ? this.get(kids[0]) : undefined;
    const widths = new Map<number, number>(), fallback = isDict(kid) && typeof kid.dict.DW === 'number' ? kid.dict.DW : 1000;
    const list = isDict(kid) ? this.get(kid.dict.W) : undefined;
    if (Array.isArray(list)) for (let i = 0; i < list.length;) {
      const first = Number(list[i]), next = this.get(list[i + 1]);
      if (Array.isArray(next)) { next.forEach((w, k) => widths.set(first + k, Number(w))); i += 2; }
      else { for (let c = first; c <= Number(next); c += 1) widths.set(c, Number(list[i + 2])); i += 3; }
    }
    const width = (cid: number): number => widths.get(cid) ?? fallback;
    let space = 250;
    for (const [cid, u] of unicode) if (u === ' ') { space = width(cid); break; }
    const font = { unicode, width, space };
    this.fonts.set(ref.ref, font);
    return font;
  }

  /** The printed lines of one page (0-based), top to bottom. */
  lines(index: number): PrintedLine[] {
    const page = this.pages[index];
    const resources = this.get(page.dict.dict.Resources);
    const fonts = isDict(resources) ? this.get(resources.dict.Font) : undefined;
    const reader = new Reader(this.stream(page.dict.dict.Contents));
    interface Glyph { x: number; w: number; u: string; natural: number; size: number; y: number }
    const glyphs: Glyph[] = [];
    let ctm = [1, 0, 0, 1, 0, 0], tm = [1, 0, 0, 1, 0, 0], font: Font | undefined, size = 0, args: PdfValue[] = [];
    const stack: number[][] = [];
    const times = (a: number[], b: number[]): number[] => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
    const show = (items: PdfValue[]): void => {
      if (!font) return;
      const m = times(tm, ctm);
      if (Math.abs(m[1]) > 0.01) return;            // turned text is never a line of the book
      const k = Math.abs(m[0]) * size / 1000;
      let x = m[4];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (typeof item === 'number') { x -= item * k; continue; }
        if (typeof item !== 'string') continue;
        for (let c = 0; c + 1 < item.length; c += 2) {
          const cid = item.charCodeAt(c) * 256 + item.charCodeAt(c + 1), w = font.width(cid) * k;
          const u = font.unicode.get(cid) ?? '';
          // A space's adjustment comes right after it: that is the stretch.
          const after = c + 2 >= item.length && typeof items[i + 1] === 'number' ? -(items[i + 1] as number) * k : 0;
          glyphs.push({ x, w: u === ' ' ? w + after : w, u, natural: font.space * k, size: Math.abs(m[0]) * size, y: page.height - m[5] });
          x += w;
        }
      }
    };
    for (;;) {
      const v = reader.value();
      if (v === undefined) break;
      if (typeof v !== 'string' || !/^(q|Q|cm|BT|ET|Tf|Tm|Td|TJ|Tj|BI|[a-zA-Z*'"]{1,3})$/.test(v) || (args.length && v.length > 3)) { args.push(v); continue; }
      if (v === 'q') stack.push(ctm); else if (v === 'Q') ctm = stack.pop() ?? ctm;
      else if (v === 'cm') ctm = times(args.slice(-6) as number[], ctm);
      else if (v === 'BT') tm = [1, 0, 0, 1, 0, 0];
      else if (v === 'Tm') tm = args.slice(-6) as number[];
      else if (v === 'Td') tm = times([1, 0, 0, 1, Number(args.at(-2)), Number(args.at(-1))], tm);
      else if (v === 'Tf') { const name = args.at(-2); font = isDict(fonts) && isName(name) ? this.font(fonts.dict[name.name]) : undefined; size = Number(args.at(-1)); }
      else if (v === 'TJ') { const list = args.at(-1); if (Array.isArray(list)) show(list); }
      else if (v === 'Tj') show(args.slice(-1));
      args = [];
    }
    const rows = new Map<number, Glyph[]>();
    for (const g of glyphs) { const key = Math.round(g.y * 2) / 2; const near = [key, key - 0.5, key + 0.5].find(n => rows.has(n)) ?? key; if (!rows.has(near)) rows.set(near, []); rows.get(near)!.push(g); }
    const out: PrintedLine[] = [];
    for (const row of rows.values()) {
      row.sort((a, b) => a.x - b.x);
      let inked = row.filter(g => g.u.trim());
      if (!inked.length) continue;
      const sizes = new Map<number, number>();
      for (const g of inked) { const s = Math.round(g.size * 100) / 100; sizes.set(s, (sizes.get(s) ?? 0) + g.u.length); }
      const size = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
      // A drop cap shares the baseline of the last line beside it; it is not part of that line.
      inked = inked.filter(g => g.size < size * 1.6);
      const first = inked[0], last = inked[inked.length - 1];
      const spaces = row.filter(g => g.u === ' ' && g.x > first.x && g.x < last.x);
      out.push({
        page: index + 1, y: first.y, x: first.x, right: last.x + last.w, size,
        text: row.filter(g => g.size < size * 1.6).map(g => g.u).join('').replace(/\u2060/g, '').trim(),
        gaps: spaces.map(g => g.x + g.w / 2),
        stretch: spaces.length ? spaces.reduce((sum, g) => sum + g.w / g.natural, 0) / spaces.length : 1,
      });
    }
    return out.sort((a, b) => a.y - b.y || a.x - b.x);
  }
}
