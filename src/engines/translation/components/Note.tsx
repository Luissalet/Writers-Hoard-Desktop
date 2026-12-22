// What waits on one sentence, with its reason and its ways out.
import { useState } from 'react';
import { toast } from '@/components/common/toast';
import type { Finding } from '@/services/translation/checks';
import { plainOf } from '@/services/translation/markup';
import type { Doubt } from '@/services/translation/types';
import { Versus } from './bits';
import { errorText, findingText, useSay, type Pending } from './shared';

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
  return (
    <section className="wh-tr-card" data-for={item.key} data-open={open || undefined} onClick={open ? undefined : onOpen}>
      {offer && <div className="wh-tr-part"><button type="button" className="wh-tr-what" onClick={onOpen}><b>{say(`tr.offer.${offer.from}`)}</b>{same ? <span>{say('tr.offer.same')}</span> : offer.why && offer.from !== 'source' && <span>{offer.why}</span>}</button>
        <span className="wh-tr-acts"><button type="button" className="h-btn h-btn-s" onClick={act(onKeep)}>{say(same ? 'tr.old.fine' : 'tr.keep')}{open && <kbd className="h-tecl">A</kbd>}</button>{!same && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={act(onDiscard)}>{say('tr.discard')}{open && <kbd className="h-tecl">X</kbd>}</button>}</span></div>}
      {stale && !offer && <div className="wh-tr-part"><button type="button" className="wh-tr-what" onClick={onOpen}><b>{say('tr.old.title')}</b></button>
        <span className="wh-tr-acts"><button type="button" className="h-btn h-btn-s" onClick={act(() => onRun('refresh'))}>{say('tr.old.redo')}</button><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={act(onFine)}>{say('tr.old.fine')}</button></span></div>}
      {state === 'gone' && <div className="wh-tr-part"><button type="button" className="wh-tr-what" onClick={onOpen}><b>{say('tr.text.gone')}</b></button><span className="wh-tr-acts"><button type="button" className="h-btn h-btn-s" onClick={act(onRemove)}>{say('tr.text.goneRemove')}</button></span></div>}
      {doubts.map((doubt, d) => (
        <div className="wh-tr-part" key={doubt.id}><button type="button" className="wh-tr-what" onClick={onOpen}><b>{say(`tr.doubt.${doubt.kind}`)}</b>{doubt.about && <q>{plainOf(doubt.about)}</q>}{doubt.why && <span data-look="content">{doubt.why}</span>}</button>
          {open && <div className="wh-tr-options">
            {doubt.options.map((option, i) => <button type="button" key={option.text} title={plainOf(option.text)} onClick={() => onOption(doubt, i)}><span><Versus from={plainOf(segment!.target)} to={plainOf(option.text)} /></span><small>{d === 0 && i < 3 && <kbd className="h-tecl">{i + 1}</kbd>}{option.note}</small></button>)}
            <button type="button" onClick={() => onOption(doubt, null)}>{say('tr.doubt.keep')}</button>
          </div>}</div>
      ))}
      {findings.map((finding) => <div className="wh-tr-part" data-level={finding.level} key={finding.id}><button type="button" className="wh-tr-what" onClick={onOpen}><span>{findingText(finding, say)}</span></button>{open && <span className="wh-tr-acts"><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => onAllow(finding)}>{say('tr.find.fine')}</button></span>}</div>)}
      {open && state !== 'gone' && (
        <div className="wh-tr-part">
          {segment?.joined && <p>{say('tr.sentence.joined')}</p>}
          <span className="wh-tr-acts">
            {state === 'empty' && <button type="button" className="h-btn h-btn-s" onClick={() => onRun('translate')}>{say('tr.run.piece')}</button>}
            <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={onWrite}>{say('tr.sentence.write')}<kbd className="h-tecl">E</kbd></button>
            {segment?.target && <button type="button" className="h-btn h-btn-0 h-btn-s" aria-expanded={asking !== 'no'} onClick={() => setAsking(asking === 'no' ? 'open' : 'no')} disabled={asking === 'busy'}>{say('tr.sentence.other')}</button>}
          </span>
          {asking !== 'no' && <form className="wh-tr-wish" onSubmit={(e) => { e.preventDefault(); void other(); }}><input className="h-campo" autoFocus value={wish} onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAsking('no'); } }} placeholder={say('tr.sentence.wish')} aria-label={say('tr.sentence.wish')} disabled={asking === 'busy'} /><button type="submit" className="h-btn h-btn-s" disabled={asking === 'busy'}>{say(asking === 'busy' ? 'tr.sentence.asking' : 'tr.sentence.ask')}</button></form>}
          {touched && <button type="button" className="wh-tr-link" onClick={onWhere}>{say('tr.sentence.where', { word: touched })}</button>}
          {past.length > 0 && <div className="wh-tr-past"><small>{say('tr.sentence.before')}</small>{past.map((p) => <div key={`${p.at}:${p.text}`}><button type="button" title={say('tr.sentence.restore')} onClick={() => onRestore(p.text)}>{plainOf(p.text)}</button>{p.why && <small>{p.why}</small>}</div>)}</div>}
        </div>
      )}
    </section>
  );
}
