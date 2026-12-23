import type { ISectionOptions, Paragraph, ParagraphChild, Table, TableOfContents } from 'docx';
import { FOOTNOTE_REF_SELECTOR, FOOTNOTE_TEXT_ATTR } from '@/components/editor/footnotes/footnoteModel';
import type { PublishingDocument } from './publishingDocument';
import { PAPER_COLORS, TITLE_ORNAMENT_TEXT, TRIM_SIZES, type BookStyle } from './bookStyle';
import {formattingFromElement,SCENE_BREAK_TEXT} from '@/components/editor/advanced/model';

type DocxModule = typeof import('docx');

/** What a block-level HTML element can become in the DOCX body. */
type BlockChild = Paragraph | Table;

interface InlineStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  monospace?: boolean;
  smallCaps?:boolean;
  /** Half points and plain hex, as the runs take them. */
  size?: number;
  color?: string;
  /** Inside <pre>: newlines and runs of spaces are content, not layout. */
  preformatted?: boolean;
}

interface BlockContext {
  /** Nesting depth of the enclosing list; 0 outside any list. */
  listLevel: number;
  /** Concrete numbering instance the enclosing list counts on. */
  listInstance: number;
  /** Next free numbering instance, shared by the whole document. */
  nextInstance: { value: number };
  /** Inside a <blockquote>: indent and italicise the paragraphs it holds. */
  quoted: boolean;
  /** Which kind of Word note a reference becomes. */
  notes: Notes;
  images: WordImages;
  /** The book style, when the profile sets one: the gap after each paragraph. */
  book?: BookStyle;
  /** The book's language, for the labels of boxed text. */
  locale?: string;
}

/** The label a boxed block prints over its text, as the editor draws it. */
const CALLOUT_LABELS: Record<string, { es: string; en: string; fill: string; border: string }> = {
  note: { es: '✎ Nota', en: '✎ Note', fill: 'F1EEE6', border: '8A7A55' },
  info: { es: 'ℹ Info', en: 'ℹ Info', fill: 'E8F0F8', border: '3D85C6' },
  question: { es: '? Pregunta', en: '? Question', fill: 'F2ECF7', border: '8E7CC3' },
  tip: { es: '✦ Idea', en: '✦ Idea', fill: 'EDF5E9', border: '6AA84F' },
  warning: { es: '! Aviso', en: '! Warning', fill: 'F8E9E8', border: 'C0504D' },
  readaloud: { es: '❝ Leer en voz alta', en: '❝ Read aloud', fill: 'F3EAD7', border: 'A0763C' },
  sidebar: { es: '▣ Recuadro', en: '▣ Sidebar', fill: 'EEF3EE', border: '5B7F5A' },
};

const BLOCK_TAGS = new Set([
  'aside', 'blockquote', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'hr', 'ol', 'p', 'pre', 'section', 'table', 'ul',
]);

const ROW_GROUP_TAGS = new Set(['thead', 'tbody', 'tfoot']);

/**
 * Written onto each footnote reference by `numberFootnotes` before the body
 * is walked, so the inline pass can emit the reference run without carrying
 * a counter through every call. The number is the note's id in the file:
 * Word wants those unique across the document, so it counts on through the
 * chapters rather than restarting with each.
 *
 * Whether the id is a footnote's or an endnote's is decided once per file
 * (`Notes.kind`): `docx` writes real Word footnotes (`word/footnotes.xml`)
 * or real Word endnotes (`word/endnotes.xml`), and Word itself numbers and
 * places them — at the foot of the page, or after the last chapter. Word
 * numbers footnotes continuously too; a writer who wants them restarting per
 * chapter sets that in Word's footnote options, as they always have.
 */
const FOOTNOTE_NUMBER_ATTR = 'data-footnote-number';

/** The notes of the whole file, by number, as the `docx` Document takes them. */
type NoteBodies = Record<number, { children: Paragraph[] }>;

interface Notes {
  kind: 'footnotes' | 'endnotes';
  bodies: NoteBodies;
}

function numberFootnotes(root: ParentNode, docx: DocxModule, notes: NoteBodies): void {
  for (const element of root.querySelectorAll(FOOTNOTE_REF_SELECTOR)) {
    const number = Object.keys(notes).length + 1;
    element.setAttribute(FOOTNOTE_NUMBER_ATTR, String(number));
    const lines = (element.getAttribute(FOOTNOTE_TEXT_ATTR) ?? '').split(/\r?\n/);
    notes[number] = {
      children: [new docx.Paragraph({
        children: lines.map((line, index) => new docx.TextRun({
          text: line,
          break: index === 0 ? undefined : 1,
        })),
      })],
    };
  }
}

/** The manuscript's own pictures decoded for this build (src → Word image), when the profile keeps them. */
type WordImages = Map<string, { type: 'png' | 'jpg' | 'gif'; data: Uint8Array; width: number; height: number }>;

function imageRunFor(element: Element, docx: DocxModule, images: WordImages): ParagraphChild | null {
  const image = images.get(element.getAttribute('src') ?? '');
  if (!image) return null;
  const percent = Number(element.getAttribute('data-wh-width'));
  const target = element.getAttribute('data-wh-width') === 'page' ? 520 : [25, 50, 75, 100].includes(percent) ? 520 * percent / 100 : Math.min(520, image.width);
  const scale = Math.min(target / image.width, 680 / image.height);
  return new docx.ImageRun({ type: image.type, data: image.data, transformation: { width: Math.round(image.width * scale), height: Math.round(image.height * scale) } });
}

function inlineChildren(
  nodes: Iterable<Node>,
  docx: DocxModule,
  notes: Notes,
  images: WordImages,
  style: InlineStyle = {},
): ParagraphChild[] {
  const children: ParagraphChild[] = [];
  for (const node of nodes) {
    if (node.nodeType === 3) {
      const raw = node.textContent ?? '';
      if (style.preformatted) {
        raw.split('\n').forEach((line, index) => {
          children.push(new docx.TextRun({
            text: line,
            break: index === 0 ? undefined : 1,
            bold: style.bold,
            italics: style.italics,
            underline: style.underline ? {} : undefined,
            font: style.monospace ? 'Courier New' : undefined,
            smallCaps:style.smallCaps,
          }));
        });
        continue;
      }
      const text = raw.replace(/\s+/g, ' ');
      if (!text) continue;
      children.push(new docx.TextRun({
        text,
        bold: style.bold,
        italics: style.italics,
        underline: style.underline ? {} : undefined,
        font: style.monospace ? 'Courier New' : undefined,
        smallCaps:style.smallCaps,
        size: style.size,
        color: style.color,
      }));
      continue;
    }
    if (!(node instanceof Element)) continue;
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') {
      children.push(new docx.TextRun({ break: 1 }));
      continue;
    }
    if (tag === 'img') { const run = imageRunFor(node, docx, images); if (run) children.push(run); continue; }
    if (tag === 'ul' || tag === 'ol') continue;
    if (tag === 'sup' && node.hasAttribute(FOOTNOTE_NUMBER_ATTR)) {
      const id = Number(node.getAttribute(FOOTNOTE_NUMBER_ATTR));
      children.push(notes.kind === 'endnotes'
        ? new docx.EndnoteReferenceRun(id)
        : new docx.FootnoteReferenceRun(id));
      continue;
    }
    const format = formattingFromElement(node);
    const nextStyle: InlineStyle = {
      ...style,
      bold: style.bold || tag === 'strong' || tag === 'b',
      italics: style.italics || tag === 'em' || tag === 'i',
      underline: style.underline || tag === 'u' || tag === 'a',
      monospace: style.monospace || tag === 'code',
      smallCaps:format.smallCaps??style.smallCaps,
      size: format.fontSize ? Math.round(format.fontSize * 2) : style.size,
      color: /^#[0-9a-f]{6}$/i.test(format.color ?? '') ? format.color!.slice(1) : style.color,
    };
    children.push(...inlineChildren(node.childNodes, docx, notes, images, nextStyle));
  }
  return children;
}

function headingFor(tag: string, docx: DocxModule) {
  if (tag === 'h1') return docx.HeadingLevel.HEADING_2;
  if (tag === 'h2') return docx.HeadingLevel.HEADING_3;
  if (tag === 'h3') return docx.HeadingLevel.HEADING_4;
  if (tag === 'h4') return docx.HeadingLevel.HEADING_5;
  return docx.HeadingLevel.HEADING_6;
}

function hasBlockChildren(element: Element): boolean {
  return [...element.children].some(child => BLOCK_TAGS.has(child.tagName.toLowerCase()));
}

function blocksFromChildren(
  element: Element,
  docx: DocxModule,
  context: BlockContext,
): BlockChild[] {
  const blocks: BlockChild[] = [];
  for (const child of element.childNodes) {
    if (child instanceof Element && BLOCK_TAGS.has(child.tagName.toLowerCase())) {
      blocks.push(...paragraphsFromElement(child, docx, context));
    } else if (child.nodeType === 3 && child.textContent?.trim()) {
      blocks.push(new docx.Paragraph({ children: inlineChildren([child], docx, context.notes, context.images) }));
    }
  }
  return blocks;
}

/**
 * A list item's own text, as the one numbered paragraph Word gives an item.
 * The editor wraps an item's text in `<p>`, and an item can hold several: each
 * block after the first starts a new line of the item, where a plain run of
 * runs would glue the last word of one paragraph to the first of the next.
 * Nested lists are skipped here (`inlineChildren` drops them) and follow as
 * paragraphs of their own.
 */
function listItemChildren(item: Element, docx: DocxModule, notes: Notes, images: WordImages): ParagraphChild[] {
  const children: ParagraphChild[] = [];
  let afterBlock = false;
  for (const node of item.childNodes) {
    // Source indentation between two blocks is layout, not a space in the text.
    if (node.nodeType === 3 && !node.textContent?.trim() && (afterBlock || children.length === 0)) continue;
    const block = node instanceof Element && BLOCK_TAGS.has(node.tagName.toLowerCase());
    const runs = inlineChildren([node], docx, notes, images);
    if (runs.length === 0) continue;
    if ((block || afterBlock) && children.length > 0) children.push(new docx.TextRun({ break: 1 }));
    children.push(...runs);
    afterBlock = block;
  }
  return children;
}

function listBlocks(
  element: Element,
  docx: DocxModule,
  context: BlockContext,
): BlockChild[] {
  const reference = element.tagName.toLowerCase() === 'ul'
    ? 'publishing-bullets'
    : 'publishing-numbers';
  // Every outermost list gets its own concrete instance: sharing one makes Word
  // continue a single counter across every ordered list in the file.
  const instance = context.listLevel === 0
    ? context.nextInstance.value++
    : context.listInstance;
  const level = Math.min(context.listLevel, 5);
  const nested: BlockContext = {
    ...context,
    listLevel: context.listLevel + 1,
    listInstance: instance,
  };
  const blocks: BlockChild[] = [];
  const items = [...element.children].filter(child => child.tagName.toLowerCase() === 'li');
  for (const item of items) {
    const children = listItemChildren(item, docx, context.notes, context.images);
    if (children.length > 0) {
      blocks.push(new docx.Paragraph({
        children,
        numbering: { reference, level, instance },
        spacing: { after: 80 },
      }));
    }
    for (const child of [...item.children].filter(node => ['ul', 'ol'].includes(node.tagName.toLowerCase()))) {
      blocks.push(...paragraphsFromElement(child, docx, nested));
    }
  }
  return blocks;
}

function rowElements(element: Element): Element[] {
  const rows: Element[] = [];
  for (const child of element.children) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'tr') {
      rows.push(child);
    } else if (ROW_GROUP_TAGS.has(tag)) {
      for (const row of child.children) {
        if (row.tagName.toLowerCase() === 'tr') rows.push(row);
      }
    }
  }
  return rows;
}

function spanOf(cell: Element, attribute: string): number | undefined {
  const value = Number.parseInt(cell.getAttribute(attribute) ?? '', 10);
  return Number.isFinite(value) && value > 1 ? value : undefined;
}

function cellBlocks(cell: Element, docx: DocxModule, context: BlockContext): BlockChild[] {
  const header = cell.tagName.toLowerCase() === 'th';
  if (hasBlockChildren(cell)) {
    const blocks = blocksFromChildren(cell, docx, context);
    if (blocks.length > 0) return blocks;
  }
  // A cell may never be empty in OOXML: an empty paragraph is the empty cell.
  return [new docx.Paragraph({
    children: inlineChildren(cell.childNodes, docx, context.notes, context.images, { bold: header }),
  })];
}

function tableBlocks(
  element: Element,
  docx: DocxModule,
  context: BlockContext,
): BlockChild[] {
  const rows = rowElements(element);
  if (rows.length === 0) return blocksFromChildren(element, docx, context);
  // Two texts side by side are columns, not a grid.
  const border = element.hasAttribute('data-wh-bilingual') ? { style: docx.BorderStyle.NONE, size: 0, color: 'auto' } : { style: docx.BorderStyle.SINGLE, size: 1, color: '999999' };
  return [new docx.Table({
    width: { size: 100, type: docx.WidthType.PERCENTAGE },
    borders: {
      top: border,
      bottom: border,
      left: border,
      right: border,
      insideHorizontal: border,
      insideVertical: border,
    },
    rows: rows.map((row, rowIndex) => new docx.TableRow({
      children: [...row.children]
        .filter(cell => ['td', 'th'].includes(cell.tagName.toLowerCase()))
        .map(cell => {
          // A striped book table: the header row darker, every other row lightly shaded.
          const fill = !context.book?.stripedTables ? undefined : cell.tagName.toLowerCase() === 'th' ? 'D9D9D9' : rowIndex % 2 === 0 && rowIndex > 0 ? 'EFEFEF' : undefined;
          return new docx.TableCell({
            columnSpan: spanOf(cell, 'colspan'),
            rowSpan: spanOf(cell, 'rowspan'),
            ...(fill ? { shading: { fill, type: docx.ShadingType.CLEAR, color: 'auto' } } : {}),
            children: cellBlocks(cell, docx, context),
          });
        }),
    })),
  })];
}

function paragraphsFromElement(
  element: Element,
  docx: DocxModule,
  context: BlockContext,
): BlockChild[] {
  const tag = element.tagName.toLowerCase();
  if (tag === 'ul' || tag === 'ol') return listBlocks(element, docx, context);
  if (tag === 'img') { const run = imageRunFor(element, docx, context.images); return run ? [new docx.Paragraph({ alignment: docx.AlignmentType.CENTER, spacing: { after: 160 }, children: [run] })] : []; }
  if (tag === 'table') return tableBlocks(element, docx, context);
  // A column break: in a two-column book the next text starts the next column.
  if (tag === 'div' && element.hasAttribute('data-wh-column-break')) return context.book?.columns === 2 ? [new docx.Paragraph({ children: [new docx.ColumnBreak()] })] : [];
  // Boxed text (a note, a read-aloud box, a sidebar): one shaded, bordered cell with its label on top.
  const rulesCard = tag === 'div' && element.hasAttribute('data-wh-rules-card');
  if (rulesCard || (tag === 'aside' && CALLOUT_LABELS[element.getAttribute('data-wh-callout') ?? ''])) {
    // A rules card (spell, item, creature) is boxed the same way, its title already inside it.
    const kind = rulesCard ? { es: '', en: '', fill: 'F8EEDD', border: '9A3A1C' } : CALLOUT_LABELS[element.getAttribute('data-wh-callout')!];
    const label = (context.locale ?? '').toLowerCase().startsWith('en') ? kind.en : kind.es;
    const border = { style: docx.BorderStyle.SINGLE, size: 8, color: kind.border };
    const inner = blocksFromChildren(element, docx, { ...context, quoted: false });
    return [new docx.Table({
      width: { size: 100, type: docx.WidthType.PERCENTAGE },
      borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
      rows: [new docx.TableRow({ cantSplit: true, children: [new docx.TableCell({
        shading: { fill: kind.fill, type: docx.ShadingType.CLEAR, color: 'auto' },
        margins: { top: 100, bottom: 100, left: 160, right: 160 },
        children: [...(label ? [new docx.Paragraph({ children: [new docx.TextRun({ text: label, bold: true, size: 18, color: kind.border })], spacing: { after: 80 } })] : []), ...(inner.length ? inner : [new docx.Paragraph({ children: inlineChildren(element.childNodes, docx, context.notes, context.images) })])],
      })] })],
    }), new docx.Paragraph({ spacing: { after: 120 }, children: [] })];
  }
  if (tag === 'hr') {
    // The manuscript convention for a scene or POV break.
    return [new docx.Paragraph({
      children: [new docx.TextRun({ text: formattingFromElement(element).ornament?SCENE_BREAK_TEXT[formattingFromElement(element).ornament!]:'* * *' })],
      alignment: docx.AlignmentType.CENTER,
      spacing: { before: 240, after: 240 },
    })];
  }
  if (/^h[1-6]$/.test(tag)) {
    return [new docx.Paragraph({
      children: inlineChildren(element.childNodes, docx, context.notes, context.images),
      heading: headingFor(tag, docx),
      spacing: { before: 200, after: 100 },
    })];
  }
  if (tag === 'blockquote') {
    if (hasBlockChildren(element)) {
      return blocksFromChildren(element, docx, { ...context, quoted: true });
    }
    return [new docx.Paragraph({
      children: inlineChildren(element.childNodes, docx, context.notes, context.images, { italics: true }),
      indent: { left: 720, right: 720 },
      spacing: { after: 120 },
    })];
  }
  if (tag === 'p' || tag === 'pre') {
    const format=formattingFromElement(element),source=element.cloneNode(true)as Element,initials:BlockChild[]=[];
    if(tag==='p'&&format.dropCap){
      const text=source.textContent??'',letter=/[\p{L}\p{N}]/u.exec(text);
      if(letter){
        const grapheme=[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text.slice(letter.index))][0]?.segment??'';
        const end=letter.index+grapheme.length,initial=text.slice(0,end);let remaining=end;
        const walker=source.ownerDocument.createTreeWalker(source,4);let node=walker.nextNode();
        while(node&&remaining>0){const value=node.textContent??'',count=Math.min(remaining,value.length);node.textContent=value.slice(count);remaining-=count;node=walker.nextNode();}
        initials.push(new docx.Paragraph({children:[new docx.TextRun({text:initial,size:72})],keepNext:true,frame:{type:'alignment',alignment:{x:docx.HorizontalPositionAlign.LEFT,y:docx.VerticalPositionAlign.TOP},dropCap:docx.DropCapType.DROP,lines:3,width:0,height:0,anchor:{horizontal:docx.FrameAnchorType.TEXT,vertical:docx.FrameAnchorType.TEXT},wrap:docx.FrameWrap.AROUND,space:{horizontal:120,vertical:0}}}));
      }
    }
    const children = inlineChildren(source.childNodes, docx, context.notes, context.images, {
      italics: context.quoted,
      monospace: tag === 'pre',
      preformatted: tag === 'pre',
    });
    const indent=context.quoted||format.indent!==undefined||format.firstLineIndent!==undefined?{...(context.quoted?{left:720,right:720}:{}),...(format.indent!==undefined?{left:(context.quoted?720:0)+Math.round(format.indent*360)}:{}),...(format.firstLineIndent!==undefined?{firstLine:format.dropCap?0:Math.round(format.firstLineIndent*240)}:{})}:undefined;
    const alignment = format.alignment === 'justify' ? docx.AlignmentType.JUSTIFIED
      : format.alignment === 'center' ? docx.AlignmentType.CENTER
      : format.alignment === 'right' ? docx.AlignmentType.RIGHT
      : format.alignment === 'left' ? docx.AlignmentType.LEFT : undefined;
    const after = context.book ? (context.book.paragraphs === 'spaced' ? Math.round(context.book.paragraphSpacing * 240) : 0) : 120;
    return [...initials,new docx.Paragraph({
      children,
      indent,
      ...(alignment ? { alignment } : {}),
      spacing: { after, ...(format.lineHeight ? { line: Math.round(format.lineHeight * 240) } : {}) },
    })];
  }

  const blocks = blocksFromChildren(element, docx, context);
  if (blocks.length === 0) {
    const children = inlineChildren(element.childNodes, docx, context.notes, context.images);
    if (children.length > 0) blocks.push(new docx.Paragraph({ children }));
  }
  return blocks;
}

function paragraphsFromHtml(
  html: string,
  docx: DocxModule,
  nextInstance: { value: number },
  notes: Notes,
  images: WordImages,
  book?: BookStyle,
  locale?: string,
): BlockChild[] {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  numberFootnotes(parsed.body, docx, notes.bodies);
  const context: BlockContext = { listLevel: 0, listInstance: 0, nextInstance, quoted: false, notes, images, book, locale };
  const blocks: BlockChild[] = [];
  for (const child of parsed.body.childNodes) {
    if (child instanceof Element) {
      blocks.push(...paragraphsFromElement(child, docx, context));
    } else if (child.nodeType === 3 && child.textContent?.trim()) {
      blocks.push(new docx.Paragraph({ children: inlineChildren([child], docx, context.notes, context.images) }));
    }
  }
  return blocks;
}

/** A header image decoded for Word, or null for a format Word cannot hold (WebP). */
async function docxHeaderImage(image: { src: string } | undefined): Promise<{ type: 'png' | 'jpg' | 'gif'; data: Uint8Array; fit: (layout: string) => { width: number; height: number } } | null> {
  const match = image && /^data:image\/(png|jpe?g|gif);base64,(.+)$/is.exec(image.src);
  if (!match) return null;
  const binary = atob(match[2].replace(/\s+/g, ''));
  const data = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
  let width = 4, height = 3;
  try {
    const bitmap = await createImageBitmap(new Blob([data]));
    width = bitmap.width; height = bitmap.height; bitmap.close();
  } catch { /* An image the browser cannot decode keeps a 4:3 frame. */ }
  const type = match[1].toLowerCase() === 'png' ? 'png' : match[1].toLowerCase() === 'gif' ? 'gif' : 'jpg';
  return {
    type, data,
    // Pixels at 96 dpi: across the text block, a third of it beside the title, or a banner strip.
    fit: layout => {
      if (layout === 'natural') return { width, height };
      const max = layout === 'beside' ? 200 : 520, maxHeight = layout === 'banner' ? 220 : 520;
      const scale = Math.min(max / width, maxHeight / height, 1e9);
      return { width: Math.round(width * scale), height: Math.round(height * scale) };
    },
  };
}

function numberingLevels(docx: DocxModule, ordered: boolean) {
  return Array.from({ length: 6 }, (_, level) => ({
    level,
    format: ordered ? docx.LevelFormat.DECIMAL : docx.LevelFormat.BULLET,
    text: ordered ? `%${level + 1}.` : '•',
    alignment: docx.AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
  }));
}

/** Build a browser Blob; `docx` stays out of the initial renderer bundle. */
export async function buildPublishingDocx(document: PublishingDocument): Promise<Blob> {
  const docx = await import('docx');
  const children: (BlockChild | TableOfContents)[] = [];
  const listInstances = { value: 0 };
  const notes: Notes = {
    kind: document.footnotePlacement === 'book' ? 'endnotes' : 'footnotes',
    bodies: {},
  };
  if (document.cover) {
    const cover = document.cover;
    const trim = document.bookStyle ? TRIM_SIZES[document.bookStyle.trim] : { width: 210, height: 297, margin: 25.4 };
    const px = (mm: number) => mm * 96 / 25.4;
    const scale = Math.min(px(trim.width - trim.margin * 2) / cover.width, (px(trim.height - trim.margin * 2) - 32) / cover.height);
    const binary = atob(cover.src.slice(cover.src.indexOf(',') + 1));
    const data = Uint8Array.from(binary, letter => letter.charCodeAt(0));
    children.push(new docx.Paragraph({ alignment: docx.AlignmentType.CENTER, spacing: { before: 0, after: 0 }, children: [new docx.ImageRun({ type: 'png', data, transformation: { width: Math.round(cover.width * scale), height: Math.round(cover.height * scale) }, altText: { name: 'Front cover', title: cover.alt, description: cover.alt } })] }), new docx.Paragraph({ children: [new docx.PageBreak()] }));
  }
  if (document.includeTitlePage) {
    children.push(
      new docx.Paragraph({
        text: document.title,
        heading: docx.HeadingLevel.TITLE,
        alignment: docx.AlignmentType.CENTER,
        spacing: { before: 2800, after: 300 },
      }),
      ...(document.author ? [new docx.Paragraph({ text: document.author, alignment: docx.AlignmentType.CENTER, spacing: { after: 300 } })] : []),
      new docx.Paragraph({
        text: `${document.wordCount.toLocaleString(document.locale)} ${document.wordLabel} · ${new Date(document.generatedAt).toLocaleDateString(document.locale)}`,
        alignment: docx.AlignmentType.CENTER,
      }),
      new docx.Paragraph({ children: [new docx.PageBreak()] }),
    );
  }
  if (document.copyright) {
    children.push(
      new docx.Paragraph({ text: document.copyright, alignment: docx.AlignmentType.CENTER, spacing: { before: 6000 } }),
      new docx.Paragraph({ children: [new docx.PageBreak()] }),
    );
  }
  // A real Word table of contents, fed by the chapter headings below (every
  // one is HEADING_1; the prose's own headings start at HEADING_2, so they
  // stay out of it). Word builds the entries itself — `updateFields` asks it
  // to on opening, and LibreOffice does the same on demand — so the file
  // carries no stale page numbers of ours.
  const toc = document.includeToc && document.sections.length > 0;
  if (toc) {
    children.push(
      new docx.Paragraph({
        text: document.tocTitle,
        heading: docx.HeadingLevel.TITLE,
        alignment: docx.AlignmentType.CENTER,
        spacing: { before: 400, after: 300 },
      }),
      new docx.TableOfContents(document.tocTitle, { hyperlink: true, headingStyleRange: '1-1' }),
      new docx.Paragraph({ children: [new docx.PageBreak()] }),
    );
  }
  // The manuscript's own pictures Word can hold, decoded once for the whole book.
  const wordImages: WordImages = new Map();
  for (const section of document.sections) {
    if (!section.portableHtml.includes('<img')) continue;
    for (const image of new DOMParser().parseFromString(section.portableHtml, 'text/html').querySelectorAll('img')) {
      const src = image.getAttribute('src') ?? '';
      if (wordImages.has(src)) continue;
      const decoded = await docxHeaderImage({ src });
      if (!decoded) continue;
      const natural = decoded.fit('natural');
      wordImages.set(src, { type: decoded.type, data: decoded.data, width: natural.width, height: natural.height });
    }
  }
  // Where the front matter ends: a two-column book sets only what follows in columns.
  const frontMatter = children.length;
  // Header images Word can hold (PNG, JPEG, GIF), with their pixel sizes.
  const headers = await Promise.all(document.sections.map(section => docxHeaderImage(section.headerImage)));
  document.sections.forEach((section, sectionIndex) => {
    const book = document.bookStyle;
    const header = headers[sectionIndex], layout = section.headerImage?.layout;
    const image = (pageBreakBefore: boolean) => new docx.Paragraph({
      alignment: layout === 'beside' ? docx.AlignmentType.LEFT : docx.AlignmentType.CENTER,
      spacing: { after: 200 },
      ...(pageBreakBefore ? { pageBreakBefore: true } : {}),
      children: [new docx.ImageRun({ type: header!.type, data: header!.data, transformation: header!.fit(layout ?? 'above') })],
    });
    // Above or as a banner, the picture opens the chapter's page; beside, it follows the title.
    const opensPage = !!header && layout !== undefined && layout !== 'beside';
    if (opensPage) {
      const label = layout === 'banner' ? section.headerImage?.label : undefined;
      if (label) children.push(new docx.Paragraph({ children: [new docx.TextRun({ text: label.toUpperCase(), size: 18, characterSpacing: 60 })], alignment: docx.AlignmentType.CENTER, spacing: { after: 120 }, ...(sectionIndex > 0 ? { pageBreakBefore: true } : {}) }));
      children.push(image(sectionIndex > 0 && !label));
    }
    children.push(new docx.Paragraph({
      ...(book ? { children: [new docx.TextRun({ text: section.title, size: Math.round(book.titleSize * 2) })], alignment: docx.AlignmentType.CENTER } : { text: section.title }),
      heading: docx.HeadingLevel.HEADING_1,
      pageBreakBefore: sectionIndex > 0 && !opensPage,
    }));
    if (header && layout === 'beside') children.push(image(false));
    if (book && book.titleOrnament !== 'none') {
      children.push(new docx.Paragraph({ text: TITLE_ORNAMENT_TEXT[book.titleOrnament], alignment: docx.AlignmentType.CENTER, spacing: { after: 360 } }));
    }
    if (section.synopsis) {
      children.push(new docx.Paragraph({
        children: [new docx.TextRun({ text: section.synopsis, italics: true })],
        alignment: docx.AlignmentType.CENTER,
        spacing: { after: 240 },
      }));
    }
    children.push(...paragraphsFromHtml(section.portableHtml, docx, listInstances, notes, wordImages, document.bookStyle, document.locale));
  });
  if (document.blurb) {
    children.push(new docx.Paragraph({ text: document.blurb.title, heading: docx.HeadingLevel.HEADING_1, pageBreakBefore: true }));
    for (const line of document.blurb.text.split(/\n+/)) children.push(new docx.Paragraph({ text: line, spacing: { after: 180 } }));
  }
  if (document.bibliography.length > 0 && document.bibliographyTitle) {
    children.push(new docx.Paragraph({
      text: document.bibliographyTitle,
      heading: docx.HeadingLevel.HEADING_1,
      pageBreakBefore: true,
    }));
    for (const citation of document.bibliography) {
      children.push(new docx.Paragraph({ text: citation, spacing: { after: 180 } }));
    }
  }

  const file = new docx.Document({
    title: document.title,
    creator: document.author ?? 'Writers Hoard',
    // Real Word footnotes (`word/footnotes.xml`) or endnotes
    // (`word/endnotes.xml`), numbered and placed by Word itself.
    footnotes: notes.kind === 'footnotes' ? notes.bodies : undefined,
    endnotes: notes.kind === 'endnotes' ? notes.bodies : undefined,
    features: toc ? { updateFields: true } : undefined,
    numbering: {
      config: [
        { reference: 'publishing-bullets', levels: numberingLevels(docx, false) },
        { reference: 'publishing-numbers', levels: numberingLevels(docx, true) },
      ],
    },
    // A book style sets the page: its trim (millimetres to twips) and paper.
    ...(document.bookStyle && document.bookStyle.paper !== 'white' && document.bookStyle.paper !== 'night' ? { background: { color: PAPER_COLORS[document.bookStyle.paper].background.slice(1) } } : {}),
    sections: (() => {
      const twips = (mm: number) => Math.round(mm * 1440 / 25.4);
      const trim = document.bookStyle ? TRIM_SIZES[document.bookStyle.trim] : undefined;
      const legacyMargin = trim ? twips(trim.margin) : 1440;
      const margins = document.marginsMm;
      const page = {
        ...(trim ? { size: { width: twips(trim.width), height: twips(trim.height) } } : {}),
        margin: margins
          ? { top: twips(margins.top), right: twips(margins.outside), bottom: twips(margins.bottom), left: twips(margins.inside) }
          : { top: legacyMargin, right: legacyMargin, bottom: legacyMargin, left: legacyMargin },
      };
      const numbered = document.initialPageNumber !== undefined;
      const columns = document.bookStyle?.columns === 2;
      if (!columns && !numbered) return [{ properties: { page }, children }];
      // Front matter keeps its own section without a footer. Its page breaks
      // already start the body, so the section boundary remains continuous.
      const body: ISectionOptions = {
        properties: {
          page: { ...page, ...(numbered ? { pageNumbers: { start: document.initialPageNumber } } : {}) },
          ...(frontMatter > 0 ? { type: docx.SectionType.CONTINUOUS } : {}),
          ...(columns ? { column: { count: 2, space: 400, equalWidth: true } } : {}),
        },
        ...(numbered ? { footers: { default: new docx.Footer({ children: [new docx.Paragraph({ alignment: docx.AlignmentType.CENTER, children: [new docx.TextRun({ children: [docx.PageNumber.CURRENT] })] })] }) } } : {}),
        children: children.slice(frontMatter),
      };
      return frontMatter > 0 ? [{ properties: { page }, children: children.slice(0, frontMatter) }, body] : [body];
    })(),
  });
  // Word interprets left/right as inside/outside on facing pages only with
  // mirrorMargins. The library exposes settings as public XML components.
  if (document.marginsMm) file.Settings.addChildElement(new docx.EmptyElement('w:mirrorMargins'));
  return docx.Packer.toBlob(file);
}

