// A paragraph cut into the sentences a translator works with. An aside after a
// question («—¿Vienes? —preguntó Ana.») stays with it; an ellipsis that ends a
// thought ends a sentence; a line of verse is one of its own.

const segmenters = new Map<string, Intl.Segmenter>();
function segmenter(tag: string): Intl.Segmenter {
  let made = segmenters.get(tag);
  if (!made) { made = new Intl.Segmenter(tag, { granularity: 'sentence' }); segmenters.set(tag, made); }
  return made;
}

const ABBREVIATION = /(?:^|[\s(«“"'—-])(?:\p{Lu}|Sr|Sra|Srta|Sres|Dr|Dra|D|Dña|Prof|Lic|Ing|Gral|Cap|Cía|Ud|Uds|Vd|Vds|Mr|Mrs|Ms|St|Jr|Mme|Mlle|Hr|Fr|núm|n|pág|p|vol|art|etc|cf|aprox|a\.\s?C|d\.\s?C|EE|No)\.$/u;
const LETTER = /[\p{L}\p{N}]/u;
/** An aside, a tag or the tail of a sentence, never the start of one. */
const TAIL = /^(?:[—–―-]\s?(?=\p{Ll})|[»”’)\]]|[,;:])/u;

export interface Span { start: number; end: number }

export function splitSentences(text: string, tag: string): Span[] {
  const pieces: Span[] = [];
  let line = 0;
  for (const part of text.split('\n')) {
    for (const { segment, index } of segmenter(tag).segment(part)) {
      // «No sé… Tal vez»: the segmenter does not stop at an ellipsis, nor before «. —Se levantó—.».
      let from = index;
      const cut = /(?:(?:…|\.\.\.)[»”’"')\]]*\s+(?=[¿¡«“"'—(]*\p{Lu})|[.!?][»”’"')\]]*\s+(?=[—–―]\s?\p{Lu}))/gu;
      for (const match of segment.matchAll(cut)) { const end = index + match.index + match[0].length; pieces.push({ start: line + from, end: line + end }); from = end; }
      pieces.push({ start: line + from, end: line + index + segment.length });
    }
    line += part.length + 1;
  }
  const out: Span[] = [];
  for (const piece of pieces) {
    const raw = text.slice(piece.start, piece.end), body = raw.trim();
    if (!body) continue;
    const start = piece.start + raw.length - raw.trimStart().length, end = piece.start + raw.trimEnd().length;
    const last = out.at(-1), before = last ? text.slice(last.start, last.end) : '';
    const newLine = last ? text.slice(last.end, start).includes('\n') : false;
    const together = last && !newLine && (TAIL.test(body) || ABBREVIATION.test(before) || !LETTER.test(body) || !LETTER.test(before));
    if (together) last.end = end; else out.push({ start, end });
  }
  return out;
}
