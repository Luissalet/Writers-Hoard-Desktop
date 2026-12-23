// The two texts side by side, paragraph against paragraph in one scroll, and
// at the margin whatever waits for the author, at the height of its sentence.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { toast } from '@/components/common/toast';
import type { Book, BookChapter } from '@/services/translation/book';
import { allowKey } from '@/services/translation/checks';
import * as edit from '@/services/translation/edit';
import { plainOf } from '@/services/translation/markup';
import type { Cell } from '@/services/translation/match';
import { modelFor } from '@/services/translation/model';
import { alternativesFor } from '@/services/translation/pipeline';
import { runner } from '@/services/translation/runner';
import { unitsOf } from '@/services/translation/source';
import * as store from '@/services/translation/store';
import { sourceForms, targetForms } from '@/services/translation/terms';
import type { Segment } from '@/services/translation/types';
import { Changed, Marked } from './bits';
import Note from './Note';
import { cellKey, errorText, saved, useSay, type Pending } from './shared';
import WordCard, { type WordAt } from './WordCard';
import { card, field, primary, removed, small } from './ui';

export interface GoTo { key: string; turn: number }
export interface Told { text: string; undo?: () => void }
interface Props {
  book: Book;
  chapter: BookChapter;
  pending: readonly Pending[];
  /** Sentence to go to; the turn changes each time it is asked. */
  goTo: GoTo | null;
  /** The margin fits beside the texts. */
  wide: boolean;
  /** Part of the chapter being translated now. */
  working?: number;
  onGo: (writingId: string, key: string) => void;
  /** What has just been done to a sentence, and how to take it back. */
  onTold: (told: Told | null) => void;
  /** Nothing else waits in this chapter in that direction. */
  onBeyond: (step: 1 | -1) => boolean;
}

const Sentence = memo(function Sentence({ cell, side, forms, on, lit }: { cell: Cell; side: 'source' | 'target'; forms: readonly string[]; on: boolean; lit: boolean }) {
  const { segment, sentence, state } = cell;
  const text: ReactNode = side === 'source'
    ? state === 'stale' ? <Changed from={plainOf(segment!.source)} to={sentence!.plain} /> : state === 'gone' ? <del className={removed}>{plainOf(segment!.source)}</del> : <Marked text={sentence!.text} forms={forms} />
    : segment?.offer ? <Changed from={plainOf(segment.target)} to={plainOf(segment.offer.text)} /> : state === 'gone' ? <del className={removed}>{plainOf(segment!.target)}</del> : segment?.target ? <Marked text={segment.target} forms={forms} /> : null;
  if (text === null) return null;
  const old = side === 'target' && state === 'stale' ? 'underline decoration-dashed decoration-warning underline-offset-4' : '';
  return <><span className={`group/sentence cursor-pointer rounded box-decoration-clone transition-colors ${on ? 'bg-accent-gold/20' : lit ? 'bg-elevated' : ''} ${old}`} data-k={cellKey(cell)} data-side={side} data-state={state} data-on={on || undefined}>{text}</span>{' '}</>;
});

const WORD = /[\p{L}\p{N}’'-]/u;
/** The word under the pointer, or the whole decided one. */
function wordUnder(event: MouseEvent): string {
  const at = document.caretPositionFromPoint?.(event.clientX, event.clientY), node = at?.offsetNode;
  if (!at || node?.nodeType !== Node.TEXT_NODE) return '';
  const term = node.parentElement?.closest('[data-term]');
  if (term) return term.textContent ?? '';
  const text = node.nodeValue ?? '';
  let start = at.offset, end = at.offset;
  while (start > 0 && WORD.test(text[start - 1])) start--;
  while (end < text.length && WORD.test(text[end])) end++;
  return text.slice(start, end).replace(/^[’'-]+|[’'-]+$/g, '');
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function ParallelText({ book, chapter, pending, goTo, wide, working, onGo, onTold, onBeyond }: Props) {
  const { say, locale } = useSay();
  const { translation } = book, writingId = chapter.writing.id;
  const root = useRef<HTMLDivElement>(null), margin = useRef<HTMLDivElement>(null), history = useRef<store.SegmentsReceipt[]>([]);
  const [selected, setSelected] = useState<string | null>(goTo?.key ?? null), [lit, setLit] = useState<string | null>(null), [writing, setWriting] = useState(false);
  const [word, setWord] = useState<WordAt | null>(null), [touched, setTouched] = useState<(WordAt & { key: string }) | null>(null);

  const forms = useMemo(() => ({ source: translation.terms.flatMap((t) => sourceForms(t, translation.source)), target: translation.terms.flatMap((t) => targetForms(t, translation.target)) }), [translation]);
  const rows = useMemo(() => {
    const byBlock = new Map<number, Cell[]>();
    for (const cell of chapter.cells) byBlock.set(cell.block, [...(byBlock.get(cell.block) ?? []), cell]);
    return chapter.blocks.map((block) => { const cells = byBlock.get(block.index) ?? []; return { block, cells, empty: cells.every((c) => c.state === 'empty' || c.state === 'gone') && cells.some((c) => c.state === 'empty') }; });
  }, [chapter]);
  const units = useMemo(() => unitsOf(chapter.blocks), [chapter.blocks]);
  const unitOf = (cell: Cell) => units.find((u) => u.blocks.some((b) => b.index === cell.block))?.n;
  const busy = useMemo(() => new Set(units.find((u) => u.n === working)?.blocks.map((b) => b.index)), [units, working]);
  const live = useMemo(() => chapter.cells.map(cellKey), [chapter.cells]);
  const offers = pending.filter((p) => p.offer);
  const current = selected ? chapter.cells.find((c) => cellKey(c) === selected) : undefined, waiting = pending.find((p) => p.key === selected);

  const select = (key: string | null) => { setSelected(key); setWriting(false); setWord(null); setTouched(null); };
  const show = (key: string, block: ScrollLogicalPosition = 'center') => requestAnimationFrame(() => root.current?.querySelector(`[data-k="${CSS.escape(key)}"]`)?.scrollIntoView({ block, behavior: calm() ? 'auto' : 'smooth' }));
  const [turn, setTurn] = useState(goTo?.turn);
  if (goTo && goTo.turn !== turn) { setTurn(goTo.turn); select(goTo.key); }
  useEffect(() => { if (goTo) { const frame = requestAnimationFrame(() => { root.current?.focus({ preventScroll: true }); root.current?.querySelector(`[data-k="${CSS.escape(goTo.key)}"]`)?.scrollIntoView({ block: 'center' }); }); return () => cancelAnimationFrame(frame); } }, [goTo]);
  /** The next sentence that waits; past the last one, the next chapter's. */
  const move = (step: 1 | -1) => {
    const here = selected ? live.indexOf(selected) : -1, list = step === 1 ? pending : [...pending].reverse();
    const next = here < 0 ? list[0] : list.find((p) => step === 1 ? live.indexOf(p.key) > here : live.indexOf(p.key) < here);
    if (next) { select(next.key); show(next.key); } else if (!onBeyond(step) && list[0]) { select(list[0].key); show(list[0].key); }
  };
  const walk = (step: 1 | -1) => { const next = live[Math.max(0, Math.min(live.length - 1, (selected ? live.indexOf(selected) : -step) + step))]; if (next) { select(next); show(next, 'nearest'); } };

  // ---- Writing to the book -----------------------------------------------------
  const undo = async () => { const last = history.current.pop(); if (last) try { await store.undoSegments(last); onTold({ text: say('tr.undone') }); } catch (error) { toast.error(errorText(error)); } };
  const change = async (work: () => Promise<store.SegmentsReceipt>, told = '') => { const receipt = await saved(work, '', say); if (receipt?.changes.length) { history.current.push(receipt); if (told) onTold({ text: told, undo: () => void undo() }); } };
  const on = (cell: Cell, how: (segment: Segment) => Segment | null, told?: string) => void change(() => store.editSegment(translation.id, writingId, cell.segment!.id, how), told);
  const keep = (cell: Cell) => on(cell, edit.keepOffer, say('tr.kept')), discard = (cell: Cell) => on(cell, edit.dropOffer, say('tr.discarded'));
  const all = (yes: boolean) => void change(() => store.editChapter(translation.id, writingId, (segments) => segments.map((s) => s.offer ? yes ? edit.keepOffer(s) : edit.dropOffer(s) : s)), say(yes ? 'tr.keptAll' : 'tr.discardedAll', { count: offers.length }));
  const stop = () => { setWriting(false); root.current?.focus({ preventScroll: true }); };
  const save = (cell: Cell, text: string) => { stop(); if (text.trim() && text.trim() !== cell.segment?.target) void change(() => store.saveLines(translation.id, writingId, [{ block: cell.block, at: cell.at, source: cell.sentence!.text, text, stage: 'author' }], 'author'), say('tr.sentence.saved')); };
  const settle = (cell: Cell, doubtId: string, option: number | null) => on(cell, (s) => edit.settle(s, doubtId, option), option === null ? undefined : say('tr.sentence.saved'));

  const keys = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
    const key = event.key.toLowerCase(), act = (work: () => void) => { event.preventDefault(); work(); }, option = Number(key) - 1;
    if (key === 'j') act(() => move(1)); else if (key === 'k') act(() => move(-1)); else if (key === 'z') act(() => void undo());
    else if (key === 'arrowright') act(() => walk(1)); else if (key === 'arrowleft') act(() => walk(-1));
    else if (key === 'escape' && selected) act(() => select(null));
    else if (current?.segment?.offer && key === 'a') act(() => keep(current)); else if (current?.segment?.offer && key === 'x') act(() => discard(current));
    else if (current && current.state !== 'gone' && (key === 'e' || (key === 'enter' && event.target === root.current))) act(() => setWriting(true));
    else if (/^[1-3]$/.test(key) && current && waiting?.doubts[0]?.options[option]) act(() => settle(current, waiting.doubts[0].id, option));
  };

  // ---- Touching the text ---------------------------------------------------------
  const touch = (event: MouseEvent) => {
    const target = event.target as HTMLElement, span = target.closest<HTMLElement>('[data-k]');
    if (!span || target.closest('textarea,button') || window.getSelection()?.toString().includes(' ')) return;
    const key = span.dataset.k!, found = wordUnder(event), at: WordAt = { word: found, side: span.dataset.side === 'source' ? 'source' : 'target' };
    if (key !== selected) select(key);
    setTouched(found.length > 1 ? { ...at, key } : null);
    setWord(found.length > 1 && (target.closest('[data-term]') || event.detail === 2) ? at : null);
  };
  const hover = (event: MouseEvent) => { const key = (event.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k ?? null; if (key !== lit) setLit(key); };
  const closeWord = () => { setWord(null); root.current?.focus({ preventScroll: true }); };

  // ---- The notes, each at its height -------------------------------------------------
  const shown: readonly Pending[] = current && !waiting ? [...pending, { key: selected!, cell: current, stale: false, doubts: [], findings: [] }] : pending;
  const names = shown.map((p) => p.key).join(' ');
  useLayoutEffect(() => {
    const host = margin.current, area = root.current;
    if (!host || !area || !wide) return;
    const place = () => {
      const top = host.getBoundingClientRect().top, notes = [...host.querySelectorAll<HTMLElement>(':scope > [data-for]')].map((node) => {
        const key = CSS.escape(node.dataset.for!), anchor = area.querySelector(`[data-side="target"][data-k="${key}"]`) ?? area.querySelector(`[data-book] [data-k="${key}"]`);
        return { node, want: anchor ? (anchor.getClientRects()[0] ?? anchor.getBoundingClientRect()).top - top + 4 : 0, height: node.offsetHeight, y: 0 };
      }).sort((a, b) => a.want - b.want);
      if (!notes.length) return;
      const pinned = Math.max(0, notes.findIndex((n) => n.node.dataset.for === selected));
      notes[pinned].y = Math.max(0, notes[pinned].want);
      for (let i = pinned + 1; i < notes.length; i++) notes[i].y = Math.max(notes[i].want, notes[i - 1].y + notes[i - 1].height + 8);
      for (let i = pinned - 1; i >= 0; i--) notes[i].y = Math.min(notes[i].want, notes[i + 1].y - notes[i].height - 8);
      if (notes[0].y < 0) { let floor = 0; for (const note of notes) { note.y = Math.max(note.y, floor); floor = note.y + note.height + 8; } }
      for (const { node, y } of notes) node.style.top = `${Math.round(y)}px`;
      host.style.minHeight = `${Math.max(...notes.map((n) => n.y + n.height)) + 16}px`;
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(area.querySelector('[data-book]')!);
    for (const node of host.children) watch.observe(node);
    return () => watch.disconnect();
  }, [names, selected, wide, writing, chapter]);

  const note = (item: Pending) => {
    const { cell } = item, n = unitOf(cell);
    return <Note key={item.key} item={item} open={item.key === selected} touched={touched?.key === item.key ? touched.word : ''}
      onOpen={() => select(item.key)} onKeep={() => keep(cell)} onDiscard={() => discard(cell)} onFine={() => on(cell, (s) => edit.accept(s, cell.sentence!.text))} onRemove={() => on(cell, () => null, say('tr.text.goneRemoved'))}
      onRun={(kind) => void runner.start({ translationId: translation.id, writingIds: [writingId], kind, units: n === undefined ? [] : [n] })}
      onOption={(doubt, option) => settle(cell, doubt.id, option)} onAllow={(finding) => on(cell, (s) => edit.allow(s, allowKey(finding)))}
      onWrite={() => setWriting(true)} onRestore={(text) => on(cell, (s) => edit.write(s, { text, stage: 'author', by: 'author' }), say('tr.sentence.saved'))}
      onOther={async (wish) => { const doubt = await alternativesFor(book, writingId, cell.segment!.id, wish, { ask: runner.ask ?? modelFor(book.project.id), locale }); if (doubt) await change(() => store.editSegment(translation.id, writingId, cell.segment!.id, (s) => edit.ask(s, doubt))); }}
      onWhere={() => setWord(touched)} />;
  };

  return (
    <div className="space-y-3 outline-none" ref={root} tabIndex={-1} onKeyDown={keys} data-testid="tr-text" data-wide={wide || undefined} aria-label={chapter.writing.title} role="region">
      {offers.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-accent-gold/40 bg-accent-gold/10 px-3 py-2 text-sm text-text-primary"><span className="min-w-0 flex-1 basis-40">{say('tr.count.offers', { count: offers.length })}</span>
          <button type="button" className={small} onClick={() => all(true)}>{say('tr.keepAll', { count: offers.length })}</button>
          <button type="button" className={small} onClick={() => all(false)}>{say('tr.discardAll', { count: offers.length })}</button></div>
      )}
      <div className={wide ? 'grid grid-cols-[minmax(0,1fr)_16rem] items-start gap-4' : ''}>
        <div className={`${card} @container overflow-hidden py-3 font-serif text-[15px] leading-7 text-text-primary`} data-book="" onClick={touch} onMouseOver={hover} onMouseLeave={() => setLit(null)}>
          {rows.map(({ block, cells, empty }, i) => {
            const editing = writing && current?.block === block.index, note = block.role === 'note' || block.role === 'kicker';
            const size = block.role === 'title' ? 'text-lg font-semibold' : /^H[1-4]$/.test(block.tag) ? 'pt-4 text-base font-semibold' : note ? 'text-sm text-text-muted' : '';
            return (
              <div key={block.index} data-testid="tr-row" data-working={busy.has(block.index) || undefined} className={`grid grid-cols-1 @xl:grid-cols-2 ${size} ${block.scene && block.ruled ? 'mt-4 border-t border-border pt-4' : ''}`}>
                <div className="min-w-0 break-words px-4 pt-2 text-sm leading-6 text-text-dim @xl:border-r @xl:border-border @xl:px-6 @xl:py-1.5 @xl:text-[1em] @xl:leading-[inherit] @xl:text-text-primary" lang={translation.source}>{cells.map((cell) => <Sentence key={cellKey(cell)} cell={cell} side="source" forms={forms.source} on={cellKey(cell) === selected} lit={cellKey(cell) === lit} />)}</div>
                <div className={`min-w-0 break-words px-4 pb-2 @xl:px-6 @xl:py-1.5 ${busy.has(block.index) ? 'animate-pulse bg-accent-gold/5' : ''}`} lang={translation.target}>
                  {empty && !editing ? <span className={`block h-full min-h-7 cursor-pointer rounded font-sans text-xs leading-7 text-text-dim hover:bg-elevated ${cells.some((c) => cellKey(c) === selected) ? 'bg-accent-gold/20' : ''}`} data-testid="tr-empty" data-k={cellKey(cells.find((c) => c.state === 'empty')!)} data-side="target">{rows[i - 1]?.empty ? '' : say('tr.text.empty')}</span>
                    : cells.map((cell) => editing && cell === current ? <Writer key={cellKey(cell)} cell={cell} onSave={(text) => save(cell, text)} onCancel={stop} />
                      : <Sentence key={cellKey(cell)} cell={cell} side="target" forms={forms.target} on={cellKey(cell) === selected} lit={cellKey(cell) === lit} />)}
                </div>
              </div>
            );
          })}
        </div>
        {wide && <div className="relative min-w-0 [&>*]:absolute [&>*]:inset-x-0" ref={margin}>{shown.map(note)}</div>}
      </div>
      {!wide && current && <div className="sticky bottom-2 z-10 mx-auto max-h-[46vh] max-w-xl overflow-y-auto rounded-lg shadow-lg shadow-black/30">{note(waiting ?? shown.at(-1)!)}</div>}
      {word && <WordCard key={`${word.side}:${word.word}`} at={word} book={book} onClose={closeWord} onGo={(id, key) => { setWord(null); if (id === writingId) { select(key); show(key); } else onGo(id, key); }} />}
    </div>
  );
}

function Writer({ cell, onSave, onCancel }: { cell: Cell; onSave: (text: string) => void; onCancel: () => void }) {
  const { say } = useSay();
  const [text, setText] = useState(cell.segment?.offer?.text ?? cell.segment?.target ?? ''), area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const node = area.current!; node.focus(); node.setSelectionRange(node.value.length, node.value.length); }, []);
  return (
    <span className="my-1 block space-y-2" data-testid="tr-writer">
      <textarea ref={area} className={`${field} block w-full resize-none font-serif !text-[15px] leading-7 field-sizing-content`} value={text} rows={1} spellCheck aria-label={say('tr.sentence.write')} title={say('tr.sentence.format')} onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } else if (e.key === 'Enter') { e.preventDefault(); onSave(text); } }} />
      <span className="flex gap-2 font-sans"><button type="button" className={`${primary} !px-2 !py-1 !text-xs`} onClick={() => onSave(text)}>{say('tr.sentence.save')}</button><button type="button" className={small} onClick={onCancel}>{say('tr.cancel')}</button></span>
    </span>
  );
}
