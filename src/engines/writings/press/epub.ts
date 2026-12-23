/**
 * The book as an EPUB 3: the same chapters, notes, verses and letters as the
 * printed one, in text that flows. It says nothing about colour or absolute sizes,
 * so it reads the same on white, on black and with the letters as large as wanted.
 */
import type { BookBlock, BookChapter, Inline, InlinePiece, PressBook } from './types';
import { typeset } from './typeset';

const WORDS = {
  es: { contents: 'Índice', cover: 'Cubierta', title: 'Portada', credits: 'Créditos', dedication: 'Dedicatoria', epigraph: 'Cita inicial', notes: 'Notas', start: 'Comienzo', back: 'Volver al texto', chapter: 'Capítulo', summary: 'Texto con estructura de capítulos, notas enlazadas e índice.' },
  en: { contents: 'Contents', cover: 'Cover', title: 'Title page', credits: 'Credits', dedication: 'Dedication', epigraph: 'Epigraph', notes: 'Notes', start: 'Beginning', back: 'Back to the text', chapter: 'Chapter', summary: 'Text with chapter structure, linked notes and a table of contents.' },
};
// eslint-disable-next-line no-control-regex -- characters XML cannot carry
const FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const xml = (value: string): string => value.replace(FORBIDDEN, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `@charset "UTF-8";
html { -webkit-text-size-adjust: 100%; }
body { margin: 0 4%; line-height: 1.45; text-align: justify; -webkit-hyphens: auto; -epub-hyphens: auto; hyphens: auto; widows: 2; orphans: 2; }
p { margin: 0; text-indent: 1.3em; }
p.flush, .break + p, h1 + p, h2 + p, h3 + p, .head + p, figure + p, blockquote + p, .verse + p, .letter + p, table + p { text-indent: 0; }
p.center { text-align: center; text-indent: 0; } p.right { text-align: right; text-indent: 0; }
h1, h2, h3 { font-weight: normal; line-height: 1.2; text-align: center; -webkit-hyphens: none; hyphens: none; break-after: avoid; page-break-after: avoid; }
h1 { font-size: 1.5em; margin: 0; } h2 { font-size: 1.1em; margin: 1.6em 0 .6em; } h3 { font-size: 1em; font-style: italic; margin: 1.3em 0 .4em; }
.left h1, .left h2, .left h3 { text-align: left; }
.head { margin: 3em 0 2.2em; break-after: avoid; page-break-after: avoid; }
.over { font-size: .95em; letter-spacing: .08em; text-align: center; text-indent: 0; margin: 0 0 .7em; } .left .over { text-align: left; }
.under { font-style: italic; text-align: center; text-indent: 0; margin: .6em 0 0; } .left .under { text-align: left; }
.sc { font-variant: small-caps; letter-spacing: .04em; }
.keep { white-space: nowrap; }
.break { text-align: center; text-indent: 0; margin: 1.1em 0; }
.blank { height: 1.4em; }
blockquote { margin: 1em 1.3em; } blockquote .source, .verse .source { text-align: right; text-indent: 0; margin-top: .3em; }
.verse { margin: 1.1em 0 1.1em 1.8em; text-align: left; -webkit-hyphens: none; hyphens: none; }
.verse p { text-indent: -1.4em; padding-left: 1.4em; } .stanza { margin: 0 0 .9em; break-inside: avoid; page-break-inside: avoid; }
.letter { margin: 1.1em 1.3em; } .letter .place { text-align: right; font-style: italic; text-indent: 0; margin-bottom: .5em; } .letter .greeting { text-indent: 0; } .letter .signature { text-align: right; text-indent: 0; margin-top: .5em; }
.aside { margin: 1.1em 0; padding: .1em 0 .1em 1em; border-left: .15em solid; }
figure { margin: 1.2em 0; text-align: center; break-inside: avoid; page-break-inside: avoid; } figcaption { font-size: .85em; text-indent: 0; margin-top: .4em; }
img { max-width: 100%; height: auto; } .cover { margin: 0; text-align: center; } .cover img { max-height: 98vh; }
table { border-collapse: collapse; margin: 1.1em auto; font-size: .92em; text-align: left; -webkit-hyphens: none; hyphens: none; } th, td { padding: .25em .7em; vertical-align: top; } th { font-weight: normal; font-variant: small-caps; border-bottom: 1px solid; } caption { font-size: .92em; padding-bottom: .4em; }
ul, ol { margin: .7em 0 .7em 1.5em; padding: 0; } li { margin: 0; } li > p { text-indent: 0; }
pre { white-space: pre-wrap; font-size: .85em; text-align: left; margin: 1em 0; }
a { color: inherit; } a.ref { text-decoration: none; font-size: .75em; line-height: 0; vertical-align: super; padding: 0 .1em; }
.notes { margin-top: 2.5em; padding-top: .8em; border-top: 1px solid; font-size: .87em; } .notes p { text-indent: 0; margin: 0 0 .4em; } .notes a { text-decoration: none; }
.sheet { margin: 14% 0 0; text-align: center; } .sheet p { text-indent: 0; } .sheet h1 { font-size: 1.9em; margin: 1.2em 0 .5em; } .sheet .house { margin-top: 5em; }
.credits { margin: 20% 10% 0 0; font-size: .85em; text-align: left; -webkit-hyphens: none; hyphens: none; } .credits p { text-indent: 0; margin: 0 0 .6em; }
.dedication { margin: 25% 0 0 35%; font-style: italic; text-align: right; } .dedication p, .epigraph p { text-indent: 0; }
.epigraph { margin: 0 0 1.6em 34%; font-size: .94em; text-align: left; } .epigraph .source { margin-top: .2em; } .alone { margin-top: 25%; }
nav ol { list-style: none; margin: 1em 0; } nav li { margin: .35em 0; text-align: left; } nav ol ol { margin: .2em 0 .6em 1.3em; } nav a { text-decoration: none; }
`;

interface Note { id: string; html: string }
class Writer {
  notes: Note[] = [];
  count = 0;
  readonly lang: string;
  readonly chapter: string;
  readonly picture: (src: string) => string | undefined;
  readonly scene: string;
  readonly w: typeof WORDS['es'];
  constructor(lang: string, chapter: string, picture: (src: string) => string | undefined, scene: string, w: typeof WORDS['es']) { this.lang = lang; this.chapter = chapter; this.picture = picture; this.scene = scene; this.w = w; }

  /** Dashes that open an aside stay with their word, as on the printed page. */
  private text(value: string, previous: string): string {
    const parts = typeset(value, this.lang, previous).split(/((?:(?<=^|[\s\u00a0(«“¿¡])—[^\s—]+))/g);
    return parts.map((part, i) => i % 2 ? `<span class="keep">${xml(part)}</span>` : xml(part)).join('');
  }
  inline(c: Inline | undefined, previous = ''): string {
    if (c === undefined) return '';
    if (typeof c === 'string') return this.text(c, previous);
    if (Array.isArray(c)) { let last = previous; return c.map(piece => { const html = this.inline(piece, last); last = typeof piece === 'string' ? piece.slice(-1) || last : 'x'; return html; }).join(''); }
    return this.piece(c);
  }
  private piece(c: InlinePiece): string {
    const wrap = (name: string, inner: Inline, attributes = ''): string => `<${name}${attributes}>${this.inline(inner, 'x')}</${name}>`;
    if (c.br) return '<br/>';
    if (c.em !== undefined) return wrap('em', c.em);
    if (c.strong !== undefined) return wrap('strong', c.strong);
    if (c.sc !== undefined) return wrap('span', c.sc, ' class="sc"');
    if (c.sup !== undefined) return wrap('sup', c.sup);
    if (c.sub !== undefined) return wrap('sub', c.sub);
    if (c.u !== undefined) return wrap('u', c.u);
    if (c.s !== undefined) return wrap('s', c.s);
    if (c.code !== undefined) return `<code>${xml(c.code)}</code>`;
    if (c.note !== undefined) {
      const n = ++this.count, id = `${this.chapter}-n${n}`;
      this.notes.push({ id, html: this.inline(c.note, '') });
      return `<a class="ref" epub:type="noteref" role="doc-noteref" href="#${id}" id="${id}r">${n}</a>`;
    }
    if (c.link !== undefined) return `<a href="${xml(c.link)}">${this.inline(c.c, 'x')}</a>`;
    if (c.lang) return wrap('span', c.c ?? '', ` xml:lang="${xml(c.lang)}" lang="${xml(c.lang)}"`);
    return this.inline(c.c, 'x');
  }
  blocks(blocks: readonly BookBlock[], first = false): string {
    let opening = first;
    return blocks.map(b => {
      const was = opening;
      opening = false;
      switch (b.t) {
        case 'p': return `<p${b.align ? ` class="${b.align}"` : was || b.flush ? ' class="flush"' : ''}>${this.inline(b.c)}</p>`;
        case 'h': return `<h${Math.min(3, (b.level ?? 1) + 1)}>${this.inline(b.c)}</h${Math.min(3, (b.level ?? 1) + 1)}>`;
        case 'break': { const look = b.look ?? this.scene; return look === 'blank' ? '<div class="break blank" role="separator"></div>' : `<div class="break" role="separator">${xml(look === 'line' ? '—' : look)}</div>`; }
        case 'quote': return `<blockquote>${this.blocks(b.blocks ?? [], true)}${b.source ? `<p class="source">${this.inline(b.source)}</p>` : ''}</blockquote>`;
        case 'verse': return `<div class="verse">${b.title ? `<p class="sc">${this.inline(b.title)}</p>` : ''}${(b.stanzas ?? []).map(stanza => `<div class="stanza">${stanza.map(line => `<p>${this.inline(line, 'x') || '&#160;'}</p>`).join('')}</div>`).join('')}${b.source ? `<p class="source">${this.inline(b.source)}</p>` : ''}</div>`;
        case 'letter': return `<div class="letter">${b.place ? `<p class="place">${this.inline(b.place)}</p>` : ''}${b.greeting ? `<p class="greeting">${this.inline(b.greeting)}</p>` : ''}${this.blocks(b.blocks ?? [])}${b.signature ? `<p class="signature sc">${this.inline(b.signature)}</p>` : ''}</div>`;
        case 'aside': return `<aside class="aside">${b.title ? `<p class="flush"><strong>${this.inline(b.title)}</strong></p>` : ''}${this.blocks(b.blocks ?? [], true)}</aside>`;
        case 'list': { const name = b.ordered ? 'ol' : 'ul'; return `<${name}${b.ordered && (b.start ?? 1) !== 1 ? ` start="${b.start}"` : ''}>${(b.items ?? []).map(item => `<li>${typeof item === 'object' && !Array.isArray(item) && 'blocks' in item ? this.blocks((item as { blocks: BookBlock[] }).blocks, true) : this.inline(item as Inline)}</li>`).join('')}</${name}>`; }
        case 'table': return `<table>${b.caption ? `<caption>${this.inline(b.caption)}</caption>` : ''}${b.head ? `<thead><tr>${b.head.map(cell => `<th scope="col">${this.inline(cell)}</th>`).join('')}</tr></thead>` : ''}<tbody>${(b.rows ?? []).map(row => `<tr>${row.map(cell => `<td>${this.inline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
        case 'image': return this.figure(b.src ?? '', b.caption, b.alt, b.width);
        case 'images': return (b.images ?? []).map(p => this.figure(p.src, p.caption, p.alt)).join('');
        case 'code': return `<pre><code>${xml(b.text ?? '')}</code></pre>`;
        case 'space': return '<div class="break blank" role="separator"></div>';
        default: return '';
      }
    }).join('\n');
  }
  figure(source: string, caption?: Inline, alt?: string, width?: number): string {
    const file = this.picture(source);
    if (!file) return '';
    return `<figure><img src="${file}" alt="${xml(alt ?? plain(caption))}"${width && width < 1 ? ` style="width:${Math.round(width * 100)}%"` : ''}/>${caption ? `<figcaption>${this.inline(caption)}</figcaption>` : ''}</figure>`;
  }
  epigraph(e: { text: Inline; source?: Inline }, alone = false): string { return `<div class="epigraph${alone ? ' alone' : ''}" ${alone ? 'epub:type="epigraph" role="doc-epigraph"' : ''}><p><em>${this.inline(e.text)}</em></p>${e.source ? `<p class="source sc">${this.inline(e.source)}</p>` : ''}</div>`; }
  footnotes(): string {
    if (!this.notes.length) return '';
    return `<section class="notes" epub:type="footnotes">${this.notes.map((note, i) => `<aside epub:type="footnote" role="doc-footnote" id="${note.id}"><p><a href="#${note.id}r" title="${xml(this.w.back)}">${i + 1}.</a> ${note.html}</p></aside>`).join('')}</section>`;
  }
}

export function plain(c: Inline | undefined): string {
  if (c === undefined) return '';
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(plain).join('');
  if (c.note !== undefined) return '';
  return c.br ? ' ' : c.code ?? plain(c.em ?? c.strong ?? c.sc ?? c.sup ?? c.sub ?? c.u ?? c.s ?? c.c);
}

const roman = (n: number): string => { let rest = n, out = ''; for (const [v, g] of [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const) while (rest >= v) { out += g; rest -= v; } return out; };
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', 'svg+xml': 'image/svg+xml', svg: 'image/svg+xml' };

export interface EpubFile { path: string; data: string | Uint8Array; store?: boolean }
/** Every file of the book, `mimetype` first. */
export function epubFiles(book: PressBook, meta: { identifier: string; modified: Date; description?: string }): EpubFile[] {
  const lang = book.lang === 'en' ? 'en' : book.lang, w = WORDS[book.lang === 'en' ? 'en' : 'es'], files: EpubFile[] = [], manifest: string[] = [], spine: string[] = [], landmarks: string[] = [];
  const left = book.design === 'meseta' || book.design === 'ensayo' || book.design === 'lamina';
  const scene = { aldina: '❦', meseta: 'blank', bolsillo: '* * *', ensayo: 'blank', lamina: 'blank' }[book.design];
  const chosen = typeof book.options?.scene === 'string' ? book.options.scene : scene;
  const pictures = new Map<string, string>();
  const picture = (source: string, role = ''): string | undefined => {
    const known = pictures.get(source);
    if (known) return known;
    const match = /^data:image\/([a-z+]+);base64,/i.exec(source), type = match && TYPES[match[1].toLowerCase()];
    if (!match || !type) return undefined;
    const ext = type === 'image/jpeg' ? 'jpg' : type === 'image/svg+xml' ? 'svg' : type.slice(6), name = `images/${role || `p${pictures.size + 1}`}.${ext}`;
    const raw = atob(source.slice(match[0].length).replace(/\s+/g, ''));
    files.push({ path: `EPUB/${name}`, data: Uint8Array.from(raw, c => c.charCodeAt(0)), store: true });
    manifest.push(`<item id="${role || `img${pictures.size + 1}`}" href="${name}" media-type="${type}"${role === 'cover-image' ? ' properties="cover-image"' : ''}/>`);
    pictures.set(source, name);
    return name;
  };
  const page = (id: string, title: string, body: string, attributes = '', linear = true): void => {
    files.push({ path: `EPUB/${id}.xhtml`, data: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">\n<head><meta charset="UTF-8"/><title>${xml(title)}</title><link rel="stylesheet" type="text/css" href="book.css"/></head>\n<body${left ? ' class="left"' : ''}${attributes}>\n${body}\n</body>\n</html>\n` });
    manifest.push(`<item id="${id}" href="${id}.xhtml" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="${id}"${linear ? '' : ' linear="no"'}/>`);
  };
  const writer = (id: string): Writer => new Writer(lang, id, picture, chosen, w);
  const front = writer('front'), title = typeset(book.title, lang);

  const art = book.cover?.image?.src ? picture(book.cover.image.src, 'cover-image') : undefined;
  if (art) { page('cover', w.cover, `<section class="cover" epub:type="cover"><img src="${art}" alt="${xml(title)}" role="doc-cover"/></section>`); landmarks.push(`<li><a epub:type="cover" href="cover.xhtml">${w.cover}</a></li>`); }
  if (book.front?.['title-page'] !== false) {
    const house = [book.imprint?.publisher, [book.imprint?.city, book.imprint?.year].filter(Boolean).join(', ')].filter(Boolean) as string[];
    page('title', w.title, `<section class="sheet" epub:type="titlepage">${book.author ? `<p class="sc">${xml(book.author)}</p>` : ''}<h1>${front.inline(book.title)}</h1>${book.subtitle ? `<p><em>${front.inline(book.subtitle)}</em></p>` : ''}${house.length ? `<p class="house">${house.map(xml).join('<br/>')}</p>` : ''}</section>`);
    landmarks.push(`<li><a epub:type="titlepage" href="title.xhtml">${w.title}</a></li>`);
    const im = book.imprint ?? {}, lines = [im.edition, ...(im.credits ?? []), im.copyright, im.isbn && `ISBN ${im.isbn}`, im.deposit, im.rights].filter(Boolean) as string[];
    if (lines.length) page('credits', w.credits, `<section class="credits" epub:type="copyright-page" role="doc-credits">${lines.map(line => `<p>${front.inline(line)}</p>`).join('')}</section>`);
  }
  if (book.dedication) page('dedication', w.dedication, `<section class="dedication" epub:type="dedication" role="doc-dedication"><p>${front.inline(book.dedication)}</p></section>`);
  if (book.epigraph) page('epigraph', w.epigraph, front.epigraph(book.epigraph, true));

  interface Entry { href: string; title: string; children: Entry[]; part: boolean }
  const entries: Entry[] = [];
  let start = '';
  book.chapters.forEach((chapter: BookChapter, index) => {
    const id = `c${String(index + 1).padStart(3, '0')}`, writing = writer(id);
    if (chapter.kind === 'plate' || chapter.kind === 'map') { if (chapter.image) page(id, plain(chapter.image.caption) || chapter.image.alt || title, writing.figure(chapter.image.src, chapter.image.caption, chapter.image.alt)); return; }
    if (chapter.kind === 'sheet') return;
    const name = plain(chapter.title), label = plain(chapter.label), number = chapter.number;
    const over = number !== undefined ? (book.design === 'aldina' ? roman(number) : String(number)) : label;
    const heading = name || over || title;
    // One heading per chapter: the number is part of it, so a screen reader says both.
    const head = `<header class="head"><h1>${over && name ? `<span class="over sc" style="display:block">${xml(over)}</span>` : ''}${name ? writing.inline(chapter.title) : xml(typeset(heading, lang))}</h1>${chapter.subtitle ? `<p class="under">${writing.inline(chapter.subtitle)}</p>` : ''}</header>`;
    const body = `${chapter.image ? writing.figure(chapter.image.src, chapter.image.caption) : ''}${head}${chapter.epigraph ? writing.epigraph(chapter.epigraph) : ''}\n${writing.blocks(chapter.blocks, true)}`;
    const part = chapter.kind === 'part', kind = part ? 'epub:type="part" role="doc-part"' : chapter.kind === 'matter' ? 'epub:type="bodymatter"' : 'epub:type="chapter" role="doc-chapter"';
    page(id, typeset(heading, lang), `<section ${kind} aria-label="${xml(typeset(heading, lang))}">${body}\n${writing.footnotes()}</section>`);
    start ||= `${id}.xhtml`;
    const entry: Entry = { href: `${id}.xhtml`, title: typeset([number !== undefined && name ? `${over}.` : part && label && name ? `${label}.` : '', name || (number !== undefined ? `${w.chapter} ${number}` : over) || title].filter(Boolean).join(' '), lang), children: [], part };
    const last = entries[entries.length - 1];
    if (!part && last?.part && chapter.kind !== 'matter') last.children.push(entry); else entries.push(entry);
  });
  if (typeof book.colophon === 'string') page('colophon', book.lang === 'en' ? 'Colophon' : 'Colofón', `<section class="sheet" epub:type="colophon" role="doc-colophon"><p>${front.inline(book.colophon)}</p></section>`);
  if (start) landmarks.push(`<li><a epub:type="bodymatter" href="${start}">${w.start}</a></li>`);
  landmarks.push(`<li><a epub:type="toc" href="nav.xhtml">${w.contents}</a></li>`);

  const list = (items: Entry[]): string => `<ol>${items.map(item => `<li><a href="${item.href}">${xml(item.title)}</a>${item.children.length ? list(item.children) : ''}</li>`).join('')}</ol>`;
  files.push({ path: 'EPUB/nav.xhtml', data: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">\n<head><meta charset="UTF-8"/><title>${w.contents}</title><link rel="stylesheet" type="text/css" href="book.css"/></head>\n<body${left ? ' class="left"' : ''}>\n<nav epub:type="toc" role="doc-toc" id="toc"><h1>${w.contents}</h1>${list(entries)}</nav>\n<nav epub:type="landmarks" id="landmarks" hidden="hidden"><ol>${landmarks.join('')}</ol></nav>\n</body>\n</html>\n` });
  // Older readers look for the contents here.
  let order = 0;
  const points = (items: Entry[]): string => items.map(item => { order += 1; return `<navPoint id="n${order}" playOrder="${order}"><navLabel><text>${xml(item.title)}</text></navLabel><content src="${item.href}"/>${points(item.children)}</navPoint>`; }).join('');
  files.push({ path: 'EPUB/toc.ncx', data: `<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${lang}"><head><meta name="dtb:uid" content="${xml(meta.identifier)}"/></head><docTitle><text>${xml(title)}</text></docTitle><navMap>${points(entries)}</navMap></ncx>\n` });
  files.push({ path: 'EPUB/book.css', data: CSS });
  const contents = book.front?.contents ?? 'front';
  if (contents !== 'none') { const at = contents === 'back' ? spine.length : spine.findIndex(item => item.includes('"c001"')); spine.splice(at < 0 ? spine.length : at, 0, '<itemref idref="nav"/>'); } else spine.push('<itemref idref="nav" linear="no"/>');
  const isbn = book.imprint?.isbn?.replace(/[^0-9X]/gi, '');
  const year = String(book.imprint?.year ?? '').match(/^\d{4}$/)?.[0];
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">${xml(meta.identifier)}</dc:identifier>${isbn && /^(97[89]\d{10}|\d{9}[\dX])$/i.test(isbn) ? `\n<dc:identifier id="isbn">urn:isbn:${isbn}</dc:identifier>` : ''}
<dc:title id="t">${xml(title)}</dc:title>${book.subtitle ? `\n<dc:title id="st">${xml(typeset(book.subtitle, lang))}</dc:title>\n<meta refines="#t" property="title-type">main</meta>\n<meta refines="#st" property="title-type">subtitle</meta>` : ''}
<dc:language>${lang}</dc:language>${book.author ? `\n<dc:creator id="a">${xml(book.author)}</dc:creator>\n<meta refines="#a" property="role" scheme="marc:relators">aut</meta>` : ''}${book.imprint?.publisher ? `\n<dc:publisher>${xml(book.imprint.publisher)}</dc:publisher>` : ''}${year ? `\n<dc:date>${year}</dc:date>` : ''}${book.imprint?.copyright ? `\n<dc:rights>${xml(book.imprint.copyright)}</dc:rights>` : ''}${meta.description ? `\n<dc:description>${xml(meta.description)}</dc:description>` : ''}
<meta property="dcterms:modified">${meta.modified.toISOString().slice(0, 19)}Z</meta>
<meta property="schema:accessMode">textual</meta>${pictures.size ? '\n<meta property="schema:accessMode">visual</meta>' : ''}
<meta property="schema:accessModeSufficient">textual</meta>
<meta property="schema:accessibilityFeature">structuralNavigation</meta>
<meta property="schema:accessibilityFeature">tableOfContents</meta>
<meta property="schema:accessibilityFeature">displayTransformability</meta>
<meta property="schema:accessibilityHazard">none</meta>
<meta property="schema:accessibilitySummary">${w.summary}</meta>${art ? '\n<meta name="cover" content="cover-image"/>' : ''}
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="css" href="book.css" media-type="text/css"/>
${manifest.join('\n')}
</manifest>
<spine toc="ncx">
${spine.join('\n')}
</spine>
</package>
`;
  return [
    { path: 'mimetype', data: 'application/epub+zip', store: true },
    { path: 'META-INF/container.xml', data: '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n' },
    { path: 'EPUB/package.opf', data: opf }, ...files,
  ];
}
