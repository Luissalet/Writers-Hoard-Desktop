// Beside the page: everything that waits in it, one under another. Each opens
// at its words.

import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, FilePenLine, MessageSquare, ScanText, type LucideIcon } from 'lucide-react';
import type { Editor } from '@tiptap/core';
import { ORDER_COPY } from '../orders/copy';
import { OrderIcon, OrderNote } from '../orders/OrderNotes';
import { PROPOSAL_COPY } from '../proposals/copy';
import { groupMarks } from '../prose/groups';
import { PROSE_COPY } from '../prose/copy';
import type { Desk } from './desk';
import { changeName, changeReason } from './words';
import { quiet } from './ui';

type Locale = 'es' | 'en';

export function SidePanel({ title, icon: Icon, count, startOpen = false, testId, children }: { title: string; icon: LucideIcon; count?: number; startOpen?: boolean; testId: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return <section aria-label={title} data-testid={testId} className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg shadow-black/10">
    <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} className="flex w-full items-center gap-2 border-b border-border px-3 py-2.5 text-left">
      {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
      <Icon size={15} className="text-accent-gold" aria-hidden="true" />
      <h2 className="flex-1 text-xs font-bold text-text-primary">{title}</h2>
      {!!count && <span className="rounded-full bg-amber-500/20 px-1.5 text-[10px] font-semibold text-amber-300">{count}</span>}
    </button>
    {open && <div className="space-y-3 p-3">{children()}</div>}
  </section>;
}

const row = 'w-full rounded-lg border p-2 text-left text-[11px] transition hover:border-accent-gold/40';
const tone = (on: boolean) => on ? 'border-accent-gold/40 bg-elevated' : 'border-border';
const short = (text: string) => text.length > 160 ? `${text.slice(0, 150)}…` : text;

export function ProposalsPanel({ desk, locale }: { desk: Desk; locale: Locale }) {
  const { review } = desk, copy = PROPOSAL_COPY[locale];
  if (!review.waiting) return null;
  return <SidePanel title={copy.region} icon={FilePenLine} count={review.waiting} testId="proposals-panel">{() => {
    const lost = review.order.filter(change => change.path !== 'title' && change.path !== 'synopsis' && !review.placed.some(item => item.change.id === change.id));
    return <>
      <ul className="max-h-96 space-y-2 overflow-auto">{review.order.map(change => {
        const name = changeName(change, locale), stale = change.status === 'stale';
        return <li key={change.id}><button type="button" data-testid="proposal-row" aria-current={review.active?.id === change.id || undefined} className={`${row} ${tone(review.active?.id === change.id)}`} onClick={() => review.select(change.id)}>
          {name && <span className="block text-[10px] text-text-dim">{name}</span>}
          <span className={stale ? 'text-accent-amber' : 'text-text-primary'}>{changeReason(change, locale)}</span>
          {typeof change.after === 'string' && change.after && <span className="mt-0.5 block text-[10px] text-text-muted">{short(change.after)}</span>}
        </button></li>;
      })}</ul>
      {lost.length > 0 && <p className="text-[10px] text-text-dim">{copy.elsewhere(lost.length)}</p>}
    </>;
  }}</SidePanel>;
}

export function OrdersPanel({ desk, editor, locale }: { desk: Desk; editor: Editor | null; locale: Locale }) {
  const { orders } = desk, copy = ORDER_COPY[locale];
  if (!orders.items.length) return null;
  const see = (id: string, at: number) => {
    if (!editor || editor.isDestroyed) return;
    const { node } = editor.view.domAtPos(Math.min(at, editor.state.doc.content.size));
    (node instanceof Element ? node : node.parentElement)?.scrollIntoView({ block: 'center' });
    desk.review.select(null);
    desk.openOrder(id);
  };
  return <SidePanel title={copy.panel} icon={MessageSquare} count={orders.items.length} testId="orders-panel">{() => <ul className="max-h-96 space-y-2 overflow-auto">{orders.items.map(item => {
    const at = orders.at(item.id);
    return <li key={item.id} data-testid="order-row" className={`flex gap-2 rounded-lg border p-2 ${tone(desk.order === item.id)}`}>
      <span className="mt-0.5 shrink-0 text-accent-gold"><OrderIcon row={item} orders={orders} /></span>
      <div className="min-w-0 flex-1 space-y-1"><OrderNote row={item} orders={orders} locale={locale} small />{at !== null && <button type="button" className={quiet} onClick={() => see(item.id, at)}>{copy.see}</button>}</div>
    </li>;
  })}</ul>}</SidePanel>;
}

export function ProsePanel({ desk, locale }: { desk: Desk; locale: Locale }) {
  const { prose, review } = desk, copy = PROSE_COPY[locale];
  if (!prose?.on) return null;
  return <SidePanel title={copy.panel} icon={ScanText} count={prose.marks.length} startOpen testId="prose-panel">{() => <>
    {prose.voice && prose.voice.verdict !== 'near' && prose.voice.traits.length > 0 && <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-text-muted">{prose.voice.traits.slice(0, 3).map(trait => <li key={trait.id}>{trait.why}</li>)}</ul>}
    {!prose.marks.length && <p className="text-[10px] text-text-dim">{review.waiting ? copy.after : prose.reading ? copy.reading : copy.nothing}</p>}
    <ul className="max-h-96 space-y-2 overflow-auto">{groupMarks(prose).map(({ mark, more, active }) => <li key={mark.block}><button type="button" data-testid="prose-row" aria-current={active || undefined} className={`${row} ${tone(active)}`} onClick={() => prose.select(mark.id)}>
      <span className="text-text-primary">{mark.why}</span>
      <span className="mt-0.5 block text-[10px] text-text-muted">«{short(mark.quote)}»{more > 0 ? ` ${copy.more(more)}` : ''}</span>
    </button></li>)}</ul>
  </>}</SidePanel>;
}
