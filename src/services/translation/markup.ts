// A paragraph as light text and back. Italics and bold are stars; any other
// inline element is a numbered tag, so the model can move it without knowing
// what it is, and an object inside the line (a footnote mark, a picture) is an
// empty one. The way back uses the original's own elements.

export type Run =
  | { kind: 'text'; text: string; italic?: boolean; bold?: boolean; groups: number[] }
  | { kind: 'atom'; n: number }
  | { kind: 'break' };

export interface InlineText {
  /** The words alone; a line break inside the paragraph is «\n». */
  plain: string;
  runs: Run[];
  groups: Element[];
  atoms: Element[];
}

const ATOMS = new Set(['IMG', 'SUP']);
const INLINE = new Set('A ABBR B BDI BDO BR CITE CODE DATA DEL DFN EM FONT I IMG INS KBD LABEL MARK Q S SAMP SMALL SPAN STRONG SUB SUP TIME U VAR WBR'.split(' '));
export const isInlineNode = (node: Node): boolean => node.nodeType === 3 || (node.nodeType === 1 && INLINE.has((node as Element).tagName));

export function readInline(nodes: readonly Node[]): InlineText {
  const out: InlineText = { plain: '', runs: [], groups: [], atoms: [] };
  const visit = (node: Node, style: { italic?: boolean; bold?: boolean; groups: number[] }): void => {
    if (node.nodeType === 3) {
      const text = (node.nodeValue ?? '').replace(/[\r\n\t ]+/g, ' ');
      if (!text) return;
      out.runs.push({ kind: 'text', text, ...style });
      out.plain += text;
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element, tag = element.tagName;
    if (tag === 'BR') { out.runs.push({ kind: 'break' }); out.plain += '\n'; return; }
    if (tag === 'WBR') return;
    if (tag === 'IMG' || (ATOMS.has(tag) && !element.textContent?.trim())) { out.atoms.push(element); out.runs.push({ kind: 'atom', n: out.atoms.length }); return; }
    let next = style;
    if (tag === 'EM' || tag === 'I') next = { ...style, italic: true };
    else if (tag === 'STRONG' || tag === 'B') next = { ...style, bold: true };
    else if (tag !== 'SPAN' || element.attributes.length) { out.groups.push(element); next = { ...style, groups: [...style.groups, out.groups.length] }; }
    for (const child of [...element.childNodes]) visit(child, next);
  };
  for (const node of nodes) visit(node, { groups: [] });
  return out;
}

const escape = (text: string) => text.replace(/[\\*<]/g, '\\$&');
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Runs written as light text. */
export function writeRuns(runs: readonly Run[]): string {
  let out = '', open: string[] = [];
  const move = (wanted: string[]) => {
    let shared = 0;
    while (shared < open.length && shared < wanted.length && open[shared] === wanted[shared]) shared++;
    // Emphasis closes against the word, not after the space.
    const tail = /\s*$/.exec(out)![0];
    const closing = open.slice(shared).reverse().map((m) => m.startsWith('g') ? `</${m}>` : m).join('');
    if (closing) out = out.slice(0, out.length - tail.length) + closing + tail;
    out += wanted.slice(shared).map((m) => m.startsWith('g') ? `<${m}>` : m).join('');
    open = wanted;
  };
  for (const run of runs) {
    if (run.kind === 'break') { move([]); out += '<br/>'; continue; }
    if (run.kind === 'atom') { out += `<x${run.n}/>`; continue; }
    const wanted = [...run.groups.map((n) => `g${n}`), ...(run.bold ? ['**'] : []), ...(run.italic ? ['*'] : [])];
    const lead = /^\s*/.exec(run.text)![0], body = run.text.slice(lead.length);
    if (!body) { out += lead; continue; }
    if (!same(open, wanted)) {
      if (wanted.length > open.length && open.every((m, i) => wanted[i] === m)) { out += lead; move(wanted); out += escape(body); continue; }
      move(wanted.filter((m, i) => open[i] === m && open.slice(0, i).every((x, k) => x === wanted[k])));
      out += lead;
      move(wanted);
      out += escape(body);
      continue;
    }
    out += lead + escape(body);
  }
  move([]);
  return out;
}

/** The part of a paragraph between two columns of its plain text. An object between it and `seam` goes with it: it is what it follows. */
export function sliceRuns(runs: readonly Run[], start: number, end: number, seam = end): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const run of runs) {
    if (run.kind === 'atom') { if ((at > start && at <= seam) || (at === 0 && start === 0)) out.push(run); continue; }
    const length = run.kind === 'break' ? 1 : run.text.length;
    const from = Math.max(start, at), to = Math.min(end, at + length);
    if (to > from) out.push(run.kind === 'break' ? run : { ...run, text: run.text.slice(from - at, to - at) });
    at += length;
  }
  return out;
}

const TOKEN = /\\([\\*<])|(\*{1,3})|<(\/?)g\s?(\d{1,3})>|<x\s?(\d{1,3})\s?\/?>|<br\s?\/?>/g;
/** Light text read back. Marks left open close at the end; a tag that does not exist is ignored where it is used. */
export function readMarked(marked: string): Run[] {
  const runs: Run[] = [];
  let italic = false, bold = false, at = 0;
  const groups: number[] = [];
  const say = (text: string) => { if (text) runs.push({ kind: 'text', text, ...(italic ? { italic } : {}), ...(bold ? { bold } : {}), groups: [...groups] }); };
  for (const match of marked.matchAll(TOKEN)) {
    say(marked.slice(at, match.index));
    at = match.index + match[0].length;
    if (match[1]) say(match[1]);
    else if (match[2]) { if (match[2].length !== 2) italic = !italic; if (match[2].length !== 1) bold = !bold; }
    else if (match[4]) { const n = Number(match[4]); if (match[3]) { const i = groups.lastIndexOf(n); if (i >= 0) groups.splice(i, 1); } else groups.push(n); }
    else if (match[5]) runs.push({ kind: 'atom', n: Number(match[5]) });
    else runs.push({ kind: 'break' });
  }
  say(marked.slice(at));
  return runs;
}

/** The words of a light text, without its marks. */
export const plainOf = (marked: string): string => readMarked(marked).map((run) => run.kind === 'text' ? run.text : run.kind === 'break' ? '\n' : '').join('');
/** Its marks alone: which tags it carries and whether it has emphasis. */
export function marksOf(marked: string): { tags: string[]; italic: boolean; bold: boolean } {
  const runs = readMarked(marked), tags = new Set<string>();
  for (const run of runs) { if (run.kind === 'atom') tags.add(`x${run.n}`); else if (run.kind === 'text') for (const n of run.groups) tags.add(`g${n}`); }
  return { tags: [...tags].sort(), italic: runs.some((r) => r.kind === 'text' && r.italic && r.text.trim()), bold: runs.some((r) => r.kind === 'text' && r.bold && r.text.trim()) };
}

/** A light text as nodes, with the paragraph's own elements. */
export function buildInline(doc: Document, marked: string, from: Pick<InlineText, 'groups' | 'atoms'>, atomOf: (element: Element) => Element = (element) => element.cloneNode(true) as Element): DocumentFragment {
  const root = doc.createDocumentFragment();
  let stack: Array<{ key: string; node: Element }> = [];
  for (const run of readMarked(marked)) {
    if (run.kind === 'break') { root.appendChild(doc.createElement('br')); stack = []; continue; }
    if (run.kind === 'atom') { const atom = from.atoms[run.n - 1]; if (atom) (stack.at(-1)?.node ?? root).appendChild(atomOf(atom)); continue; }
    const wanted = [...run.groups.filter((n) => from.groups[n - 1]).map((n) => `g${n}`), ...(run.bold ? ['strong'] : []), ...(run.italic ? ['em'] : [])];
    let shared = 0;
    while (shared < stack.length && shared < wanted.length && stack[shared].key === wanted[shared]) shared++;
    stack = stack.slice(0, shared);
    for (const key of wanted.slice(shared)) {
      const node = key.startsWith('g') ? from.groups[Number(key.slice(1)) - 1].cloneNode(false) as Element : doc.createElement(key);
      (stack.at(-1)?.node ?? root).appendChild(node);
      stack.push({ key, node });
    }
    (stack.at(-1)?.node ?? root).appendChild(doc.createTextNode(run.text));
  }
  return root;
}
