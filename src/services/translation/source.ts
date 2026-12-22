// A chapter of the original as the translator reads it: its title, its
// paragraphs with their sentences, where each scene opens, and its footnotes.
// Everything that is not words (pictures, rules, tables' grid, code) stays in
// the document and is never offered for translation.
import { FOOTNOTE_ID_ATTR, FOOTNOTE_TEXT_ATTR } from '@/components/editor/footnotes/footnoteModel';
import { projectWritingHtml } from '@/engines/writings/revisionProjection';
import type { Writing } from '@/types';
import { buildInline, isInlineNode, readInline, sliceRuns, writeRuns, type InlineText } from './markup';
import { profileOf } from './languages';
import { splitSentences } from './sentences';
import type { Role } from './types';

export interface SourceSentence {
  /** With its light marks. */
  text: string;
  plain: string;
  /** Columns of the paragraph's plain text. */
  start: number;
  end: number;
  /** It opens a line of its own inside the paragraph. */
  line?: boolean;
}
export interface SourceBlock {
  index: number;
  role: Role;
  note?: string;
  tag: string;
  plain: string;
  inline: InlineText;
  sentences: SourceSentence[];
  /** First paragraph of a scene. */
  scene?: boolean;
  /** The scene was opened by a rule or a row of asterisks. */
  ruled?: boolean;
}
type Host = { nodes: Node[]; tag: string } | 'rule';

const LETTER = /[\p{L}\p{N}]/u;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'PRE', 'svg', 'SVG', 'MATH']);

function hostsOf(root: Element): Host[] {
  const out: Host[] = [];
  const visit = (element: Element) => {
    if (SKIP.has(element.tagName) || element.hasAttribute('hidden')) return;
    if (element.tagName === 'HR') { out.push('rule'); return; }
    let run: Node[] = [];
    const flush = () => {
      const text = run.map((node) => node.textContent ?? '').join('');
      if (LETTER.test(text)) out.push({ nodes: run, tag: element.tagName });
      else if (/^[\s*#⁂~·•=+_–—-]+$/.test(text) && text.trim()) out.push('rule');
      run = [];
    };
    for (const child of [...element.childNodes]) {
      if (isInlineNode(child)) run.push(child);
      else if (child.nodeType === 1) { flush(); visit(child as Element); }
    }
    flush();
  };
  visit(root);
  return out;
}

const parse = (html: string): HTMLElement => new DOMParser().parseFromString(html, 'text/html').body;

function sentencesOf(inline: InlineText, tag: string, whole: boolean): SourceSentence[] {
  const spans = whole ? [{ start: inline.plain.length - inline.plain.trimStart().length, end: inline.plain.trimEnd().length }] : splitSentences(inline.plain, tag);
  return spans.map((span, i) => ({
    text: writeRuns(sliceRuns(inline.runs, i ? span.start : 0, span.end, i === spans.length - 1 ? inline.plain.length : spans[i + 1].start)).trim(), plain: inline.plain.slice(span.start, span.end), ...span,
    ...(i && inline.plain.slice(spans[i - 1].end, span.start).includes('\n') ? { line: true } : {}),
  }));
}

export type SourceWriting = Pick<Writing, 'title' | 'content' | 'kicker'>;

export function readBlocks(writing: SourceWriting, tag: string): SourceBlock[] {
  const out: SourceBlock[] = [];
  const add = (role: Role, inline: InlineText, extra: Partial<SourceBlock> = {}) => {
    if (LETTER.test(inline.plain)) out.push({ index: out.length, role, tag: 'P', plain: inline.plain, inline, sentences: sentencesOf(inline, tag, role === 'title' || role === 'kicker'), ...extra });
  };
  const words = (text: string): InlineText => ({ plain: text, runs: text.split('\n').flatMap((line, i) => [...(i ? [{ kind: 'break' as const }] : []), ...(line ? [{ kind: 'text' as const, text: line, groups: [] }] : [])]), groups: [], atoms: [] });
  add('title', words(writing.title.trim()));
  if (writing.kicker?.trim()) add('kicker', words(writing.kicker.trim()));
  const root = parse(projectWritingHtml(writing.content));
  let scene = true, ruled = false;
  for (const host of hostsOf(root)) {
    if (host === 'rule') { scene = ruled = true; continue; }
    if (/^H[1-6]$/.test(host.tag)) scene = true;
    add('text', readInline(host.nodes), { tag: host.tag, ...(scene ? { scene } : {}), ...(ruled ? { ruled } : {}) });
    // A heading opens its scene; the paragraph under it goes on with it.
    scene = ruled = false;
  }
  for (const mark of root.querySelectorAll(`sup[${FOOTNOTE_ID_ATTR}]`)) {
    const text = mark.getAttribute(FOOTNOTE_TEXT_ATTR)?.trim();
    if (text) add('note', words(text), { note: mark.getAttribute(FOOTNOTE_ID_ATTR) ?? '' });
  }
  return out;
}

export interface RenderedChapter { title: string; kicker?: string; html: string }
/** What a sentence reads as in the finished chapter; null leaves the original in its place. */
export type SentenceText = (blockIndex: number, sentence: number) => string | null | undefined;

/** The chapter with its paragraphs in the other language and everything else as it was. */
export function renderBlocks(writing: SourceWriting, sourceTag: string, targetTag: string, textOf: SentenceText): RenderedChapter {
  const blocks = readBlocks(writing, sourceTag);
  const joinOf = (block: SourceBlock) => {
    const between = profileOf(targetTag).tight ? '' : ' ';
    let marked = '';
    block.sentences.forEach((sentence, i) => {
      const text = textOf(block.index, i) ?? (textOf(block.index, i) === null ? sentence.text : '');
      if (text) marked += `${marked ? sentence.line ? '<br/>' : between : ''}${closeMarks(text)}`;
    });
    return marked;
  };
  const plainBlock = (role: Role) => { const block = blocks.find((b) => b.role === role); return block ? joinOf(block) : ''; };
  const root = parse(projectWritingHtml(writing.content)), doc = root.ownerDocument;
  const notes = new Map(blocks.filter((b) => b.role === 'note').map((b) => [b.note, joinOf(b).replaceAll('<br/>', '\n').replace(/\\([\\*<])/g, '$1')]));
  const body = blocks.filter((b) => b.role === 'text');
  hostsOf(root).filter((host): host is Exclude<Host, 'rule'> => host !== 'rule').forEach((host, i) => {
    const block = body[i], marked = block && joinOf(block);
    if (!marked) return;
    const inline = readInline(host.nodes), used = new Set([...marked.matchAll(/<x(\d+)\/>/g)].map((m) => Number(m[1])));
    // A note or a picture the translation forgot closes its paragraph: it is never lost.
    const lost = inline.atoms.map((_, n) => n + 1).filter((n) => !used.has(n)).map((n) => `<x${n}/>`).join('');
    const parent = host.nodes[0].parentNode!, fragment = buildInline(doc, marked + lost, inline);
    parent.insertBefore(fragment, host.nodes[0]);
    for (const node of host.nodes) node.parentNode?.removeChild(node);
  });
  for (const mark of root.querySelectorAll(`sup[${FOOTNOTE_ID_ATTR}]`)) {
    const text = notes.get(mark.getAttribute(FOOTNOTE_ID_ATTR) ?? '');
    if (text) mark.setAttribute(FOOTNOTE_TEXT_ATTR, text);
  }
  const strip = (marked: string) => marked.replace(/\\([\\*<])/g, '$1');
  return { title: strip(plainBlock('title')) || writing.title, ...(writing.kicker?.trim() ? { kicker: strip(plainBlock('kicker')) || writing.kicker } : {}), html: root.innerHTML };
}

/** Each sentence closes its own marks, so one slip does not run into the next. */
function closeMarks(marked: string): string {
  const open: string[] = [];
  for (const match of marked.matchAll(/\\.|(\*{1,3})|<(\/?)g(\d+)>/g)) {
    if (match[1]) for (const m of match[1].length === 3 ? ['**', '*'] : [match[1]]) { const i = open.lastIndexOf(m); if (i >= 0) open.splice(i, 1); else open.push(m); }
    else if (match[3]) { if (match[2]) { const i = open.lastIndexOf(`g${match[3]}`); if (i >= 0) open.splice(i, 1); } else open.push(`g${match[3]}`); }
  }
  return marked + open.reverse().map((m) => m.startsWith('g') ? `</${m}>` : m).join('');
}

// ---- Pieces a model can take in one go --------------------------------------

export interface Unit {
  /** Number within the chapter, from 1. */
  n: number;
  scene: number;
  blocks: SourceBlock[];
  words: number;
}
const WORDS = 750, MIN_WORDS = 220;
export const wordsIn = (text: string): number => (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;

/** Scenes, and long ones in parts that end where nobody is in the middle of an exchange. */
export function unitsOf(blocks: readonly SourceBlock[], size = WORDS): Unit[] {
  const out: Unit[] = [];
  let scene = 0, current: SourceBlock[] = [], count = 0;
  const flush = () => { if (current.length) out.push({ n: out.length + 1, scene: Math.max(1, scene), blocks: current, words: count }); current = []; count = 0; };
  const talk = (block: SourceBlock | undefined) => Boolean(block && /^\s*[—–―«“"‘]/.test(block.plain));
  blocks.forEach((block, i) => {
    if (block.scene) {
      // Two short scenes in a row share a piece; a title goes with what it names.
      if (current.some((b) => b.role === 'text') && (count >= MIN_WORDS || block.tag !== 'P')) flush();
      scene++;
    } else if (count >= size && !(talk(block) && talk(blocks[i - 1])) || count >= size * 1.5) flush();
    current.push(block);
    count += wordsIn(block.plain);
  });
  flush();
  return out;
}
