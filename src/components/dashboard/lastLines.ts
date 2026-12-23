import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';

const TAIL = 420;

/** The end of a chapter: whole paragraphs, and the last sentences of a long one. */
export function lastLines(html: string, limit = TAIL): string[] {
  const lines = htmlToText(html).split(/\n+/).map(line => line.trim()).filter(Boolean), out: string[] = [];
  let left = limit;
  for (const line of lines.reverse()) {
    if (line.length > left) {
      if (out.length) break;
      const from = line.slice(-left).search(/[.!?…»”"]\s+(?=\S)/), cut = from < 0 ? line.slice(-left) : line.slice(-left).slice(from + 1).trim();
      out.push(`… ${from < 0 ? cut.slice(cut.indexOf(' ') + 1) : cut}`);
      break;
    }
    out.push(line);
    left -= line.length;
    if (out.length === 2) break;
  }
  return out.reverse();
}
