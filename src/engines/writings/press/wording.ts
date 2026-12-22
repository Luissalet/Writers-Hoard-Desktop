/**
 * What a proofreader marks in the text itself: dashes, quotes, spaces and stops.
 * Each mark says where it is in its paragraph and, when only one correction is
 * possible, which one. Nothing here judges the prose.
 */
import type { ProofFinding, ProofKind } from './types';

const around = (s: string, at: number, length: number): string => {
  const from = Math.max(0, s.lastIndexOf(' ', Math.max(0, at - 24)) + 1), to = Math.min(s.length, at + length + 26), end = s.indexOf(' ', to - 6);
  return `${from ? '…' : ''}${s.slice(from, end < 0 ? s.length : end)}${end < 0 ? '' : '…'}`;
};

/** Marks in one paragraph. `es` follows Spanish usage; other languages get the checks that hold for all. */
export function proofWords(s: string, lang: string, block: string): ProofFinding[] {
  const out: ProofFinding[] = [], es = lang.startsWith('es');
  const add = (kind: ProofKind, weight: 1 | 2 | 3, at: number, from: string, to?: string): void => {
    if (out.some(f => f.fix && to !== undefined && f.fix.at < at + from.length && at < f.fix.at + f.fix.from.length)) return;     // one correction per place
    out.push({ kind, weight, block, text: around(s, at, from.length), ...(to === undefined ? {} : { fix: { at, from, to } }) });
  };
  const each = (re: RegExp, run: (m: RegExpExecArray) => void): void => { for (const m of s.matchAll(re)) run(m as RegExpExecArray); };

  // Dialogue that starts with a hyphen, or with a dash and a space.
  if (es) {
    each(/^(\s*)(--|[-–])\s*(?=[\p{L}¿¡«“"…])/gu, m => add('dash-hyphen', 2, m[1].length, m[0].slice(m[1].length), '—'));
    each(/^(\s*—)[ \u00a0]+(?=\S)/gu, m => add('dash-space', 2, m[1].length - 1, m[0].slice(m[1].length - 1), '—'));
    // Asides: "palabra —dijo Ana—. Otra": the dash touches what it encloses, never what is outside.
    each(/(\p{Ll}|[,.;:!?…»”])—(dijo|preguntó|respondió|contestó|añadió|murmuró|gritó|exclamó|susurró|replicó|insistió|pensó|repitió|pregunté|dije|respondí|contesté)\b/gu, m => add('dash-space', 2, m.index + m[1].length, '—', ' —'));
    each(/ — (?=(?:dijo|preguntó|respondió|contestó|añadió|murmuró|gritó|exclamó|susurró|replicó|insistió|repitió|dije|pregunté)\b)/gu, m => add('dash-space', 2, m.index, ' — ', ' —'));
    each(/(\p{L})([.,])—(?=\s|$)/gu, m => add('dash-stop', 2, m.index + m[1].length, `${m[2]}—`, `—${m[2]}`));
  }
  each(/(\S)( {2,}|[ \u00a0]{2,})(?=\S)/gu, m => add('double-space', 2, m.index + m[1].length, m[2], ' '));
  each(/(\S)([ \u00a0]+)([,;:.!?»”)\]])(?!\.)/gu, m => { if (m[3] === '.' && s[m.index + m[0].length] === '.') return; if ((m[3] === '!' || m[3] === '?') && lang.startsWith('fr')) return; add('space-before', 2, m.index + m[1].length, m[2] + m[3], m[3]); });
  each(/([«“¿¡([])[ \u00a0]+(?=\S)/gu, m => add('space-after', 2, m.index, m[0], m[1]));
  each(/([,;:!?»”])(?=[\p{L}«“¿¡])/gu, m => { if (m[1] === ':' && /\d$/.test(s.slice(0, m.index))) return; if (/[”»]/.test(m[1]) && /\p{Ll}/u.test(s[m.index + 1] ?? '')) return; add('space-after', 2, m.index, m[1], `${m[1]} `); });
  each(/(?<=\p{Ll}{2})\.(?=\p{Lu}\p{Ll}{2})/gu, m => add('space-after', 2, m.index, '.', '. '));
  each(/(?<!\.)\.\.(?!\.)/g, m => add('double-stop', 2, m.index, '..'));
  each(/([,;:])\1+/g, m => add('double-stop', 2, m.index, m[0], m[1]));
  each(/…[.]+|\.{4,}/g, m => add('dots', 1, m.index, m[0], '…'));
  each(/\b(\p{L}{2,})([ \u00a0]+)\1\b/giu, m => { if (/^(bla|ja|je|ji|jo|ha|he|no|sí|muy|casi|luego|poco|tan|pio|pío|toc|tic|tac|din|don|ding|dong|knock|very|had|that|chas|ay|eh|ah|oh|hay|nos|se)$/i.test(m[1])) return; add('repeated-word', 2, m.index, m[0], m[1]); });

  // Quotes: straight ones are set right on the page; two systems in a paragraph are not.
  const straight = s.indexOf('"');
  if (straight >= 0 && (s.match(/"/g) ?? []).length % 2) add('unclosed', 2, straight, '"');
  const pairs: [string, string][] = [['«', '»'], ['“', '”'], ['(', ')'], ['[', ']'], ...(es ? [['¿', '?'], ['¡', '!']] as [string, string][] : [])];
  for (const [open, close] of pairs) {
    let depth = 0, first = -1, stray = -1;
    for (let i = 0; i < s.length; i += 1) {
      if (s[i] === open) { if (!depth) first = i; depth += 1; } else if (s[i] === close) {
        if (depth) { depth = open === '¿' || open === '¡' ? 0 : depth - 1; } else if (stray < 0 && !(/[?!]/.test(close) && (/[?!]/.test(s[i - 1] ?? '') || s[i - 1] === '('))) stray = i;
      }
    }
    // "¿Qué dices!" opens one way and closes the other on purpose.
    if (es && (open === '¿' || open === '¡') && depth && /[?!]/.test(s.slice(first))) depth = 0;
    if (es && (close === '?' || close === '!') && stray >= 0 && /[¿¡]/.test(s.slice(0, stray).split(/[.?!…]\s/).pop() ?? '')) stray = -1;
    // A quotation that runs on for paragraphs is left open on purpose.
    if (depth && open !== '«' && open !== '“') add('unclosed', 2, first, open); else if (depth) add('unclosed', 1, first, open);
    if (stray >= 0) add('unclosed', close === '?' || close === '!' ? 3 : 2, stray, close);
  }
  return out.sort((a, b) => (a.fix?.at ?? 0) - (b.fix?.at ?? 0));
}
