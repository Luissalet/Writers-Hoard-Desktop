// The orders at the margin of the chapter on screen: where each one is, the one
// being written, and what the keys do. Alt+O asks for a change where the caret
// is; N says «not like this» to the change in hand.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Editor } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { getAnnotationsForEntity } from '@/engines/annotations/operations';
import type { AnnotationAnchor, MarginOrder } from '@/engines/annotations/types';
import type { Review } from '@/components/editor/proposals/useReview';
import { attend, closeOrder, dropOrder, isOrder, leaveOrder, matchProposals, sayAgain, stopOrder, workingOrders, type OrderNote } from '@/services/marginOrders/orders';
import { proposalPort } from '@/services/proposals/store';
import type { ProposalChange } from '@/services/proposals/protocol';
import { toast } from '@/components/common/toast';
import { anchorAt, createOrderMarks, orderMarksKey, passageRange, showOrders, spotOf, type Part } from './orderMarks';

type When = MarginOrder['when'];
export interface OrderDraft { writingId: string; from: number; anchor: AnnotationAnchor; paragraphs: number; words: number | null; whole: boolean }
export interface MarginOrders {
  available: boolean;
  items: OrderNote[];
  /** The document position of an order; null when its words are gone. */
  at: (id: string) => number | null;
  working: ReadonlySet<string>;
  draft: OrderDraft | null;
  /** What is being answered «not like this»: a change of a proposal or an order. */
  refusing: string | null;
  start: (whole?: boolean) => void;
  send: (words: string, when: When, whole: boolean) => void;
  refuse: (id: string | null) => void;
  sayNo: (id: string, words: string, when: When) => void;
  attend: (id: string, when: When) => void;
  stop: (id: string) => void;
  drop: (id: string) => void;
  close: (id: string) => void;
  cancel: () => void;
  hold: (id: string | null) => void;
}

const DRAFT = 'draft';
const OLD_MS = 5000;
const quiet = (element: Element | null): boolean => !!element?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
const failed = (error: unknown) => toast.error(error instanceof Error ? error.message : String(error));

/** `partOf`: in a document with several chapters, where each one is. It has to be stable. */
export function useMarginOrders({ projectId, writingId, editor, surface, review, partOf }: { projectId: string; writingId: string | readonly string[] | undefined; editor: Editor | null; surface: React.RefObject<HTMLElement | null>; review: Review; partOf?: (doc: PmNode, writingId: string) => Part | null }): MarginOrders {
  const chapters = typeof writingId === 'string' ? writingId : writingId?.join('\n') ?? '', available = !!chapters && !!proposalPort();
  const all = useLiveQuery(async () => (await Promise.all(chapters.split('\n').filter(Boolean).map(id => getAnnotationsForEntity('writings', id)))).flat().filter(isOrder), [chapters]);
  const place = useCallback((id: string): Part | null => { const { doc } = editor!.state; return partOf ? partOf(doc, id) : { from: 0, to: doc.content.size }; }, [editor, partOf]);
  const working = useSyncExternalStore(workingOrders.subscribe, workingOrders.snapshot);
  const [draft, setDraft] = useState<OrderDraft | null>(null), [refusing, setRefusing] = useState<string | null>(null), [held, setHeld] = useState<string | null>(null);
  const seen = useRef(new Set<string>());

  const { items, over, back } = useMemo(() => {
    const items: OrderNote[] = [], over: OrderNote[] = [], back: OrderNote[] = [];
    for (const row of all ?? []) {
      const last = row.order.tries.at(-1)?.proposal, open = !row.order.waiting && !!last && review.proposals.some(proposal => proposal.id === last && proposal.changes.some(change => change.status === 'pending' || change.status === 'stale'));
      const says = !row.order.waiting && !!row.order.note && !row.resolvedAt;
      if (open || (!row.resolvedAt && (row.order.waiting || says))) items.push(row); else if (!row.resolvedAt) over.push(row);
      if (open && row.resolvedAt) back.push(row);
    }
    return { items, over, back };
  }, [all, review.proposals]);

  // An order is done when nothing of its answer is left to decide, and open again if a decision is taken back.
  useEffect(() => {
    for (const row of items) { const last = row.order.tries.at(-1)?.proposal; if (last && !row.order.waiting) seen.current.add(last); }
    for (const row of over) if (seen.current.has(row.order.tries.at(-1)?.proposal ?? '') || (review.loaded && Date.now() - row.updatedAt > OLD_MS)) void closeOrder(row.id, true);
    for (const row of back) void closeOrder(row.id, false);
  }, [items, over, back, review.loaded]);
  useEffect(() => { if (all?.some(row => row.order.waiting && !row.resolvedAt)) void matchProposals(all.filter(row => !row.resolvedAt), review.proposals); }, [all, review.proposals]);

  // The places live in a plugin of the open editor and follow what is typed.
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !available) return;
    editor.registerPlugin(createOrderMarks());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(orderMarksKey); };
  }, [editor, available]);
  const watch = useCallback((changed: () => void) => { editor?.on('transaction', changed); return () => { editor?.off('transaction', changed); }; }, [editor]);
  const marks = useSyncExternalStore(watch, () => editor && !editor.isDestroyed ? orderMarksKey.getState(editor.state) ?? null : null);
  const known = `${items.map(row => `${row.id}:${row.isOrphaned}`).join('|')} ${marks?.spots.filter(spot => spot.lost && spot.id !== DRAFT).length ?? 0}`;
  const itemsRef = useRef(items);
  useLayoutEffect(() => { itemsRef.current = items; });
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !available) return;
    const before = orderMarksKey.getState(editor.state)?.spots ?? [], spots = itemsRef.current.flatMap(row => {
      const part = place(row.sourceEntityId), kept = before.find(spot => spot.id === row.id), found = kept && !kept.lost ? kept : (part && spotOf(editor.state.doc, row.anchor, part));
      return found ? [{ id: row.id, from: found.from, to: found.to }] : [];
    });
    const own = before.find(spot => spot.id === DRAFT);
    showOrders(editor, { spots: own ? [...spots, own] : spots });
  }, [available, editor, known, place]);
  const shown = draft ? DRAFT : refusing && items.some(row => row.id === refusing) ? refusing : held;
  useEffect(() => { if (editor && available) showOrders(editor, { active: shown }); }, [available, editor, shown]);

  const backToText = useCallback(() => { if (editor && !editor.isDestroyed) editor.commands.focus(undefined, { scrollIntoView: false }); }, [editor]);
  const cancel = useCallback(() => {
    if (editor && draft) showOrders(editor, { spots: (orderMarksKey.getState(editor.state)?.spots ?? []).filter(spot => spot.id !== DRAFT) });
    setDraft(null);
    setRefusing(null);
    backToText();
  }, [backToText, draft, editor]);

  const start = useCallback((whole = false) => {
    if (!editor || editor.isDestroyed || !available) return;
    const { doc, selection } = editor.state, ids = chapters.split('\n');
    const id = ids.length === 1 ? ids[0] : ids.find(one => { const part = place(one); return part && selection.from >= part.from && selection.from <= part.to; }), part = id ? place(id) : null;
    const range = part && passageRange(editor, part);
    if (!id || !part || !range || range.to <= range.from) return;
    let paragraphs = 0;
    doc.nodesBetween(range.from, range.to, node => { if (node.isTextblock && node.content.size) paragraphs += 1; return !node.isTextblock; });
    const block = doc.resolve(range.from), partial = paragraphs === 1 && (range.from > block.start() || range.to < block.end());
    const anchor = anchorAt(doc, range.from, range.to, part);
    showOrders(editor, { spots: [...(orderMarksKey.getState(editor.state)?.spots ?? []).filter(spot => spot.id !== DRAFT), { id: DRAFT, ...range }] });
    setRefusing(null);
    setDraft({ writingId: id, from: range.from, anchor, paragraphs, words: partial ? anchor.selectedText!.split(/\s+/).filter(Boolean).length : null, whole });
  }, [available, chapters, editor, place]);

  const send = useCallback((words: string, when: When, whole: boolean) => {
    if (!draft || !editor || !words.trim()) return;
    const spot = orderMarksKey.getState(editor.state)?.spots.find(item => item.id === DRAFT), part = place(draft.writingId);
    const anchor: AnnotationAnchor = whole ? { type: 'entity' } : spot && part && spot.to > spot.from ? anchorAt(editor.state.doc, spot.from, spot.to, part) : draft.anchor;
    cancel();
    void leaveOrder({ projectId, writingId: draft.writingId, anchor, words, when }).then(id => when === 'later' ? undefined : attend(id, when)).catch(failed);
  }, [cancel, draft, editor, place, projectId]);

  const sayNo = useCallback((id: string, words: string, when: When) => {
    if (!editor || !words.trim()) return;
    setRefusing(null);
    backToText();
    const order = items.find(row => row.id === id);
    if (order) {
      const last = order.order.tries.at(-1)?.proposal, left = review.proposals.find(proposal => proposal.id === last)?.changes.filter(change => change.status === 'pending' || change.status === 'stale').map(change => change.id) ?? [];
      if (left.length) review.discard(left);
      void sayAgain(id, words, when).then(() => when === 'later' ? undefined : attend(id, when)).catch(failed);
      return;
    }
    const change = review.order.find(item => item.id === id), placed = review.placed.find(item => item.change.id === id), chapter = change && decodeURIComponent(change.uri.split('/').pop() ?? ''), part = chapter ? place(chapter) : null;
    if (!change || !placed || !chapter || !part) return;
    const tries = [{ proposal: '', said: saidFor(change, review), text: String(change.after ?? '') }], anchor = anchorAt(editor.state.doc, placed.from, placed.to, part);
    review.discard([id]);
    void leaveOrder({ projectId, writingId: chapter, anchor, words, when, tries }).then(made => when === 'later' ? undefined : attend(made, when)).catch(failed);
  }, [backToText, editor, items, place, projectId, review]);

  const latest = useRef({ start, active: review.active, draft });
  useLayoutEffect(() => { latest.current = { start, active: review.active, draft }; }, [start, review.active, draft]);
  useEffect(() => {
    if (!available) return;
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = event.target as Element | null, typing = quiet(target), here = !typing || !!surface.current?.querySelector('.ProseMirror')?.contains(target);
      if (!here || latest.current.draft) return;
      if (event.code === 'KeyO' && event.altKey) { event.preventDefault(); event.stopPropagation(); latest.current.start(); }
      else if (event.code === 'KeyN' && event.altKey === typing && latest.current.active?.path === 'text') { event.preventDefault(); event.stopPropagation(); setRefusing(latest.current.active.id); }
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  }, [available, surface]);

  return {
    available, items, working, draft, refusing, start, send, sayNo, cancel, refuse: setRefusing, hold: setHeld,
    at: id => { const spot = marks?.spots.find(item => item.id === id); return spot ? spot.from : null; },
    attend: (id, when) => { void attend(id, when).catch(failed); }, stop: id => stopOrder(id), drop: id => { void dropOrder(id).catch(failed); }, close: id => { void closeOrder(id, true).catch(failed); },
  };
}

const saidFor = (change: ProposalChange, review: Review): string => review.proposals.find(proposal => proposal.changes.some(item => item.id === change.id))?.request || change.reason;
