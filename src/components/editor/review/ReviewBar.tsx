// The line over the page while something waits in it: who proposes and how much
// is left, or what the reading of the prose points at. The title and the
// synopsis, which are not in the page, are decided right here.

import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Editor } from '@tiptap/core';
import { ChevronDown, ChevronUp, FilePenLine, ScanText, Undo2 } from 'lucide-react';
import { toast } from '@/components/common/toast';
import type { ProposalChange } from '@/services/proposals/protocol';
import { PROPOSAL_COPY } from '../proposals/copy';
import type { Review } from '../proposals/useReview';
import { PROSE_COPY } from '../prose/copy';
import type { ProseReview } from '../prose/useProse';
import { act, bar, icon, plain, quiet } from './ui';
import type { Desk } from './desk';
import { changeName, changeReason } from './words';

type Locale = 'es' | 'en';

export function Steps({ onStep, previous, next }: { onStep: (by: number) => void; previous: string; next: string }) {
  return <span className="flex shrink-0">
    <button type="button" className={icon} title={`${previous} (Alt+K)`} aria-label={previous} onClick={() => onStep(-1)}><ChevronUp size={14} aria-hidden="true" /></button>
    <button type="button" className={icon} title={`${next} (Alt+J)`} aria-label={next} onClick={() => onStep(1)}><ChevronDown size={14} aria-hidden="true" /></button>
  </span>;
}


/** A change that is not in the page, with what it would say. */
export function LooseChange({ change, review, locale, name }: { change: ProposalChange; review: Review; locale: Locale; name?: string }) {
  const copy = PROPOSAL_COPY[locale], label = name ?? changeName(change, locale), stale = change.status === 'stale';
  return <div data-proposal-change={change.id} data-testid="proposal-loose" className="space-y-1.5 rounded-lg border border-border bg-elevated p-2.5 text-xs">
    {label && <p className="text-text-muted">{label}</p>}
    {change.op === 'set' && !!change.after && <p className="whitespace-pre-wrap break-words text-sm text-text-primary">{String(change.after)}</p>}
    <p className={stale ? 'text-accent-amber' : 'text-text-muted'}>{changeReason(change, locale)}</p>
    <div className="flex flex-wrap gap-1.5">
      {!stale && <button type="button" className={act} disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}</button>}
      <button type="button" className={plain} disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}</button>
    </div>
  </div>;
}

export function ProposalLine({ review, locale }: { review: Review; locale: Locale }) {
  const copy = PROPOSAL_COPY[locale], host = useRef<HTMLDivElement>(null);
  const live = review.proposals.filter(proposal => proposal.changes.some(change => change.status === 'pending' || change.status === 'stale'));
  // With the line out of sight, the last decision says how to take it back.
  const before = useRef(review.waiting), latest = useRef(review);
  useEffect(() => { latest.current = review; });
  useEffect(() => {
    if (before.current && !review.waiting && review.canUndo && (host.current?.getBoundingClientRect().bottom ?? 0) <= 0) toast.withAction('success', copy.decided(review.decided), { label: copy.undo, onAction: () => latest.current.undo() });
    before.current = review.waiting;
  }, [copy, review.canUndo, review.decided, review.waiting]);
  if (!review.waiting && !review.canUndo && !review.error) return null;
  const first = live.find(proposal => proposal.changes.some(change => change.id === review.active?.id)) ?? (live.length === 1 ? live[0] : undefined);
  const asked = first?.summary || (/^wh[ _]/.test(first?.request ?? '') ? '' : first?.request.split('\n')[0]);
  const agents = [...new Set(live.map(proposal => copy.from(proposal.agent)))], pending = review.order.filter(change => change.status === 'pending').map(change => change.id);
  return <div ref={host} role="region" aria-label={copy.region} data-testid="proposal-bar" className={bar}>
    <FilePenLine size={14} className="shrink-0 text-accent-gold" aria-hidden="true" />
    <p className="flex min-w-0 flex-1 basis-40 flex-wrap items-baseline gap-x-2" aria-live="polite">
      <span className="font-semibold text-text-primary">{!review.waiting ? copy.decided(review.decided) : review.decided ? copy.left(review.waiting, review.total) : agents.length > 1 ? copy.several(review.waiting) : copy.proposes(agents[0] ?? copy.from(''), review.waiting)}</span>
      {asked && review.waiting > 0 && <span className="min-w-0 max-w-full truncate">{asked}</span>}
      {review.writing && <span>{copy.writing}</span>}
      {review.error && <span role="alert" className="text-danger">{review.error}</span>}
    </p>
    {review.waiting > 0 && <Steps onStep={review.step} previous={copy.previous} next={copy.next} />}
    {review.canUndo && <button type="button" className={plain} title="Alt+Z" disabled={review.busy} onClick={review.undo}><Undo2 size={12} aria-hidden="true" />{copy.undo}</button>}
    {review.waiting > 0 ? <>
      <button type="button" className={plain} disabled={review.busy} onClick={() => review.discard(review.order.map(change => change.id))}>{copy.discardAll}</button>
      <button type="button" className={act} disabled={review.busy || !pending.length} onClick={() => review.keep(pending)}>{copy.keepAll}</button>
    </> : <button type="button" className={plain} onClick={review.dismiss}>{copy.close}</button>}
  </div>;
}

function ProseLine({ prose, resting, locale }: { prose: ProseReview; /** Proposals wait: they go first. */ resting: boolean; locale: Locale }) {
  const copy = PROSE_COPY[locale];
  return <div role="region" aria-label={copy.name} data-testid="prose-bar" className={bar}>
    <ScanText size={14} className="shrink-0 text-accent-gold" aria-hidden="true" />
    <p className="flex min-w-0 flex-1 basis-40 flex-wrap items-baseline gap-x-2" aria-live="polite">
      <span className="font-semibold text-text-primary">{resting ? copy.after : prose.reading ? copy.reading : prose.marks.length ? copy.marks(prose.marks.length) : copy.nothing}</span>
      {prose.voice && <span>{copy.voice[prose.voice.verdict]}</span>}
      {prose.quiet > 0 && <button type="button" className={quiet} title={copy.back} onClick={prose.listen}>{copy.quieted(prose.quiet)}</button>}
    </p>
    {prose.marks.length > 0 && <Steps onStep={prose.step} previous={copy.previous} next={copy.next} />}
    {prose.canUndo && <button type="button" className={plain} title="Alt+Z" onClick={prose.undo}><Undo2 size={12} aria-hidden="true" />{copy.undo}</button>}
    {prose.fixes > 1 && <button type="button" className={act} onClick={prose.keepAll}>{copy.keepAll(prose.fixes)}</button>}
    <button type="button" className={plain} onClick={prose.toggle}>{copy.close}</button>
  </div>;
}

export default function ReviewBar({ desk, editor, locale }: { desk: Desk; editor: Editor | null; locale: Locale }) {
  const { review, prose } = desk, host = useRef<HTMLDivElement>(null), height = useRef(0);
  const inText = (id: string) => review.placed.some(item => item.change.id === id);
  // With nothing marked in the page, the first one is shown without having to go and look for it.
  const inHand = review.active?.id ?? (review.placed.length ? undefined : review.order[0]?.id);
  const loose = review.order.filter(change => change.path === 'title' || change.path === 'synopsis' || (change.id === inHand && !inText(change.id)));
  // The line comes while the author writes: the page keeps its place under the caret.
  useLayoutEffect(() => {
    const own = host.current, tall = own?.offsetHeight ?? 0, now = own && tall ? tall + (parseFloat(getComputedStyle(own).marginBottom) || 0) : 0, grown = now - height.current;
    height.current = now;
    if (!grown || !editor || editor.isDestroyed || !editor.isFocused) return;
    let scroller = host.current?.parentElement ?? null;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    // The browser holds the place by itself except at the very top.
    if (scroller && scroller.scrollTop === 0) scroller.scrollTop = Math.max(0, grown);
  });
  return <div ref={host} className="space-y-2 empty:hidden" data-testid="review-line">
    <ProposalLine review={review} locale={locale} />
    {loose.map(change => <LooseChange key={change.id} change={change} review={review} locale={locale} />)}
    {prose?.on && <ProseLine prose={prose} resting={review.waiting > 0} locale={locale} />}
  </div>;
}
