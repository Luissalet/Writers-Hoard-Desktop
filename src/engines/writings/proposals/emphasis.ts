// The two marks a proposal can write in plain text: *italics* and **bold**.
// A novelist's thoughts are in italics, and a sentence rewritten without them
// would lose something the plain text cannot show.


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
