// The two marks a proposal can write in plain text: *italics* and **bold**.
// A novelist's thoughts are in italics, and a sentence rewritten without them
// would lose something the plain text cannot show.

import type { Node as PmNode } from '@tiptap/pm/model';
import { PARAGRAPH_BREAK } from './textMap';

export interface Emphasis { start: number; end: number; mark: 'italic' | 'bold' }
const MARKED = /(\*\*|\*)(?=\S)([^*\n]*?\S)\1(?!\*)/g;

/** The text without its marks, and where they were. A star that the current text already has is a star. */
export function readEmphasis(text: string, current = ''): { text: string; marks: Emphasis[] } {
  const marks: Emphasis[] = [];
  let out = '', at = 0;
  for (const match of text.matchAll(MARKED)) {
    if (current.includes(match[0])) continue;
    out += text.slice(at, match.index);
    marks.push({ start: out.length, end: out.length + match[2].length, mark: match[1] === '**' ? 'bold' : 'italic' });
    out += match[2];
    at = match.index + match[0].length;
  }
  return { text: out + text.slice(at), marks };
}

/** A document's text with its emphasis written out, paragraph by paragraph. */
export function emphasizedParagraphs(doc: PmNode): string[] {
  const out: string[] = [];
  doc.descendants(node => {
    if (!node.isTextblock) return true;
    let line = '';
    node.forEach(child => {
      if (child.type.name === 'hardBreak') { line += '\n'; return; }
      if (!child.isText || child.marks.some(mark => mark.type.name === 'whRevisionDeletion')) return;
      const names = child.marks.map(mark => mark.type.name), star = names.includes('bold') ? '**' : names.includes('italic') ? '*' : '';
      const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(child.text!)!;
      line += star && core ? `${before}${star}${core}${star}${after}` : child.text;
    });
    out.push(line);
    return false;
  });
  return out;
}

/**
 * What a rewritten chapter reads like as a proposal: the paragraphs it leaves
 * alone in plain text, exactly as they are, and the new ones with their marks.
 */
export function proposedText(next: PmNode, current: string): string {
  const known = new Set(current.split(PARAGRAPH_BREAK));
  return emphasizedParagraphs(next).map(line => { const plain = readEmphasis(line).text; return known.has(plain) ? plain : line; }).join(PARAGRAPH_BREAK);
}
