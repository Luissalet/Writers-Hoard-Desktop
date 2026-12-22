// The margin: the reasons of what is proposed and the orders the author leaves,
// each level with its words. The one in hand carries its buttons; the rest wait
// in a quieter tone. Notes never overlap: the one in hand keeps its line and
// the others make room.

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Editor } from '@tiptap/core';
import { OrderDraftNote, OrderLine, OrderNote } from '@/components/editor/orders/OrderNotes';
import { ORDER_COPY } from '@/components/editor/orders/copy';
import type { MarginOrders } from '@/components/editor/orders/useMarginOrders';
import { groupMarks } from '@/components/editor/prose/groups';
import { ProseNote } from '@/components/editor/prose/ProseNotes';
import type { ProseReview } from '@/components/editor/prose/useProse';
import type { ProposalChange } from '@/services/proposals/protocol';
import { PROPOSAL_COPY } from './copy';
import type { Review } from './useReview';
import '../marks.css';

type Locale = 'es' | 'en';
const GAP = 10;

function ChangeNote({ change, active, review, orders, locale }: { change: ProposalChange; active: boolean; review: Review; orders?: MarginOrders; locale: Locale }) {
  const copy = PROPOSAL_COPY[locale], stale = change.status === 'stale', refusing = active && orders?.refusing === change.id;
  return <>
    <button type="button" className="wh-note-text" aria-current={active || undefined} onClick={() => review.select(change.id)}>
      {(change.op === 'call' || change.path === 'title' || change.path === 'synopsis') && <b>{change.path === 'title' ? copy.title : change.path === 'synopsis' ? copy.synopsis : change.label}</b>}
      {(change.path === 'title' || change.path === 'synopsis') && typeof change.after === 'string' && <span className="wh-note-value">{change.after}</span>}
      <span>{stale && change.stale_reason ? copy.stale[change.stale_reason] : change.reason || (change.op === 'call' ? copy.call : copy.noReason)}</span>
    </button>
    {refusing ? <OrderLine locale={locale} placeholder={ORDER_COPY[locale].no} onSend={(words, when) => orders.sayNo(change.id, words, when)} onCancel={orders.cancel} /> : active && <div className="wh-note-actions">
      {!stale && <button type="button" className="h-btn h-btn-s" disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}<kbd className="h-tecl">A</kbd></button>}
      <button type="button" className="h-btn h-btn-s h-btn-0" disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}<kbd className="h-tecl">X</kbd></button>
      {!stale && orders?.available && change.path === 'text' && change.op === 'set' && <button type="button" className="h-btn h-btn-s h-btn-0" disabled={review.busy} onClick={() => orders.refuse(change.id)}>{ORDER_COPY[locale].notThis}<kbd className="h-tecl">N</kbd></button>}
    </div>}
  </>;
}

/** A note level with its words; `at` is where they are, null when they are gone. */
export interface MarginRow { id: string; at: number | null; note: ReactNode; data: Record<string, unknown>; hold?: string }
type Row = MarginRow;

export default function ProposalMargin({ editor, review, orders, prose, projectId, surface, locale, allHere = false, others, inHand }: { editor: Editor | null; review: Review; orders?: MarginOrders; prose?: ProseReview; projectId: string; surface: RefObject<HTMLElement | null>; locale: Locale; /** The title and the synopsis have no field of their own on this screen. */ allHere?: boolean; /** Notes that come from somewhere else, and the one of them in hand. */ others?: readonly MarginRow[]; inHand?: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const [tops, setTops] = useState<Record<string, number>>({});
  const [height, setHeight] = useState(0);
  const copy = PROPOSAL_COPY[locale], activeId = review.active?.id ?? null;
  const rows = useMemo((): Row[] => {
    const change = (item: ProposalChange, at: number | null): Row => ({ id: item.id, at, data: { 'data-proposal-note': item.id, 'data-active': item.id === activeId || undefined, 'data-stale': item.status === 'stale' || undefined }, note: <ChangeNote change={item} active={item.id === activeId} review={review} orders={orders} locale={locale} /> });
    // An answered order goes where its first change is, even when its words come later in the paragraph.
    const over = (proposal: string | undefined, at: number | null) => {
      const own = review.proposals.find(item => item.id === proposal)?.changes.map(item => item.id) ?? [], first = review.placed.find(item => own.includes(item.change.id));
      return first ? Math.min(first.from, at ?? first.from) : at;
    };
    const placed = [
      ...(orders?.items ?? []).map((row): Row => ({ id: `order:${row.id}`, at: over(row.order.tries.at(-1)?.proposal, orders!.at(row.id)), hold: row.id, data: { 'data-order-note': row.id, 'data-busy': orders!.working.has(row.id) || undefined }, note: <OrderNote row={row} orders={orders!} locale={locale} /> })),
      ...(orders?.draft ? [{ id: 'draft', at: orders.at('draft') ?? orders.draft.from, data: { 'data-order-note': 'draft', 'data-active': true }, note: <OrderDraftNote key={orders.draft.from} orders={orders} projectId={projectId} locale={locale} /> }] : []),
      ...review.placed.map(item => change(item.change, item.from)),
      ...(prose?.on ? groupMarks(prose).map((group): Row => ({ id: `prose:${group.mark.block}`, at: group.mark.from, data: { 'data-prose-note': group.mark.id, 'data-active': group.active || undefined }, note: <ProseNote group={group} prose={prose} locale={locale} /> })) : []),
      ...(others ?? []),
    ];
    const rest = review.order.filter(item => !review.placed.some(place => place.change.id === item.id) && (allHere || (item.path !== 'title' && item.path !== 'synopsis'))).map(item => change(item, null));
    // An order goes over what answers it: a stable sort keeps it first on its line.
    return [...placed.filter(row => row.at !== null).sort((a, b) => a.at! - b.at!), ...placed.filter(row => row.at === null), ...rest];
  }, [activeId, allHere, locale, orders, others, projectId, prose, review]);
  const placed = rows.filter(row => row.at !== null), loose = rows.filter(row => row.at === null);
  const places = placed.map(row => `${row.id}:${row.at}`).join('|');
  const pivotId = orders?.draft ? 'draft' : orders?.refusing && placed.some(row => row.id === `order:${orders.refusing}`) ? `order:${orders.refusing}` : activeId ?? (prose?.active ? `prose:${prose.active.block}` : null) ?? inHand ?? null;

  const measure = useCallback(() => {
    const box = host.current;
    if (!box || !editor || editor.isDestroyed) return;
    const origin = box.getBoundingClientRect().top;
    const wanted = places ? places.split('|').map(place => { const cut = place.lastIndexOf(':'), id = place.slice(0, cut); try { return { id, top: editor.view.coordsAtPos(Math.min(Number(place.slice(cut + 1)), editor.state.doc.content.size), 1).top - origin }; } catch { return { id, top: 0 }; } }) : [];
    const size = (id: string) => box.querySelector<HTMLElement>(`[data-margin-row="${CSS.escape(id)}"]`)?.offsetHeight ?? 40;
    const pivot = Math.max(0, wanted.findIndex(item => item.id === pivotId));
    const next: Record<string, number> = {};
    if (wanted.length) {
      next[wanted[pivot].id] = wanted[pivot].top;
      for (let i = pivot + 1; i < wanted.length; i += 1) next[wanted[i].id] = Math.max(wanted[i].top, next[wanted[i - 1].id] + size(wanted[i - 1].id) + GAP);
      for (let i = pivot - 1; i >= 0; i -= 1) next[wanted[i].id] = Math.min(wanted[i].top, next[wanted[i + 1].id] - size(wanted[i].id) - GAP);
      const over = Math.min(0, ...Object.values(next));
      if (over < 0) { let floor = 0; for (const item of wanted) { next[item.id] = Math.max(next[item.id], floor); floor = next[item.id] + size(item.id) + GAP; } }
    }
    setTops(before => JSON.stringify(before) === JSON.stringify(next) ? before : next);
    setHeight(Math.max(0, ...wanted.map(item => (next[item.id] ?? 0) + size(item.id))));
  }, [editor, pivotId, places]);
  useLayoutEffect(() => {
    // Observing answers once before the next paint, then on every change of size.
    const target = surface.current, watch = new ResizeObserver(() => measure());
    if (host.current) watch.observe(host.current);
    if (target) watch.observe(target);
    if (host.current) for (const note of host.current.querySelectorAll('[data-margin-row]')) watch.observe(note);
    return () => watch.disconnect();
  }, [measure, surface]);

  const show = (row: Row) => <div key={row.id} data-margin-row={row.id} {...row.data} className={row.hold || row.id === 'draft' ? 'wh-note wh-order' : 'wh-note'} style={row.at === null ? undefined : { top: tops[row.id] ?? 0 }} onMouseEnter={row.hold ? () => orders?.hold(row.hold!) : undefined} onMouseLeave={row.hold ? () => orders?.hold(null) : undefined}>{row.note}</div>;
  return <aside className="wh-margin" aria-label={copy.region} style={{ minHeight: height || undefined }}>
    <div ref={host} className="wh-margin-notes" style={{ height }}>{placed.map(show)}</div>
    {loose.length > 0 && <div className="wh-margin-loose"><p>{copy.elsewhere(loose.length)}</p>{loose.map(show)}</div>}
  </aside>;
}

/** A line of the card (title, synopsis) with its change beside it. */
export function FieldProposal({ review, path, locale }: { review: Review; path: string; locale: Locale }) {
  const change = review.order.find(item => item.path === path && item.op === 'set'), copy = PROPOSAL_COPY[locale];
  if (!change) return null;
  return <div className="wh-field-proposal" data-proposal-change={change.id} data-active={change.id === review.active?.id || undefined} onClick={() => review.select(change.id, false)}>
    <ins className="wh-prop-ins">{String(change.after ?? '')}</ins>
    {change.reason && <span className="wh-field-reason">{change.reason}</span>}
    <span className="wh-note-actions">
      <button type="button" className="h-btn h-btn-s" disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}</button>
      <button type="button" className="h-btn h-btn-s h-btn-0" disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}</button>
    </span>
  </div>;
}

/** Who proposes, what was asked and how much is left. Nothing at all when there is nothing. */
export function ProposalBar({ review, locale }: { review: Review; locale: Locale }) {
  const copy = PROPOSAL_COPY[locale], live = review.proposals.filter(proposal => proposal.changes.some(change => change.status === 'pending' || change.status === 'stale'));
  if (!review.waiting && !review.canUndo) return null;
  // A write call kept as a proposal has no words of its own: only the tool's name.
  // What was asked, when it is one thing: the one in hand, or the only one.
  const first = live.find(proposal => proposal.changes.some(change => change.id === review.active?.id)) ?? (live.length === 1 ? live[0] : undefined);
  const asked = first?.summary || (/^wh[ _]/.test(first?.request ?? '') ? '' : first?.request.split('\n')[0]);
  const agents = [...new Set(live.map(proposal => copy.from(proposal.agent)))];
  const pending = review.order.filter(change => change.status === 'pending').map(change => change.id);
  return <div className="wh-proposal-bar" role="region" aria-label={copy.region}>
    <span className="wh-proposal-what" aria-live="polite">
      {review.waiting ? <><b>{review.decided ? copy.left(review.waiting, review.total) : copy.proposes(agents.length === 1 ? agents[0] : copy.from(''), review.waiting)}</b>{asked && <span className="wh-proposal-asked">{asked}</span>}</> : <b>{copy.decided(review.decided)}</b>}
      {review.writing && <span className="h-ins">{copy.writing}</span>}
      {review.error && <span role="alert" className="wh-proposal-error">{review.error}</span>}
    </span>
    {review.waiting > 0 && <span className="wh-proposal-steps">
      <button type="button" className="h-btn h-btn-0 h-btn-i" title={`${copy.previous} (K)`} aria-label={copy.previous} onClick={() => review.step(-1)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m3 9 4-4 4 4" /></svg></button>
      <button type="button" className="h-btn h-btn-0 h-btn-i" title={`${copy.next} (J)`} aria-label={copy.next} onClick={() => review.step(1)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m3 5 4 4 4-4" /></svg></button>
    </span>}
    {review.canUndo && <button type="button" className="h-btn h-btn-0 h-btn-s" disabled={review.busy} onClick={review.undo}>{copy.undo}<kbd className="h-tecl">Z</kbd></button>}
    {review.waiting > 0 ? <>
      <button type="button" className="h-btn h-btn-0 h-btn-s" disabled={review.busy} onClick={() => review.discard(review.order.map(change => change.id))}>{copy.discardAll}</button>
      <button type="button" className="h-btn h-btn-s" disabled={review.busy || !pending.length} onClick={() => review.keep(pending)}>{copy.keepAll}</button>
    </> : <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={review.dismiss}>{copy.close}</button>}
  </div>;
}

/** On a narrow screen there is no margin: what is in hand comes up from the bottom edge. */
export function ProposalSheet({ review, orders, projectId, locale, others, inHand }: { review: Review; orders?: MarginOrders; projectId: string; locale: Locale; others?: readonly MarginRow[]; inHand?: string | null }) {
  const change = review.active, copy = PROPOSAL_COPY[locale];
  const order = !change ? orders?.items.find(row => orders.working.has(row.id) || row.order.waiting || row.order.note) : undefined;
  if (orders?.draft) return <div className="wh-proposal-sheet wh-order h-suelto" role="region" aria-label={ORDER_COPY[locale].ask}><OrderDraftNote orders={orders} projectId={projectId} locale={locale} /></div>;
  if (change && orders?.refusing === change.id) return <div className="wh-proposal-sheet wh-order h-suelto" role="region" aria-label={copy.region}><OrderLine locale={locale} placeholder={ORDER_COPY[locale].no} onSend={(words, when) => orders.sayNo(change.id, words, when)} onCancel={orders.cancel} /></div>;
  if (order) return <div className="wh-proposal-sheet wh-order h-suelto" role="region" aria-label={ORDER_COPY[locale].ask}><div><OrderNote row={order} orders={orders!} locale={locale} /></div></div>;
  const other = change ? undefined : others?.find(row => row.id === inHand);
  if (other) return <div className="wh-proposal-sheet h-suelto" role="region" aria-label={copy.region}><div className="wh-note" data-active>{other.note}</div></div>;
  if (!change) return null;
  return <div className="wh-proposal-sheet h-suelto" role="region" aria-label={copy.region}>
    <p>{change.status === 'stale' && change.stale_reason ? copy.stale[change.stale_reason] : change.reason || copy.noReason}</p>
    <div className="wh-note-actions">
      {orders?.available && change.path === 'text' && change.status !== 'stale' && <button type="button" className="h-btn h-btn-0" disabled={review.busy} onClick={() => orders.refuse(change.id)}>{ORDER_COPY[locale].notThis}</button>}
      <button type="button" className="h-btn h-btn-0" disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}</button>
      {change.status !== 'stale' && <button type="button" className="h-btn" disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}</button>}
    </div>
  </div>;
}
