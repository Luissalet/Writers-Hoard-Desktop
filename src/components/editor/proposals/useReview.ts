// The review of a chapter's proposals: which change is in hand, what the keys
// do and where to look next. The text, the margin and the bar all follow it.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Editor } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { useProposals } from '@/services/proposals/store';
import type { Proposal, ProposalChange } from '@/services/proposals/protocol';
import { createProposalMarks, placedProposals, proposalMarksKey, showProposals, type PlacedChange } from './ProposalMarks';

export interface Review {
  proposals: Proposal[];
  /** Waiting changes in reading order: title and synopsis, then the text, then those with no place. */
  order: ProposalChange[];
  placed: PlacedChange[];
  active: ProposalChange | null;
  busy: boolean;
  error: string;
  total: number;
  waiting: number;
  decided: number;
  writing: boolean;
  /** The list has been read at least once. */
  loaded: boolean;
  select: (id: string | null, scroll?: boolean) => void;
  step: (by: number) => void;
  keep: (ids?: string[]) => void;
  discard: (ids?: string[]) => void;
  undo: () => void;
  canUndo: boolean;
  dismiss: () => void;
}

const STILL_MS = 180_000;
const eachMinute = (changed: () => void) => { const timer = window.setInterval(changed, 60_000); return () => window.clearInterval(timer); };
const thisMinute = () => Math.floor(Date.now() / 60_000) * 60_000;
const quiet = (element: Element | null): boolean => !!element?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
const covered = (): boolean => !!document.querySelector('[role="dialog"][aria-modal="true"]');

/** `partOf`: in a document with several chapters, where the one with that address is. It has to be stable. */
export function useReview(address: string | readonly string[] | undefined, editor: Editor | null, surface: React.RefObject<HTMLElement | null>, partOf?: (doc: PmNode, uri: string) => { from: number; to: number } | null): Review {
  const { store, state } = useProposals(address);
  const uri = typeof address === 'string' ? address : address?.join('\n') || undefined;
  const [active, setActive] = useState<string | null>(null);
  /** One entry for each time the author has decided, with everything that was decided then. */
  const last = useRef<{ proposal: string; ids: string[] }[][]>([]);
  /** How many decisions of this sitting can still be taken back. */
  const [undoable, setUndoable] = useState(0);
  /** A decision on its way: Ctrl+Z before it is written takes it back as soon as it is, and nothing else. */
  const deciding = useRef({ count: 0, undo: false });
  const recount = () => setUndoable(last.current.reduce((sum, step) => sum + step.reduce((all, part) => all + part.ids.length, 0), 0));
  const proposals = state.proposals;
  const waiting = useMemo(() => proposals.flatMap(proposal => proposal.changes.filter(change => change.status === 'pending' || change.status === 'stale')), [proposals]);

  // The marks live in a plugin of the open editor, so a proposal that arrives
  // while the author writes does not rebuild it.
  const selectRef = useRef<(id: string | null, scroll?: boolean) => void>(() => {});
  const undoRef = useRef<() => boolean>(() => false);
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !uri) return;
    editor.registerPlugin(createProposalMarks({ range: partOf ? (state, of) => partOf(state.doc, of) : null, onSelect: id => selectRef.current(id, false), onUndo: () => undoRef.current() }), (own, others) => [own, ...others]);
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(proposalMarksKey); };
  }, [editor, uri, partOf]);
  useLayoutEffect(() => { if (editor && !editor.isDestroyed && uri) showProposals(editor, { changes: waiting, active }); }, [editor, uri, waiting, active]);
  const watchMarks = useCallback((changed: () => void) => { editor?.on('transaction', changed); return () => { editor?.off('transaction', changed); }; }, [editor]);
  const marks = useSyncExternalStore(watchMarks, () => editor && !editor.isDestroyed ? proposalMarksKey.getState(editor.state) ?? null : null);

  const placed = useMemo(() => editor && marks ? placedProposals(editor) : [], [editor, marks]);
  const order = useMemo(() => {
    const inText = placed.map(item => item.change.id), first = waiting.filter(change => change.path === 'title' || change.path === 'synopsis');
    const rest = waiting.filter(change => !inText.includes(change.id) && !first.includes(change));
    return [...first, ...placed.map(item => waiting.find(change => change.id === item.change.id)).filter((change): change is ProposalChange => !!change), ...rest];
  }, [placed, waiting]);

  const select = useCallback((id: string | null, scroll = true) => {
    setActive(id);
    if (!id || !scroll) return;
    requestAnimationFrame(() => {
      const mark = surface.current?.querySelector<HTMLElement>(`[data-proposal-change="${CSS.escape(id)}"]`);
      const box = mark?.getBoundingClientRect();
      if (mark && box && (box.top < 140 || box.bottom > window.innerHeight - 90)) mark.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }, [surface]);

  const decide = useCallback((ids: string[] | undefined, verb: 'keep' | 'discard') => {
    const chosen = ids ?? (active ? [active] : order[0] ? [order[0].id] : []);
    if (!chosen.length) return;
    const at = order.findIndex(change => change.id === chosen[0]);
    const next = order.filter(change => !chosen.includes(change.id))[Math.max(0, at)] ?? order.filter(change => !chosen.includes(change.id)).at(-1) ?? null;
    deciding.current.count += 1;
    void store.decide(verb === 'keep' ? chosen : [], verb === 'discard' ? chosen : []).then(answers => {
      const touched = proposals.map(proposal => ({ proposal: proposal.id, ids: answers.flatMap(answer => [...(answer.kept ?? []), ...(answer.also_kept ?? []), ...(answer.discarded ?? []), ...(answer.also_discarded ?? [])]).filter(id => proposal.changes.some(change => change.id === id)) })).filter(item => item.ids.length);
      if (!touched.length) return;
      last.current.push(touched);
      recount();
      if (deciding.current.undo && deciding.current.count <= 1) return;
      const left = store.waiting();
      select(left.some(change => change.id === next?.id) ? next!.id : null, ids === undefined || ids.length === 1);
    }).finally(() => { deciding.current.count -= 1; if (!deciding.current.count && deciding.current.undo) { deciding.current.undo = false; undoRef.current(); } });
  }, [active, order, proposals, select, store]);

  const undo = useCallback(() => {
    if (deciding.current.count) { deciding.current.undo = true; return; }
    const step = last.current.pop();
    if (!step) return;
    recount();
    void (async () => {
      let done = false;
      for (const part of [...step].reverse()) if ((await store.undo(part.proposal, part.ids)).some(answer => answer.undone?.length)) done = true;
      if (done) select(step[0].ids[0], step.length === 1 && step[0].ids.length === 1);
    })();
  }, [select, store]);
  const step = useCallback((by: number) => {
    if (!order.length) return;
    const at = order.findIndex(change => change.id === active);
    select(order[at < 0 ? (by > 0 ? 0 : order.length - 1) : (at + by + order.length) % order.length].id);
  }, [active, order, select]);

  useLayoutEffect(() => {
    selectRef.current = select;
    undoRef.current = () => { if (deciding.current.count) { deciding.current.undo = true; return true; } if (!last.current.length) return false; undo(); return true; };
  });

  // J, K, A, X and Z where nothing is being typed; with Alt, also from the text.
  useEffect(() => {
    if (!uri || (!waiting.length && !undoable)) return;
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.isComposing || covered()) return;
      const typing = quiet(event.target as Element | null);
      if (typing !== event.altKey || (typing && editor && !surface.current?.contains(event.target as Node))) return;
      const act: Record<string, () => void> = { KeyJ: () => step(1), KeyK: () => step(-1), KeyA: () => decide(undefined, 'keep'), KeyX: () => decide(undefined, 'discard'), KeyZ: undo };
      const run = act[event.code];
      if (!run || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      run();
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  }, [decide, editor, step, surface, undo, undoable, uri, waiting.length]);

  // An agent that stopped halfway leaves its proposal open: after a while nobody is writing it.
  const now = useSyncExternalStore(eachMinute, thisMinute);
  // A proposal with nothing left to decide says nothing about the ones that wait.
  const total = proposals.filter(proposal => proposal.changes.some(change => waiting.includes(change))).reduce((sum, proposal) => sum + proposal.changes.length, 0);
  return {
    proposals, order, placed, active: waiting.find(change => change.id === active) ?? null, busy: state.busy, error: state.error,
    total, waiting: waiting.length, decided: waiting.length ? total - waiting.length : undoable, writing: proposals.some(proposal => proposal.status === 'open' && proposal.changes.some(change => waiting.includes(change)) && now - Date.parse(proposal.updated_at) < STILL_MS),
    loaded: state.loaded, select, step, keep: ids => decide(ids, 'keep'), discard: ids => decide(ids, 'discard'), undo, canUndo: undoable > 0,
    dismiss: () => { last.current = []; setUndoable(0); },
  };
}
