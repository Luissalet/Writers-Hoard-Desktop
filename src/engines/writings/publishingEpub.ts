import {
  FOOTNOTE_ID_ATTR,
  FOOTNOTE_REF_SELECTOR,
  FOOTNOTE_TEXT_ATTR,
  footnoteAnchors,
  formatFootnoteMarker,
  type ExtractedFootnote,
} from '@/components/editor/footnotes/footnoteModel';
import { BOOK_OPENING_CLASS, PAPER_COLORS, bookStyleCss, titleOrnamentHtml } from './bookStyle';
import type { FootnoteMarkerStyle } from '@/types';
import { xmlSafeText, type PublishingDocument } from './publishingDocument';
import {formattingFromElement,formattingHtmlAttributes,INLINE_KEYS,BLOCK_KEYS,SCENE_BREAK_TEXT} from '@/components/editor/advanced/model';
import {EDITORIAL_PROSE_CSS} from '@/components/editor/advanced/proseStyle';

const XHTML_TAGS = new Set([
  'a', 'aside', 'b', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'hr', 'i', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong',
  'sub', 'sup', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul',
]);

/**
 * Written onto each footnote reference before the chapter is serialised, so
 * the reference can print its number without the walk carrying a counter.
 * Per chapter, each chapter is its own XHTML file with its own notes, and a
 * reader shows "3" beside the third note of the chapter, as the editor does;
 * at the end of the book the numbers count on and every reference points
 * into one shared notes file instead.
 */
const FOOTNOTE_NUMBER_ATTR = 'data-footnote-number';
/** The file the reference's `href` points into; empty for the chapter's own. */
const FOOTNOTE_FILE_ATTR = 'data-footnote-file';
/**
 * The chapter's number, folded into the note's ids (`footnoteAnchors`): the
 * shared notes file holds every chapter's asides, and two chapters can hold
 * a note with one id — the AI bridge uses the Markdown label as the id.
 */
const FOOTNOTE_SCOPE_ATTR = 'data-footnote-scope';
/** The one file that holds every note when they go at the end of the book. */
const NOTES_HREF = 'notes.xhtml';
/** The printed contents page, when the profile asks for one (`nav.xhtml` is the reader's own). */
const TOC_HREF = 'toc.xhtml';

// The characters XML cannot carry at all — C0 controls, non-characters, lone
// surrogates — are dropped by `xmlSafeText`, which lives beside the IR because
// the DOCX writer needs exactly the same guard and used to lack it. Any one of
// them makes the whole .epub unparseable. This function adds the part that is
// only ePub's: turning the five markup characters into entities.
function escapeXml(value: string): string {
  return xmlSafeText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** The picture files written into the book for this build: only these may be referenced. */
let bookImages: Set<string> | null = null;

function serializeXhtmlNode(node: Node): string {
  if (node.nodeType === 3) return escapeXml(node.textContent ?? '');
  if (!(node instanceof Element)) return '';
  const sourceTag = node.tagName.toLowerCase();
  if (sourceTag === 'img') {
    const src = node.getAttribute('src') ?? '';
    if (!bookImages?.has(src)) return '';
    const width = Number(node.getAttribute('data-wh-width'));
    const frame = node.getAttribute('data-wh-frame');
    return `<img class="wh-inline-image${frame && /^(border|rounded|polaroid)$/.test(frame) ? ` wh-frame-${frame}` : ''}" src="${escapeXml(src)}" alt="${escapeXml(node.getAttribute('alt') ?? '')}"${node.getAttribute('data-wh-width') === 'page' ? ' style="width:100%"' : [25, 50, 75, 100].includes(width) ? ` style="width:${width}%"` : ''} />`;
  }
  if (sourceTag === 'sup' && node.hasAttribute(FOOTNOTE_NUMBER_ATTR)) {
    // EPUB 3's own footnote vocabulary: a reader that knows `noteref` shows
    // the note in a pop-up and keeps the `aside` out of the flow.
    const anchors = footnoteAnchors(
      node.getAttribute(FOOTNOTE_ID_ATTR) ?? '',
      Number(node.getAttribute(FOOTNOTE_SCOPE_ATTR)),
    );
    const number = escapeXml(node.getAttribute(FOOTNOTE_NUMBER_ATTR) ?? '');
    const file = escapeXml(node.getAttribute(FOOTNOTE_FILE_ATTR) ?? '');
    return `<a epub:type="noteref" class="wh-noteref" href="${file}#${escapeXml(anchors.note)}" id="${escapeXml(anchors.ref)}"><sup>${number}</sup></a>`;
  }
  if (!XHTML_TAGS.has(sourceTag)) {
    return [...node.childNodes].map(serializeXhtmlNode).join('');
  }
  const tag = sourceTag === 'b' ? 'strong' : sourceTag === 'i' ? 'em' : sourceTag;
  const format=formattingFromElement(node);
  if(tag==='hr'&&format.ornament)return `<p class="wh-scene-break" data-wh-ornament="${format.ornament}" role="separator">${escapeXml(SCENE_BREAK_TEXT[format.ornament])}</p>`;
  const attributes: string[] = [];
  for(const[key,value]of Object.entries(formattingHtmlAttributes(format,tag==='span'?INLINE_KEYS:/^(p|h[1-6])$/.test(tag)?BLOCK_KEYS:[])))attributes.push(` ${key}="${escapeXml(value)}"`);
  if (tag === 'a') {
    const href = node.getAttribute('href');
    if (href) attributes.push(` href="${escapeXml(href)}"`);
  }
  const title = node.getAttribute('title');
  if (title) attributes.push(` title="${escapeXml(title)}"`);
  // A passage in another language is hyphenated and read aloud in its own.
  const lang = node.getAttribute('lang');
  if (lang && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(lang)) attributes.push(` xml:lang="${lang}" lang="${lang}"`);
  if (tag === 'table' && node.hasAttribute('data-wh-bilingual')) attributes.push(' class="wh-bilingual"');
  if (tag === 'p' && node.classList.contains(BOOK_OPENING_CLASS)) attributes.push(` class="${BOOK_OPENING_CLASS}"`);
  // A text effect keeps its class; the shared block CSS animates it where the reader allows.
  const effect = tag === 'span' ? node.getAttribute('data-wh-effect') : null;
  if (effect && /^(glow|shake|wave|rainbow|pulse|blur)$/.test(effect)) attributes.push(` class="wh-effect wh-effect-${effect}"`);
  // Boxed text keeps its look and label (the shared block CSS draws both).
  const callout = tag === 'aside' ? node.getAttribute('data-wh-callout') : null;
  if (callout && /^(note|info|question|tip|warning|readaloud|sidebar)$/.test(callout)) attributes.push(` class="wh-callout wh-callout-${callout}"`);
  if (tag === 'div' && /^(spell|item|creature)$/.test(node.getAttribute('data-wh-rules-card') ?? '')) attributes.push(` class="wh-rules-card wh-rules-card-${node.getAttribute('data-wh-rules-card')}"`);
  // A column break means nothing in a reflowing book.
  if (tag === 'div' && node.hasAttribute('data-wh-column-break')) return '';
  if (tag === 'br' || tag === 'hr') return `<${tag}${attributes.join('')} />`;
  return `<${tag}${attributes.join('')}>${[...node.childNodes].map(serializeXhtmlNode).join('')}</${tag}>`;
}

function numberFootnotes(
  root: ParentNode,
  style: FootnoteMarkerStyle,
  start: number,
  file: string,
  scope: number,
): ExtractedFootnote[] {
  const notes: ExtractedFootnote[] = [];
  for (const element of root.querySelectorAll(FOOTNOTE_REF_SELECTOR)) {
    const index = start + notes.length;
    element.setAttribute(FOOTNOTE_NUMBER_ATTR, formatFootnoteMarker(index, style));
    element.setAttribute(FOOTNOTE_SCOPE_ATTR, String(scope));
    if (file) element.setAttribute(FOOTNOTE_FILE_ATTR, file);
    notes.push({
      id: element.getAttribute(FOOTNOTE_ID_ATTR) ?? '',
      text: element.getAttribute(FOOTNOTE_TEXT_ATTR) ?? '',
      index,
    });
  }
  return notes;
}

/**
 * One note as EPUB 3 marks it. `backFile` is the chapter file the reference
 * lives in — empty when the aside sits in that same file, after the prose.
 * An aside in the shared notes file is an `endnote`, not a `footnote`: the
 * readers that pop notes up (Apple Books among them) hide a `footnote` aside
 * from the flow altogether, which in a file made of nothing else would leave
 * the reader a blank page titled "Notes". Both types pop up from a `noteref`.
 */
function footnoteAside(
  note: ExtractedFootnote,
  style: FootnoteMarkerStyle,
  scope: number,
  backFile = '',
): string {
  const anchors = footnoteAnchors(note.id, scope);
  const text = note.text.split(/\r?\n/).map(escapeXml).join('<br />');
  const marker = escapeXml(formatFootnoteMarker(note.index, style));
  const separator = style === 'numbers' ? '.' : '';
  const type = backFile ? 'endnote' : 'footnote';
  return `<aside epub:type="${type}" class="wh-footnote" id="${escapeXml(anchors.note)}"><p>${marker}${separator} ${text} <a href="${escapeXml(backFile)}#${escapeXml(anchors.ref)}">↩</a></p></aside>`;
}

/**
 * The chapter's prose as XHTML with its notes numbered from `start`. With no
 * `notesFile` the notes follow the prose as `aside`s in the same file; with
 * one, they are handed back for that file and the references point into it
 * (a cross-file `noteref` is valid EPUB 3, and the readers that pop notes up
 * follow it just the same).
 */
function toXhtmlFragment(
  html: string,
  style: FootnoteMarkerStyle,
  scope: number,
  start = 1,
  notesFile = '',
): { xhtml: string; notes: ExtractedFootnote[] } {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const notes = numberFootnotes(parsed.body, style, start, notesFile, scope);
  const body = [...parsed.body.childNodes].map(serializeXhtmlNode).join('');
  if (notesFile) return { xhtml: body, notes };
  return { xhtml: body + notes.map((note) => footnoteAside(note, style, scope)).join(''), notes };
}

function xhtmlPage(document: PublishingDocument, title: string, body: string): string {
  const locale = escapeXml(document.locale);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${locale}" lang="${locale}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body>${body}</body>
</html>`;
}

/** Build a self-contained EPUB 3 Blob with deterministic reading order. */
export async function buildPublishingEpub(document: PublishingDocument): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  // EPUB requires this to be the first ZIP member and stored without compression.
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>`);

  const manifest: string[] = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />',
    '<item id="styles" href="styles.css" media-type="text/css" />',
  ];
  const spine: string[] = [];
  const navigation: Array<{ href: string; title: string }> = [];

  if (document.cover) {
    const cover = document.cover;
    zip.file('EPUB/images/cover.png', cover.src.slice(cover.src.indexOf(',') + 1), { base64: true });
    zip.file('EPUB/cover.xhtml', xhtmlPage(document, cover.alt, `<section epub:type="cover" class="wh-book-cover"><img src="images/cover.png" alt="${escapeXml(cover.alt)}" width="${cover.width}" height="${cover.height}" /></section>`));
    manifest.push('<item id="cover-image" href="images/cover.png" media-type="image/png" properties="cover-image" />', '<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml" />');
    spine.push('<itemref idref="cover-page" />');
  }

  if (document.includeTitlePage) {
    const href = 'title.xhtml';
    const body = `<section class="title-page"><h1>${escapeXml(document.title)}</h1>${document.author ? `<p class="byline">${escapeXml(document.author)}</p>` : ''}<p>${document.wordCount.toLocaleString(document.locale)} ${escapeXml(document.wordLabel)} · ${escapeXml(new Date(document.generatedAt).toLocaleDateString(document.locale))}</p></section>`;
    zip.file(`EPUB/${href}`, xhtmlPage(document, document.title, body));
    manifest.push(`<item id="title" href="${href}" media-type="application/xhtml+xml" />`);
    spine.push('<itemref idref="title" />');
    navigation.push({ href, title: document.title });
  }

  if (document.copyright) {
    const href = 'copyright.xhtml';
    zip.file(`EPUB/${href}`, xhtmlPage(document, document.copyright, `<section class="copyright-page"><p>${escapeXml(document.copyright)}</p></section>`));
    manifest.push(`<item id="copyright" href="${href}" media-type="application/xhtml+xml" />`);
    spine.push('<itemref idref="copyright" />');
  }

  // The chapter list as a page of its own in the spine, after the title
  // page and before the first chapter — a reader that shows the `nav`
  // document in a side panel does not print it in the flow, and a writer who
  // asked for a contents page expects to turn to one.
  if (document.includeToc && document.sections.length > 0) {
    const href = TOC_HREF;
    const entries = document.sections
      .map((section, index) => `<li><a href="section-${index + 1}.xhtml">${escapeXml(section.title)}</a></li>`)
      .join('');
    const body = `<nav class="wh-toc"><h1>${escapeXml(document.tocTitle)}</h1><ol>${entries}</ol></nav>`;
    zip.file(`EPUB/${href}`, xhtmlPage(document, document.tocTitle, body));
    manifest.push(`<item id="toc" href="${href}" media-type="application/xhtml+xml" />`);
    spine.push('<itemref idref="toc" />');
    navigation.push({ href, title: document.tocTitle });
  }

  const bookNotes = document.footnotePlacement === 'book';
  // Each chapter's notes, for the one notes file after the last chapter.
  const notesBody: string[] = [];
  let nextNumber = 1;
  // The manuscript's own pictures, when the profile keeps them, become files of the book.
  bookImages = new Set();
  const withFiles = document.sections.map((section, index) => {
    if (!section.portableHtml.includes('<img')) return section.portableHtml;
    const parsed = new DOMParser().parseFromString(section.portableHtml, 'text/html');
    [...parsed.body.querySelectorAll('img')].forEach((image, n) => {
      const match = /^data:image\/(png|jpe?g|gif|webp);base64,/i.exec(image.getAttribute('src') ?? '');
      if (!match) { image.remove(); return; }
      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const file = `images/inline-${index + 1}-${n + 1}.${ext}`;
      const src = image.getAttribute('src')!;
      zip.file(`EPUB/${file}`, src.slice(src.indexOf(',') + 1).replace(/\s+/g, ''), { base64: true });
      manifest.push(`<item id="inline-${index + 1}-${n + 1}" href="${file}" media-type="image/${ext === 'jpg' ? 'jpeg' : ext}" />`);
      bookImages!.add(file);
      image.setAttribute('src', file);
    });
    return parsed.body.innerHTML;
  });
  document.sections.forEach((section, index) => {
    const id = `section-${index + 1}`;
    const href = `${id}.xhtml`;
    const synopsis = section.synopsis ? `<p class="synopsis">${escapeXml(section.synopsis)}</p>` : '';
    const fragment = toXhtmlFragment(
      withFiles[index],
      document.footnoteStyle,
      index + 1,
      bookNotes ? nextNumber : 1,
      bookNotes ? NOTES_HREF : '',
    );
    if (bookNotes && fragment.notes.length > 0) {
      nextNumber += fragment.notes.length;
      notesBody.push(
        `<h2>${escapeXml(section.title)}</h2>`
        + fragment.notes.map((note) => footnoteAside(note, document.footnoteStyle, index + 1, href)).join(''),
      );
    }
    // The chapter's header image travels inside the book as its own file.
    let header = { before: '', after: '' };
    const picture = section.headerImage && /^data:image\/(png|jpe?g|gif|webp);base64,/i.exec(section.headerImage.src);
    if (section.headerImage && picture) {
      const ext = picture[1].toLowerCase() === 'jpg' ? 'jpeg' : picture[1].toLowerCase();
      const file = `images/${id}.${ext === 'jpeg' ? 'jpg' : ext}`;
      zip.file(`EPUB/${file}`, section.headerImage.src.slice(section.headerImage.src.indexOf(',') + 1).replace(/\s+/g, ''), { base64: true });
      manifest.push(`<item id="${id}-image" href="${file}" media-type="image/${ext}" />`);
      const img = `<img class="wh-chapter-image wh-chapter-image--${section.headerImage.layout}" src="${file}" alt="" />`;
      header = section.headerImage.layout === 'beside'
        ? { before: '', after: img }
        : { before: `${section.headerImage.layout === 'banner' && section.headerImage.label ? `<p class="wh-chapter-label">${escapeXml(section.headerImage.label)}</p>` : ''}${img}`, after: '' };
    }
    const body = `<section class="chapter">${header.before}<h1>${escapeXml(section.title)}</h1>${titleOrnamentHtml(document.bookStyle)}${header.after}${synopsis}${fragment.xhtml}</section>`;
    zip.file(`EPUB/${href}`, xhtmlPage(document, section.title, body));
    manifest.push(`<item id="${id}" href="${href}" media-type="application/xhtml+xml" />`);
    spine.push(`<itemref idref="${id}" />`);
    navigation.push({ href, title: section.title });
  });

  if (notesBody.length > 0) {
    const body = `<section epub:type="endnotes" class="wh-endnotes"><h1>${escapeXml(document.notesLabel)}</h1>${notesBody.join('')}</section>`;
    zip.file(`EPUB/${NOTES_HREF}`, xhtmlPage(document, document.notesLabel, body));
    manifest.push(`<item id="notes" href="${NOTES_HREF}" media-type="application/xhtml+xml" />`);
    spine.push('<itemref idref="notes" />');
    navigation.push({ href: NOTES_HREF, title: document.notesLabel });
  }

  if (document.bibliography.length > 0 && document.bibliographyTitle) {
    const href = 'bibliography.xhtml';
    const body = `<section><h1>${escapeXml(document.bibliographyTitle)}</h1>${document.bibliography.map(citation => `<p>${escapeXml(citation)}</p>`).join('')}</section>`;
    zip.file(`EPUB/${href}`, xhtmlPage(document, document.bibliographyTitle, body));
    manifest.push(`<item id="bibliography" href="${href}" media-type="application/xhtml+xml" />`);
    spine.push('<itemref idref="bibliography" />');
    navigation.push({ href, title: document.bibliographyTitle });
  }

  if (document.blurb) {
    const href = 'blurb.xhtml';
    zip.file(`EPUB/${href}`, xhtmlPage(document, document.blurb.title, `<section class="blurb"><h1>${escapeXml(document.blurb.title)}</h1>${document.blurb.text.split(/\n+/).map(line => `<p>${escapeXml(line)}</p>`).join('')}</section>`));
    manifest.push(`<item id="blurb" href="${href}" media-type="application/xhtml+xml" />`);
    spine.push('<itemref idref="blurb" />');
    navigation.push({ href, title: document.blurb.title });
  }

  const navBody = `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc" id="toc"><h1>${escapeXml(document.title)}</h1><ol>${navigation.map(item => `<li><a href="${item.href}">${escapeXml(item.title)}</a></li>`).join('')}</ol></nav>`;
  zip.file('EPUB/nav.xhtml', xhtmlPage(document, document.title, navBody));
  zip.file('EPUB/styles.css', `${EDITORIAL_PROSE_CSS}\nbody { font-family: serif; line-height: 1.55; margin: 5%; }
h1 { text-align: center; margin: 1.5em 0 1em; }
p { margin: 0 0 0.5em; }
.title-page { text-align: center; margin-top: 30%; }
.synopsis { font-style: italic; text-align: center; margin-bottom: 2em; }
blockquote { margin: 1em 2em; font-style: italic; }
pre, code { font-family: monospace; }
.wh-toc ol { list-style: none; padding-left: 0; }
.wh-toc li { margin: 0 0 0.5em; }
.wh-noteref { text-decoration: none; }
.wh-footnote { margin-top: 1.5em; padding-top: 0.5em; border-top: 1px solid #999; font-size: 0.85em; }
.wh-footnote + .wh-footnote { margin-top: 0; padding-top: 0; border-top: 0; }
.wh-endnotes h2 { text-align: left; font-size: 1em; margin: 1.5em 0 0.5em; }
.wh-endnotes .wh-footnote { margin-top: 0; padding-top: 0; border-top: 0; font-size: 1em; }
.wh-bilingual { width: 100%; table-layout: fixed; }
.wh-bilingual td { border: 0; vertical-align: top; padding: 0 0.7em 0.45em 0; }
.wh-bilingual p { text-indent: 0; margin: 0; }
table { border-collapse: collapse; }
td, th { border: 1px solid #777; padding: 0.25em; }
.wh-inline-image { display: block; max-width: 100%; margin: 1em auto; }
.wh-frame-border { border: 1px solid #888; padding: 4px; } .wh-frame-rounded { border-radius: 12px; } .wh-frame-polaroid { background: #fff; padding: 8px 8px 28px; box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.wh-chapter-image { display: block; max-width: 100%; max-height: 60vh; margin: 0 auto 1em; }
.wh-chapter-image--banner { width: 100%; max-height: 30vh; object-fit: cover; }
.wh-chapter-image--beside { float: left; max-width: 40%; margin: 0.3em 1em 0.8em 0; }
.wh-chapter-label { text-align: center; font-size: 0.75em; letter-spacing: 0.24em; text-transform: uppercase; margin: 0 0 0.8em; }${document.bookStyle ? `\n${bookStyleCss(document.bookStyle, 'section.chapter', 'section.chapter > h1')}\nbody{background:${PAPER_COLORS[document.bookStyle.paper].background};color:${PAPER_COLORS[document.bookStyle.paper].ink}}` : ''}${document.cover ? '\n.wh-book-cover{margin:0;text-align:center}.wh-book-cover img{display:block;width:auto;height:auto;max-width:100%;max-height:95vh;margin:auto;object-fit:contain}' : ''}`);

  const modified = new Date(document.generatedAt).toISOString().replace(/\.\d{3}Z$/, 'Z');
  zip.file('EPUB/package.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="publication-id" xml:lang="${escapeXml(document.locale)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="publication-id">${escapeXml(document.identifier)}</dc:identifier>
    <dc:title>${escapeXml(document.title)}</dc:title>${document.author ? `\n    <dc:creator>${escapeXml(document.author)}</dc:creator>` : ''}
    <dc:language>${escapeXml(document.locale)}</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>${manifest.join('')}</manifest>
  <spine>${spine.join('')}</spine>
</package>`);

  bookImages = null;
  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
