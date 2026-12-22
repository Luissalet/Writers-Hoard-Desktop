// Word-level differences between two texts, as replacements on the first one.
// Small on purpose: a chapter is a few thousand words, and the common start and
// end are cut off before anything quadratic happens.

export interface TextHunk { start: number; end: number; text: string }

const TOKEN = /\n\n|\s|[\p{L}\p{N}\p{M}]+|[^\s\p{L}\p{N}\p{M}]/gu;
const tokens = (text: string): string[] => text.match(TOKEN) ?? [];
/** Above this many cells the middle is replaced whole instead of being compared. */
const MAX_CELLS = 12_000_000;

/**
 * A paragraph that comes or goes after one that ends like it («…door.» «…warm.»)
 * can be read as starting at that last full stop. Slid along, it is the whole
 * paragraph with the break before it.
 */
function whole(before: string, hunk: TextHunk): TextHunk {
  const adds = hunk.start === hunk.end, piece = adds ? hunk.text : before.slice(hunk.start, hunk.end);
  if ((!adds && hunk.text) || !piece.includes('\n\n')) return hunk;
  for (let by = 0, moved = piece; by < piece.length; by += 1) {
    const end = hunk.end + by;
    if (moved.startsWith('\n\n') && (end === before.length || before.startsWith('\n\n', end))) return { start: hunk.start + by, end, text: adds ? moved : '' };
    if (before[end] !== moved[0]) break;
    moved = moved.slice(1) + moved[0];
  }
  return hunk;
}

/**
 * Of the two equal ways to take a word out or put one in, the one that leaves
 * the space with the word after it. A whole paragraph comes and goes with the
 * break before it, so it belongs with the block above and not with a quote or
 * a list that follows.
 */
function settle(before: string, given: TextHunk): TextHunk {
  const hunk = whole(before, given), { start, end, text } = hunk;
  if (start > 1 && before.slice(start - 2, start) === '\n\n') {
    if (!text && end > start && before.slice(end - 2, end) === '\n\n') return { start: start - 2, end: end - 2, text };
    if (start === end && text.endsWith('\n\n')) return { start: start - 2, end: end - 2, text: `\n\n${text.slice(0, -2)}` };
  }
  if (start > 0 && before[start - 1] === ' ') {
    if (!text && end > start && before[end - 1] === ' ') return { start: start - 1, end: end - 1, text };
    if (start === end && text.endsWith(' ')) return { start: start - 1, end: end - 1, text: ` ${text.slice(0, -1)}` };
  }
  return hunk;
}

/** What turns `before` into `after`: ordered, non-overlapping replacements over `before`. */
export function diffText(before: string, after: string): TextHunk[] {
  return compare(before, after).map(hunk => settle(before, hunk));
}

function compare(before: string, after: string): TextHunk[] {
  if (before === after) return [];
  const a = tokens(before), b = tokens(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const x = a.slice(head, a.length - tail), y = b.slice(head, b.length - tail);
  const base = a.slice(0, head).reduce((sum, token) => sum + token.length, 0);
  if (!x.length || !y.length || (x.length + 1) * (y.length + 1) > MAX_CELLS) {
    return [{ start: base, end: base + x.join('').length, text: y.join('') }];
  }
  const width = y.length + 1, table = new Uint16Array((x.length + 1) * width);
  for (let i = x.length - 1; i >= 0; i -= 1) {
    for (let j = y.length - 1; j >= 0; j -= 1) {
      table[i * width + j] = x[i] === y[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  const hunks: TextHunk[] = [];
  let i = 0, j = 0, at = base;
  let open: TextHunk | null = null;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      // A lone space between two changes is not a reason to cut them in two.
      const joins = open !== null && /^\s$/.test(x[i]) && (i + 1 >= x.length || j + 1 >= y.length || x[i + 1] !== y[j + 1]);
      if (joins) { open!.end += x[i].length; open!.text += y[j]; } else { if (open) hunks.push(open); open = null; }
      at += x[i].length; i += 1; j += 1;
      continue;
    }
    open ??= { start: at, end: at, text: '' };
    if (j >= y.length || (i < x.length && table[(i + 1) * width + j] >= table[i * width + j + 1])) { open.end += x[i].length; at += x[i].length; i += 1; }
    else { open.text += y[j]; j += 1; }
  }
  if (open) hunks.push(open);
  return hunks;
}
