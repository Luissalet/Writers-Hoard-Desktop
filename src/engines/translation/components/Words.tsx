// The words with a decision, what each one is called and how often it is there.
import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from '@/components/common/toast';
import { countTerms, type Book } from '@/services/translation/book';
import { removeTerm, undoTranslation, updateTranslation } from '@/services/translation/store';
import { foldSame } from '@/services/translation/terms';
import { TERM_KINDS, TERM_RULES, type Term, type TermKind, type TermRule } from '@/services/translation/types';
import { Field } from './bits';
import { decide, errorText, useSay } from './shared';
import WordCard, { type WordAt } from './WordCard';
import { button, card, field, link } from './ui';

export default function Words({ book, onGo }: { book: Book; onGo: (writingId: string, key: string) => void }) {
  const { say, locale, number } = useSay();
  const { translation } = book, [query, setQuery] = useState(''), [open, setOpen] = useState(false), [added, setAdded] = useState(''), [word, setWord] = useState<WordAt | null>(null);
  const times = useMemo(() => countTerms(book), [book]), undecided = translation.terms.filter((t) => !t.target).length;
  const wanted = foldSame(query.trim());
  const terms = useMemo(() => translation.terms.filter((t) => (!open || !t.target) && (!wanted || [t.source, t.target, ...(t.forms ?? [])].some((text) => foldSame(text).includes(wanted))))
    .sort((a, b) => TERM_KINDS.indexOf(a.kind) - TERM_KINDS.indexOf(b.kind) || (times.get(b.id) ?? 0) - (times.get(a.id) ?? 0) || a.source.localeCompare(b.source)), [translation.terms, wanted, open, times]);
  const set = (term: Term, change: Partial<Term>) => void decide(translation.id, { id: term.id, ...change }, say, locale).catch((e: unknown) => toast.error(errorText(e)));
  const add = async () => { const source = added.trim(); if (!source) return; try { await updateTranslation(translation.id, (row) => row.terms.some((t) => foldSame(t.source) === foldSame(source)) ? {} : { terms: [...row.terms, { id: `tt-${Date.now().toString(36)}`, source, target: '', kind: 'other', rule: 'translate', by: 'author' }] }); setAdded(''); setQuery(source); setOpen(false); } catch (e) { toast.error(errorText(e)); } };
  const remove = async (term: Term) => { try { const receipt = await removeTerm(translation.id, term.id); toast.withAction('success', say('tr.words.removed', { source: term.source }), { label: say('tr.undo'), onAction: () => undoTranslation(receipt) }); } catch (e) { toast.error(errorText(e)); } };

  const head = 'border-b border-border px-3 py-2 text-left font-normal', cell = 'border-b border-border px-3 py-1.5 align-top';
  return (
    <div className="space-y-4" data-testid="tr-words">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${field} w-56 max-w-full`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={say('tr.words.search')} aria-label={say('tr.words.search')} />
        {undecided > 0 && <button type="button" className={open ? 'rounded-lg border border-accent-gold bg-accent-gold/10 px-3 py-1.5 text-sm text-accent-gold' : button} aria-pressed={open} onClick={() => setOpen(!open)}>{say('tr.words.undecided', { count: number(undecided) })}</button>}
        <form className="flex gap-2 sm:ml-auto" onSubmit={(e) => { e.preventDefault(); void add(); }}><input className={`${field} w-44 min-w-0`} value={added} onChange={(e) => setAdded(e.target.value)} placeholder={say('tr.words.add')} aria-label={say('tr.words.add')} lang={translation.source} /><button type="submit" className={button} disabled={!added.trim()}>{say('tr.words.addGo')}</button></form>
      </div>
      {terms.length === 0 ? <div className="space-y-3 py-10 text-center"><p className="text-sm text-text-dim">{query || open ? say('tr.words.none', { text: query }) : say('tr.words.empty')}</p>{(query || open) && <button type="button" className={button} onClick={() => { setQuery(''); setOpen(false); }}>{say('tr.words.clear')}</button>}</div> : (
        <div className={`${card} overflow-hidden`}><table className="w-full table-fixed border-collapse text-sm text-text-primary">
          <thead><tr className="text-xs text-text-dim"><th className={head}>{say('tr.words.original')}</th><th className={head}>{say('tr.words.target')}</th><th className={`${head} hidden w-36 @3xl:table-cell`}>{say('tr.words.kind')}</th><th className={`${head} hidden w-36 @3xl:table-cell`}>{say('tr.word.rule')}</th><th className={`${head} w-16 text-right`}>{say('tr.words.times')}</th><th className={`${head} w-12`} aria-label={say('tr.words.remove')} /></tr></thead>
          <tbody>{terms.map((term) => (
            <tr key={term.id} className="last:[&>td]:border-b-0">
              <td className={`${cell} break-words pt-3`} title={[term.source, ...(term.forms ?? [])].join(', ')} lang={translation.source}>{term.source}</td>
              <td className={cell} title={term.why}><Field value={term.target} label={say('tr.word.called')} placeholder={term.alternatives?.length ? term.alternatives.join(' / ') : say('tr.word.undecided')} lang={translation.target} onSave={(target) => set(term, { target })} /></td>
              <td className={`${cell} hidden @3xl:table-cell`}><select className={`${field} w-full`} aria-label={say('tr.words.kind')} value={term.kind} onChange={(e) => { const kind = e.target.value as TermKind; void updateTranslation(translation.id, (row) => ({ terms: row.terms.map((t) => t.id === term.id ? { ...t, kind } : t) })).catch((error: unknown) => toast.error(errorText(error))); }}>{TERM_KINDS.map((kind) => <option key={kind} value={kind}>{say(`tr.kind.${kind}`)}</option>)}</select></td>
              <td className={`${cell} hidden @3xl:table-cell`}><select className={`${field} w-full`} aria-label={say('tr.word.rule')} value={term.rule} onChange={(e) => { const rule = e.target.value as TermRule; set(term, { rule, ...(rule === 'keep' ? { target: term.source } : {}) }); }}>{TERM_RULES.map((rule) => <option key={rule} value={rule}>{say(`tr.word.${rule}`)}</option>)}</select></td>
              <td className={`${cell} pt-3 text-right tabular-nums`}><button type="button" className={link} aria-label={say('tr.sentence.where', { word: term.source })} title={say('tr.sentence.where', { word: term.source })} onClick={() => setWord({ word: term.source, side: 'source' })}>{number(times.get(term.id) ?? 0)}</button></td>
              <td className={`${cell} px-1 text-center`}><button type="button" className="rounded-lg p-2 text-text-dim transition hover:bg-danger/10 hover:text-danger" title={say('tr.words.remove')} aria-label={`${say('tr.words.remove')}: ${term.source}`} onClick={() => void remove(term)}><Trash2 size={14} aria-hidden="true" /></button></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {word && <WordCard key={word.word} at={word} book={book} onClose={() => setWord(null)} onGo={onGo} />}
    </div>
  );
}
