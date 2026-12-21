// The manuscript as the dialogue reader needs it: the same plain text every
// anchor uses, plus what plain text loses (italics and scene-break rules).
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';

const ITALIC_OPEN = '\uE000', ITALIC_CLOSE = '\uE001', BREAK = '\uE002';
const MARKS = /[\uE000-\uE002]/g;

export interface ManuscriptText {
  text: string;
  /** Italic stretches by paragraph index, as columns. */
  italics: Record<number, Array<[number, number]>>;
  /** Paragraph indexes that open a scene after a horizontal rule. */
  breaks: number[];
}

/** Plain text of a chapter with the italics and rules placed on its paragraphs. */
export function readManuscriptText(html: string | null | undefined): ManuscriptText {
  const text = htmlToText(html);
  const plain: ManuscriptText = { text, italics: {}, breaks: [] };
  if (!html || MARKS.test(html) || !/<(?:em|i|hr)\b/i.test(html)) return plain;
  const marked = htmlToText(html.replace(/<(?:em|i)(?:\s[^>]*)?>/gi, ITALIC_OPEN).replace(/<\/(?:em|i)>/gi, ITALIC_CLOSE)
    .replace(/<hr(?:\s[^>]*)?\/?>/gi, `<p>${BREAK}</p>`));
  const wanted = text.split(/\n+/);
  const italics: ManuscriptText['italics'] = {}, breaks: number[] = [];
  let index = 0, open = false;
  for (const line of marked.split(/\n+/)) {
    if (line.trim() === BREAK) { breaks.push(index); continue; }
    let out = '', start = open ? 0 : -1;
    const ranges: Array<[number, number]> = [];
    for (const char of line) {
      if (char === ITALIC_OPEN) { if (start < 0) start = out.length; open = true; }
      else if (char === ITALIC_CLOSE) { if (start >= 0 && out.length > start) ranges.push([start, out.length]); start = -1; open = false; }
      else out += char;
    }
    if (start >= 0 && out.length > start) ranges.push([start, out.length]);
    if (!out.trim()) continue;
    // A mark can leave a space the plain text trims; the words must match or nothing is placed.
    if (out.trimEnd() !== (wanted[index] ?? '').trimEnd()) return plain;
    if (ranges.length) italics[index] = ranges;
    index++;
  }
  return index === wanted.length ? { text, italics, breaks: breaks.filter((at) => at > 0 && at < index) } : plain;
}
