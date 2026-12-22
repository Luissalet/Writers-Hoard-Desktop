// The plan, line by line. A title is written where it stands: Enter goes on to
// the next line, Tab hangs it from the one above, Shift+Tab takes it back out.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, CornerDownRight, GripVertical, Link2, PenLine, Pencil, Plus, Trash2, Waypoints } from 'lucide-react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { OutlineBeat } from '../types';
import type { Scene } from '@/engines/dialog-scene/types';
import type { Writing } from '@/types';
import { BEAT_LEVEL_LABEL, BEAT_STATUS_CONFIG } from '../types';
import BeatEditor from './BeatEditor';
import { ConfirmDialog } from '@/engines/_shared';
import EmptyState from '@/components/common/EmptyState';
import { useTranslation } from '@/i18n/useTranslation';
import { toast } from '@/components/common/toast';
import { beatNeedsChapter, writeChapterForBeat } from '../beatToChapter';
import { usePaneNavigate } from '@/engines/_shared/usePaneNavigate';
import { levelsInside, orderMoved, orderWithNew, readingOrder, stepIn, stepOut, type Step } from '../tree';

/** One line that can be dragged by its grip, and only by it: the rest of it is for reading and writing. */
function Row({ id, level, focused, elementRef, children }: { id: string; level: OutlineBeat['level']; focused: boolean; elementRef: (node: HTMLDivElement | null) => void; children: (grip: React.ButtonHTMLAttributes<HTMLButtonElement> & { ref: (node: HTMLElement | null) => void }) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return <div ref={node => { setNodeRef(node); elementRef(node); }} tabIndex={-1} aria-current={focused ? 'true' : undefined} data-level={level} className="wh-beat"
    style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? .4 : undefined }}>
    {children({ ...attributes, ...listeners, ref: setActivatorNodeRef })}
  </div>;
}

interface BeatListProps {
  beats: OutlineBeat[];
  /** Owning outline and project, given and not read from `beats[0]`: an empty outline has no first beat. */
  outlineId: string;
  projectId: string;
  /** Adds it and gives back its id, so the writing can go on in it. */
  onAddBeat: (beat: Omit<OutlineBeat, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onUpdateBeat: (beatId: string, changes: Partial<OutlineBeat>) => Promise<unknown> | void;
  onDeleteBeat: (beatId: string) => Promise<unknown> | void;
  /** Keeps the order of the WHOLE outline, from top to bottom. */
  onReorder: (orderedIds: string[]) => Promise<unknown> | void;
  scenes?: Scene[];
  writings?: Writing[];
  /** Beat selected by a stable `?beat=` deep link. */
  focusedBeatId?: string;
}

/** The line being written. `fresh` is one that was just opened and goes away if nothing is put in it. */
interface Line { id: string; value: string; fresh: boolean }

export default function BeatList({ beats, outlineId, projectId, onAddBeat, onUpdateBeat, onDeleteBeat, onReorder, scenes = [], writings = [], focusedBeatId }: BeatListProps) {
  const { t, locale } = useTranslation();
  const navigateTo = usePaneNavigate();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [line, setLine] = useState<Line | null>(null);
  const [editingBeat, setEditingBeat] = useState<OutlineBeat | null>(null);
  const [pendingDeleteBeat, setPendingDeleteBeat] = useState<OutlineBeat | null>(null);
  // By id, so two rows cannot look busy at once and a second press on the same one is refused.
  const [writingBeatId, setWritingBeatId] = useState<string | null>(null);
  const liveWritingIds = useMemo(() => new Set(writings.map(writing => writing.id)), [writings]);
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

  const open = async (level: OutlineBeat['level'], parentId?: string, under?: { id: string; inside: boolean }) => {
    if (adding.current) return;
    adding.current = true;
    try {
      const id = await onAddBeat({ outlineId, projectId, parentId, level, order: beats.reduce((max, beat) => Math.max(max, beat.order), -1) + 1, title: t('outline.beat.defaultTitle'), description: '', status: 'empty' });
      if (under) await onReorder(orderWithNew(beats, under.id, id, under.inside));
      if (parentId) setFolded(current => { if (!current.has(parentId)) return current; const next = new Set(current); next.delete(parentId); return next; });
      setLine({ id, value: '', fresh: true });
    } finally { adding.current = false; }
  };

  const openInside = async (beat: OutlineBeat, under: { id: string; inside: boolean }) => {
    const { own, inside } = levelsInside(beats, beat.id);
    if (own !== beat.level) await onUpdateBeat(beat.id, { level: own });
    await open(inside, beat.id, under);
  };

  /** Keeps what was written; an empty new line is taken back. True when the line is still there. */
  const keep = async (beat: OutlineBeat): Promise<boolean> => {
    if (!line || line.id !== beat.id) return true;
    const title = line.value.trim();
    if (!title && line.fresh) { await onDeleteBeat(beat.id); return false; }
    if (title && title !== beat.title) await onUpdateBeat(beat.id, { title });
    return true;
  };
  const move = async (step: Step | null) => {
    if (!step) return;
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
      if (line.value.trim()) { void keep(beat); setLine({ ...line, fresh: false }); }
      if (step.moves[0].changes.parentId) setFolded(current => { const next = new Set(current); next.delete(step.moves[0].changes.parentId!); return next; });
      void move(step);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const next = rows[at + (event.key === 'ArrowDown' ? 1 : -1)]?.beat;
      if (!next) return;
      event.preventDefault();
      void keep(beat);
      setLine({ id: next.id, value: next.title, fresh: false });
    }
  };

  const writeBeat = async (beat: OutlineBeat) => {
    if (writingBeatId) return;
    setWritingBeatId(beat.id);
    try {
      const created = await writeChapterForBeat(beat);
      // The list comes from the parent's hook, which does not know this wrote anything.
      await onUpdateBeat(beat.id, { linkedWritingId: created.writingId });
      toast.success(t('outline.beat.chapterCreated').replace('{title}', created.title));
      navigateTo(`/project/${encodeURIComponent(projectId)}/writings?writing=${encodeURIComponent(created.writingId)}`);
    } catch (error) {
      console.error('[outline] the chapter for this beat could not be created', error);
      toast.error(t('outline.beat.chapterFailed'));
    } finally { setWritingBeatId(null); }
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const order = over && orderMoved(beats, String(active.id), String(over.id));
    if (order) void onReorder(order);
  };

  const links = (beat: OutlineBeat) => {
    const scene = beat.linkedSceneId && scenes.find(row => row.id === beat.linkedSceneId), writing = beat.linkedWritingId ? writings.find(row => row.id === beat.linkedWritingId) : undefined;
    const target = beat.wordTarget && beat.wordTarget > 0 ? beat.wordTarget : 0, written = writing?.wordCount ?? 0;
    const opens = (name: string) => t('outline.beat.openLinked').replace('{name}', name);
    return <>
      {scene && <button type="button" className="wh-beat-link" aria-label={opens(scene.title)} title={opens(scene.title)} onClick={() => navigateTo(`/project/${encodeURIComponent(projectId)}/dialog-scene?entity=${encodeURIComponent(scene.id)}`)}><Link2 size={12} aria-hidden="true" />{scene.sceneNumber ?? '?'}</button>}
      {(writing || target > 0) && <button type="button" className="wh-beat-link" disabled={!writing} aria-label={writing ? opens(writing.title) : t('outline.beat.wordTarget')}
        title={[writing && opens(writing.title), `${written.toLocaleString(locale)}${target ? `/${target.toLocaleString(locale)}` : ''} ${t('writings.words')}`].filter(Boolean).join('\n')}
        onClick={() => writing && navigateTo(`/project/${encodeURIComponent(projectId)}/writings?writing=${encodeURIComponent(writing.id)}`)}><PenLine size={12} aria-hidden="true" />{written.toLocaleString(locale)}{target > 0 && `/${target.toLocaleString(locale)}`}</button>}
    </>;
  };

  const first = () => void open(beats.some(beat => beat.level === 'act' && !beat.parentId) ? 'act' : 'beat');

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="h-btn h-btn-1" onClick={first}><Plus size={14} aria-hidden="true" />{t('outline.addBeat')}</button>
        {line && <span className="wh-beat-keys">{t('outline.beat.keys')}</span>}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<Waypoints size={32} />} title={t('outline.noBeats.title')} message={t('outline.noBeats.message')} action={{ label: t('outline.addBeat'), onClick: first }} />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={rows.map(row => row.beat.id)} strategy={verticalListSortingStrategy}>
            <div className="wh-beats" data-testid="outline-beats">
              {rows.map(({ beat, depth, inside }) => <Row key={beat.id} id={beat.id} level={beat.level} focused={focusedBeatId === beat.id} elementRef={node => { if (node) rowRefs.current.set(beat.id, node); else rowRefs.current.delete(beat.id); }}>
                {grip => <>
                  <span className="wh-beat-at" title={beat.storyPosition === undefined ? undefined : t('outline.beat.storyPosition').replace('{pct}', String(beat.storyPosition))}>{beat.storyPosition === undefined ? '' : `${beat.storyPosition} %`}</span>
                  <span style={{ width: depth * 20 }} className="flex-none" />
                  {inside > 0
                    ? <button type="button" className="wh-beat-fold" aria-expanded={!folded.has(beat.id)} title={t(folded.has(beat.id) ? 'common.expand' : 'common.collapse')} aria-label={t(folded.has(beat.id) ? 'common.expand' : 'common.collapse')} onClick={() => fold(beat.id)}>{folded.has(beat.id) ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}</button>
                    : <span className="wh-beat-fold" />}
                  <button type="button" {...grip} className="wh-beat-grip" title={t('outline.beat.dragHint')} aria-label={t('outline.beat.dragHint')}><GripVertical size={14} aria-hidden="true" /></button>
                  {beat.color && <i className="wh-beat-dot" style={{ background: beat.color }} />}
                  <div className="wh-beat-text">
                    <span className="sr-only">{t(BEAT_LEVEL_LABEL[beat.level])}</span>
                    {line?.id === beat.id
                      ? <input autoFocus className="wh-beat-title" value={line.value} placeholder={line.fresh ? beat.title : undefined} aria-label={t('outline.beat.name')} onChange={event => setLine({ ...line, value: event.target.value })}
                          onKeyDown={event => onKey(event, beat)} onBlur={() => { void keep(beat); setLine(current => current?.id === beat.id ? null : current); }} />
                      : <button type="button" className="wh-beat-title" title={t(BEAT_LEVEL_LABEL[beat.level])} onClick={() => setLine({ id: beat.id, value: beat.title, fresh: false })}>{beat.title}</button>}
                    {beat.description && line?.id !== beat.id && <p title={beat.description}>{beat.description}</p>}
                  </div>
                  <span className="wh-beat-acts">
                    {beatNeedsChapter(beat, liveWritingIds) && <button type="button" className="h-btn h-btn-0 h-btn-i" disabled={writingBeatId !== null} title={t('outline.beat.writeChapter')} aria-label={t('outline.beat.writeChapter')} onClick={() => void writeBeat(beat)}><PenLine size={14} aria-hidden="true" /></button>}
                    <button type="button" className="h-btn h-btn-0 h-btn-i" title={t('outline.beat.addInside')} aria-label={t('outline.beat.addInside')} onClick={() => { const last = rows.filter(row => row.beat.parentId === beat.id).at(-1)?.beat; void openInside(beat, last ? { id: last.id, inside: false } : { id: beat.id, inside: true }); }}><CornerDownRight size={14} aria-hidden="true" /></button>
                    <button type="button" className="h-btn h-btn-0 h-btn-i" title={t('common.edit')} aria-label={t('common.edit')} onClick={() => setEditingBeat(beat)}><Pencil size={14} aria-hidden="true" /></button>
                    <button type="button" className="h-btn h-btn-0 h-btn-i h-btn-x" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => setPendingDeleteBeat(beat)}><Trash2 size={14} aria-hidden="true" /></button>
                  </span>
                  <span className="wh-beat-links">{links(beat)}</span>
                  <select className="wh-beat-state" data-state={beat.status} aria-label={`${t('outline.beat.status')}: ${beat.title}`} value={beat.status} onChange={event => void onUpdateBeat(beat.id, { status: event.target.value as OutlineBeat['status'] })}>
                    {(Object.keys(BEAT_STATUS_CONFIG) as OutlineBeat['status'][]).map(status => <option key={status} value={status}>{t(BEAT_STATUS_CONFIG[status].labelKey)}</option>)}
                  </select>
                </>}
              </Row>)}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {editingBeat && <BeatEditor beat={editingBeat} onSave={changes => { void onUpdateBeat(editingBeat.id, changes); }} onClose={() => setEditingBeat(null)} scenes={scenes} siblings={beats} writings={writings} />}
      <ConfirmDialog open={pendingDeleteBeat !== null} destructive message={t('outline.beat.deleteConfirm').replace('{name}', pendingDeleteBeat?.title ?? '')}
        onConfirm={() => { if (pendingDeleteBeat) void onDeleteBeat(pendingDeleteBeat.id); setPendingDeleteBeat(null); }} onCancel={() => setPendingDeleteBeat(null)} />
    </div>
  );
}
