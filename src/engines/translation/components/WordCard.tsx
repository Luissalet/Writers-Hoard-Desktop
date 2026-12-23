// A word of either text: what it is called in the whole book, why, and every
// place it is in. Changing it offers the change in each sentence that has it.
import { useMemo, useState, type ReactNode } from 'react';
import Modal from '@/components/common/Modal';
import { toast } from '@/components/common/toast';
import type { Book } from '@/services/translation/book';
import { plainOf } from '@/services/translation/markup';
import { formsOf, placesOf } from '@/services/translation/store';
import { findForms, sourceForms, targetForms } from '@/services/translation/terms';
import { TERM_RULES, type TermRule } from '@/services/translation/types';
import { cellKey, decide, errorText, useSay } from './shared';
import { field, label, primary, small } from './ui';

export interface WordAt { word: string; side: 'source' | 'target' }
interface Place { writingId: string; key: string; source: string; target: string; honoured: boolean }

const low = (text: string) => text.toLowerCase();
function Around({ text, forms }: { text: string; forms: readonly string[] }): ReactNode {
  const hit = findForms(text, forms)[0] ?? findForms(low(text), forms.map(low))[0];
  if (!hit) return text;
  const from = hit.start > 40 ? text.indexOf(' ', hit.start - 34) + 1 : 0;
  return <>{from ? '…' : ''}{text.slice(from, hit.start)}<span className="font-semibold text-accent-gold">{text.slice(hit.start, hit.end)}</span>{text.slice(hit.end)}</>;
}

export default function WordCard({ at, book, onClose, onGo }: { at: WordAt; book: Book; onClose: () => void; onGo: (writingId: string, key: string) => void }) {
  const { say, locale, number } = useSay();
  const { translation } = book;
  const term = useMemo(() => translation.terms.find((t) => (at.side === 'source' ? sourceForms(t, translation.source) : targetForms(t, translation.target)).some((form) => findForms(at.word, [form]).some((f) => f.text.length === at.word.length) || findForms(form, [at.word]).some((f) => f.text.length === form.length))), [translation, at]);
  const forms = useMemo(() => ({ source: term ? formsOf(term, translation.source) : at.side === 'source' ? [at.word] : [], target: term ? targetForms(term, translation.target) : at.side === 'target' ? [at.word] : [] }), [term, at, translation]);
  const places = useMemo((): Place[] => {
    if (at.side === 'source' || term) {
      const keys = new Map(book.chapters.flatMap((c) => c.cells.map((x) => [`${c.writing.id}|${x.block}|${x.sentence?.plain}`, cellKey(x)] as const)));
      return placesOf(book, forms.source, term).map((p) => ({ ...p, key: keys.get(`${p.writingId}|${p.block}|${p.source}`)! }));
    }
    // A word of the translation nobody decided: where else it was used, and for what.
    return book.chapters.flatMap((c) => c.cells.flatMap((x) => x.state !== 'gone' && x.segment?.target && findForms(low(plainOf(x.segment.target)), [low(at.word)]).length ? [{ writingId: c.writing.id, key: cellKey(x), source: x.sentence!.plain, target: plainOf(x.segment.target), honoured: true }] : []));
  }, [book, term, at, forms]);
  const own = term?.source ?? (at.side === 'source' ? at.word : '');
  const [target, setTarget] = useState(term?.target ?? ''), [rule, setRule] = useState<TermRule>(term?.rule ?? 'translate'), [busy, setBusy] = useState(false);
  const titles = new Map(book.chapters.map((c) => [c.writing.id, c.writing.title]));

  const changed = target.trim() !== (term?.target ?? '') || rule !== (term?.rule ?? rule);
  const submit = async () => {
    if (busy || !target.trim()) return;
    setBusy(true);
    try { await decide(translation.id, term ? { id: term.id, target: target.trim(), rule } : { source: own, target: target.trim(), rule }, say, locale); onClose(); }
    catch (error) { toast.error(errorText(error)); setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={own || at.word} busy={busy}>
      <div className="space-y-4" data-testid="tr-word">
        <p className={label}>{[term && say(`tr.kind.${term.kind}`), places.length === 1 ? say('tr.word.once') : places.length ? say('tr.word.uses', { count: number(places.length) }) : say('tr.word.none')].filter(Boolean).join(' · ')}</p>
        {own && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1"><span className={label}>{say('tr.word.called')}</span><input className={`${field} w-full`} value={target} onChange={(e) => setTarget(e.target.value)} placeholder={say('tr.word.undecided')} lang={translation.target} /></label>
              <label className="space-y-1"><span className={label}>{say('tr.word.rule')}</span><select className={`${field} w-full`} value={rule} onChange={(e) => { const next = e.target.value as TermRule; setRule(next); if (next === 'keep') setTarget(own); }}>{TERM_RULES.map((r) => <option key={r} value={r}>{say(`tr.word.${r}`)}</option>)}</select></label>
            </div>
            {term?.why && <p className="text-sm text-text-muted">{term.why}</p>}
            {!!term?.alternatives?.length && <div className="flex flex-wrap items-center gap-2"><span className={label}>{say('tr.word.alternatives')}</span>{term.alternatives.map((a) => <button type="button" key={a} className={small} onClick={() => setTarget(a)}>{a}</button>)}</div>}
            {changed && <button type="submit" className={primary} disabled={busy || !target.trim()}>{say(term?.target ? 'tr.word.change' : 'tr.word.save')}</button>}
          </form>
        )}
        {places.length > 0 && <ul className="space-y-1 border-t border-border pt-3">{places.slice(0, 80).map((place, i) => (
          <li key={i}>{(i === 0 || places[i - 1].writingId !== place.writingId) && <p className={`${label} px-2 pt-1`}>{titles.get(place.writingId)}</p>}
            <button type="button" className="block w-full rounded-lg px-2 py-1.5 text-left font-serif text-sm transition hover:bg-elevated" onClick={() => onGo(place.writingId, place.key)}>
              <span className="block truncate text-text-dim" lang={translation.source}><Around text={place.source} forms={forms.source} /></span>
              <span className="block truncate text-text-primary" lang={translation.target}>{place.target ? <Around text={place.target} forms={forms.target} /> : <span className={label}>{say('tr.text.empty')}</span>}</span>
            </button>
            {!place.honoured && <p className="px-2 text-xs text-danger">{say('tr.word.missing')}</p>}
          </li>
        ))}</ul>}
      </div>
    </Modal>
  );
}
