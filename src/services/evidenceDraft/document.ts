// ============================================================================
// Evidence drafts — the blocks inside a chapter's document
// ============================================================================
//
// Every function works on the chapter's own editor (the same schema the author
// types in), one transaction per change, and finds its place again before each
// one: positions are never kept, so moving a section cannot lose a citation.

import type { Editor } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { normalizeEditorialCitation, type EditorialCitation } from '@/engines/writings/editorial';
import { markdownToTiptapHtml } from '@/services/aiBridge/markdown';
import { createWritingEditor } from '@/services/aiBridge/tools/editorialDocument';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import type { EvidenceBlock, EvidencePart } from './types';

export interface Located { node: PmNode; pos: number }

export const clean = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** A node's own words, single-spaced and without citation labels. */
export function wordsOf(node: PmNode): string {
  let text = '';
  node.descendants(child => {
    if (child.isText) text += child.text ?? '';
    else if (child.isBlock || child.type.name === 'hardBreak') text += ' ';
    return true;
  });
  return clean(node.isText ? node.text ?? '' : text);
}

export const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A section's body as the top-level nodes it becomes, each with its HTML and its words. */
export function bodyParts(body: string): Array<{ html: string; text: string }> {
  if (!body.trim()) return [];
  const editor = createWritingEditor(sanitizeRichHtml(markdownToTiptapHtml(body)));
  try {
    const html = document.createElement('div');
    html.innerHTML = editor.getHTML();
    const elements = [...html.children];
    const parts: Array<{ html: string; text: string }> = [];
    editor.state.doc.forEach((node, _offset, index) => {
      const text = wordsOf(node);
      if (elements[index] && (text || node.type.name === 'image')) parts.push({ html: elements[index].outerHTML, text });
    });
    return parts;
  } finally { editor.destroy(); }
}

export const partMark = (block: Pick<EvidenceBlock, 'id'>, part: Pick<EvidencePart, 'id'>): string => `${block.id}/${part.id}`;

/** Where a delivered part is now. A paragraph that lost its mark (a rewrite through Markdown) is recognised by its exact words. */
export function findPart(doc: PmNode, block: EvidenceBlock, part: EvidencePart): Located | null {
  const mark = partMark(block, part);
  let hit: Located | null = null;
  doc.descendants((node, pos) => {
    if (hit) return false;
    if (node.attrs.evidencePart === mark) hit = { node, pos };
    return !hit;
  });
  if (hit || part.kind !== 'text' || !part.text) return hit;
  doc.forEach((node, pos) => { if (!hit && !node.attrs.evidencePart && wordsOf(node) === part.text) hit = { node, pos }; });
  return hit;
}

export function isEdited(found: Located, part: EvidencePart): boolean {
  return part.kind === 'text' && wordsOf(found.node) !== (part.text ?? '');
}

function nodesOf(editor: Editor, html: string): PmNode[] {
  const source = createWritingEditor(html);
  try { return (source.getJSON().content ?? []).map(node => editor.schema.nodeFromJSON(node)); }
  finally { source.destroy(); }
}

/** A trailing empty paragraph is where the author was going to write: new sections go before it. */
export function endOfText(doc: PmNode): number {
  const last = doc.lastChild;
  return last && last.type.name === 'paragraph' && last.content.size === 0 ? doc.content.size - last.nodeSize : doc.content.size;
}

export function insertPart(editor: Editor, at: number, html: string, mark: string): number {
  const [first] = nodesOf(editor, html);
  if (!first) return at;
  const attrs = 'evidencePart' in first.type.spec.attrs! ? { ...first.attrs, evidencePart: mark } : first.attrs;
  const node = first.type.create(attrs, first.content, first.marks);
  editor.view.dispatch(editor.state.tr.insert(at, node));
  return at + node.nodeSize;
}

export function citationNodes(node: PmNode, start = 0): Array<{ citation: EditorialCitation; pos: number; size: number }> {
  const found: Array<{ citation: EditorialCitation; pos: number; size: number }> = [];
  node.descendants((child, pos) => {
    if (child.type.name !== 'editorialCitation') return true;
    const citation = normalizeEditorialCitation(child.attrs.citation);
    if (citation) found.push({ citation, pos: start + pos, size: child.nodeSize });
    return false;
  });
  return found;
}

export function findCitation(doc: PmNode, id: string): { citation: EditorialCitation; pos: number; size: number } | null {
  return citationNodes(doc).find(item => item.citation.id === id) ?? null;
}

/** Give a part its new words. Alignment and style stay, and so does every citation the paragraph had. */
export function replaceWords(editor: Editor, found: Located, html: string, mark: string, quotes: ReadonlyMap<string, { excerpt: string; marker?: string }> = new Map()): void {
  const [next] = nodesOf(editor, html);
  if (!next) return;
  const kept = citationNodes(found.node).map(item => item.citation);
  const attrs: Record<string, unknown> = next.type === found.node.type ? { ...found.node.attrs, ...(next.type.name === 'heading' ? { level: found.node.attrs.level } : {}) } : { ...next.attrs };
  if ('evidencePart' in next.type.spec.attrs!) attrs.evidencePart = mark;
  editor.view.dispatch(editor.state.tr.replaceWith(found.pos, found.pos + found.node.nodeSize, next.type.create(attrs, next.content, next.marks)));
  for (const citation of kept) placeCitation(editor, [mark], citation, quotes.get(citation.id)?.excerpt ?? '', quotes.get(citation.id)?.marker);
}

export function replaceFigure(editor: Editor, found: Located, src: string): void {
  editor.view.dispatch(editor.state.tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, src }));
}

interface TextSpot { from: number; to: number }

/** The range of `wanted` inside one paragraph-like node, reading runs of space as one. */
function rangeIn(block: PmNode, start: number, wanted: string, exact = false): TextSpot | null {
  let text = '';
  const at: number[] = [];
  block.forEach((child, offset) => {
    const value = child.isText ? child.text ?? '' : child.type.name === 'hardBreak' ? ' ' : '';
    for (let i = 0; i < value.length; i += 1) {
      const space = /\s/.test(value[i]);
      if (space && !exact && (!text || text.endsWith(' '))) continue;
      text += space ? ' ' : value[i];
      at.push(start + 1 + offset + i);
    }
  });
  const index = text.indexOf(wanted);
  return index < 0 || !wanted ? null : { from: at[index], to: at[index + wanted.length - 1] + 1 };
}

/**
 * Put a citation where its words are: in place of the text's own `[n]`, right
 * after the passage it quotes, or at the end of the last paragraph of the
 * parts given.
 */
export function placeCitation(editor: Editor, marks: readonly string[], citation: EditorialCitation, excerpt: string, marker?: string, exactOnly = false): boolean {
  const spots: Array<{ node: PmNode; pos: number }> = [];
  editor.state.doc.descendants((node, pos) => {
    if (!marks.includes(String(node.attrs.evidencePart ?? ''))) return true;
    if (node.type.name === 'heading' || node.type.name === 'image') return false;
    if (node.isTextblock) spots.push({ node, pos });
    else node.descendants((child, offset) => { if (child.isTextblock) { spots.push({ node: child, pos: pos + 1 + offset }); return false; } return true; });
    return false;
  });
  if (!spots.length) return false;
  const type = editor.schema.nodes.editorialCitation;
  const put = (from: number, to: number) => { editor.view.dispatch(editor.state.tr.replaceWith(from, to, type.create({ citation }))); return true; };
  if (marker) for (const spot of spots) { const range = rangeIn(spot.node, spot.pos, marker); if (range) return put(range.from, range.to); }
  const passage = clean(excerpt);
  if (passage) for (const spot of spots) { const range = rangeIn(spot.node, spot.pos, passage); if (range) return put(range.to, range.to); }
  if (exactOnly) return false;
  const last = spots[spots.length - 1];
  const end = last.pos + 1 + last.node.content.size;
  return put(end, end);
}

/** Numbers a delivered text used for its quotes, without the ones that became citations. */
export function withoutMarkers(value: string, count: number): string {
  return clean(value.replace(/\[(\d{1,3})\]/g, (all, digits: string) => (Number(digits) >= 1 && Number(digits) <= count ? ' ' : all)));
}

/** Take out the numbers left in freshly written parts (a quote the author had removed). */
export function removeMarkers(editor: Editor, marks: readonly string[], count: number): void {
  for (let guard = 0; guard < 500; guard += 1) {
    let hit: TextSpot | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (hit) return false;
      if (!marks.includes(String(node.attrs.evidencePart ?? ''))) return true;
      node.descendants((child, offset) => {
        if (hit || !child.isText) return !hit;
        for (const match of (child.text ?? '').matchAll(/\[(\d{1,3})\]/g)) {
          if (Number(match[1]) < 1 || Number(match[1]) > count) continue;
          const from = pos + 1 + offset + match.index;
          hit = { from, to: from + match[0].length };
          break;
        }
        return false;
      });
      return false;
    });
    if (!hit) return;
    removeRange(editor, (hit as TextSpot).from, (hit as TextSpot).to);
  }
}

export function updateCitation(editor: Editor, id: string, change: (citation: EditorialCitation) => EditorialCitation): boolean {
  const found = findCitation(editor.state.doc, id);
  if (!found) return false;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(found.pos, undefined, { citation: change(found.citation) }));
  return true;
}

export function removeRange(editor: Editor, from: number, to: number): void {
  editor.view.dispatch(editor.state.tr.delete(from, to));
}

/** The first number free for a `[n]` label in this chapter. */
export function nextLabel(doc: PmNode): number {
  return 1 + Math.max(0, ...citationNodes(doc).map(item => Number(/^\[(\d+)\]$/.exec(item.citation.label)?.[1] ?? 0)));
}

/** The top-level position right after the last part of a block, or null when none of it is in the chapter. */
export function blockEnd(doc: PmNode, block: EvidenceBlock): number | null {
  let end: number | null = null;
  for (const part of block.parts) {
    const found = findPart(doc, block, part);
    if (!found) continue;
    const top = doc.resolve(found.pos);
    const after = top.depth ? top.after(1) : found.pos + found.node.nodeSize;
    end = Math.max(end ?? 0, after);
  }
  return end;
}

/**
 * A section as it stands now: from its first part to the next section or the
 * next heading of the same rank, so what the author wrote under it moves too.
 */
export function blockRange(doc: PmNode, block: EvidenceBlock, others: readonly EvidenceBlock[]): { from: number; to: number } | null {
  const starts = block.parts.map(part => findPart(doc, block, part)).filter((hit): hit is Located => hit !== null)
    .map(hit => { const at = doc.resolve(hit.pos); return at.depth ? at.before(1) : hit.pos; });
  const last = blockEnd(doc, block);
  if (!starts.length || last === null) return null;
  const from = Math.min(...starts);
  const foreign = new Set(others.filter(item => item.id !== block.id).flatMap(item => item.parts.map(part => partMark(item, part))));
  const head = doc.resolve(from).nodeAfter;
  const rank = head?.type.name === 'heading' ? Number(head.attrs.level) : 6;
  let to = doc.content.size;
  let stopped = false;
  doc.forEach((node, pos) => {
    if (stopped || pos < last) return;
    if (foreign.has(String(node.attrs.evidencePart ?? '')) || (node.type.name === 'heading' && Number(node.attrs.level) <= rank)) { to = pos; stopped = true; }
  });
  return { from, to };
}

/** Move a section before another one, or to the end. */
export function moveBlock(editor: Editor, block: EvidenceBlock, before: EvidenceBlock | null, all: readonly EvidenceBlock[]): boolean {
  const range = blockRange(editor.state.doc, block, all);
  if (!range) return false;
  const slice = editor.state.doc.slice(range.from, range.to).content;
  let tr = editor.state.tr.delete(range.from, range.to);
  const target = before ? blockRange(tr.doc, before, all)?.from ?? null : endOfText(tr.doc);
  if (target === null || target === range.from) return false;
  tr = tr.insert(target, slice);
  editor.view.dispatch(tr);
  return true;
}

/** The order the sections are in now; a section no longer in the chapter goes last. */
export function blockOrder(doc: PmNode, blocks: readonly EvidenceBlock[]): EvidenceBlock[] {
  const place = new Map(blocks.map(block => [block.id, Math.min(Infinity, ...block.parts.map(part => findPart(doc, block, part)?.pos ?? Infinity))]));
  return [...blocks].sort((a, b) => { const x = place.get(a.id)!, y = place.get(b.id)!; return x === y ? 0 : x < y ? -1 : 1; });
}
