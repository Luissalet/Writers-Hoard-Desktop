/**
 * From the manuscript to the book: the editor's HTML read as what it means on a
 * printed page. Every block keeps the address it has in its chapter
 * (`<writing id>:<n>`, the n-th block of the chapter), so a place on the page leads
 * back to the words it came from.
 */
import type { BookBlock, BookChapter, BookPicture, Inline } from './types';

export interface ChapterSource { id: string; title: string; html: string; number?: number; kicker?: string; image?: string }
export interface ManuscriptWords { chapter: string; numbered: string }

const BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'blockquote', 'ul', 'ol', 'table', 'pre', 'div', 'aside', 'figure', 'details', 'section', 'article', 'img']);
const ORNAMENTS: Record<string, string> = { line: 'line', asterism: '⁂', dots: '•\u2002•\u2002•', diamond: '◇', space: 'blank' };
/** A line that stands for a scene break: ***, * * *, ⁂, #, ~ … */
const STARS = /^\s*(?:[*＊·•~#–—_-](?:\s*[*＊·•~#–—_-]){0,6}|⁂|❦|❧)\s*$/u;
const PART = /^(?:(?:primera|segunda|tercera|cuarta|quinta|sexta|séptima|octava|novena|décima|última)\s+parte|(?:parte|libro|part|book)\s+(?:\d+|[ivxlc]+|un[oa]|dos|tres|cuatro|cinco|seis|siete|one|two|three|four|five|six|seven))\b/iu;

const tag = (node: Node): string => (node as Element).tagName?.toLowerCase() ?? '';
const isText = (node: Node): boolean => node.nodeType === 3;
const isElement = (node: Node): node is Element => node.nodeType === 1;
const text = (node: Node): string => (node.textContent ?? '').replace(/\u200b/g, '');

/** Neighbouring strings joined, nothing nested without need. */
function pack(pieces: Inline[]): Inline {
  const out: Inline[] = [];
  for (const piece of pieces.flatMap(p => Array.isArray(p) ? p : [p])) {
    if (piece === '') continue;
    if (typeof piece === 'string' && typeof out[out.length - 1] === 'string') out[out.length - 1] = `${out[out.length - 1] as string}${piece}`; else out.push(piece);
  }
  return out.length === 0 ? '' : out.length === 1 && typeof out[0] === 'string' ? out[0] : out;
}

export function inlineOf(node: Node): Inline {
  if (isText(node)) return text(node).replace(/[\t\r\n]+/g, ' ');
  if (!isElement(node)) return '';
  const inner = (): Inline => pack([...node.childNodes].map(inlineOf));
  const name = tag(node);
  if (name === 'br') return { br: true };
  if (name === 'img' || node.getAttribute('contenteditable') === 'false' && !text(node).trim()) return '';
  if (name === 'sup' && node.hasAttribute('data-footnote-id')) return { note: pack((node.getAttribute('data-footnote') ?? '').split(/\r?\n/).flatMap((line, i) => i ? [{ br: true }, line] : [line])) };
  const c = inner();
  if (c === '') return '';
  if (name === 'strong' || name === 'b') return { strong: c };
  if (name === 'em' || name === 'i') return { em: c };
  if (name === 'u') return { u: c };
  if (name === 's' || name === 'del' || name === 'strike') return { s: c };
  if (name === 'sup') return { sup: c };
  if (name === 'sub') return { sub: c };
  if (name === 'code') return { code: text(node) };
  if (name === 'a' && /^https?:/i.test(node.getAttribute('href') ?? '')) return { link: node.getAttribute('href')!, c };
  if (node.getAttribute('data-wh-small-caps') === 'true') return { sc: c };
  const lang = node.getAttribute('lang');
  return lang ? { lang: lang.slice(0, 2), c } : c;
}

const alignOf = (node: Element): 'right' | 'center' | undefined => {
  const value = node.getAttribute('data-wh-align') ?? /text-align:\s*(\w+)/.exec(node.getAttribute('style') ?? '')?.[1];
  return value === 'right' || value === 'center' ? value : undefined;
};
const pictureOf = (img: Element, id: string): BookBlock | undefined => {
  const src = img.getAttribute('src') ?? '';
  if (!src) return undefined;
  const width = Number(img.getAttribute('data-wh-width')), alt = img.getAttribute('alt')?.trim();
  return { t: 'image', id, src, fit: 'width', ...(width > 0 && width < 100 ? { width: width / 100 } : {}), ...(alt ? { alt } : {}) };
};

/** Lines of a paragraph written with line breaks, when they read as verse. */
function versesOf(p: Element): Inline[] | undefined {
  if (p.querySelectorAll('br').length < 2) return undefined;
  const lines: Node[][] = [[]];
  const walk = (node: Node): void => { for (const child of [...node.childNodes]) { if (tag(child) === 'br') lines.push([]); else if (isElement(child) && child.querySelector('br')) walk(child); else lines[lines.length - 1].push(child); } };
  walk(p);
  const rows = lines.map(nodes => pack(nodes.map(inlineOf))), lengths = lines.map(nodes => nodes.map(text).join('').trim().length).filter(Boolean);
  return lengths.length >= 3 && lengths.reduce((a, b) => a + b, 0) / lengths.length < 52 && Math.max(...lengths) < 90 ? rows : undefined;
}

function blocksOf(nodes: readonly Node[], base: string, options: { emptyIsBreak: boolean }): BookBlock[] {
  const out: BookBlock[] = [];
  const nested = (el: Element, id: string): BookBlock[] => blocksOf([...el.childNodes].filter(n => isElement(n) || text(n).trim()), `${id}.`, { emptyIsBreak: false });
  let empties = 0;
  nodes.forEach((node, index) => {
    const id = `${base}${index}`;
    if (isText(node)) { const c = text(node).trim(); if (c) out.push({ t: 'p', id, c }); return; }
    if (!isElement(node)) return;
    const name = tag(node);
    const pushText = (block: BookBlock): void => { if (empties && options.emptyIsBreak && out.length && out[out.length - 1].t !== 'break' && block.t !== 'break') out.push({ t: 'break', id: `${id}^`, look: 'blank' }); empties = 0; out.push(block); };
    if (name === 'p') {
      const images = [...node.querySelectorAll('img')], bare = text(node).trim();
      if (!bare && images.length) { images.forEach((img, n) => { const block = pictureOf(img, n ? `${id}.${n}` : id); if (block) out.push(block); }); empties = 0; return; }
      if (!bare) { empties += 1; return; }
      if (STARS.test(bare) && !(bare.length === 1 && /[–—-]/.test(bare))) { empties = 0; out.push({ t: 'break', id }); return; }
      const rows = versesOf(node);
      if (rows) {
        const stanzas: Inline[][] = [[]];
        for (const row of rows) if (row === '' || (typeof row === 'string' && !row.trim())) { if (stanzas[stanzas.length - 1].length) stanzas.push([]); } else stanzas[stanzas.length - 1].push(typeof row === 'string' ? row.trim() : row);
        const last = out[out.length - 1], found = stanzas.filter(s => s.length);
        if (last?.t === 'verse') last.stanzas!.push(...found); else pushText({ t: 'verse', id, stanzas: found });
        return;
      }
      const align = alignOf(node), style = node.getAttribute('data-wh-paragraph-style');
      const block: BookBlock = { t: 'p', id, c: inlineOf(node), ...(align ? { align } : {}) };
      pushText(style === 'quote' ? { t: 'quote', id, blocks: [{ ...block, id: `${id}.0` }] } : block);
      return;
    }
    if (/^h[1-6]$/.test(name)) { if (text(node).trim()) { empties = 0; out.push({ t: 'h', id, level: Math.max(1, Math.min(3, Number(name[1]) - 1)), c: inlineOf(node) }); } return; }
    if (name === 'hr') { empties = 0; const look = ORNAMENTS[node.getAttribute('data-wh-ornament') ?? '']; out.push({ t: 'break', id, ...(look ? { look } : {}) }); return; }
    if (name === 'img') { const block = pictureOf(node, id); if (block) out.push(block); return; }
    if (name === 'figure') { const img = node.querySelector('img'), block = img && pictureOf(img, id), caption = node.querySelector('figcaption'); if (block) out.push({ ...block, ...(caption && text(caption).trim() ? { caption: inlineOf(caption) } : {}) }); else out.push(...nested(node, id)); return; }
    if (name === 'pre') { pushText({ t: 'code', id, text: text(node).replace(/\n$/, '') }); return; }
    if (name === 'ul' || name === 'ol') {
      const items = [...node.children].filter(li => tag(li) === 'li').map((li, n) => { const inner = nested(li, `${id}.${n}`); return inner.length === 1 && inner[0].t === 'p' ? inner[0].c! : { blocks: inner }; });
      if (items.length) pushText({ t: 'list', id, items, ...(name === 'ol' ? { ordered: true, start: Number(node.getAttribute('start') ?? 1) || 1 } : {}) });
      return;
    }
    if (name === 'table') {
      const rows = [...node.querySelectorAll('tr')].map(tr => [...tr.children].map(cell => ({ head: tag(cell) === 'th', c: pack([...cell.childNodes].flatMap((child, n) => n && BLOCKS.has(tag(child)) ? [{ br: true } as Inline, inlineOf(child)] : [inlineOf(child)])) })));
      if (!rows.length) return;
      const head = rows[0].every(cell => cell.head) ? rows.shift()!.map(cell => cell.c) : undefined;
      pushText({ t: 'table', id, ...(head ? { head } : {}), rows: rows.map(row => row.map(cell => cell.c)) });
      return;
    }
    if (name === 'blockquote') {
      const source = node.querySelector('[data-wh-attribution]'), inner = nested(node, id).filter(b => !source || b.t !== 'p' || JSON.stringify(b.c) !== JSON.stringify(inlineOf(source)));
      if (inner.length === 1 && inner[0].t === 'verse') pushText({ ...inner[0], id, ...(source ? { source: inlineOf(source) } : {}) });
      else if (inner.length) pushText({ t: 'quote', id, blocks: inner, ...(source ? { source: inlineOf(source) } : {}) });
      return;
    }
    if (node.hasAttribute('data-wh-page-break')) { out.push({ t: 'newpage', id }); return; }
    if (node.hasAttribute('data-wh-column-break')) return;
    if (node.hasAttribute('data-wh-letter')) {
      const inner = nested(node, id), letter: BookBlock = { t: 'letter', id, blocks: inner };
      if (inner.length > 2 && inner[0].t === 'p' && inner[0].align === 'right') { letter.place = inner[0].c; inner.shift(); }
      if (inner.length > 1 && inner[inner.length - 1].t === 'p' && inner[inner.length - 1].align === 'right') letter.signature = inner.pop()!.c;
      pushText(letter);
      return;
    }
    if (name === 'aside' || node.hasAttribute('data-wh-email') || node.hasAttribute('data-wh-rules-card')) { const inner = nested(node, id); if (inner.length) pushText({ t: 'aside', id, blocks: inner }); return; }
    if (name === 'details') { const summary = node.querySelector('summary'); if (summary && text(summary).trim()) out.push({ t: 'h', id, level: 3, c: inlineOf(summary) }); out.push(...blocksOf([...node.childNodes].filter(n => n !== summary && (isElement(n) || text(n).trim())), `${id}.`, { emptyIsBreak: false })); return; }
    // Anything else is read for the paragraphs it holds.
    if ([...node.children].some(child => BLOCKS.has(tag(child)))) out.push(...nested(node, id));
    else if (text(node).trim()) pushText({ t: 'p', id, c: inlineOf(node) });
  });
  while (out.length && out[out.length - 1].t === 'break') out.pop();
  while (out.length && out[0].t === 'break') out.shift();
  return out;
}

/** One chapter of the manuscript as a chapter of the book. */
export function chapterOf(source: ChapterSource): BookChapter {
  const body = new DOMParser().parseFromString(source.html, 'text/html').body;
  const nodes = [...body.childNodes].filter(n => isElement(n) || text(n).trim());
  // A blank paragraph now and then marks a pause; between every two it is only a habit.
  const paragraphs = nodes.filter(n => tag(n) === 'p'), empty = paragraphs.filter(n => !text(n).trim() && !(n as Element).querySelector('img')).length;
  const blocks = blocksOf(nodes, `${source.id}:`, { emptyIsBreak: empty > 0 && empty < (paragraphs.length - empty) * 0.34 });
  const kicker = source.kicker?.trim(), raw = source.title.trim(), number = kicker ? undefined : source.number;
  const same = (a: string, b: string): boolean => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;
  // "Capítulo 3" over a chapter numbered 3 says the same thing twice.
  const title = number !== undefined && same(raw.replace(/^(cap[íi]tulo|chapter)\s+/i, ''), String(number)) ? '' : kicker && same(kicker, raw) ? '' : raw;
  if (blocks[0]?.t === 'h' && typeof blocks[0].c === 'string' && same(blocks[0].c.trim(), raw)) blocks.shift();
  const words = text(body).trim().split(/\s+/).filter(Boolean).length;
  const part = PART.exec(kicker || raw);
  if (part && words < 40) {
    const named = PART.exec(raw)?.[0] ?? '', label = kicker || part[0], rest = (!kicker || same(named.trim(), kicker) ? raw.slice(named.length) : raw).replace(/^[\s:.,–—-]+/, '');
    return { id: source.id, kind: 'part', label, ...(rest && !same(rest, label) ? { title: rest } : {}), blocks: [], ...(blocks.length ? { epigraph: { text: pack(blocks.flatMap((b, i) => [...(i ? [{ br: true } as Inline] : []), b.c ?? ''])) } } : {}) };
  }
  return {
    id: source.id, kind: number === undefined ? 'matter' : 'chapter', ...(number === undefined ? {} : { number }), ...(kicker ? { label: kicker } : {}),
    ...(title ? { title } : !kicker && number === undefined ? { title: raw } : {}), ...(source.image ? { image: { src: source.image, fit: 'top' } as BookPicture } : {}), blocks,
  };
}

/** The words of every paragraph, by block address: what the text proofs read and what their corrections are measured in. */
export interface BlockWords { block: string; text: string; /** Where a line ends inside it: offsets of `text`. */ breaks?: number[] }
export function wordsOf(html: string, id: string): BlockWords[] {
  const body = new DOMParser().parseFromString(html, 'text/html').body, out: BlockWords[] = [];
  const breaksOf = (node: Node): number[] => {
    const at: number[] = [];
    let offset = 0;
    const walk = (parent: Node): void => parent.childNodes.forEach(child => { if (isText(child)) offset += text(child).length; else if (tag(child) === 'br') at.push(offset); else walk(child); });
    walk(node);
    return at;
  };
  const visit = (nodes: readonly Node[], base: string): void => nodes.forEach((node, index) => {
    const address = `${base}${index}`;
    if (isElement(node) && [...node.children].some(child => BLOCKS.has(tag(child)) || tag(child) === 'li' || tag(child) === 'tbody' || tag(child) === 'tr')) visit([...node.childNodes].filter(n => isElement(n) || text(n).trim()), `${address}.`);
    else if (tag(node) !== 'pre' && (node.textContent ?? '').trim()) { const breaks = isElement(node) && node.querySelector('br') ? breaksOf(node) : []; out.push({ block: address, text: node.textContent ?? '', ...(breaks.length ? { breaks } : {}) }); }
  });
  visit([...body.childNodes].filter(n => isElement(n) || text(n).trim()), `${id}:`);
  return out;
}
