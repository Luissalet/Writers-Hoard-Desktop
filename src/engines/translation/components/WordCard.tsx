// A word of either text: what it is called in the whole book, why, and every
// place it is in. Changing it offers the change in each sentence that has it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from '@/components/common/toast';
import type { Book } from '@/services/translation/book';
import { plainOf } from '@/services/translation/markup';
import { formsOf, placesOf } from '@/services/translation/store';
import { findForms, sourceForms, targetForms } from '@/services/translation/terms';
import { TERM_RULES, type TermRule } from '@/services/translation/types';
import { cellKey, decide, errorText, useSay } from './shared';

export interface WordAt { word: string; side: 'source' | 'target'; x: number; y: number }
interface Place { writingId: string; key: string; source: string; target: string; honoured: boolean }

const low = (text: string) => text.toLowerCase();
function Around({ text, forms }: { text: string; forms: readonly string[] }): ReactNode {
  const hit = findForms(text, forms)[0] ?? findForms(low(text), forms.map(low))[0];
  if (!hit) return text;
  const from = hit.start > 40 ? text.indexOf(' ', hit.start - 34) + 1 : 0;
  return <>{from ? '…' : ''}{text.slice(from, hit.start)}<b>{text.slice(hit.start, hit.end)}</b>{text.slice(hit.end)}</>;
}

export default function WordCard({ at, book, onClose, onGo }: { at: WordAt; book: Book; onClose: () => void; onGo: (writingId: string, key: string) => void }) {
  const { say, locale, number } = useSay();
  const { translation } = book, card = useRef<HTMLDivElement>(null);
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

  useLayoutEffect(() => {
    const node = card.current!, { width, height } = node.getBoundingClientRect();
    node.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, at.x - 40))}px`;
    node.style.top = `${at.y + height + 24 < innerHeight ? at.y + 16 : Math.max(8, Math.min(at.y - height - 16, innerHeight - height - 8))}px`;
    node.focus();
  }, [at]);
  useEffect(() => {
    const away = (event: PointerEvent) => { if (!card.current?.contains(event.target as Node)) onClose(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);

  const changed = target.trim() !== (term?.target ?? '') || rule !== (term?.rule ?? rule);
  const submit = async () => {
    if (busy || !target.trim()) return;
    setBusy(true);
    try { await decide(translation.id, term ? { id: term.id, target: target.trim(), rule } : { source: own, target: target.trim(), rule }, say, locale); onClose(); }
    catch (error) { toast.error(errorText(error)); setBusy(false); }
  };

  return (
    <div className="wh-tr-word h-suelto" ref={card} role="dialog" aria-label={own || at.word} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <header><b>{own || at.word}</b>{term && <span className="h-ins">{say(`tr.kind.${term.kind}`)}</span>}<span className="h-crece" /><small>{places.length === 1 ? say('tr.word.once') : places.length ? say('tr.word.uses', { count: number(places.length) }) : say('tr.word.none')}</small></header>
      {own && (
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <label className="h-dato"><span>{say('tr.word.called')}</span><input className="h-campo" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={say('tr.word.undecided')} lang={translation.target} /></label>
          <label className="h-dato"><span>{say('tr.word.rule')}</span><select className="h-sel" value={rule} onChange={(e) => { const next = e.target.value as TermRule; setRule(next); if (next === 'keep') setTarget(own); }}>{TERM_RULES.map((r) => <option key={r} value={r}>{say(`tr.word.${r}`)}</option>)}</select></label>
          {term?.why && <p>{term.why}</p>}
          {!!term?.alternatives?.length && <p className="wh-tr-acts"><small>{say('tr.word.alternatives')}</small>{term.alternatives.map((a) => <button type="button" key={a} className="h-btn h-btn-0 h-btn-s" onClick={() => setTarget(a)}>{a}</button>)}</p>}
          {changed && <div className="h-pie"><button type="submit" className="h-btn h-btn-1" disabled={busy || !target.trim()}>{say(term?.target ? 'tr.word.change' : 'tr.word.save')}</button></div>}
        </form>
      )}
      <ul>{places.slice(0, 80).map((place, i) => {
        const title = titles.get(place.writingId);
        return (
          <li key={i}>{(i === 0 || places[i - 1].writingId !== place.writingId) && <small>{title}</small>}<button type="button" onClick={() => onGo(place.writingId, place.key)}>
            <span lang={translation.source}><Around text={place.source} forms={forms.source} /></span>
            <span lang={translation.target} data-missing={!place.honoured || undefined}>{place.target ? <Around text={place.target} forms={forms.target} /> : <small>{say('tr.text.empty')}</small>}{!place.honoured && <small> {say('tr.word.missing')}</small>}</span>
          </button></li>
        );
      })}</ul>
    </div>
  );
}
