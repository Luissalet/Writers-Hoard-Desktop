// An order at the margin: the author's words, how it goes and what can be done
// with it. The line where it is written takes the keys: Enter asks now,
// Ctrl+Enter leaves it for tonight, Escape goes back to the text.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { recentWords, unsent, type OrderNote as Order } from '@/services/marginOrders/orders';
import type { MarginOrder } from '@/engines/annotations/types';
import { ORDER_COPY } from './copy';
import type { MarginOrders } from './useMarginOrders';
import '../marks.css';

type Locale = 'es' | 'en';

/** Where an order, or a «not like this», is written. */
export function OrderLine({ placeholder, suggestions, scope, onSend, onCancel, locale }: { placeholder: string; suggestions?: readonly string[]; scope?: { label: string; whole: boolean; onWhole: (whole: boolean) => void }; onSend: (words: string, when: MarginOrder['when']) => void; onCancel: () => void; locale: Locale }) {
  const copy = ORDER_COPY[locale], [words, setWords] = useState(''), field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    // Once the margin has given the line its place, so that it is seen whole.
    const timer = window.setTimeout(() => field.current?.closest('.wh-note, .wh-order')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 180);
    return () => window.clearTimeout(timer);
  }, []);
  const send = (when: MarginOrder['when']) => { if (words.trim()) onSend(words.trim(), when); };
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); }
    else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(event.ctrlKey || event.metaKey ? 'tonight' : 'now'); }
  };
  return <form className="wh-order-line" onSubmit={event => { event.preventDefault(); send('now'); }} onKeyDown={keys}>
    <textarea ref={field} className="h-campo" rows={2} value={words} placeholder={placeholder} aria-label={placeholder} onChange={event => setWords(event.target.value)} />
    {scope && <select className="h-campo" aria-label={copy.scope} value={scope.whole ? 'whole' : 'here'} onChange={event => scope.onWhole(event.target.value === 'whole')}><option value="here">{scope.label}</option><option value="whole">{copy.whole}</option></select>}
    {!words && !!suggestions?.length && <div className="wh-order-usual">{suggestions.map(text => <button key={text} type="button" onClick={() => { setWords(text); field.current?.focus(); }}>{text}</button>)}</div>}
    {words && <div className="wh-note-actions">
      <button type="submit" className="h-btn h-btn-s">{copy.now}<kbd className="h-tecl">↵</kbd></button>
      <button type="button" className="h-btn h-btn-s h-btn-0" title="Ctrl+↵" onClick={() => send('tonight')}>{copy.tonight}</button>
      <button type="button" className="h-btn h-btn-s h-btn-0" onClick={() => send('later')}>{copy.later}</button>
    </div>}
  </form>;
}

export function OrderDraftNote({ orders, projectId, locale }: { orders: MarginOrders; projectId: string; locale: Locale }) {
  const copy = ORDER_COPY[locale], draft = orders.draft!, [whole, setWhole] = useState(draft.whole), [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { let on = true; void recentWords(projectId, 2).then(found => { if (on) setRecent(found); }); return () => { on = false; }; }, [projectId]);
  const label = draft.words !== null ? copy.words(draft.words) : copy.paragraphs(draft.paragraphs);
  return <OrderLine locale={locale} placeholder={copy.what} suggestions={[...recent, ...copy.usual.filter(text => !recent.includes(text))].slice(0, 5)} scope={{ label, whole, onWhole: setWhole }} onSend={(words, when) => orders.send(words, when, whole)} onCancel={orders.cancel} />;
}

export function OrderNote({ row, orders, locale }: { row: Order; orders: MarginOrders; locale: Locale }) {
  const copy = ORDER_COPY[locale], { order } = row, working = orders.working.has(row.id), said = [row.noteBody ?? '', ...(row.replies ?? []).map(reply => reply.body)];
  if (orders.refusing === row.id) return <><p className="wh-order-words">{said.at(-1)}</p><OrderLine locale={locale} placeholder={copy.no} onSend={(words, when) => orders.sayNo(row.id, words, when)} onCancel={orders.cancel} /></>;
  const state = working ? null : order.waiting ? order.error || (row.isOrphaned ? copy.lost : unsent(row) ? copy.unsent : order.when === 'tonight' ? copy.atNight : order.when === 'later' ? copy.waits : '') : order.note ?? '';
  const act = (label: string, run: () => void, quiet = true) => <button key={label} type="button" className={`h-btn h-btn-s${quiet ? ' h-btn-0' : ''}`} onClick={run}>{label}</button>;
  return <>
    {said.map((words, index) => <p key={index} className="wh-order-words" data-past={index < said.length - 1 || undefined}>{words}</p>)}
    {working && <span className="h-carga">{copy.working}</span>}
    {state && <p className="wh-order-state" data-error={(order.waiting && !!order.error) || undefined} role={order.error ? 'alert' : undefined}>{state}</p>}
    <div className="wh-note-actions">
      {working ? act(copy.stop, () => orders.stop(row.id)) : order.waiting ? <>
        {act(order.error ? copy.retry : copy.doNow, () => orders.attend(row.id, order.error && order.when === 'tonight' ? 'tonight' : 'now'), false)}
        {(order.when !== 'tonight' || !!order.error) && act(copy.tonight, () => orders.attend(row.id, 'tonight'))}
        {act(copy.drop, () => orders.drop(row.id))}
      </> : <>
        {act(copy.notThis, () => orders.refuse(row.id))}
        {!!order.note && act(copy.done, () => orders.close(row.id))}
      </>}
    </div>
  </>;
}
