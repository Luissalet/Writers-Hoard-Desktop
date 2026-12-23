// A chapter's HTML as paragraphs and sentences, read without a DOM so the work
// can happen in a worker, away from the keyboard. Pure.

/** Emphasis inside a paragraph: italics, bold, underline, struck. */
export type Emphasis = 'i' | 'b' | 'u' | 's';
export interface Span { s: number; e: number; m: Emphasis }
export type BlockKind = 'p' | 'h' | 'q' | 'li' | 'sep' | 'note';
export interface Block { k: BlockKind; t: string; m?: Span[] }

/** «***», «* * *», «#», «⁂», a rule of dashes: a change of scene typed by hand. */
const SEPARATOR = /^(?:[*·•~#⁂✦❦❧◆◇●○§_=+.\s]{1,15}|[—–-]{1,10}|[—–-]\s?[*·•~#o]\s?[—–-])$/u;
const TAG = /<!--[\s\S]*?-->|<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const EMPHASIS: Record<string, Emphasis> = { em: 'i', i: 'i', strong: 'b', b: 'b', u: 'u', s: 's', del: 's', strike: 's' };
const BLOCKS: Record<string, BlockKind> = { p: 'p', h1: 'h', h2: 'h', h3: 'h', h4: 'h', h5: 'h', h6: 'h', li: 'li', blockquote: 'q', pre: 'p', td: 'p', th: 'p', div: 'p', figcaption: 'p', dt: 'p', dd: 'p', summary: 'p' };
const SILENT = new Set(['style', 'script', 'svg', 'math', 'template']);
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', shy: '\u00ad' };

export function decode(text: string): string {
  return text.includes('&') ? text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? all;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  }) : text;
}
export const encode = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Every piece of text of a chapter, in order. The body of a footnote follows the paragraph that calls it. */
export function readBlocks(html: string): Block[] {
  const out: Block[] = [], notes: string[] = [];
  let text = '', kind: BlockKind = 'p', quote = 0, silent = '', at = 0;
  let spans: Span[] = [];
  let open: Array<{ m: Emphasis; from: number }> = [];
  const close = () => {
    for (const mark of open) if (text.length > mark.from) spans.push({ s: mark.from, e: text.length, m: mark.m });
    const lead = text.length - text.trimStart().length, body = text.trim();
    if (body) {
      if (SEPARATOR.test(body)) out.push({ k: 'sep', t: '' });
      else {
        const m = spans.map(span => ({ s: Math.max(0, span.s - lead), e: Math.min(body.length, span.e - lead), m: span.m })).filter(span => span.e > span.s);
        out.push(m.length ? { k: kind, t: body, m } : { k: kind, t: body });
      }
    }
    for (const note of notes.splice(0)) if (note.trim()) out.push({ k: 'note', t: note.trim() });
    text = ''; spans = []; open = open.map(mark => ({ m: mark.m, from: 0 }));
  };
  const say = (raw: string) => {
    if (silent || !raw) return;
    const clean = decode(raw).replace(/[\s\u00ad]+/g, found => found.replace(/\u00ad/g, '') ? ' ' : '');
    text += /\s$/.test(text) || !text ? clean.replace(/^ /, '') : clean;
  };
  TAG.lastIndex = 0;
  for (let tag = TAG.exec(html); tag; tag = TAG.exec(html)) {
    say(html.slice(at, tag.index));
    at = TAG.lastIndex;
    const name = tag[2]?.toLowerCase(), ending = tag[1] === '/';
    if (!name) continue;
    if (silent) { if (ending && name === silent) silent = ''; continue; }
    if (SILENT.has(name)) { if (!ending && !/\/\s*$/.test(tag[3])) silent = name; continue; }
    if (name === 'hr') { close(); out.push({ k: 'sep', t: '' }); continue; }
    if (name === 'br') { if (text) text += '\n'; continue; }
    if (name === 'sup' && !ending) {
      const note = /data-footnote="([^"]*)"|data-footnote='([^']*)'/i.exec(tag[3]);
      if (note) notes.push(decode(note[1] ?? note[2] ?? ''));
      continue;
    }
    const mark = EMPHASIS[name];
    if (mark) {
      if (!ending) open.push({ m: mark, from: text.length });
      else {
        const index = open.map(item => item.m).lastIndexOf(mark);
        if (index >= 0) { if (text.length > open[index].from) spans.push({ s: open[index].from, e: text.length, m: mark }); open.splice(index, 1); }
      }
      continue;
    }
    const block = BLOCKS[name];
    if (block) {
      close();
      if (name === 'blockquote') quote += ending ? -1 : 1;
      kind = ending ? 'p' : block;
      if (kind === 'p' && quote > 0) kind = 'q';
    }
  }
  say(html.slice(at));
  close();
  return out;
}

const HTML_OF: Record<Emphasis, string> = { i: 'em', b: 'strong', u: 'u', s: 's' };

/** The inline HTML of a stretch of text, its emphasis in place. */
export function inlineHtml(text: string, spans: readonly Span[] = []): string {
  if (!spans.length) return encode(text).replace(/\n/g, '<br>');
  const cuts = [...new Set([0, text.length, ...spans.flatMap(span => [span.s, span.e])])].filter(point => point >= 0 && point <= text.length).sort((a, b) => a - b);
  let out = '';
  for (let i = 0; i + 1 < cuts.length; i++) {
    const inside = spans.filter(span => span.s <= cuts[i] && span.e >= cuts[i + 1]).sort((a, b) => (b.e - b.s) - (a.e - a.s)).map(span => HTML_OF[span.m]);
    out += inside.map(tag => `<${tag}>`).join('') + encode(text.slice(cuts[i], cuts[i + 1])).replace(/\n/g, '<br>') + inside.reverse().map(tag => `</${tag}>`).join('');
  }
  return out.replace(/<\/(\w+)><\1>/g, '');
}

/** The part of the emphasis that falls on `[from, to)`, counted from `from`. */
export function clipSpans(spans: readonly Span[] | undefined, from: number, to: number): Span[] | undefined {
  const out = (spans ?? []).map(span => ({ s: Math.max(span.s, from) - from, e: Math.min(span.e, to) - from, m: span.m })).filter(span => span.e > span.s);
  return out.length ? out : undefined;
}

const TITLES = /(?:^|[\s(«“"—])(?:Sra?|Srta|Sres|Dra?|Dña?|D|Dª|Prof|Lic|Ing|Gral|Cap|Sto|Sta|St|Mrs?|Ms|Jr|Vd|Vds|Ud|Uds|EE|UU|pág|págs|núm|vol|cap|fig|art|aprox|vs|etc|p|ej|i|e|a|C|No|Nº|[A-ZÁÉÍÓÚÑ])\.$/u;

export interface Sentence { t: string; s: number; e: number }

/** Sentences of a paragraph. A dialogue line keeps its aside; «¿Qué? —dijo—» is one sentence, as it is read. */
export function sentencesOf(text: string): Sentence[] {
  const out: Sentence[] = [];
  let from = 0;
  const push = (to: number) => {
    const raw = text.slice(from, to), lead = raw.length - raw.trimStart().length, body = raw.trim();
    if (body) out.push({ t: body, s: from + lead, e: from + lead + body.length });
    from = to;
  };
  const END = /[.!?…]+["'»”’)\]—–]*(?=\s|$)|\n/gu;
  for (let found = END.exec(text); found; found = END.exec(text)) {
    const end = found.index + found[0].length;
    if (found[0] === '\n') { push(end); continue; }
    const rest = text.slice(end).trimStart();
    // A small letter goes on with the sentence; so does an aside («—dijo Inés»).
    if (rest && (/^[\p{Ll}]/u.test(rest) || /^[—–-]\s?\p{Ll}/u.test(rest))) continue;
    if (found[0] === '.' && TITLES.test(text.slice(Math.max(0, end - 9), end))) continue;
    push(end);
  }
  push(text.length);
  return out;
}

/** What is compared: small letters and figures, without accents or punctuation. Correcting a comma or an accent changes nothing here. */
export const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const tokensOf = (text: string): string[] => { const flat = plain(text); return flat ? flat.split(' ') : []; };
export const wordCount = (text: string): number => text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)?.length ?? 0;

/** A short fingerprint (53 bits) of a text. */
export function fingerprint(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const code = text.charCodeAt(i); h1 = Math.imul(h1 ^ code, 2654435761); h2 = Math.imul(h2 ^ code, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
export const hashOf = (sentence: string): string => fingerprint(plain(sentence));

/** Words that say nothing about what a passage is about, in Spanish and English. */
export const COMMON = new Set(('a al algo ahi alli ante antes aquel aquella aquello aquellos aqui asi aun aunque bajo bien cada casi como con contra cual cuando de del desde donde dos el ella ellas ellos en entre era eran eres es esa ese eso esos esta estaba estaban estar este esto estos fue fueron ha habia habian han hasta hay he hizo iba la las le les lo los luego mas me mi mientras mis mucho muy nada ni no nos nosotros o os otra otro para pero poco por porque pues que quien se sea ser si sido sin sino sobre solo son soy su sus tal tambien tan tanto te tenia ti tiene toda todas todo todos tras tu tus un una uno unos va vez y ya yo nadie nunca siempre mismo misma durante dentro fuera hacia alguien algun alguna alguno ningun ninguna cosa cosas dijo decir hacer hacia quiso queria podia puede pudo dia dias tenido sabia '
  + 'about after all also an and any are as at back be been before being but by can could did do does down even for from get got had has have her here hers him his how i if in into is it its just like me more my no not now of off on one only or other our out over own said she so some such than that the their them then there these they this those through to too under up us very was we were what when where which while who why will with would you your never always nobody someone something anything said say go went come came thing things same during').split(' '));
export const contentWords = (tokens: readonly string[]): number => tokens.reduce((sum, token) => sum + (token.length > 2 && !COMMON.has(token) ? 1 : 0), 0);
