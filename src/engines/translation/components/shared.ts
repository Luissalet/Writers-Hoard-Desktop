// What every part of the translation uses: the strings, the book as it
// changes, what a finding says and what waits for the author.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { liveQuery } from 'dexie';
import { toast } from '@/components/common/toast';
import { useTranslation } from '@/i18n/useTranslation';
import { checkBook, type Book, type BookChapter } from '@/services/translation/book';
import type { Finding } from '@/services/translation/checks';
import type { Cell } from '@/services/translation/match';
import { refreshCharter } from '@/services/translation/propose';
import { runner } from '@/services/translation/runner';
import { loadBook, setTerm, undoSegments, undoTerm, undoTranslation, type SegmentsReceipt } from '@/services/translation/store';
import type { Doubt, Segment, Term } from '@/services/translation/types';

export type Locale = 'es' | 'en';
export type Say = (key: string, values?: Record<string, string | number>) => string;
const fill = (template: string, values: Record<string, string | number>): string => template.replace(/\{(\w+)\}/g, (_all, key: string) => String(values[key] ?? ''));
export function useSay(): { say: Say; locale: Locale; number: (n: number) => string } {
  const { t, locale } = useTranslation(), tongue: Locale = locale === 'en' ? 'en' : 'es';
  const say = useCallback<Say>((key, values) => values ? fill(t(key), values) : t(key), [t]);
  const number = useCallback((n: number) => n.toLocaleString(tongue), [tongue]);
  return { say, locale: tongue, number };
}
export const errorText = (error: unknown): string => error instanceof Error ? error.message : String(error);
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const proposing = new Set<string>(), listeners = new Set<() => void>();
const hear = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** Whether the model is writing its proposal for this letter. */
export const useProposing = (id: string): boolean => useSyncExternalStore(hear, () => proposing.has(id));
export async function propose(id: string, say: Say, locale: Locale): Promise<void> {
  if (proposing.has(id)) return;
  const set = (on: boolean) => { if (on) proposing.add(id); else proposing.delete(id); for (const listener of [...listeners]) listener(); };
  set(true);
  try { const receipt = await refreshCharter(id, locale, { ask: runner.ask }); toast.withAction('success', say('tr.letter.proposed'), { label: say('tr.undo'), onAction: () => undoTranslation(receipt) }); }
  catch (error) { toast.error(say('tr.letter.failed', { error: errorText(error) })); }
  finally { set(false); }
}

/** The book, read again whenever the manuscript, the cards or the translation change, from wherever. */
export function useBook(translationId: string): { book: Book | null; findings: Map<string, Finding[]>; error: string; retry: () => void } {
  const [state, setState] = useState<{ book: Book | null; error: string }>({ book: null, error: '' }), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const watching = liveQuery(() => loadBook(translationId)).subscribe({ next: (book) => setState({ book, error: '' }), error: (error) => setState({ book: null, error: errorText(error) }) });
    return () => watching.unsubscribe();
  }, [translationId, attempt]);
  const { book, error } = state;
  const findings = useMemo(() => book ? checkBook(book) : new Map<string, Finding[]>(), [book]);
  return { book, findings, error, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}

/** What a finding says, in the author's language. */
export function findingText(finding: Finding, say: Say): string {
  const { kind, what, detail } = finding;
  if (kind === 'term' || kind === 'name') return say(`tr.find.${kind}`, detail);
  if (kind === 'number') return say('tr.find.number.differs', { what: [detail.missing && say('tr.find.number.missing', { n: detail.missing }), detail.added && say('tr.find.number.added', { n: detail.added })].filter(Boolean).join(', ') });
  return say(`tr.find.${kind}.${what}`, detail);
}

export const cellKey = (cell: Cell): string => cell.state === 'gone' ? `gone:${cell.segment!.id}` : `${cell.block}:${cell.at}`;

/** What there is to decide on one sentence. */
export interface Pending { key: string; cell: Cell; offer?: Segment['offer']; stale: boolean; doubts: Doubt[]; findings: Finding[] }
export function pendingOf({ cells }: Pick<BookChapter, 'cells'>, findings: readonly Finding[]): Pending[] {
  const found = new Map<string, Finding[]>();
  // A sentence with no translation is seen at a glance; it is not a warning.
  for (const f of findings) if (f.kind !== 'missing' || f.what !== 'sentence') found.set(f.segmentId, [...(found.get(f.segmentId) ?? []), f]);
  return cells.flatMap((cell): Pending[] => {
    const { segment, state } = cell, doubts = segment?.doubts?.filter((d) => !d.settled) ?? [], own = segment ? found.get(segment.id) ?? [] : [];
    return segment?.offer || state === 'stale' || state === 'gone' || doubts.length || own.length ? [{ key: cellKey(cell), cell, offer: segment?.offer, stale: state === 'stale', doubts, findings: own }] : [];
  });
}

/** Decide a word: where the book already used another one, each sentence gets the change as an offer. */
export async function decide(translationId: string, change: Partial<Term> & ({ id: string } | { source: string }), say: Say, locale: Locale) {
  const done = await setTerm(translationId, { ...change, by: 'author' }, { why: (old, next) => old ? locale === 'es' ? `«${old}» pasa a «${next}» en todo el libro.` : `“${old}” becomes “${next}” in the whole book.` : locale === 'es' ? `Se dice «${next}».` : `It is “${next}”.` });
  toast.withAction('success', done.offered ? say('tr.word.offered', { count: done.offered }) : done.untouched ? say('tr.word.redo', { count: done.untouched }) : say('tr.word.saved', { source: done.term.source }), {
    label: say('tr.undo'), onAction: async () => { try { await undoTerm(done); } catch (error) { toast.error(errorText(error)); } },
  });
  return done;
}

/** Save to a chapter and offer to take it back. */
export async function saved(work: () => Promise<SegmentsReceipt>, told: string, say: Say): Promise<SegmentsReceipt | null> {
  try {
    const receipt = await work();
    if (told && receipt.changes.length) toast.withAction('success', told, { label: say('tr.undo'), onAction: async () => { try { await undoSegments(receipt); } catch (error) { toast.error(errorText(error)); } } });
    return receipt;
  } catch (error) { toast.error(errorText(error)); return null; }
}
