// What is said to the model and how its answer is read. The answer is tagged
// text, not JSON: prose is full of quotation marks and line breaks.

import { around, type Passage, type PieceChange } from './passage';

export interface Turn { said: string; text: string }
export interface OrderQuestion {
  passage: Passage;
  title: string;
  /** What the author asks for now. */
  words: string;
  /** Earlier attempts at the same order, oldest first. */
  tries: readonly Turn[];
  /** The cards of who and what the passage names. */
  notes: ReadonlyArray<{ title: string; type: string; summary: string }>;
  /** The project's voice and rules, in the author's words. */
  style: string;
  /** What this author usually keeps or discards. */
  taste: string;
}
export interface OrderAnswer { changes: PieceChange[]; note: string }

const SYSTEM = `You work on a novel for its author, who has written an order at the margin of a passage. Do that order and nothing else.
The passage comes as numbered paragraphs. Answer only with the paragraphs that change, each one like this:
<change n="2">
<why>One short sentence for the author: what this change does.</why>
<text>The whole paragraph as it should read.</text>
</change>
- The text replaces that paragraph whole: copy what stays letter by letter, with its *italics*, its **bold** and its dialogue dashes.
- To write new paragraphs after one, put them in its text after a blank line. To remove a paragraph, leave its text empty.
- Write in the language of the passage, in the author's voice, tense and person. Say nothing the story or its cards contradict.
- Concrete actions and things. No morals, no summaries of what a scene means, no named emotions where a gesture does it, no groups of three, no ornaments the author does not use.
- The reason is in the same language, plain and about this change. No praise, no greeting.
- If the order is a question, or nothing should change, answer only <note>the answer, in a few sentences</note>.`;

export function askFor(question: OrderQuestion): { system: string; user: string } {
  const { passage } = question, near = around(passage, passage.whole ? 0 : 3200, passage.whole ? 0 : 1200), parts: string[] = [];
  if (question.notes.length) parts.push(`CARDS OF THE STORY\n${question.notes.map(note => `- ${note.title} (${note.type})${note.summary ? `: ${note.summary}` : ''}`).join('\n')}`);
  if (question.style.trim()) parts.push(`HOW THE AUTHOR WRITES\n${question.style.trim()}`);
  if (question.taste.trim()) parts.push(`WHAT THE AUTHOR USUALLY KEEPS AND DISCARDS\n${question.taste.trim()}`);
  parts.push(`CHAPTER\n${question.title}`);
  if (near.before) parts.push(`WHAT COMES BEFORE (do not change it)\n${near.before}`);
  parts.push(`THE PASSAGE\n${passage.pieces.map((piece, index) => `[${index + 1}] ${piece}`).join('\n\n')}`);
  if (near.after) parts.push(`WHAT COMES AFTER (do not change it)\n${near.after}`);
  if (passage.words) parts.push(`THE ORDER IS ABOUT THESE WORDS OF THE PASSAGE\n${passage.words}`);
  for (const turn of question.tries) parts.push(`ALREADY TRIED AND NOT WANTED\nOrder: ${turn.said}\nWhat was written:\n${turn.text}`);
  parts.push(`THE ORDER\n${question.words}`);
  return { system: SYSTEM, user: parts.join('\n\n') };
}

const inside = (text: string, tag: string): string | null => new RegExp(`<${tag}>\\s*([\\s\\S]*?)\\s*(?:</${tag}>|$)`, 'i').exec(text)?.[1] ?? null;

/** Reads the answer. Whatever does not follow the form is not guessed at. */
export function readAnswer(raw: string, pieces: number): OrderAnswer {
  const changes: PieceChange[] = [];
  for (const block of raw.matchAll(/<change\s+n\s*=\s*["']?\[?(\d+)\]?["']?\s*>([\s\S]*?)(?=<\/change>|<change\s|$)/gi)) {
    const n = Number(block[1]), text = inside(block[2], 'text');
    if (text === null || n < 1 || n > pieces || !/<\/text>/i.test(block[2])) continue;
    changes.push({ n, text: text.replace(/^\[\d+\]\s*/, ''), why: inside(block[2], 'why')?.replace(/<\/?[a-z][^>]*>/gi, '').trim() ?? '' });
  }
  return { changes, note: (inside(raw, 'note') ?? '').trim() };
}
