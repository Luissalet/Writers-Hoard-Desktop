// The plan line by line. A title is written where it stands: Enter goes on to
// the next line, Tab hangs it from the one above, Shift+Tab takes it back out.
// The rows, their badges and their buttons are those of BeatList.

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { ChevronDown, ChevronRight, CornerDownRight, GripVertical } from 'lucide-react';
import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslation } from '@/i18n/useTranslation';
import { BEAT_LEVEL_LABEL, type OutlineBeat } from '../types';
import { levelsInside, orderMoved, orderWithNew, readingOrder, stepIn, stepOut, type Step } from '../tree';

export interface BeatLinesHandle { add: () => void }
interface Props {
  ref?: Ref<BeatLinesHandle>;
  beats: OutlineBeat[];
  outlineId: string;
  projectId: string;
  focusedBeatId?: string;
  sensors: ComponentProps<typeof DndContext>['sensors'];
  badges: (beat: OutlineBeat) => ReactNode;
  actions: (beat: OutlineBeat, more?: ReactNode) => ReactNode;
  onAddBeat: (beat: Omit<OutlineBeat, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onUpdateBeat: (beatId: string, changes: Partial<OutlineBeat>) => Promise<unknown> | void;
  onDeleteBeat: (beatId: string) => Promise<unknown> | void;
  onReorder: (orderedIds: string[]) => Promise<unknown> | void;
}

/** One line, dragged by its grip and only by it: the rest is for reading and writing. */
function Row({ id, depth, focused, elementRef, children }: { id: string; depth: number; focused: boolean; elementRef: (node: HTMLDivElement | null) => void; children: (grip: React.ButtonHTMLAttributes<HTMLButtonElement> & { ref: (node: HTMLElement | null) => void }) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={node => { setNodeRef(node); elementRef(node); }} tabIndex={-1} aria-current={focused ? 'true' : undefined} data-testid="outline-line" data-depth={depth}
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.4 : 1, paddingLeft: `${12 + depth * 16}px` }}
      className={`group flex flex-wrap items-center gap-2 rounded-lg border py-1.5 pr-3 outline-none transition sm:flex-nowrap ${focused ? 'border-accent-gold bg-accent-gold/10 ring-2 ring-inset ring-accent-gold/60' : 'border-transparent hover:border-border hover:bg-surface/80'}`}>
      {children({ ...attributes, ...listeners, ref: setActivatorNodeRef })}
    </div>
  );
}

/** The line being written. `fresh` is one that was just opened and goes away if nothing is put in it. */
interface Line { id: string; value: string; fresh: boolean }

export default function BeatLines({ ref, beats, outlineId, projectId, focusedBeatId, sensors, badges, actions, onAddBeat, onUpdateBeat, onDeleteBeat, onReorder }: Props) {
  const { t } = useTranslation();
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [line, setLine] = useState<Line | null>(null);
  const rows = useMemo(() => readingOrder(beats, folded), [beats, folded]);
  const rowRefs = useRef(new Map<string, HTMLDivElement>()), arrived = useRef<string | null>(null), adding = useRef(false);

  // A beat somebody links to is shown, whatever was folded over it.
  useEffect(() => {
    if (!focusedBeatId) { arrived.current = null; return; }
    if (arrived.current === focusedBeatId || !beats.some(beat => beat.id === focusedBeatId)) return;
    const row = rowRefs.current.get(focusedBeatId);
    if (!row) { setFolded(new Set()); return; }
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.focus({ preventScroll: true });
    arrived.current = focusedBeatId;
  }, [beats, focusedBeatId, rows]);

  const fold = (id: string) => setFolded(current => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const unfold = (id: string) => setFolded(current => { if (!current.has(id)) return current; const next = new Set(current); next.delete(id); return next; });

  const open = async (level: OutlineBeat['level'], parentId?: string, under?: { id: string; inside: boolean }) => {
    if (adding.current) return;
    adding.current = true;
    try {
      const id = await onAddBeat({ outlineId, projectId, parentId, level, order: beats.reduce((max, beat) => Math.max(max, beat.order), -1) + 1, title: t('outline.beat.defaultTitle'), description: '', status: 'empty' });
      if (under) await onReorder(orderWithNew(beats, under.id, id, under.inside));
      if (parentId) unfold(parentId);
      setLine({ id, value: '', fresh: true });
    } finally { adding.current = false; }
  };
  useImperativeHandle(ref, () => ({ add: () => void open(beats.some(beat => beat.level === 'act' && !beat.parentId) ? 'act' : 'beat') }));

  const openInside = async (beat: OutlineBeat, under: { id: string; inside: boolean }) => {
    const { own, inside } = levelsInside(beats, beat.id);
    if (own !== beat.level) await onUpdateBeat(beat.id, { level: own });
    await open(inside, beat.id, under);
  };

  /** Keeps what was written; an empty new line is taken back. */
  const keep = async (beat: OutlineBeat): Promise<void> => {
    if (!line || line.id !== beat.id) return;
    const title = line.value.trim();
    if (!title && line.fresh) await onDeleteBeat(beat.id);
    else if (title && title !== beat.title) await onUpdateBeat(beat.id, { title });
  };
  const move = async (step: Step) => {
    for (const { id, changes } of step.moves) await onUpdateBeat(id, changes);
    await onReorder(step.order);
  };

  const onKey = (event: React.KeyboardEvent<HTMLInputElement>, beat: OutlineBeat) => {
    if (event.nativeEvent.isComposing || !line) return;
    const at = rows.findIndex(row => row.beat.id === beat.id);
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      // What was typed in a new line is kept; an old one goes back to what it said.
      if (line.fresh) void keep(beat);
      setLine(null);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!line.value.trim()) { setLine(null); if (line.fresh) void onDeleteBeat(beat.id); return; }
      const inside = rows[at].inside > 0 && !folded.has(beat.id);
      void keep(beat).then(() => inside ? openInside(beat, { id: beat.id, inside: true }) : open(beat.level, beat.parentId, { id: beat.id, inside: false }));
    } else if (event.key === 'Tab') {
      const step = event.shiftKey ? stepOut(beats, beat.id) : stepIn(beats, beat.id);
      if (!step) return;
      event.preventDefault();
      const typed = !!line.value.trim();
      if (typed) setLine({ ...line, fresh: false });
      const parentId = step.moves[0].changes.parentId;
      if (parentId) unfold(parentId);
      void (typed ? keep(beat) : Promise.resolve()).then(() => move(step));
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const next = rows[at + (event.key === 'ArrowDown' ? 1 : -1)]?.beat;
      if (!next) return;
      event.preventDefault();
      void keep(beat);
      setLine({ id: next.id, value: next.title, fresh: false });
    }
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const order = over && orderMoved(beats, String(active.id), String(over.id));
    if (order) void onReorder(order);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={rows.map(row => row.beat.id)} strategy={verticalListSortingStrategy}>
        <div className="divide-y divide-border/50" data-testid="outline-lines">
          {rows.map(({ beat, depth, inside }) => (
            <Row key={beat.id} id={beat.id} depth={depth} focused={focusedBeatId === beat.id} elementRef={node => { if (node) rowRefs.current.set(beat.id, node); else rowRefs.current.delete(beat.id); }}>
              {grip => <>
                {inside > 0
                  ? <button type="button" aria-expanded={!folded.has(beat.id)} onClick={() => fold(beat.id)} title={t(folded.has(beat.id) ? 'common.expand' : 'common.collapse')} className="text-text-dim hover:text-text-primary transition">{folded.has(beat.id) ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</button>
                  : <div className="w-4 shrink-0" />}
                <button type="button" {...grip} title={t('outline.beat.dragHint')} aria-label={t('outline.beat.dragHint')} className="text-text-dim opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition cursor-grab active:cursor-grabbing touch-none"><GripVertical size={14} /></button>
                <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: beat.color || '#c4973b' }} />
                <span className="text-xs font-medium text-text-dim uppercase w-12 shrink-0">{t(BEAT_LEVEL_LABEL[beat.level])}</span>
                <div className="min-w-32 flex-1">
                  {line?.id === beat.id
                    ? <input autoFocus value={line.value} placeholder={line.fresh ? beat.title : undefined} aria-label={t('outline.beat.name')} title={t('outline.beat.keys')} onChange={event => setLine({ ...line, value: event.target.value })}
                        onKeyDown={event => onKey(event, beat)} onBlur={() => { void keep(beat); setLine(current => current?.id === beat.id ? null : current); }}
                        className="w-full rounded border border-border bg-elevated px-2 py-0.5 font-medium text-text-primary outline-none" />
                    : <button type="button" onClick={() => setLine({ id: beat.id, value: beat.title, fresh: false })} className="block w-full cursor-text truncate rounded border border-transparent px-2 py-0.5 text-left font-medium text-text-primary hover:border-border">{beat.title}</button>}
                  {beat.description && line?.id !== beat.id && <div className="px-2 text-xs text-text-dim line-clamp-1">{beat.description}</div>}
                </div>
                {badges(beat)}
                {actions(beat, <button type="button" title={t('outline.beat.addInside')} aria-label={t('outline.beat.addInside')} className="p-1.5 hover:bg-accent-gold/10 rounded text-text-muted hover:text-accent-gold transition"
                  onClick={() => { const last = rows.filter(row => row.beat.parentId === beat.id).at(-1)?.beat; void openInside(beat, last ? { id: last.id, inside: false } : { id: beat.id, inside: true }); }}><CornerDownRight size={14} /></button>)}
              </>}
            </Row>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
