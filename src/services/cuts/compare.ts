// Two versions of a text, compared the way the whole family does it
// (docs/commons/compare.md in the Hub). This only gives types to the shared module.

// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import { compare as shared, merge as join } from '../../../electron/vendor/hoard-commons/compare.js';

export interface TextChange { id: string; op: 'change' | 'add' | 'remove' | 'move'; how: string; path: string; label: { es: string; en: string }; before: string | null; after: string | null; parts?: Array<['=' | '-' | '+', string]> }
export interface TextComparison { same: boolean; summary: { es: string; en: string }; changes: TextChange[] }

export const compareTexts = shared as (before: string, after: string) => TextComparison;
/** `before` with only those changes: with all of them, `after` to the letter. */
export const mergeTexts = join as (before: string, after: string, ids: readonly string[]) => string;
/** The opening of one and the ending of the other: the changes from `id` on, and none of the ones before it. */
export const changesFrom = (comparison: TextComparison, id: string): string[] => { const at = comparison.changes.findIndex(change => change.id === id); return at < 0 ? [] : comparison.changes.slice(at).map(change => change.id); };
