// What waits on one sentence, with its reason and its ways out.
import { useState, type ReactNode } from 'react';
import { toast } from '@/components/common/toast';
import type { Finding } from '@/services/translation/checks';
import { plainOf } from '@/services/translation/markup';
import type { Doubt } from '@/services/translation/types';
import { Versus } from './bits';
import { errorText, findingText, useSay, type Pending } from './shared';
import { field, key as keyClass, link, small } from './ui';

interface Props {
  item: Pending;
  open: boolean;
  /** The word last touched in this sentence. */
  touched: string;
  onOpen: () => void; onKeep: () => void; onDiscard: () => void; onFine: () => void; onRemove: () => void; onWrite: () => void; onWhere: () => void;
  onRun: (kind: 'translate' | 'refresh') => void;
  onOption: (doubt: Doubt, option: number | null) => void;
  onAllow: (finding: Finding) => void;
  onRestore: (text: string) => void;
  onOther: (wish: string) => Promise<void>;
}

export default function Note({ item, open, touched, onOpen, onKeep, onDiscard, onFine, onRemove, onRun, onWrite, onWhere, onOption, onAllow, onRestore, onOther }: Props) {
  const { say } = useSay();
  const { cell, offer, stale, doubts, findings } = item, { segment, state } = cell;
  const [asking, setAsking] = useState<'no' | 'open' | 'busy'>('no'), [wish, setWish] = useState('');
  const other = async () => { setAsking('busy'); try { await onOther(wish); setAsking('no'); setWish(''); } catch (error) { toast.error(say('tr.sentence.failed', { error: errorText(error) })); setAsking('open'); } };
  const act = (work: () => void) => (event: { stopPropagation: () => void }) => { event.stopPropagation(); work(); };
  const past = [...(segment?.past ?? [])].reverse().slice(0, 3), same = offer?.source !== undefined && offer.text === segment?.target;
  const what = (title: ReactNode, more?: ReactNode) => <button type="button" className="block w-full text-left" onClick={onOpen}>{title && <span className="block text-sm text-text-primary">{title}</span>}{more}</button>;
  const why = (text: string) => <span className={`block text-text-muted ${open ? '' : 'line-clamp-2'}`}>{text}</span>;
  const acts = 'flex flex-wrap items-center gap-1.5', letter = (name: string) => <kbd className={keyClass}>{name}</kbd>;
  return (
    <section className={`space-y-3 rounded-lg border bg-surface p-3 text-xs text-text-dim ${open ? 'border-accent-gold/50' : 'cursor-pointer border-border hover:border-border-hover'}`} data-testid="tr-note" data-for={item.key} data-open={open || undefined} onClick={open ? undefined : onOpen}>
      {offer && <div className="space-y-1.5">{what(say(`tr.offer.${offer.from}`), same ? why(say('tr.offer.same')) : offer.why && offer.from !== 'source' && why(offer.why))}
        {open && <div className={acts}><button type="button" className={small} onClick={act(onKeep)}>{say(same ? 'tr.old.fine' : 'tr.keep')}{letter('A')}</button>{!same && <button type="button" className={small} onClick={act(onDiscard)}>{say('tr.discard')}{letter('X')}</button>}</div>}</div>}
      {stale && !offer && <div className="space-y-1.5">{what(say('tr.old.title'))}
        {open && <div className={acts}><button type="button" className={small} onClick={act(() => onRun('refresh'))}>{say('tr.old.redo')}</button><button type="button" className={small} onClick={act(onFine)}>{say('tr.old.fine')}</button></div>}</div>}
      {state === 'gone' && <div className="space-y-1.5">{what(say('tr.text.gone'))}{open && <button type="button" className={small} onClick={act(onRemove)}>{say('tr.text.goneRemove')}</button>}</div>}
      {doubts.map((doubt, d) => (
        <div className="space-y-1.5" key={doubt.id}>{what(say(`tr.doubt.${doubt.kind}`), <>{doubt.about && <span className="block font-serif italic text-text-muted">{plainOf(doubt.about)}</span>}{doubt.why && why(doubt.why)}</>)}
          {open && <div className="space-y-1" data-testid="tr-options">
            {doubt.options.map((option, i) => <button type="button" key={option.text} title={plainOf(option.text)} className="block w-full rounded-lg bg-elevated px-2.5 py-1.5 text-left transition hover:bg-border" onClick={() => onOption(doubt, i)}><span className="block font-serif text-sm text-text-primary"><Versus from={plainOf(segment!.target)} to={plainOf(option.text)} /></span><span className="flex items-baseline gap-1.5">{d === 0 && i < 3 && letter(String(i + 1))}{option.note}</span></button>)}
            <button type="button" className="block w-full rounded-lg bg-elevated px-2.5 py-1.5 text-left text-text-primary transition hover:bg-border" onClick={() => onOption(doubt, null)}>{say('tr.doubt.keep')}</button>
          </div>}</div>
      ))}
      {findings.map((finding) => <div className="space-y-1.5" key={finding.id}>{what(null, <span className={`block text-sm ${finding.level === 'wrong' ? 'text-danger' : 'text-text-primary'}`}>{findingText(finding, say)}</span>)}{open && <button type="button" className={small} onClick={() => onAllow(finding)}>{say('tr.find.fine')}</button>}</div>)}
      {open && state !== 'gone' && (
        <div className="space-y-2">
          {segment?.joined && <p>{say('tr.sentence.joined')}</p>}
          <div className={acts}>
            {state === 'empty' && <button type="button" className={small} onClick={() => onRun('translate')}>{say('tr.run.piece')}</button>}
            <button type="button" className={small} onClick={onWrite}>{say('tr.sentence.write')}{letter('E')}</button>
            {segment?.target && <button type="button" className={small} aria-expanded={asking !== 'no'} onClick={() => setAsking(asking === 'no' ? 'open' : 'no')} disabled={asking === 'busy'}>{say('tr.sentence.other')}</button>}
          </div>
          {asking !== 'no' && <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); void other(); }}><input className={`${field} min-w-0 flex-1 !px-2 !py-1 !text-xs`} autoFocus value={wish} onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAsking('no'); } }} placeholder={say('tr.sentence.wish')} aria-label={say('tr.sentence.wish')} disabled={asking === 'busy'} /><button type="submit" className={small} disabled={asking === 'busy'}>{say(asking === 'busy' ? 'tr.sentence.asking' : 'tr.sentence.ask')}</button></form>}
          {touched && <button type="button" className={`${link} block`} onClick={onWhere}>{say('tr.sentence.where', { word: touched })}</button>}
          {past.length > 0 && <div className="space-y-1 border-t border-border pt-2"><p>{say('tr.sentence.before')}</p>{past.map((p) => <div key={`${p.at}:${p.text}`}><button type="button" className="block text-left font-serif text-sm text-text-muted hover:text-accent-gold" title={say('tr.sentence.restore')} onClick={() => onRestore(p.text)}>{plainOf(p.text)}</button>{p.why && <p>{p.why}</p>}</div>)}</div>}
        </div>
      )}
    </section>
  );
}
