// Signs of machine prose in what a model has just written, as advice for it to
// write again. What the author's own paragraph already did is not held against it.

// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import { check as shared } from '../../../electron/vendor/hoard-commons/prose.js';

interface Finding { id: string; grade: 'fault' | 'check' | 'note'; quote: string; why: string; hint: string }
const check = shared as (text: string, options: { genre: string }) => { verdict: string; findings: Finding[] };

export async function adviceFor(changes: ReadonlyArray<{ n: number; text: string; was: string }>): Promise<string> {
  const lines: string[] = [];
  for (const { n, text, was } of changes) {
    if (!text.trim()) continue;
    const own = new Set(check(was, { genre: 'novel' }).findings.map(item => item.id));
    for (const item of check(text, { genre: 'novel' }).findings) if (item.grade === 'fault' && !own.has(item.id)) lines.push(`- [${n}] «${item.quote.slice(0, 120)}»: ${item.why}${item.hint ? ` ${item.hint}` : ''}`);
  }
  return lines.slice(0, 12).join('\n');
}
