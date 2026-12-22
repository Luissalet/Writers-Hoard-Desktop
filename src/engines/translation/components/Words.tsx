// The words with a decision, what each one is called and how often it is there.
import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from '@/components/common/toast';
import { countTerms, type Book } from '@/services/translation/book';
import { removeTerm, undoTranslation, updateTranslation } from '@/services/translation/store';
import { foldSame } from '@/services/translation/terms';
import { TERM_KINDS, TERM_RULES, type Term, type TermKind, type TermRule } from '@/services/translation/types';
import { Field } from './bits';
import { decide, errorText, useSay } from './shared';
import WordCard, { type WordAt } from './WordCard';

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

  return (
    <div className="wh-tr-words">
      <div className="h-herr">
        <input className="h-campo" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={say('tr.words.search')} aria-label={say('tr.words.search')} />
        {undecided > 0 && <button type="button" className="h-btn h-btn-0" aria-pressed={open} onClick={() => setOpen(!open)}>{say('tr.words.undecided', { count: number(undecided) })}</button>}
        <span className="h-crece" />
        <form onSubmit={(e) => { e.preventDefault(); void add(); }}><input className="h-campo" value={added} onChange={(e) => setAdded(e.target.value)} placeholder={say('tr.words.add')} aria-label={say('tr.words.add')} lang={translation.source} /><button type="submit" className="h-btn" disabled={!added.trim()}>{say('tr.words.addGo')}</button></form>
      </div>
      {terms.length === 0 ? <div className="h-vacio"><b>{query || open ? say('tr.words.none', { text: query }) : say('tr.words.empty')}</b>{(query || open) && <button type="button" className="h-btn" onClick={() => { setQuery(''); setOpen(false); }}>{say('tr.words.clear')}</button>}</div> : (
        <table className="h-tabla"><thead><tr><th>{say('tr.words.original')}</th><th>{say('tr.words.target')}</th><th className="wh-tr-wide">{say('tr.words.kind')}</th><th className="wh-tr-wide">{say('tr.word.rule')}</th><th className="h-num">{say('tr.words.times')}</th><th aria-label={say('tr.words.remove')} /></tr></thead><tbody>
          {terms.map((term) => (
            <tr key={term.id}>
              <td title={[term.source, ...(term.forms ?? [])].join(', ')} lang={translation.source}><b>{term.source}</b></td>
              <td title={term.why}><Field value={term.target} label={say('tr.word.called')} placeholder={term.alternatives?.length ? term.alternatives.join(' / ') : say('tr.word.undecided')} lang={translation.target} onSave={(target) => set(term, { target })} /></td>
              <td className="wh-tr-wide"><select className="h-sel" aria-label={say('tr.words.kind')} value={term.kind} onChange={(e) => { const kind = e.target.value as TermKind; void updateTranslation(translation.id, (row) => ({ terms: row.terms.map((t) => t.id === term.id ? { ...t, kind } : t) })).catch((error: unknown) => toast.error(errorText(error))); }}>{TERM_KINDS.map((kind) => <option key={kind} value={kind}>{say(`tr.kind.${kind}`)}</option>)}</select></td>
              <td className="wh-tr-wide"><select className="h-sel" aria-label={say('tr.word.rule')} value={term.rule} onChange={(e) => { const rule = e.target.value as TermRule; set(term, { rule, ...(rule === 'keep' ? { target: term.source } : {}) }); }}>{TERM_RULES.map((rule) => <option key={rule} value={rule}>{say(`tr.word.${rule}`)}</option>)}</select></td>
              <td className="h-num"><button type="button" className="wh-tr-link" disabled={!times.get(term.id)} aria-label={say('tr.sentence.where', { word: term.source })} onClick={(e) => { const at = e.currentTarget.getBoundingClientRect(); setWord({ word: term.source, side: 'source', x: at.left - 260, y: at.bottom - 8 }); }}>{number(times.get(term.id) ?? 0)}</button></td>
              <td><button type="button" className="h-btn h-btn-0 h-btn-i h-btn-s" title={say('tr.words.remove')} aria-label={say('tr.words.remove')} onClick={() => void remove(term)}><X size={14} aria-hidden="true" /></button></td>
            </tr>
          ))}
        </tbody></table>
      )}
      {word && <WordCard key={word.word} at={word} book={book} onClose={() => setWord(null)} onGo={onGo} />}
    </div>
  );
}
