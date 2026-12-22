// The reasons, at the margin and level with their change. The one in hand
// carries its two buttons; the rest wait in a quieter tone. Notes never
// overlap: the active one keeps its line and the others make room.

import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Editor } from '@tiptap/core';
import type { ProposalChange } from '@/services/proposals/protocol';
import { PROPOSAL_COPY } from './copy';
import type { Review } from './useReview';

const GAP = 10;

function Note({ change, active, review, locale, style }: { change: ProposalChange; active: boolean; review: Review; locale: 'es' | 'en'; style?: React.CSSProperties }) {
  const copy = PROPOSAL_COPY[locale], stale = change.status === 'stale';
  return <div data-proposal-note={change.id} data-active={active || undefined} data-stale={stale || undefined} className="wh-note" style={style}>
    <button type="button" className="wh-note-text" aria-current={active || undefined} onClick={() => review.select(change.id)}>
      {change.op === 'call' && <b>{change.label}</b>}
      <span>{stale && change.stale_reason ? copy.stale[change.stale_reason] : change.reason || (change.op === 'call' ? copy.call : copy.noReason)}</span>
    </button>
    {active && <div className="wh-note-actions">
      {!stale && <button type="button" className="h-btn h-btn-s" disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}<kbd className="h-tecl">A</kbd></button>}
      <button type="button" className="h-btn h-btn-s h-btn-0" disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}<kbd className="h-tecl">X</kbd></button>
    </div>}
  </div>;
}

export default function ProposalMargin({ editor, review, surface, locale }: { editor: Editor | null; review: Review; surface: RefObject<HTMLElement | null>; locale: 'es' | 'en' }) {
  const host = useRef<HTMLDivElement>(null);
  const [tops, setTops] = useState<Record<string, number>>({});
  const [height, setHeight] = useState(0);
  const copy = PROPOSAL_COPY[locale];
  const measure = useCallback(() => {
    const box = host.current;
    if (!box || !editor || editor.isDestroyed) return;
    const origin = box.getBoundingClientRect().top;
    const wanted = review.placed.map(item => { try { return { id: item.change.id, top: editor.view.coordsAtPos(item.from, 1).top - origin }; } catch { return { id: item.change.id, top: 0 }; } });
    const size = (id: string) => box.querySelector<HTMLElement>(`[data-proposal-note="${CSS.escape(id)}"]`)?.offsetHeight ?? 40;
    const pivot = Math.max(0, wanted.findIndex(item => item.id === review.active?.id));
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
  }, [editor, review.active?.id, review.placed]);
  useLayoutEffect(() => {
    // Observing answers once before the next paint, then on every change of size.
    const target = surface.current, watch = new ResizeObserver(() => measure());
    if (host.current) watch.observe(host.current);
    if (target) watch.observe(target);
    if (host.current) for (const note of host.current.querySelectorAll('[data-proposal-note]')) watch.observe(note);
    return () => watch.disconnect();
  }, [measure, surface]);

  const loose = review.order.filter(change => !review.placed.some(item => item.change.id === change.id) && change.path !== 'title' && change.path !== 'synopsis');
  return <aside className="wh-margin" aria-label={copy.region} style={{ minHeight: height || undefined }}>
    <div ref={host} className="wh-margin-notes" style={{ height }}>
      {review.placed.map(item => <Note key={item.change.id} change={item.change} active={item.change.id === review.active?.id} review={review} locale={locale} style={{ top: tops[item.change.id] ?? 0 }} />)}
    </div>
    {loose.length > 0 && <div className="wh-margin-loose"><p>{copy.elsewhere(loose.length)}</p>{loose.map(change => <Note key={change.id} change={change} active={change.id === review.active?.id} review={review} locale={locale} />)}</div>}
  </aside>;
}

/** A line of the card (title, synopsis) with its change beside it. */
export function FieldProposal({ review, path, locale }: { review: Review; path: string; locale: 'es' | 'en' }) {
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
export function ProposalBar({ review, locale }: { review: Review; locale: 'es' | 'en' }) {
  const copy = PROPOSAL_COPY[locale], first = review.proposals[0];
  if (!review.waiting && !review.canUndo) return null;
  // A write call kept as a proposal has no words of its own: only the tool's name.
  const asked = first?.summary || (/^wh[ _]/.test(first?.request ?? '') ? '' : first?.request);
  const agents = [...new Set(review.proposals.map(proposal => copy.from(proposal.agent)))];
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

/** On a narrow screen there is no margin: the change in hand comes up from the bottom edge. */
export function ProposalSheet({ review, locale }: { review: Review; locale: 'es' | 'en' }) {
  const change = review.active, copy = PROPOSAL_COPY[locale];
  if (!change) return null;
  return <div className="wh-proposal-sheet h-suelto" role="region" aria-label={copy.region}>
    <p>{change.status === 'stale' && change.stale_reason ? copy.stale[change.stale_reason] : change.reason || copy.noReason}</p>
    <div className="wh-note-actions">
      <button type="button" className="h-btn h-btn-0" disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}</button>
      {change.status !== 'stale' && <button type="button" className="h-btn" disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}</button>}
    </div>
  </div>;
}
