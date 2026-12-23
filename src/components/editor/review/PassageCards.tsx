// The card at a passage: the change in hand with its reason, the order that is
// being written or the mark of the prose, right under its words. One at a time,
// and it goes when the author clicks elsewhere or goes on writing.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Editor } from '@tiptap/core';
import type { Transaction } from '@tiptap/pm/state';
import { X } from 'lucide-react';
import { lastWords } from '@/services/marginOrders/orders';
import type { ProposalChange } from '@/services/proposals/protocol';
import { ORDER_COPY } from '../orders/copy';
import { OrderDraft, OrderForm, OrderIcon, OrderNote } from '../orders/OrderNotes';
import type { MarginOrders } from '../orders/useMarginOrders';
import { PROPOSAL_COPY } from '../proposals/copy';
import { PROPOSAL_WRITE } from '../proposals/meta';
import type { Review } from '../proposals/useReview';
import { PROSE_COPY } from '../prose/copy';
import { PROSE_WRITE } from '../prose/proseMarks';
import type { ProseReview } from '../prose/useProse';
import type { Desk, Surface } from './desk';
import { Steps } from './ReviewBar';
import { changeReason } from './words';
import { act, icon, keepCaret, plain, quiet } from './ui';

type Locale = 'es' | 'en';
const WIDTH = 340, SIDE = 8, UNDER = 6;

const hostOf = (surface: Surface) => surface.current;
const put = (element: HTMLElement, top: number, left: number) => { element.style.top = `${Math.round(top)}px`; element.style.left = `${Math.round(left)}px`; element.style.visibility = ''; };

/** Keeps something over the page at its words: on each drawing, while the page changes size and while it is written. */
function useOverPage(editor: Editor, surface: Surface, measure: () => void): void {
  const latest = useRef(measure);
  useLayoutEffect(() => { latest.current = measure; measure(); });
  useLayoutEffect(() => {
    const host = hostOf(surface), again = () => latest.current(), watch = new ResizeObserver(again);
    if (host) watch.observe(host);
    editor.on('update', again);
    return () => { watch.disconnect(); editor.off('update', again); };
  }, [editor, surface]);
}

/** A box under some words of the page, that follows them. */
function PassageCard({ editor, surface, mark, at, id, children }: { editor: Editor; surface: Surface; /** Its words in the page, as drawn. */ mark: string; /** Where they are, when they are not drawn. */ at?: number | null; id: string; children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  useOverPage(editor, surface, () => {
    const host = hostOf(surface), own = card.current;
    if (!host || !own || editor.isDestroyed) return;
    const box = host.getBoundingClientRect(), lines = [...host.querySelectorAll(mark)].flatMap(item => [...item.getClientRects()]).filter(line => line.height > 0);
    let bottom = Math.max(...lines.map(line => line.bottom)), left = lines[0]?.left ?? 0;
    if (!lines.length) {
      if (at === null || at === undefined) return;
      try { const caret = editor.view.coordsAtPos(Math.min(at, editor.state.doc.content.size)); bottom = caret.bottom; left = caret.left; } catch { return; }
    }
    put(own, bottom - box.top + UNDER, Math.max(SIDE, Math.min(left - box.left, box.width - own.offsetWidth - SIDE)));
  });
  // Once the page has gone to the words, so that the whole card is seen.
  useEffect(() => { const timer = window.setTimeout(() => card.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 260); return () => window.clearTimeout(timer); }, [id]);
  return <div ref={card} data-testid="passage-card" data-card={id} className="absolute z-20 !m-0 scroll-my-14 rounded-lg border border-accent-gold/40 bg-surface p-3 text-xs text-text-muted shadow-lg" style={CARD}>{children}</div>;
}
const CARD = { width: `min(${WIDTH}px, calc(100% - ${2 * SIDE}px))`, visibility: 'hidden' } as const;
const HIDDEN = { visibility: 'hidden' } as const;

function Head({ label, onStep, previous, next, onClose, close }: { label: string; onStep?: (by: number) => void; previous?: string; next?: string; onClose: () => void; close: string }) {
  return <div className="-mr-1 -mt-1 flex items-center gap-1" onMouseDown={keepCaret}>
    <span className="mr-auto min-w-0 truncate text-[10px] text-text-dim">{label}</span>
    {onStep && <Steps onStep={onStep} previous={previous!} next={next!} />}
    <button type="button" className={icon} title={close} aria-label={close} onClick={onClose}><X size={14} aria-hidden="true" /></button>
  </div>;
}

function ChangeCard({ change, review, orders, locale }: { change: ProposalChange; review: Review; orders: MarginOrders; locale: Locale }) {
  const copy = PROPOSAL_COPY[locale], stale = change.status === 'stale', at = review.order.findIndex(item => item.id === change.id);
  if (orders.refusing === change.id) return <OrderForm locale={locale} placeholder={ORDER_COPY[locale].no} onSend={(words, when) => orders.sayNo(change.id, words, when)} onCancel={orders.cancel} />;
  return <div className="space-y-2">
    <Head label={review.order.length > 1 ? `${at + 1} / ${review.order.length}` : ''} onStep={review.order.length > 1 ? review.step : undefined} previous={copy.previous} next={copy.next} close={copy.close} onClose={() => review.select(null)} />
    <p className={`max-h-44 overflow-auto break-words ${stale ? 'text-accent-amber' : 'text-text-primary'}`}>{changeReason(change, locale)}</p>
    <div className="flex flex-wrap gap-1.5" onMouseDown={keepCaret}>
      {!stale && <button type="button" className={act} title="Alt+A" disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}</button>}
      <button type="button" className={plain} title="Alt+X" disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}</button>
      {!stale && orders.available && change.op === 'set' && <button type="button" className={plain} title="Alt+N" disabled={review.busy} onClick={() => orders.refuse(change.id)}>{ORDER_COPY[locale].notThis}</button>}
    </div>
  </div>;
}

function ProseCard({ prose, locale }: { prose: ProseReview; locale: Locale }) {
  const copy = PROSE_COPY[locale], mark = prose.active!, at = prose.marks.findIndex(item => item.id === mark.id);
  return <div className="space-y-2">
    <Head label={prose.marks.length > 1 ? `${at + 1} / ${prose.marks.length}` : ''} onStep={prose.marks.length > 1 ? prose.step : undefined} previous={copy.previous} next={copy.next} close={PROPOSAL_COPY[locale].close} onClose={() => prose.select(null)} />
    <p className="break-words text-text-primary">{mark.why}</p>
    {mark.hint && <p className="break-words">{mark.hint}</p>}
    <div className="flex flex-wrap gap-1.5" onMouseDown={keepCaret}>
      {mark.fix ? <button type="button" className={act} title="Alt+A" onClick={() => prose.keep(mark.id)}>{copy.keep}</button>
        : prose.canRewrite && <button type="button" className={act} title="Alt+R" onClick={() => prose.rewrite(mark.id)}>{copy.rewrite}</button>}
      <button type="button" className={plain} title="Alt+X" onClick={() => prose.discard(mark.id)}>{copy.mine}</button>
    </div>
    <button type="button" className={quiet} onMouseDown={keepCaret} onClick={() => prose.silence(mark.kind)}>{copy.quiet}</button>
  </div>;
}

/** The orders of the page, beside the first line of their passage. */
function OrderMarks({ desk, editor, surface, locale }: { desk: Desk; editor: Editor; surface: Surface; locale: Locale }) {
  const { orders } = desk, box = useRef<HTMLDivElement>(null);
  useOverPage(editor, surface, () => {
    const host = hostOf(surface);
    if (!host || editor.isDestroyed) return;
    const { top, left } = host.getBoundingClientRect(), taken = new Map<number, number>();
    for (const button of box.current?.querySelectorAll<HTMLElement>('[data-order]') ?? []) {
      const pos = orders.at(button.dataset.order!);
      if (pos === null) { button.style.visibility = 'hidden'; continue; }
      try {
        const spot = editor.state.doc.resolve(Math.min(pos, editor.state.doc.content.size)), line = editor.view.coordsAtPos(spot.pos, 1), start = editor.view.coordsAtPos(spot.parent.isTextblock ? spot.start() : spot.pos, 1);
        const level = Math.round((line.top + line.bottom) / 2 - top - 9), again = taken.get(level) ?? 0;
        taken.set(level, again + 1);
        put(button, level + again * 18, Math.max(1, start.left - left - 17));
      } catch { /* the page is being replaced */ }
    }
  });
  return <div ref={box} className="contents">{orders.items.map(row => <button key={row.id} type="button" data-testid="order-mark" data-order={row.id} aria-label={`${ORDER_COPY[locale].one}: ${lastWords(row)}`} title={lastWords(row)} aria-expanded={desk.order === row.id}
    onMouseDown={keepCaret} onClick={() => { desk.review.select(null); desk.openOrder(desk.order === row.id ? null : row.id); }}
    className="absolute z-10 !m-0 flex h-[18px] w-4 items-center justify-center rounded text-accent-gold transition-colors hover:bg-elevated" style={HIDDEN}><OrderIcon row={row} orders={orders} /></button>)}</div>;
}

export default function PassageCards({ desk, editor, surface, projectId, locale }: { desk: Desk; editor: Editor | null; surface: Surface; projectId: string; locale: Locale }) {
  const { review, orders, prose, order: orderId } = desk;
  const change = review.active && review.placed.find(item => item.change.id === review.active!.id), order = orders.items.find(row => row.id === orderId), mark = prose?.active;
  const open = !!change || !!order || !!mark, latest = useRef({ desk, open });
  useEffect(() => { latest.current = { desk, open }; });
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const { dom } = editor.view;
    const close = () => { const now = latest.current; if (!now.open || now.desk.orders.refusing) return false; now.desk.review.select(null); now.desk.prose?.select(null); now.desk.openOrder(null); return true; };
    const wrote = ({ transaction }: { transaction: Transaction }) => { if (transaction.docChanged && !transaction.getMeta(PROPOSAL_WRITE) && !transaction.getMeta(PROSE_WRITE)) close(); };
    const down = (event: PointerEvent) => { if (!(event.target as Element | null)?.closest('[data-proposal-change], [data-prose-mark]')) close(); };
    const keys = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]') || (event.target as Element | null)?.closest('input, textarea')) return;
      if (close()) { event.preventDefault(); event.stopPropagation(); }
    };
    editor.on('update', wrote);
    dom.addEventListener('pointerdown', down);
    window.addEventListener('keydown', keys, true);
    return () => { editor.off('update', wrote); dom.removeEventListener('pointerdown', down); window.removeEventListener('keydown', keys, true); };
  }, [editor]);
  if (!editor || editor.isDestroyed) return null;
  const at = { editor, surface };
  return <>
    <OrderMarks desk={desk} editor={editor} surface={surface} locale={locale} />
    {orders.draft ? <PassageCard {...at} id="draft" mark=".wh-order-range" at={orders.at('draft') ?? orders.draft.from}><OrderDraft key={orders.draft.from} orders={orders} projectId={projectId} locale={locale} /></PassageCard>
      : change ? <PassageCard {...at} id={change.change.id} mark={`.ProseMirror [data-proposal-change="${CSS.escape(change.change.id)}"]`} at={change.to}><ChangeCard change={change.change} review={review} orders={orders} locale={locale} /></PassageCard>
        : order ? <PassageCard {...at} id={order.id} mark=".wh-order-range" at={orders.at(order.id)}><div className="space-y-2"><Head label={ORDER_COPY[locale].one} close={PROPOSAL_COPY[locale].close} onClose={() => desk.openOrder(null)} /><OrderNote row={order} orders={orders} locale={locale} /></div></PassageCard>
          : mark && prose ? <PassageCard {...at} id={mark.id} mark={`.ProseMirror [data-prose-mark="${CSS.escape(mark.id)}"]`} at={mark.to}><ProseCard prose={prose} locale={locale} /></PassageCard> : null}
  </>;
}
