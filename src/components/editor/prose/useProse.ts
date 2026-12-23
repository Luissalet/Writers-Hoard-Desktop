// Going over the prose of the open chapter: what reads as if a machine had
// written it and, with the author's voice worked out, where the page leaves it.
// Nothing runs until they ask. A change that needs no judgement is kept or
// discarded where it is; the rest can be sent to be written again, and then it
// comes back as a proposal like any other.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Editor } from '@tiptap/core';
import { positionAt, textMapOf } from '@/engines/writings/proposals/textMap';
import { distanceFrom, isSure, leaveMark, quietKind, readProse, takeBackMark, voiceOf } from '@/services/prose/voice';
import type { ProseFinding, VoiceDistance } from '@/services/prose/shared';
import { attend, leaveOrder } from '@/services/marginOrders/orders';
import type { Project } from '@/types';
import { toast } from '@/components/common/toast';
import { anchorAt } from '../orders/orderMarks';
import { PROSE_COPY } from './copy';
import { createProseMarks, PROSE_WRITE, proseMarksKey, showProse } from './proseMarks';

export interface ProseMark {
  id: string; kind: string; why: string; hint: string; quote: string; strong: boolean;
  /** Where it is in the document now. */
  from: number; to: number;
  /** The paragraph it is in, by its first position. */
  block: number;
  fix: { from: number; to: number; text: string } | null;
}
export interface ProseReview {
  on: boolean;
  reading: boolean;
  marks: ProseMark[];
  active: ProseMark | null;
  voice: VoiceDistance | null;
  quiet: number;
  fixes: number;
  canRewrite: boolean;
  canUndo: boolean;
  toggle: () => void;
  select: (id: string | null, scroll?: boolean) => void;
  step: (by: number) => void;
  keep: (id?: string) => void;
  keepAll: () => void;
  discard: (id?: string) => void;
  rewrite: (id?: string) => void;
  silence: (kind: string) => void;
  listen: () => void;
  undo: () => void;
}

const PAUSE_MS = 700;
const MOST = 200;
const quietField = (element: Element | null): boolean => !!element?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');

/** A mark is known by its kind, its words and the ones just before: it is still the same after the page moves. */
export function markKey(finding: Pick<ProseFinding, 'id' | 'start' | 'quote'>, text: string): string {
  const said = `${finding.id}|${text.slice(Math.max(0, finding.start - 24), finding.start)}|${finding.quote}`.toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < said.length; i += 1) hash = Math.imul(hash ^ said.charCodeAt(i), 16777619);
  return `${finding.id}:${(hash >>> 0).toString(36)}`;
}

/** The findings with their place in the document; two on the same words are one, the heavier. */
export function placeMarks(doc: Editor['state']['doc'], findings: readonly ProseFinding[], left: ReadonlySet<string>, quiet: ReadonlySet<string>): ProseMark[] {
  const map = textMapOf(doc), seen = new Map<string, number>(), out: ProseMark[] = [];
  const taken: Array<[number, number]> = [];
  for (const finding of [...findings].sort((a, b) => Number(b.grade === 'fault') - Number(a.grade === 'fault') || b.weight - a.weight || a.start - b.start)) {
    if (finding.grade === 'note' || quiet.has(finding.id) || finding.end <= finding.start || out.length >= MOST) continue;
    if (taken.some(([start, end]) => start < finding.end && finding.start < end)) continue;
    const key = markKey(finding, map.text), again = seen.get(key) ?? 0, id = again ? `${key}.${again}` : key;
    seen.set(key, again + 1);
    if (left.has(id)) continue;
    taken.push([finding.start, finding.end]);
    const from = positionAt(map, finding.start), to = positionAt(map, finding.end, 'end'), block = map.blocks.find(item => finding.start >= item.start && finding.start <= item.end);
    // A fix that goes over the end of a paragraph would join two: that is for the author.
    const fix = finding.fix && !map.text.slice(finding.fix.start, finding.fix.end).includes('\n') ? { from: positionAt(map, finding.fix.start), to: finding.fix.end > finding.fix.start ? positionAt(map, finding.fix.end, 'end') : positionAt(map, finding.fix.start), text: finding.fix.text } : null;
    if (to > from) out.push({ id, kind: finding.id, why: finding.why, hint: finding.hint, quote: finding.quote, strong: finding.grade === 'fault', from, to, block: block?.from ?? from, fix });
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to);
}

export function useProse({ project, writingId, editor, surface, resting, canRewrite, locale, startOn = false }: { project: Project | null | undefined; writingId: string | undefined; editor: Editor | null; surface: React.RefObject<HTMLElement | null>; /** Proposals wait: they go first. */ resting: boolean; canRewrite: boolean; locale: 'es' | 'en'; /** It was already on before the page was drawn again. */ startOn?: boolean }): ProseReview {
  const [openFor, setOpenFor] = useState<string | null>(startOn ? writingId ?? null : null), on = !!writingId && openFor === writingId;
  const [findings, setFindings] = useState<{ list: ProseFinding[]; voice: VoiceDistance | null; doc: Editor['state']['doc'] } | null>(null);
  const [reading, setReading] = useState(false), [active, setActive] = useState<string | null>(null);
  const done = useRef<Array<{ say: 'kept' | 'left'; id: string }>>([]), [undoable, setUndoable] = useState(0);
  const projectId = project?.id, voice = voiceOf(project), choices = project?.proseChoices;
  // What has just been said counts before the book has kept it.
  const [said, setSaid] = useState<ReadonlyMap<string, boolean>>(new Map());
  const left = useMemo(() => { const all = new Set(writingId ? choices?.left?.[writingId] ?? [] : []); for (const [id, out] of said) if (out) all.add(id); else all.delete(id); return all; }, [choices, said, writingId]), quiet = useMemo(() => new Set(choices?.quiet ?? []), [choices]);
  const selectRef = useRef<(id: string) => void>(() => {});

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !on) return;
    editor.registerPlugin(createProseMarks(id => selectRef.current(id)));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(proseMarksKey); };
  }, [editor, on]);

  // Read when asked, and again when the author stops typing.
  useEffect(() => {
    if (!editor || !on || resting) return;
    let timer = 0, turn = 0, gone = false;
    const read = async () => {
      const mine = ++turn, { doc } = editor.state, text = textMapOf(doc).text;
      setReading(true);
      try {
        const [seen, far] = await Promise.all([readProse(text, { voice, min: 'check' }), isSure(voice) ? distanceFrom(voice, text) : null]);
        // What was typed meanwhile is read by the next turn.
        if (!gone && mine === turn && !editor.isDestroyed && editor.state.doc === doc) setFindings({ list: seen.findings, voice: far, doc });
      } catch (error) { if (!gone) toast.error(error instanceof Error ? error.message : String(error)); }
      finally { if (!gone && mine === turn) setReading(false); }
    };
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void read(), PAUSE_MS); };
    void read();
    editor.on('update', later);
    return () => { gone = true; window.clearTimeout(timer); editor.off('update', later); };
  }, [editor, on, resting, voice]);

  // Where the marks are lives in the editor; what they say, here.
  const all = useMemo(() => findings && on ? placeMarks(findings.doc, findings.list, left, quiet) : [], [findings, left, on, quiet]);
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !on) return;
    const now = proseMarksKey.getState(editor.state)?.spots ?? [], ids = new Set(all.map(mark => mark.id));
    // The page has moved on since it was read: the marks that are still there stay until the next reading.
    showProse(editor, { spots: resting ? [] : findings && editor.state.doc === findings.doc ? all.map(mark => ({ id: mark.id, from: mark.from, to: mark.to, strong: mark.strong, ...(mark.fix ? { fix: mark.fix } : {}) })) : now.filter(spot => ids.has(spot.id)) });
  }, [all, editor, findings, on, resting]);
  const watch = useCallback((changed: () => void) => { editor?.on('transaction', changed); return () => { editor?.off('transaction', changed); }; }, [editor]);
  const placed = useSyncExternalStore(watch, () => editor && !editor.isDestroyed ? proseMarksKey.getState(editor.state) ?? null : null);
  const marks = useMemo(() => {
    const spots = new Map(placed?.spots.map(spot => [spot.id, spot]));
    return all.flatMap(mark => { const spot = spots.get(mark.id); return spot ? [{ ...mark, from: spot.from, to: spot.to, fix: mark.fix && spot.fix ? spot.fix : null, block: mark.block + spot.from - mark.from }] : []; });
  }, [all, placed]);
  const current = marks.find(mark => mark.id === active) ?? null;
  useLayoutEffect(() => { if (editor && on) showProse(editor, { active: current?.id ?? null }); }, [current?.id, editor, on]);

  const select = useCallback((id: string | null, scroll = true) => {
    setActive(id);
    if (!id || !scroll) return;
    requestAnimationFrame(() => {
      const mark = surface.current?.querySelector<HTMLElement>(`[data-prose-mark="${CSS.escape(id)}"]`), box = mark?.getBoundingClientRect();
      if (mark && box && (box.top < 140 || box.bottom > window.innerHeight - 90)) mark.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }, [surface]);
  useLayoutEffect(() => { selectRef.current = id => select(id, false); });
  const step = useCallback((by: number) => {
    if (!marks.length) return;
    const at = marks.findIndex(mark => mark.id === active);
    select(marks[at < 0 ? (by > 0 ? 0 : marks.length - 1) : (at + by + marks.length) % marks.length].id);
  }, [active, marks, select]);
  const after = useCallback((id: string) => { const at = marks.findIndex(mark => mark.id === id); select((marks[at + 1] ?? marks[at - 1])?.id ?? null); }, [marks, select]);
  const note = (say: 'kept' | 'left', id: string) => { done.current.push({ say, id }); setUndoable(done.current.length); };

  const write = useCallback((chosen: readonly ProseMark[]) => {
    if (!editor || editor.isDestroyed) return;
    const tr = editor.state.tr;
    for (const mark of [...chosen].sort((a, b) => b.from - a.from)) if (mark.fix) tr.insertText(mark.fix.text, mark.fix.from, mark.fix.to);
    if (tr.docChanged) editor.view.dispatch(tr.setMeta(PROSE_WRITE, true));
  }, [editor]);
  const keep = useCallback((id = active ?? marks[0]?.id) => {
    const mark = marks.find(item => item.id === id);
    if (!mark?.fix) return;
    after(mark.id);
    write([mark]);
    note('kept', mark.id);
  }, [active, after, marks, write]);
  const discard = useCallback((id = active ?? marks[0]?.id) => {
    if (!id || !projectId || !writingId) return;
    after(id);
    note('left', id);
    setSaid(now => new Map(now).set(id, true));
    void leaveMark(projectId, writingId, id);
  }, [active, after, marks, projectId, writingId]);
  const rewrite = useCallback((id = active ?? marks[0]?.id) => {
    const mark = marks.find(item => item.id === id);
    if (!mark || !editor || !projectId || !writingId || !canRewrite) return;
    after(mark.id);
    const words = PROSE_COPY[locale].order(mark.hint || mark.why, mark.quote.length > 90 ? `${mark.quote.slice(0, 80)}…` : mark.quote);
    void leaveOrder({ projectId, writingId, anchor: anchorAt(editor.state.doc, mark.from, mark.to), words, when: 'now' }).then(order => attend(order, 'now')).catch(error => toast.error(error instanceof Error ? error.message : String(error)));
  }, [active, after, canRewrite, editor, locale, marks, projectId, writingId]);
  const undo = useCallback(() => {
    const last = done.current.pop();
    if (!last || !editor) return;
    setUndoable(done.current.length);
    if (last.say === 'kept') editor.commands.undo(); else if (projectId && writingId) { setSaid(now => new Map(now).set(last.id, false)); select(last.id); void takeBackMark(projectId, writingId, last.id); }
  }, [editor, projectId, select, writingId]);

  const toggle = useCallback(() => { done.current = []; setUndoable(0); setActive(null); setFindings(null); setSaid(new Map()); setOpenFor(now => now === writingId ? null : writingId ?? null); }, [writingId]);

  // The same keys as the proposals, which go first when there are any.
  useEffect(() => {
    if (!on || resting) return;
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const typing = quietField(event.target as Element | null);
      if (typing !== event.altKey || (typing && !surface.current?.contains(event.target as Node))) return;
      const run = ({ KeyJ: () => step(1), KeyK: () => step(-1), KeyA: () => keep(), KeyX: () => discard(), KeyR: () => rewrite(), KeyZ: undo, Escape: toggle } as Record<string, () => void>)[event.code];
      if (!run) return;
      event.preventDefault();
      event.stopPropagation();
      run();
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  }, [discard, keep, on, resting, rewrite, step, surface, toggle, undo]);

  return {
    on, reading: reading && !findings, marks: resting ? [] : marks, active: resting ? null : current, voice: findings?.voice ?? null, quiet: quiet.size, fixes: marks.filter(mark => mark.fix).length, canRewrite, canUndo: undoable > 0,
    toggle, select, step, keep, discard, rewrite, undo,
    keepAll: () => { const chosen = marks.filter(mark => mark.fix); write(chosen); if (chosen.length) note('kept', chosen[0].id); },
    silence: kind => { if (projectId) { const next = marks.find(mark => mark.kind !== kind && mark.from >= (current?.from ?? 0)); setActive(next?.id ?? null); void quietKind(projectId, kind, true); } },
    listen: () => { if (projectId) for (const kind of quiet) void quietKind(projectId, kind, false); },
  };
}
