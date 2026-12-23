// Works out, once per page on screen, what waits in it: the proposals of an
// agent, the orders at its margin and the reading of its prose. The line, the
// cards and the panels read it from there (components/editor/review/desk.ts).

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { toast } from '@/components/common/toast';
import '@/components/editor/changeMarks.css';
import { ORDER_COPY } from '@/components/editor/orders/copy';
import { useMarginOrders, type MarginOrders } from '@/components/editor/orders/useMarginOrders';
import { useReview } from '@/components/editor/proposals/useReview';
import { useProse } from '@/components/editor/prose/useProse';
import { layDesk, useDesk, type Desk, type Surface } from '@/components/editor/review/desk';
import PassageCards from '@/components/editor/review/PassageCards';
import ReviewBar from '@/components/editor/review/ReviewBar';
import type { ChapterContext } from './extras/types';

type Locale = 'es' | 'en';
const addressOf = (id: string) => `hoard://writer/writing/${encodeURIComponent(id)}`;

/** An order that could not be done says so once, wherever the author is by then. */
function useFailures(orders: MarginOrders, locale: Locale): void {
  const were = useRef<ReadonlySet<string>>(orders.working), latest = useRef(orders);
  useEffect(() => {
    latest.current = orders;
    for (const id of were.current) if (!orders.working.has(id)) {
      const error = orders.items.find(row => row.id === id)?.order.error;
      if (error) toast.withAction('error', error, { label: ORDER_COPY[locale].retry, onAction: () => latest.current.attend(id, 'now') });
    }
    were.current = orders.working;
  }, [locale, orders]);
}

function useLaid(surface: Surface, given: Omit<Desk, 'order' | 'openOrder'>): void {
  const [order, setOrder] = useState<string | null>(null), hold = useRef(given.orders.hold);
  useLayoutEffect(() => { hold.current = given.orders.hold; });
  const openOrder = useCallback((id: string | null) => { setOrder(id); hold.current(id); }, []);
  useLayoutEffect(() => { layDesk(surface, { ...given, order, openOrder }); });
  useLayoutEffect(() => () => layDesk(surface, null), [surface]);
}

/** Going over the prose goes on when the page changes to focus mode and back. */
let goingOver: string | null = null;

export function ChapterDesk({ chapter }: { chapter: ChapterContext }) {
  const { editor, surface, projectId, locale } = chapter, id = chapter.eraId ? undefined : chapter.writing.id;
  const review = useReview(id && addressOf(id), editor, surface);
  const orders = useMarginOrders({ projectId, writingId: id, editor, surface, review });
  const prose = useProse({ project: chapter.project, writingId: id, editor, surface, resting: review.waiting > 0, canRewrite: orders.available, locale, startOn: goingOver === id });
  useEffect(() => { if (prose.on) goingOver = id ?? null; else if (goingOver === id) goingOver = null; }, [id, prose.on]);
  useFailures(orders, locale);
  useLaid(surface, { review, orders, prose });
  return null;
}

const partOf = (find: (doc: ProseMirrorNode, writingId: string) => { from: number; to: number } | null) => (doc: ProseMirrorNode, uri: string) => find(doc, decodeURIComponent(uri.split('/').pop() ?? ''));

/** The whole book: the same, with the proposals and the orders of every chapter in it. `part` has to be stable. */
export function BookDesk({ ids, projectId, editor, surface, part, locale }: { ids: readonly string[]; projectId: string; editor: Editor | null; surface: Surface; part: (doc: ProseMirrorNode, writingId: string) => { from: number; to: number } | null; locale: Locale }) {
  const [proposed] = useState(() => partOf(part));
  const review = useReview(ids.length ? ids.map(addressOf) : undefined, editor, surface, proposed);
  const orders = useMarginOrders({ projectId, writingId: ids.length ? ids : undefined, editor, surface, review, partOf: part });
  useFailures(orders, locale);
  useLaid(surface, { review, orders, prose: null });
  return null;
}

export function DeskLine({ surface, editor, locale }: { surface: Surface; editor: Editor | null; locale: Locale }) {
  const desk = useDesk(surface);
  return desk && <ReviewBar desk={desk} editor={editor} locale={locale} />;
}
export function DeskCards({ surface, editor, projectId, locale }: { surface: Surface; editor: Editor | null; projectId: string; locale: Locale }) {
  const desk = useDesk(surface);
  return desk && <PassageCards desk={desk} editor={editor} surface={surface} projectId={projectId} locale={locale} />;
}
