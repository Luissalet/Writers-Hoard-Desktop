// Signs of machine prose in what a model has just written, as advice for it to
// write again. What the author's own paragraph already did is not held against it.

import { loadProse } from '@/services/prose/shared';

export async function adviceFor(changes: ReadonlyArray<{ n: number; text: string; was: string }>): Promise<string> {
  const lines: string[] = [], { check } = await loadProse();
  for (const { n, text, was } of changes) {
    if (!text.trim()) continue;
    const own = new Set(check(was, { genre: 'novel' }).findings.map(item => item.id));
    for (const item of check(text, { genre: 'novel' }).findings) if (item.grade !== 'note' && !own.has(item.id)) lines.push(`- [${n}] «${item.quote.slice(0, 120)}»: ${item.why}${item.hint ? ` ${item.hint}` : ''}`);
  }
  return lines.slice(0, 12).join('\n');
}
