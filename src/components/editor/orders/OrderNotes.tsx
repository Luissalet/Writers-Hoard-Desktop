// An order at the margin: where it is written, how it goes and what can be done
// with it. Enter asks now, Ctrl+Enter leaves it for tonight, Escape goes back
// to the text.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { CircleAlert, LoaderCircle, MessageSquare, Moon, PenLine } from 'lucide-react';
import { recentWords, unsent, type OrderNote as Order } from '@/services/marginOrders/orders';
import type { MarginOrder } from '@/engines/annotations/types';
import { act, field, plain, quiet } from '../review/ui';
import { ORDER_COPY } from './copy';
import type { MarginOrders } from './useMarginOrders';

type Locale = 'es' | 'en';

/** Where an order, or a «not like this», is written. */
export function OrderForm({ placeholder, suggestions, scope, onSend, onCancel, locale }: { placeholder: string; suggestions?: readonly string[]; scope?: { label: string; whole: boolean; onWhole: (whole: boolean) => void }; onSend: (words: string, when: MarginOrder['when']) => void; onCancel: () => void; locale: Locale }) {
  const copy = ORDER_COPY[locale], [words, setWords] = useState(''), box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  const send = (when: MarginOrder['when']) => { if (words.trim()) onSend(words.trim(), when); };
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); }
    else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.target === box.current) { event.preventDefault(); send(event.ctrlKey || event.metaKey ? 'tonight' : 'now'); }
  };
  return <form data-testid="order-form" className="space-y-2" onSubmit={event => { event.preventDefault(); send('now'); }} onKeyDown={keys}>
    <textarea ref={box} rows={3} value={words} placeholder={placeholder} aria-label={placeholder} onChange={event => setWords(event.target.value)} className={`${field} resize-none`} />
    {!words && !!suggestions?.length && <div className="flex flex-wrap gap-1">{suggestions.map(text => <button key={text} type="button" className="max-w-full truncate rounded-full border border-border px-2 py-0.5 text-[10px] text-text-muted transition hover:border-accent-gold/40 hover:text-accent-gold" onClick={() => { setWords(text); box.current?.focus(); }}>{text}</button>)}</div>}
    {scope && <select aria-label={copy.scope} value={scope.whole ? 'whole' : 'here'} onChange={event => scope.onWhole(event.target.value === 'whole')} className={field}><option value="here">{scope.label}</option><option value="whole">{copy.whole}</option></select>}
    <div className="flex flex-wrap gap-1.5">
      <button type="submit" className={act} disabled={!words.trim()}>{copy.now}</button>
      <button type="button" className={plain} title="Ctrl+Enter" disabled={!words.trim()} onClick={() => send('tonight')}>{copy.tonight}</button>
      <button type="button" className={plain} disabled={!words.trim()} onClick={() => send('later')}>{copy.later}</button>
      <button type="button" className="px-2 py-1 text-xs text-text-muted transition hover:text-text-primary" onClick={onCancel}>{copy.cancel}</button>
    </div>
  </form>;
}

export function OrderDraft({ orders, projectId, locale }: { orders: MarginOrders; projectId: string; locale: Locale }) {
  const copy = ORDER_COPY[locale], draft = orders.draft!, [whole, setWhole] = useState(draft.whole), [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { let on = true; void recentWords(projectId, 2).then(found => { if (on) setRecent(found); }); return () => { on = false; }; }, [projectId]);
  const label = draft.words !== null ? copy.words(draft.words) : copy.paragraphs(draft.paragraphs);
  return <OrderForm locale={locale} placeholder={copy.what} suggestions={[...recent, ...copy.usual.filter(text => !recent.includes(text))].slice(0, 5)} scope={{ label, whole, onWhole: setWhole }} onSend={(words, when) => orders.send(words, when, whole)} onCancel={orders.cancel} />;
}

/** How an order goes, in one drawing. */
export function OrderIcon({ row, orders, size = 13 }: { row: Order; orders: MarginOrders; size?: number }) {
  const { order } = row;
  if (orders.working.has(row.id)) return <LoaderCircle size={size} className="animate-spin" aria-hidden="true" />;
  if (order.waiting && (order.error || row.isOrphaned)) return <CircleAlert size={size} className="text-accent-amber" aria-hidden="true" />;
  if (order.waiting && order.when === 'tonight') return <Moon size={size} aria-hidden="true" />;
  if (!order.waiting && order.note) return <MessageSquare size={size} aria-hidden="true" />;
  return <PenLine size={size} aria-hidden="true" />;
}

const button = (label: string, className: string, run: () => void) => <button key={label} type="button" className={className} onClick={run}>{label}</button>;

export function OrderNote({ row, orders, locale, small = false }: { row: Order; orders: MarginOrders; locale: Locale; /** In a panel, with its size of button. */ small?: boolean }) {
  const copy = ORDER_COPY[locale], { order } = row, working = orders.working.has(row.id), said = [row.noteBody ?? '', ...(row.replies ?? []).map(reply => reply.body)];
  const main = small ? quiet : act, other = small ? quiet : plain;
  if (orders.refusing === row.id) return <div className="space-y-2"><p className="text-xs text-text-primary">{said.at(-1)}</p><OrderForm locale={locale} placeholder={copy.no} onSend={(words, when) => orders.sayNo(row.id, words, when)} onCancel={orders.cancel} /></div>;
  const state = working ? copy.working : order.waiting ? order.error || (row.isOrphaned ? copy.lost : unsent(row) ? copy.unsent : order.when === 'tonight' ? copy.atNight : order.when === 'later' ? copy.waits : '') : order.note ?? '';
  return <div className="space-y-1.5">
    {said.map((words, index) => <p key={index} className={index < said.length - 1 ? 'break-words text-[10px] text-text-dim' : 'break-words text-xs text-text-primary'}>{words}</p>)}
    {state && <p className={`max-h-44 overflow-auto break-words text-xs ${order.waiting && order.error && !working ? 'text-accent-amber' : 'text-text-muted'}`} role={order.error && !working ? 'alert' : 'status'}>{state}</p>}
    <div className="flex flex-wrap gap-1.5">
      {working ? button(copy.stop, other, () => orders.stop(row.id)) : order.waiting ? <>
        {button(order.error ? copy.retry : copy.doNow, main, () => orders.attend(row.id, order.error && order.when === 'tonight' ? 'tonight' : 'now'))}
        {(order.when !== 'tonight' || !!order.error) && button(copy.tonight, other, () => orders.attend(row.id, 'tonight'))}
        {button(copy.drop, other, () => orders.drop(row.id))}
      </> : <>
        {!!order.note && button(copy.done, main, () => orders.close(row.id))}
        {button(copy.notThis, other, () => orders.refuse(row.id))}
      </>}
    </div>
  </div>;
}
