// Words with a decision behind them: where they are in the original, whether
// the translation honours them, and what a sentence reads once one changes.
import { baseOf } from './languages';
import type { Term } from './types';

export interface Found { start: number; end: number; text: string; form: string }

/** Without accents or capitals, letter for letter: the columns stay the same. */
export function foldSame(text: string): string {
  let out = '';
  for (const char of text) out += char.length > 1 ? char : (char.normalize('NFD')[0] ?? char).toLowerCase()[0] ?? char;
  return out;
}
const ARTICLES: Record<string, RegExp> = {
  es: /^(?:el|la|los|las|un|una|unos|unas)\s+/i, en: /^(?:the|a|an)\s+/i, fr: /^(?:(?:le|la|les|un|une|des)\s+|l['’])/i, de: /^(?:der|die|das|den|dem|ein|eine)\s+/i,
  it: /^(?:(?:il|lo|la|i|gli|le|un|uno|una)\s+|l['’])/i, pt: /^(?:o|a|os|as|um|uma)\s+/i, ca: /^(?:(?:el|la|els|les|un|una|en|na)\s+|l['’])/i,
};
export const withoutArticle = (text: string, tag: string): string => { const short = text.trim().replace(ARTICLES[baseOf(tag)] ?? /^$/, ''); return short || text.trim(); };

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLURAL = '(?:e?s)?';
const patterns = new Map<string, RegExp>();
function patternOf(form: string): RegExp {
  let made = patterns.get(form);
  if (!made) {
    const body = foldSame(form).split(/\s+/).map((word) => escapeRegExp(word) + (/\p{L}$/u.test(word) && word.length > 2 ? PLURAL : '')).join('\\s+');
    made = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'gu');
    if (patterns.size > 4000) patterns.clear();
    patterns.set(form, made);
  }
  return made;
}

/** Where any of these forms is, longest first and without overlaps. A form with a capital only matches a capital: Rosa is not a rose. */
export function findForms(text: string, forms: readonly string[]): Found[] {
  const folded = foldSame(text), out: Found[] = [];
  for (const form of [...forms].filter((f) => f.trim()).sort((a, b) => b.length - a.length)) {
    // A whole phrase may open a sentence here and sit inside one there.
    const capital = /^\p{Lu}/u.test(form) && form.trim().split(/\s+/).length < 4;
    for (const match of folded.matchAll(patternOf(form.trim()))) {
      const start = match.index, end = start + match[0].length;
      if (capital && !/\p{Lu}/u.test(text[start])) continue;
      if (!out.some((other) => start < other.end && other.start < end)) out.push({ start, end, text: text.slice(start, end), form });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export const sourceForms = (term: Pick<Term, 'source' | 'forms'>, tag: string): string[] => [...new Set([term.source, ...(term.forms ?? [])].map((form) => withoutArticle(form, tag)))];
export const targetForms = (term: Pick<Term, 'target' | 'accepts'>, tag: string): string[] => [...new Set([term.target, ...(term.accepts ?? [])].filter((form) => form.trim()).map((form) => withoutArticle(form, tag)))];

/** The terms a passage of the original uses, in order of appearance, each with where. */
export function termsIn(text: string, terms: readonly Term[], tag: string): Array<{ term: Term; at: Found[] }> {
  const taken: Found[] = [], out: Array<{ term: Term; at: Found[] }> = [];
  const longest = [...terms].sort((a, b) => b.source.length - a.source.length);
  for (const term of longest) {
    // «Inés» inside «Santa Inés» is another name; inside a refrain it is still hers.
    const at = findForms(text, sourceForms(term, tag)).filter((f) => !taken.some((other) => f.start < other.end && other.start < f.end));
    if (at.length) { if (term.kind !== 'phrase') taken.push(...at); out.push({ term, at }); }
  }
  return out.sort((a, b) => a.at[0].start - b.at[0].start);
}

/** A person is also there when only one of their names is. */
export function hasTarget(text: string, term: Term, tag: string): boolean {
  const forms = targetForms(term, tag);
  if (!forms.length) return true;
  const short = term.kind === 'person' ? forms.flatMap((form) => form.split(/\s+/).filter((word) => /^\p{Lu}\p{L}{2,}/u.test(word))) : [];
  return findForms(text, [...forms, ...short]).length > 0 || findForms(text.toLowerCase(), forms.map((f) => f.toLowerCase())).length > 0;
}

const VOWEL = /^(?:[aeiou]|hon|hour|heir)/i, CONSONANT = /^(?:uni|use|eu|one\b|once\b)/i;
const matchCase = (text: string, like: string) => /^\p{Lu}/u.test(like) && /^\p{Ll}/u.test(text) ? text[0].toUpperCase() + text.slice(1) : text;

/** The sentence with the old rendering changed for the new one, or null when it does not have it. */
export function replaceTarget(text: string, old: readonly string[], next: string, tag: string): string | null {
  const wanted = withoutArticle(next, tag), found = findForms(text, old).length ? findForms(text, old) : findForms(text.toLowerCase(), old.map((f) => f.toLowerCase()));
  if (!found.length || !wanted) return null;
  let out = '', at = 0;
  for (const hit of found) {
    const current = text.slice(hit.start, hit.end);
    const plural = foldSame(current).length > foldSame(hit.form).length && /s$/i.test(current) && !/s$/i.test(wanted);
    const starts = !/[\p{L}\p{N}]/u.test(text.slice(0, hit.start)) || /[.!?…]["”’»)]*\s+["“‘«]*$/.test(text.slice(0, hit.start));
    const word = (starts ? matchCase(wanted, current) : wanted) + (plural ? 's' : '');
    let before = text.slice(at, hit.start);
    if (baseOf(tag) === 'en') before = before.replace(/(^|[^\p{L}])(a|an|A|An)(\s+)$/u, (_, lead: string, article: string, space: string) => {
      const vowel = VOWEL.test(word) && !CONSONANT.test(word);
      return `${lead}${article[0]}${vowel ? 'n' : ''}${space}`;
    });
    out += before + word;
    at = hit.end;
  }
  out += text.slice(at);
  return out === text ? null : out;
}
