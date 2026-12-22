import {useWorldEraScope} from '@/services/worldEras/hooks';
import type {BannerCatalogContext,BannerIntent} from '../bannerStyles';
import { useState, useRef, useMemo, useCallback, useEffect, useLayoutEffect, useId } from 'react';
import { ZoomIn, ZoomOut, Minimize2, Link2, Trash2, Edit3, X, Calendar, Type, ChevronLeft, ChevronRight, ArrowRightLeft, Globe, Copy } from 'lucide-react';
import { useEnginePane } from '@/engines/_shared/EnginePaneContext';
import { registerTimelineViewport, timelineFitScale, type TimelineViewportState } from '../viewport';
import { motion, AnimatePresence } from 'framer-motion';
import type { Timeline, TimelineEvent, TimelineConnection, TimelineEventType, DateMode } from '@/types';
import { generateId } from '@/utils/idGenerator';
import { useTranslation } from '@/i18n/useTranslation';
import Modal from '@/components/common/Modal';
import ColorPicker from '@/components/common/ColorPicker';
import { validateTimelineDates } from '../dateValidation';
import { WorldDateField } from './WorldDateField';
import { useWorldCalendar, worldDateText } from '../useWorldCalendar';
import { readWorldForm, worldEventKey, worldEventLabel } from '../worldEventForm';
import { formatWorldDate, toDayNumber, validateWorldRange, type WorldCalendar } from '../worldCalendar';
import { compactTimelineLabel, eventWithinYearRange, saveTimelineSettings } from '../timelineSettings';
import { emptyEventDetails, editEventDetails, eventDetailFields, safeEventImage } from '../eventDetails';
import { realEventTimeKey, timelineEventLabel, validateEventClock } from '../eventClock';
import EventDetailsFields, { EventDetailsPreview, EventIcon } from './EventDetailsFields';
import { useDeepLinkParam } from '@/engines/_shared';

const DAY_MS = 86_400_000;

/**
 * An event as the view draws it: a world-dated event carries its live label
 * (the calendar may have been renamed since it was saved) and its day number.
 * Never written back — edits go through ids and explicit changes.
 */
type ViewEvent = TimelineEvent & { worldKey?: number | null; displayDate?: string };

function toViewEvents(events: TimelineEvent[], calendarFor: (id: string) => WorldCalendar | null, timelines: Timeline[], locale: string): ViewEvent[] {
  return events.map(evt => {
    const calendar = calendarFor(evt.timelineId);
    return { ...evt, ...(evt.dateMode === 'world' ? { date: worldEventLabel(evt, calendar), worldKey: worldEventKey(evt, calendar) } : {}), displayDate: compactTimelineLabel(evt, calendar, timelines.find(timeline => timeline.id === evt.timelineId)?.displayPrecision, locale) };
  });
}
import { useCodexEntries } from '@/engines/codex/hooks';
import { isManuscriptEventId, MANUSCRIPT_LANE_ID } from '@/engines/writings/chapterWorldDate';
import { isTravelLaneId, writingIdOfTimelineEvent } from '@/engines/writings/continuity/timelineLanes';

// ============================================
// Swim-Lane Timeline View
// Renders multiple timelines as horizontal lanes with events,
// ranges as bars, milestones as diamonds, and curved connections.
// ============================================

interface SwimLaneViewProps {
  banners?:BannerCatalogContext;
  projectId: string;
  timelines: Timeline[];
  events: TimelineEvent[];
  connections: TimelineConnection[];
  onAddEvent: (event: TimelineEvent,intent?:BannerIntent) => void | Promise<void>;
  onEditEvent: (id: string, changes: Partial<TimelineEvent>,baseline?:TimelineEvent,intent?:BannerIntent) => void | Promise<void>;
  onDeleteEvent: (id: string) => void;
  onAddConnection: (conn: TimelineConnection) => void | Promise<void>;
  onEditConnection: (id: string, changes: Partial<TimelineConnection>) => void | Promise<void>;
  onDeleteConnection: (id: string) => void;
  onEditTimeline: (id: string, changes: Partial<Timeline>) => void | Promise<void>;
  /** Dated chapters as a read-only lane; a click opens the chapter. */
  manuscript?: { lane: Timeline; events: TimelineEvent[]; onOpen: (writingId: string) => void; extraLanes?: Timeline[] };
  /** Tags already used in the project, offered in the event form. */
  tagSuggestions?: string[];
  /**
   * Every event when `events` is filtered: new events are numbered after all of
   * them, and reordering is locked, since a lane shown in part cannot be
   * renumbered without moving the events it hides.
   */
  unfilteredEvents?: TimelineEvent[];
}

type ConnectionWrite =
  | { kind: 'create'; connection: TimelineConnection }
  | { kind: 'update'; id: string; changes: Partial<TimelineConnection> };

// Layout constants
const LANE_HEIGHT = 120;
const LANE_PADDING = 16;
const LANE_LABEL_WIDTH = 160;
const EVENT_SPACING = 160;
const EVENT_RADIUS = 20;
/** A point with no picture of its own is a dot; the hand still finds it a finger wide. */
const POINT_RADIUS = 7;
const RANGE_HEIGHT = 36;
const MILESTONE_SIZE = 16;
const TOP_PADDING = 40;
// Vertical offset between events that share the same X within a lane.
// Stacking keeps circles visible; labels may overlap when stacks are tall.
const STACK_SPACING = 32;

// ── Helpers ──

function getEventsForTimeline(events: TimelineEvent[], timelineId: string): TimelineEvent[] {
  return events.filter(e => e.timelineId === timelineId).sort((a, b) => a.order - b.order);
}

/** One past the highest `order` in the lane — never the row count, which
 *  collides with an existing event as soon as the lane has had a deletion. */
function nextOrderInLane(events: TimelineEvent[], timelineId: string): number {
  return events.reduce(
    (max, e) => (e.timelineId === timelineId ? Math.max(max, e.order) : max),
    -1,
  ) + 1;
}

function getLaneY(laneIndex: number): number {
  return TOP_PADDING + laneIndex * LANE_HEIGHT + LANE_HEIGHT / 2;
}

/** Parse a date key from an event for chronological positioning.
 *  Returns a timestamp for calendar events, null for text-only. */
function getEventTimeKey(evt: ViewEvent): number | null {
  if (evt.dateMode === 'world') return typeof evt.worldKey === 'number' ? evt.worldKey * DAY_MS : null;
  if (evt.dateMode === 'calendar') return realEventTimeKey(evt);
  return null;
}

/**
 * Build a shared time axis so events at the same date align vertically
 * across all lanes. Calendar events are placed on a proportional axis,
 * text-only events are interleaved by their manual order within each lane.
 *
 * When two or more events in the same lane share the same X position
 * (same calendar timestamp, or same manual slot), their Y values are
 * fanned around the lane center using `STACK_SPACING` so they don't
 * overlap. Within a stack, events are ordered top→bottom by their
 * `order` field (ascending).
 */
function buildEventPositions(
  timelines: Timeline[],
  events: TimelineEvent[], boundaries: number[] = []
): { positions: Map<string, { x: number; y: number; laneIdx: number; evtIdx: number }>; totalWidth: number } {
  const map = new Map<string, { x: number; y: number; laneIdx: number; evtIdx: number }>();
  const START_X = LANE_LABEL_WIDTH + 60;

  // 1. Collect all unique calendar timestamps across ALL timelines
  const allTimestamps = new Set<number>();
  boundaries.forEach(value => allTimestamps.add(value));
  events.forEach(evt => {
    const t = getEventTimeKey(evt);
    if (t !== null) allTimestamps.add(t);
  });

  const sortedTimestamps = [...allTimestamps].sort((a, b) => a - b);
  const hasCalendar = sortedTimestamps.length > 0;

  // 2. Compute X for every event up-front (so we can detect stacks before
  //    assigning Y). We don't write to `map` yet — Y depends on stack data.
  const xByEvent = new Map<string, number>();
  let maxX = START_X;

  if (!hasCalendar) {
    // Pure manual mode — evenly spaced per lane by order
    timelines.forEach((tl) => {
      const laneEvents = getEventsForTimeline(events, tl.id);
      laneEvents.forEach((evt, evtIdx) => {
        const x = START_X + evtIdx * EVENT_SPACING;
        xByEvent.set(evt.id, x);
        maxX = Math.max(maxX, x);
      });
    });
  } else {
    // Build slot index: each unique timestamp gets one slot
    const slotMap = new Map<number, number>();
    sortedTimestamps.forEach((ts, i) => slotMap.set(ts, i));
    const totalSlots = sortedTimestamps.length;
    // Configured range boundaries remain part of the axis even with no events.
    maxX = Math.max(maxX, START_X + (totalSlots - 1) * EVENT_SPACING);

    timelines.forEach((tl) => {
      const laneEvents = getEventsForTimeline(events, tl.id);
      let textCounter = 0;
      laneEvents.forEach((evt) => {
        const ts = getEventTimeKey(evt);
        let x: number;
        if (ts !== null) {
          // Calendar event → align to shared slot
          x = START_X + slotMap.get(ts)! * EVENT_SPACING;
        } else {
          // Text event → place after all calendar slots + its own offset
          x = START_X + totalSlots * EVENT_SPACING + textCounter * EVENT_SPACING;
          textCounter++;
        }
        xByEvent.set(evt.id, x);
        maxX = Math.max(maxX, x);
      });
    });
  }

  // 3. Group events that share the same (timelineId, x) — these are stacks.
  //    Sort each stack by `order` ascending so the rendered top-to-bottom
  //    sequence matches the user's manual ordering.
  const stacks = new Map<string, TimelineEvent[]>();
  const stackKey = (tlId: string, x: number) => `${tlId}:${x}`;
  events.forEach(evt => {
    const x = xByEvent.get(evt.id);
    if (x === undefined) return;
    const key = stackKey(evt.timelineId, x);
    const arr = stacks.get(key);
    if (arr) {
      arr.push(evt);
    } else {
      stacks.set(key, [evt]);
    }
  });
  stacks.forEach(arr => arr.sort((a, b) => a.order - b.order));

  // 4. Assign Y per event: lane center + fan offset within its stack.
  //    For a stack of n events, the kth (0-indexed) sits at
  //    centerY + (k - (n-1)/2) * STACK_SPACING.
  timelines.forEach((tl, laneIdx) => {
    const laneEvents = getEventsForTimeline(events, tl.id);
    const centerY = getLaneY(laneIdx);
    laneEvents.forEach((evt, evtIdx) => {
      const x = xByEvent.get(evt.id);
      if (x === undefined) return;
      const stack = stacks.get(stackKey(tl.id, x)) ?? [evt];
      const n = stack.length;
      let y = centerY;
      if (n > 1) {
        const idxInStack = stack.findIndex(e => e.id === evt.id);
        y = centerY + (idxInStack - (n - 1) / 2) * STACK_SPACING;
      }
      map.set(evt.id, { x, y, laneIdx, evtIdx });
    });
  });

  return { positions: map, totalWidth: maxX + EVENT_SPACING };
}

/** Bezier curve: same lane arcs up, cross-lane uses S-curve */
function connectionPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dy) < 10) {
    const h = Math.max(40, Math.abs(dx) * 0.25);
    return `M ${x1} ${y1} C ${x1 + dx * 0.3} ${y1 - h}, ${x2 - dx * 0.3} ${y2 - h}, ${x2} ${y2}`;
  }
  return `M ${x1} ${y1} C ${x1 + dx * 0.5} ${y1}, ${x2 - dx * 0.5} ${y2}, ${x2} ${y2}`;
}

function getDisplayDate(evt: TimelineEvent, locale?: string): string { return timelineEventLabel(evt, undefined, locale); }
function compactEventDate(evt: TimelineEvent, locale?: string, max = 24): string {
  const label = (evt as ViewEvent).displayDate ?? getDisplayDate(evt, locale);
  if ((evt as ViewEvent).displayDate !== undefined && !label.includes(evt.time ?? '\0')) return label.slice(0, max);
  if (label.length <= max || !evt.time) return label.slice(0, max);
  return `${label.slice(0, Math.max(4, max - evt.time.length - 4))}… · ${evt.time}`;
}

// TYPE_LABELS is built inside the component to use t() — see getTypeLabels()

// ── Tooltip state ──

interface TooltipData {
  x: number;
  y: number;
  event?: TimelineEvent;
  connection?: TimelineConnection;
  sourceTitle?: string;
  targetTitle?: string;
}

/** The name under the mark and its date over it; beside it, and alone, when the day is shared. */
function EventName({ evt, x, y, reach, stacked }: { evt: TimelineEvent; x: number; y: number; reach: number; stacked: boolean }) {
  const { locale } = useTranslation();
  const room = stacked ? 15 : 20, name = evt.title.length > room ? `${evt.title.slice(0, room - 1)}…` : evt.title;
  if (stacked) return <text x={x + reach + 8} y={y + 4} fill="var(--color-text-primary)" fontSize={12.5} fontWeight={500} className="pointer-events-none select-none">{name}</text>;
  return <>
    <text x={x} y={y + reach + 18} textAnchor="middle" fill="var(--color-text-primary)" fontSize={12.5} fontWeight={500} className="pointer-events-none select-none">{name}</text>
    {getDisplayDate(evt, locale) && <text x={x} y={y - reach - 10} textAnchor="middle" fill="var(--color-text-dim)" fontSize={11} className="pointer-events-none select-none">{compactEventDate(evt, locale)}</text>}
  </>;
}

// ── Event Node (SVG) ──

function EventNode({
  evt, x, y,
  isSelected, isConnecting, isDragTarget, isConnectTarget, stacked = false,
  onMouseDown, onDoubleClick, onClick, onContextMenu,
  onHoverStart, onHoverEnd,
}: {
  evt: TimelineEvent;
  x: number; y: number;
  isSelected: boolean;
  isConnecting: boolean;
  isDragTarget: boolean;
  /** Others fall on the same day: the names go beside the marks, one under another. */
  stacked?: boolean;
  isConnectTarget: boolean; // true when another event is being connected and this is a valid target
  onMouseDown: (e: React.MouseEvent) => void;
  onDoubleClick: () => void;
  onClick: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onHoverStart: (rect: DOMRect) => void;
  onHoverEnd: () => void;
}) {
  const { locale } = useTranslation();
  const type = evt.eventType || 'point';
  const hasVisual = Boolean(evt.icon || safeEventImage(evt.image));
  const gRef = useRef<SVGGElement>(null);

  const handleMouseEnter = () => {
    if (gRef.current) {
      onHoverStart(gRef.current.getBoundingClientRect());
    }
  };

  return (
    <g
      ref={gRef}
      className="cursor-pointer"
      role="button"
      tabIndex={0}
      aria-label={`${evt.title}${getDisplayDate(evt, locale) ? ` · ${getDisplayDate(evt, locale)}` : ''}`}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onDoubleClick(); } }}
      onClick={onClick}
      onDoubleClick={(e) => { e.stopPropagation(); onDoubleClick(); }}
      onContextMenu={onContextMenu}
      onMouseDown={onMouseDown}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={onHoverEnd}
      style={{ filter: isSelected ? `drop-shadow(0 0 8px ${evt.color})` : undefined }}
    >
      {/* Bigger hit area */}
      <circle cx={x} cy={y} r={EVENT_RADIUS + 8} fill="transparent" />

      {/* Drag target indicator */}
      {isDragTarget && (
        <line x1={x - 4} y1={y - 28} x2={x - 4} y2={y + 28}
          stroke="#c4973b" strokeWidth={3} strokeLinecap="round" />
      )}

      {type === 'range' ? (
        <>
          <rect x={x - EVENT_RADIUS} y={y - RANGE_HEIGHT / 2}
            width={EVENT_SPACING * 0.7} height={RANGE_HEIGHT} rx={RANGE_HEIGHT / 2}
            fill={`${evt.color}30`} stroke={evt.color}
            strokeWidth={isSelected || isConnecting ? 3 : 2} />
          <text x={x + EVENT_SPACING * 0.35 - EVENT_RADIUS + (hasVisual ? 12 : 0)} y={y + 1}
            textAnchor="middle" dominantBaseline="middle"
            fill={evt.color} fontSize={12.5} fontWeight={500}
           
            className="pointer-events-none select-none">
            {evt.title.length > (hasVisual ? 10 : 16) ? evt.title.slice(0, hasVisual ? 9 : 15) + '…' : evt.title}
          </text>
          {/* Date below range bar */}
          {getDisplayDate(evt, locale) && (
            <text x={x + EVENT_SPACING * 0.35 - EVENT_RADIUS} y={y + RANGE_HEIGHT / 2 + 14}
              textAnchor="middle" fill="var(--color-text-dim)" fontSize={11}
              className="pointer-events-none select-none">
              {compactEventDate(evt, locale, 30)}
            </text>
          )}
        </>
      ) : type === 'milestone' ? (
        <>
          <rect x={x - MILESTONE_SIZE} y={y - MILESTONE_SIZE}
            width={MILESTONE_SIZE * 2} height={MILESTONE_SIZE * 2} rx={3}
            fill={`${evt.color}30`} stroke={evt.color}
            strokeWidth={isSelected || isConnecting ? 3 : 2}
            transform={`rotate(45 ${x} ${y})`} />
          <EventName evt={evt} x={x} y={y} reach={MILESTONE_SIZE + 6} stacked={stacked} />
        </>
      ) : (
        <>
          <circle cx={x} cy={y} r={hasVisual ? EVENT_RADIUS : POINT_RADIUS}
            fill={hasVisual ? `${evt.color}30` : evt.color} stroke={evt.color}
            strokeWidth={isSelected || isConnecting ? 3 : hasVisual ? 2 : 0} />
          <EventName evt={evt} x={x} y={y} reach={hasVisual ? EVENT_RADIUS : POINT_RADIUS} stacked={stacked} />
        </>
      )}

      {safeEventImage(evt.image) ? <image href={evt.image} x={x - 14} y={y - 14} width={28} height={28} preserveAspectRatio="xMidYMid slice" className="pointer-events-none" /> : evt.icon ? <g color={evt.color} className="pointer-events-none"><EventIcon icon={evt.icon} x={x - 8} y={y - 8} /></g> : null}

      {/* Source indicator: spinning dashed ring */}
      {isConnecting && (
        <circle cx={x} cy={y} r={EVENT_RADIUS + 8}
          fill="none" stroke="#3b82f6" strokeWidth={2} strokeDasharray="4 3"
          className="animate-spin" style={{ animationDuration: '3s' }} />
      )}

      {/* Target indicator: pulsing ring on valid targets */}
      {isConnectTarget && (
        <circle cx={x} cy={y} r={EVENT_RADIUS + 6}
          fill="none" stroke="#3b82f6" strokeWidth={1.5} strokeDasharray="6 3"
          opacity={0.6} />
      )}
    </g>
  );
}

// ── Main Component ──

export default function SwimLaneView({
  projectId, timelines, events: storedEvents, connections,
  onAddEvent, onEditEvent, onDeleteEvent,
  onAddConnection, onEditConnection, onDeleteConnection,
  onEditTimeline, manuscript, tagSuggestions = [], unfilteredEvents,banners,
}: SwimLaneViewProps) {
  const dragBannerBaseline=useRef<{event:TimelineEvent;intent:BannerIntent}|null>(null);
  const [formBannerBaseline,setFormBannerBaseline]=useState<BannerIntent>();
  const bannerScope=useWorldEraScope(projectId);
  const reorderLocked = !!unfilteredEvents;
  const { t, locale } = useTranslation();
  const calendarSource = useWorldCalendar(projectId);
  const projectCalendar = calendarSource?.calendar ?? null;
  const calendarFor = useCallback((id: string) => timelines.find(timeline => timeline.id === id)?.worldCalendar ?? projectCalendar, [timelines, projectCalendar]);
  const visibleStoredEvents = useMemo(() => storedEvents.filter(event => eventWithinYearRange(event, timelines.find(timeline => timeline.id === event.timelineId)?.yearRange)), [storedEvents, timelines]);
  const events = useMemo(
    () => toViewEvents(manuscript ? [...visibleStoredEvents, ...manuscript.events] : visibleStoredEvents, calendarFor, timelines, locale),
    [visibleStoredEvents, manuscript, calendarFor, timelines, locale],
  );
  const lanes = useMemo(() => (manuscript ? [...timelines, manuscript.lane, ...(manuscript.extraLanes ?? [])] : timelines), [timelines, manuscript]);
  const TYPE_LABELS: Record<string, string> = useMemo(() => ({
    point: t('timeline.typePointSymbol'),
    range: t('timeline.typeRangeSymbol'),
    milestone: t('timeline.typeMilestoneSymbol'),
  }), [t]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [viewportWidth, setViewportWidth] = useState(0), [viewportMode, setViewportMode] = useState<'manual' | 'fit'>('manual');
  const zoomRef = useRef(zoom), modeRef = useRef(viewportMode); zoomRef.current = zoom; modeRef.current = viewportMode;
  const pane = useEnginePane(), ownInstance = useId(), viewportVisible = pane?.visible ?? true;
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [hoveredConnectionId, setHoveredConnectionId] = useState<string | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);
  const linkedEntity = useDeepLinkParam('entity');
  const [appliedEntity, setAppliedEntity] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [moveFailed, setMoveFailed] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TimelineEvent | null>(null);
  const { items: codexEntries } = useCodexEntries(projectId);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; eventId: string } | null>(null);
  const [connContextMenu, setConnContextMenu] = useState<{ x: number; y: number; connId: string } | null>(null);
  // Rename dialog for a lane. `onEditTimeline` arrived through props since the
  // beginning and was never destructured — there was no way to rename a
  // timeline once created.
  const [renamingTimeline, setRenamingTimeline] = useState<Timeline | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [renameDescription, setRenameDescription] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameFailed, setRenameFailed] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [failedConnection, setFailedConnection] = useState<ConnectionWrite | null>(null);
  const connectionSavingRef = useRef(false);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);

  // Drag-to-reorder state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragTargetIdx, setDragTargetIdx] = useState<number | null>(null);
  const [dragTargetLane, setDragTargetLane] = useState<string | null>(null);
  const dragStartPos = useRef<{ x: number; y: number } | null>(null);
  const dragStarted = useRef(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    date: '',
    dateMode: 'text' as DateMode,
    eventType: 'point' as TimelineEventType,
    realDate: '',
    realDateEnd: '',
    worldText: '',
    worldTextEnd: '',
    lane: 'Main',
    color: '#c4973b',
    timelineId: '',
    ...emptyEventDetails(),
  });
  // What the form held when it opened: Escape and the backdrop only close it
  // while nothing typed since then would be lost.
  const [formOpenedWith, setFormOpenedWith] = useState(form);
  const worldCalendar = calendarFor(form.timelineId);
  const loadForm = (next: typeof form) => {
    setFormBannerBaseline(banners?{targets:structuredClone(banners.targets)}:undefined);
    setForm(next);
    setFormOpenedWith(next);
  };
  const formDirty = (Object.keys(form) as (keyof typeof form)[]).some((key) => form[key] !== formOpenedWith[key]);
  useEffect(()=>{if(showEventForm&&banners&&!formBannerBaseline)setFormBannerBaseline({targets:structuredClone(banners.targets)});},[showEventForm,banners,formBannerBaseline]);

  const boundaries = useMemo(() => timelines.flatMap(timeline => {
    if (!timeline.yearRange) return [];
    const calendar = calendarFor(timeline.id);
    const world = calendar && !storedEvents.some(event => event.timelineId === timeline.id && event.dateMode === 'calendar');
    return [timeline.yearRange.start, timeline.yearRange.end].map(year => {
      if (world) {
        try { return { key: toDayNumber(calendar, { year }) * DAY_MS, label: formatWorldDate(calendar, { year }) }; }
        catch { return { key: NaN, label: '' }; }
      }
      const date = new Date(0); date.setUTCFullYear(year, 0, 1); date.setUTCHours(0, 0, 0, 0);
      return { key: date.getTime(), label: String(year) };
    }).filter(boundary => Number.isFinite(boundary.key));
  }), [timelines, calendarFor, storedEvents]);
  const { positions, totalWidth } = useMemo(() => buildEventPositions(lanes, events, boundaries.map(boundary => boundary.key)), [lanes, events, boundaries]);

  const svgWidth = Math.max(800, totalWidth + 80);
  // Where more than one event stands on the same day of the same lane.
  const shared = useMemo(() => {
    const seen = new Set<string>(), twice = new Set<string>();
    for (const { laneIdx, x } of positions.values()) { const key = `${laneIdx}:${x}`; if (seen.has(key)) twice.add(key); seen.add(key); }
    return twice;
  }, [positions]);
  const svgHeight = Math.max(300, TOP_PADDING + lanes.length * LANE_HEIGHT + 40);
  const viewportState = (): TimelineViewportState => {
    const container = containerRef.current, width = container?.clientWidth ?? 0;
    const available = viewportVisible && !!container?.isConnected && timelineFitScale(width, svgWidth) !== undefined;
    return { available, ...(!available ? { reason: 'not-visible' as const } : {}), mode: modeRef.current, zoom: zoomRef.current, viewportWidth: width, canvasWidth: svgWidth, canFit: available };
  };
  const fitViewport = (): TimelineViewportState => {
    const state = viewportState(), scale = timelineFitScale(state.viewportWidth, svgWidth);
    if (!state.available || scale === undefined) return state;
    modeRef.current = 'fit'; zoomRef.current = scale; setViewportMode('fit'); setZoom(scale);
    containerRef.current!.scrollLeft = 0;
    return { ...state, mode: 'fit', zoom: scale };
  };
  const viewportActions = useRef({ get: viewportState, fit: fitViewport }); viewportActions.current = { get: viewportState, fit: fitViewport };
  const viewportContextKey = JSON.stringify([projectId, bannerScope.eraId ?? null, pane?.instanceId ?? ownInstance]);
  const viewportContext = useRef(viewportContextKey); viewportContext.current = viewportContextKey;
  useLayoutEffect(() => {
    let live = true;
    const current = () => live && viewportContext.current === viewportContextKey;
    const unavailable = (): TimelineViewportState => ({ available: false, reason: 'not-mounted', mode: 'manual', zoom: 1, viewportWidth: 0, canvasWidth: 0, canFit: false });
    const dispose = registerTimelineViewport(bannerScope, pane?.instanceId ?? ownInstance, () => current() ? viewportActions.current.get() : unavailable(), () => current() ? viewportActions.current.fit() : unavailable());
    return () => { live = false; dispose(); };
  }, [projectId, bannerScope, pane?.instanceId, ownInstance, viewportContextKey]);
  useEffect(() => {
    const container = containerRef.current; if (!container) return;
    const measure = () => setViewportWidth(container.clientWidth);
    measure(); const observer = new ResizeObserver(measure); observer.observe(container);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { if (modeRef.current === 'fit') viewportActions.current.fit(); }, [svgWidth, viewportWidth, viewportVisible]);
  const world = form.dateMode === 'world' ? readWorldForm(worldCalendar, form.worldText, form.worldTextEnd) : null;
  const dateError = (form.dateMode === 'calendar' ? validateTimelineDates(form.realDate, form.realDateEnd) : world?.error ?? null)
    ?? validateEventClock({ ...form, ...world?.fields }, worldCalendar);

  const saveTimelineName = async () => {
    if (!renamingTimeline || !renameTitle.trim() || renaming) return;
    setRenaming(true);
    setRenameFailed(false);
    try {
      await onEditTimeline(renamingTimeline.id, {
        title: renameTitle.trim(), description: renameDescription.trim() || undefined,
      });
      setRenamingTimeline(null);
    } catch {
      setRenameFailed(true);
    } finally {
      setRenaming(false);
    }
  };

  const saveConnection = useCallback(async (write: ConnectionWrite) => {
    if (connectionSavingRef.current) return;
    connectionSavingRef.current = true;
    setConnecting(true);
    setFailedConnection(null);
    try {
      if (write.kind === 'create') {
        await onAddConnection(write.connection);
        setConnectingFromId(null);
      } else {
        await onEditConnection(write.id, write.changes);
      }
    } catch {
      setFailedConnection(write);
    } finally {
      connectionSavingRef.current = false;
      setConnecting(false);
    }
  }, [onAddConnection, onEditConnection]);

  // ── Zoom ──
  const manualZoom = (delta: number) => {
    const floor = Math.min(0.3, timelineFitScale(containerRef.current?.clientWidth ?? 0, svgWidth) ?? 0.3);
    modeRef.current = 'manual'; setViewportMode('manual'); setZoom(z => Math.min(Math.max(z + delta, Math.min(z, floor)), 2.5));
  };
  const zoomAction = useRef(manualZoom); zoomAction.current = manualZoom;
  const handleZoomIn = () => manualZoom(0.15);
  const handleZoomOut = () => manualZoom(-0.15);

  // Mouse wheel zoom
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoomAction.current(-event.deltaY * 0.002);
    };
    // React's delegated wheel listener is passive and cannot cancel browser zoom.
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, []);

  // ── Tooltip ──
  const showEventTooltip = useCallback((evt: TimelineEvent, rect: DOMRect) => {
    if (draggingId) return;
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return;
    setTooltip({
      x: rect.left + rect.width / 2 - containerRect.left,
      y: rect.top - containerRect.top - 8,
      event: evt,
    });
  }, [draggingId]);

  const showConnectionTooltip = useCallback((conn: TimelineConnection, e: React.MouseEvent) => {
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return;
    const src = events.find(ev => ev.id === conn.sourceEventId);
    const tgt = events.find(ev => ev.id === conn.targetEventId);
    setTooltip({
      x: e.clientX - containerRect.left,
      y: e.clientY - containerRect.top - 8,
      connection: conn,
      sourceTitle: src?.title || '?',
      targetTitle: tgt?.title || '?',
    });
  }, [events]);

  const hideTooltip = useCallback(() => setTooltip(null), []);

  // ── Event clicks ──
  const handleEventClick = useCallback((e: React.MouseEvent, evt: TimelineEvent) => {
    e.stopPropagation();
    if (isManuscriptEventId(evt.id)) { manuscript?.onOpen(writingIdOfTimelineEvent(evt.id)); return; }
    if (dragStarted.current || connectionSavingRef.current) return; // a drag or an in-flight connection
    if (connectingFromId) {
      if (connectingFromId !== evt.id) {
        void saveConnection({ kind: 'create', connection: {
          id: generateId('conn'), projectId,
          timelineId: evt.timelineId,
          sourceEventId: connectingFromId, targetEventId: evt.id,
          label: '', color: '#c4973b', style: 'solid', createdAt: Date.now(),
        } });
      } else {
        setConnectingFromId(null);
      }
    } else {
      setSelectedEventId(prev => prev === evt.id ? null : evt.id);
    }
  }, [connectingFromId, projectId, saveConnection, manuscript]);

  // Plain function (not useCallback): it delegates to `openEditForm`, which
  // is declared later and re-created each render — memoizing on [] both lied
  // about deps and tripped the compiler's use-before-declaration check.
  const handleDoubleClick = (evt: TimelineEvent) => { if (!isManuscriptEventId(evt.id)) openEditForm(evt); };

  const handleContextMenu = useCallback((e: React.MouseEvent, evtId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (isManuscriptEventId(evtId)) return;
    setConnContextMenu(null);
    setContextMenu({ x: e.clientX, y: e.clientY, eventId: evtId });
  }, []);

  // ── Drag to reorder ── (disabled when connecting)
  const handleMouseDown = useCallback((e: React.MouseEvent, evtId: string) => {
    if (e.button !== 0) return; // left click only
    if (isManuscriptEventId(evtId)) return; // chapters are read-only here
    if (connectingFromId) return; // don't drag while connecting
    if (reorderLocked) return; // a filtered lane is not renumbered
    const original=storedEvents.find(row=>row.id===evtId);
    if(original?.bannerPreset&&!banners)return;
    dragBannerBaseline.current=original&&banners?{event:structuredClone(original),intent:{targets:structuredClone(banners.targets)}}:null;
    dragStartPos.current = { x: e.clientX, y: e.clientY };
    dragStarted.current = false;
    setDraggingId(evtId);
  }, [connectingFromId, reorderLocked,storedEvents,banners]);

  useEffect(() => {
    if (!draggingId) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragStartPos.current) return;
      const dx = e.clientX - dragStartPos.current.x;
      const dy = e.clientY - dragStartPos.current.y;
      if (!dragStarted.current && Math.abs(dx) + Math.abs(dy) > 8) {
        dragStarted.current = true;
        setTooltip(null);
      }
      if (!dragStarted.current) return;

      // Figure out which lane and position the cursor is over
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const scrollLeft = container.scrollLeft;
      const scrollTop = container.scrollTop;
      const svgX = (e.clientX - rect.left + scrollLeft) / zoom;
      const svgY = (e.clientY - rect.top + scrollTop) / zoom;

      // Find nearest lane
      let bestLane: string | null = null;
      let bestLaneIdx = -1;
      timelines.forEach((tl, i) => {
        const ly = getLaneY(i);
        if (Math.abs(svgY - ly) < LANE_HEIGHT / 2) {
          bestLane = tl.id;
          bestLaneIdx = i;
        }
      });

      if (bestLane && bestLaneIdx >= 0) {
        setDragTargetLane(bestLane);
        // Find insert position using actual rendered positions
        const laneEvts = getEventsForTimeline(events, bestLane).filter(e => e.id !== draggingId);
        let insertIdx = laneEvts.length;
        for (let i = 0; i < laneEvts.length; i++) {
          const pos = positions.get(laneEvts[i].id);
          if (pos && svgX < pos.x) { insertIdx = i; break; }
        }
        setDragTargetIdx(insertIdx);
      } else {
        setDragTargetLane(null);
        setDragTargetIdx(null);
      }
    };

    const handleMouseUp = () => {
      if (dragStarted.current && draggingId && dragTargetLane !== null && dragTargetIdx !== null) {
        const evt = events.find(e => e.id === draggingId);
        const destinationCalendar = calendarFor(dragTargetLane);
        const invalidMove = evt?.dateMode === 'world' && (!destinationCalendar || !evt.worldDate || !!validateWorldRange(destinationCalendar, evt.worldDate, evt.worldDateEnd) || !!validateEventClock(evt, destinationCalendar));
        setMoveFailed(!!invalidMove);
        if (evt && !invalidMove) {
          const targetTlId = dragTargetLane;
          const targetIdx = dragTargetIdx;
          const laneEvts = getEventsForTimeline(events, targetTlId).filter(e => e.id !== draggingId);

          // Reorder: insert at targetIdx
          laneEvts.splice(targetIdx, 0, evt);
          if(evt.bannerPreset&&evt.timelineId!==targetTlId&&dragBannerBaseline.current){
            const captured=dragBannerBaseline.current;
            void Promise.resolve(onEditEvent(evt.id,{timelineId:targetTlId,order:targetIdx,...(evt.dateMode==='world'?{date:timelineEventLabel(evt,destinationCalendar)}:{})},captured.event,captured.intent)).catch(()=>setMoveFailed(true));
          }else laneEvts.forEach((e, i) => {
            if (e.id === draggingId) {
              // Move to new timeline + new order
              void Promise.resolve(onEditEvent(e.id, { timelineId: targetTlId, order: i, ...(e.dateMode === 'world' ? { date: timelineEventLabel(e, destinationCalendar) } : {}) })).catch(() => setMoveFailed(true));
            } else if (e.order !== i) {
              onEditEvent(e.id, { order: i });
            }
          });
        }
      }
      setDraggingId(null);
      setDragTargetIdx(null);
      setDragTargetLane(null);
      dragStartPos.current = null;
      dragBannerBaseline.current=null;
      // Reset dragStarted after a frame so click handler can check it
      requestAnimationFrame(() => { dragStarted.current = false; });
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingId, dragTargetLane, dragTargetIdx, events, timelines, zoom, onEditEvent, positions, calendarFor]);

  // ── Reorder helpers (for context menu) ──
  const moveEvent = useCallback((evtId: string, direction: -1 | 1) => {
    const evt = events.find(e => e.id === evtId);
    if (!evt || reorderLocked) return;
    const laneEvts = getEventsForTimeline(events, evt.timelineId);
    const idx = laneEvts.findIndex(e => e.id === evtId);
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= laneEvts.length) return;
    // Renumber the whole lane by index, the way the drag path does. Swapping
    // the two `order` values wrote the same number to both rows whenever the
    // pair happened to be tied — and ties were routine — so the arrow moved
    // nothing and stayed enabled forever.
    const reordered = [...laneEvts];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(newIdx, 0, moved);
    reordered.forEach((e, i) => {
      if (e.order !== i) onEditEvent(e.id, { order: i });
    });
    setContextMenu(null);
  }, [events, onEditEvent, reorderLocked]);

  /**
   * A copy of an event, right after it in its lane: the same date, kind, colour,
   * links and description, a new id and "(copia)" on the title. The lane is
   * renumbered so the copy sits next to its original.
   */
  const duplicateEvent = useCallback(async (evtId: string) => {
    const evt = events.find(e => e.id === evtId);
    if (!evt) return;
    const now = Date.now();
    const copy: TimelineEvent = { ...structuredClone(evt), id: generateId('evt'), title: `${evt.title} ${t('timeline.copySuffix')}`.trim(), order: evt.order + 0.5, createdAt: now, updatedAt: now };
    delete copy.familySource;
    await onAddEvent(copy);
    const lane = [...getEventsForTimeline(events, evt.timelineId)];
    lane.splice(lane.findIndex(e => e.id === evtId) + 1, 0, copy);
    // A filtered lane is not renumbered: the copy keeps its place half a step after the original.
    if (!reorderLocked) {
      lane.forEach((e, i) => { if (e.id !== copy.id && e.order !== i) onEditEvent(e.id, { order: i }); });
      if (copy.order !== lane.findIndex(e => e.id === copy.id)) onEditEvent(copy.id, { order: lane.findIndex(e => e.id === copy.id) });
    }
    setContextMenu(null);
    setSelectedEventId(copy.id);
  }, [events, onAddEvent, onEditEvent, t, reorderLocked]);

  // ── Form handling ──
  const openAddForm = (timelineId: string) => {
    setSaveFailed(false);
    const tl = timelines.find(t => t.id === timelineId);
    loadForm({
      title: '', description: '', date: '', dateMode: 'text', eventType: 'point',
      realDate: '', realDateEnd: '', worldText: '', worldTextEnd: '', lane: 'Main', color: tl?.color || '#c4973b',
      timelineId, ...emptyEventDetails(),
    });
    setEditingEvent(null);
    setShowEventForm(true);
  };

  const openEditForm = (evt: TimelineEvent) => {
    loadForm({
      title: evt.title, description: evt.description,
      date: evt.date, dateMode: evt.dateMode || 'text',
      eventType: evt.eventType || 'point',
      realDate: evt.realDate || '', realDateEnd: evt.realDateEnd || '',
      worldText: worldDateText(calendarFor(evt.timelineId), evt.worldDate), worldTextEnd: worldDateText(calendarFor(evt.timelineId), evt.worldDateEnd),
      lane: evt.lane, color: evt.color, timelineId: evt.timelineId,
      ...editEventDetails(evt),
    });
    // ViewEvent carries a live date label. CAS must retain the raw row at open.
    setEditingEvent(structuredClone(storedEvents.find(row=>row.id===evt.id)??evt));
    setShowEventForm(true);
    setContextMenu(null);
  };

  const handleSave = async () => {
    if (!form.title.trim() || saving || dateError) return;
    setSaving(true);
    setSaveFailed(false);
    try {

    const dateValue = timelineEventLabel({ ...form, ...world?.fields }, worldCalendar, locale);

    const effectiveType: TimelineEventType =
      (form.dateMode !== 'text' && form.endTime) || (form.dateMode === 'calendar' && form.realDateEnd) || world?.fields.worldDateEnd ? 'range' : form.eventType;
    const worldFields = world ? world.fields : { worldDate: undefined, worldDateEnd: undefined };

    if (editingEvent) {
      // If timeline changed, also update order to be last in new lane.
      // `length` is not "last": a lane that has ever had a row deleted has
      // fewer rows than its highest `order`, so the new event lands tied with
      // one that is already there and neither can be moved past the other.
      const timelineChanged = form.timelineId !== editingEvent.timelineId;
      const newOrder = timelineChanged
        ? nextOrderInLane(unfilteredEvents ?? events, form.timelineId)
        : undefined;

      await onEditEvent(editingEvent.id, {
        title: form.title, description: form.description, date: dateValue,
        dateMode: form.dateMode, eventType: effectiveType,
        realDate: form.dateMode === 'calendar' ? form.realDate : undefined,
        realDateEnd: form.dateMode === 'calendar' ? form.realDateEnd || undefined : undefined,
        ...worldFields,
        lane: form.lane, color: form.color,
        ...eventDetailFields(form, form.dateMode),
        ...(timelineChanged ? { timelineId: form.timelineId, order: newOrder } : {}),
      },editingEvent,form.bannerIntent??formBannerBaseline);
    } else {
      await onAddEvent({
        id: generateId('evt'), projectId, timelineId: form.timelineId,
        title: form.title, description: form.description, date: dateValue,
        dateMode: form.dateMode, eventType: effectiveType,
        realDate: form.dateMode === 'calendar' ? form.realDate : undefined,
        realDateEnd: form.dateMode === 'calendar' ? form.realDateEnd || undefined : undefined,
        ...worldFields,
        order: nextOrderInLane(unfilteredEvents ?? events, form.timelineId), lane: form.lane, color: form.color,
        ...eventDetailFields(form, form.dateMode),
        createdAt: Date.now(), updatedAt: Date.now(),
      },form.bannerIntent);
    }
    setShowEventForm(false);
    setEditingEvent(null);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  const linkedEvent = storedEvents.find(event => event.id === linkedEntity);
  if (linkedEvent && calendarSource !== undefined && appliedEntity !== linkedEntity) { setAppliedEntity(linkedEntity); openEditForm(linkedEvent); }

  // Close context menus on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [contextMenu]);

  useEffect(() => {
    if (!connContextMenu) return;
    const close = () => setConnContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [connContextMenu]);

  return (
    <div className="space-y-3">
      {moveFailed && <p role="alert" className="text-sm text-danger">{t('timeline.settings.invalidMove')}</p>}
      {timelines.filter(timeline => timeline.yearRange).map(timeline => <div key={timeline.id} className="text-xs text-text-muted flex flex-wrap gap-3 items-center" data-testid="timeline-range-note"><span>{timeline.title} · {t('timeline.settings.rangeNote').replace('{start}', String(timeline.yearRange!.start)).replace('{end}', String(timeline.yearRange!.end)).replace('{count}', String(storedEvents.filter(event => event.timelineId === timeline.id && !eventWithinYearRange(event, timeline.yearRange)).length))}</span><button type="button" className="text-accent-gold hover:underline" onClick={() => void saveTimelineSettings(projectId, timeline.id, { yearRange: undefined }, bannerScope.eraId)}>{t('timeline.settings.allYears')}</button></div>)}
      {timelines.some(timeline => timeline.worldCalendar) && <p className="text-xs text-text-muted">{t('timeline.settings.alignment')}</p>}
      {connecting && <p role="status" className="text-sm text-text-muted">{t('common.saving')}</p>}
      {failedConnection && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
          <span>{t('timeline.connectionSaveFailed')}</span>
          <button type="button" onClick={() => void saveConnection(failedConnection)} className="rounded border border-border px-3 py-1 text-text-primary hover:bg-elevated">{t('projectCockpit.retry')}</button>
          <button type="button" onClick={() => { setFailedConnection(null); setConnectingFromId(null); }} className="text-text-muted hover:text-text-primary">{t('common.cancel')}</button>
        </div>
      )}
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <h3 className="sr-only">{t('timeline.swimLaneView')}</h3>
        <div className="flex flex-wrap items-center gap-2">
          {connectingFromId && (() => {
            const src = events.find(e => e.id === connectingFromId);
            return (
              <span className="text-xs bg-blue-500/10 border border-blue-500/30 text-blue-400 px-3 py-1.5 rounded-lg flex items-center gap-1.5 animate-pulse">
                <Link2 size={13} />
                {t('timeline.connectingFrom')} <strong className="text-blue-300">{src?.title || '?'}</strong> {t('timeline.clickAnyEvent')}
                <button onClick={() => setConnectingFromId(null)} className="ml-1 p-0.5 rounded hover:bg-blue-500/20" title={t('common.cancel')} aria-label={t('common.cancel')}><X size={13} aria-hidden="true" /></button>
              </span>
            );
          })()}
          {draggingId && (
            <span className="text-xs text-accent-gold animate-pulse">{t('timeline.dragging')}</span>
          )}
          <span className="mr-auto hidden text-text-dim sm:inline">{t('timeline.canvasHint')}</span>
          <button onClick={handleZoomOut} className="h-btn h-btn-0 h-btn-i" title={t('timeline.zoomOut')}>
            <ZoomOut size={14} className="text-text-muted" />
          </button>
          <span className="text-xs text-text-dim w-12 text-center">{new Intl.NumberFormat(locale, { maximumFractionDigits: zoom < 0.01 ? 2 : 0 }).format(zoom * 100)}%</span>
          <button onClick={handleZoomIn} className="h-btn h-btn-0 h-btn-i" title={t('timeline.zoomIn')}>
            <ZoomIn size={14} className="text-text-muted" />
          </button>
          <button type="button" onClick={fitViewport} disabled={!viewportVisible || !timelineFitScale(viewportWidth, svgWidth)} aria-pressed={viewportMode === 'fit'} aria-label={t('timeline.fitView')} title={t('timeline.fitView')} className="h-btn"><Minimize2 size={14} aria-hidden="true" />{t('timeline.fitView')}</button>
        </div>
      </div>

      {/* Canvas container (for tooltip positioning) */}
      <div ref={containerRef} className="relative overflow-auto border-y border-border bg-deep"
        style={{ maxHeight: '70vh' }}
      >
        <svg
          width={svgWidth * zoom} height={svgHeight * zoom}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className={`select-none ${draggingId ? 'cursor-grabbing' : ''}`}
          onClick={() => { setContextMenu(null); if (!connectingFromId) setSelectedEventId(null); }}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5"
              markerWidth="8" markerHeight="8" orient="auto-start-reverse" fill="#c4973b">
              <path d="M 0 0 L 10 5 L 0 10 Z" />
            </marker>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* Shared time axis markers (for calendar events) */}
          {(() => {
            const allTimestamps = new Set<number>();
            boundaries.forEach(boundary => allTimestamps.add(boundary.key));
            events.forEach(evt => {
              const t = getEventTimeKey(evt);
              if (t !== null) allTimestamps.add(t);
            });
            const sorted = [...allTimestamps].sort((a, b) => a - b);
            if (sorted.length === 0) return null;

            const START_X = LANE_LABEL_WIDTH + 60;
            const opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short' };
            const worldLabels = new Map<number, string>(boundaries.map(boundary => [boundary.key, boundary.label]));
            events.forEach((evt) => {
              if (evt.dateMode === 'world' && typeof evt.worldKey === 'number' && !worldLabels.has(evt.worldKey * DAY_MS)) {
                worldLabels.set(evt.worldKey * DAY_MS, compactEventDate(evt, locale));
              }
            });
            return sorted.map((ts, i) => {
              const x = START_X + i * EVENT_SPACING;
              const timed = events.find(event => event.time && getEventTimeKey(event) === ts);
              const label = worldLabels.get(ts) ?? (timed ? compactEventDate(timed, locale) : new Date(ts).toLocaleDateString(locale, { ...opts, timeZone: 'UTC' }));
              return (
                <g key={`axis-${ts}`}>
                  {/* Vertical guide line */}
                  <line x1={x} y1={TOP_PADDING - 4} x2={x} y2={svgHeight}
                    stroke="rgba(255,255,255,0.04)" strokeWidth={1} />
                  {/* Date label at top */}
                  <text x={x} y={TOP_PADDING - 12}
                    textAnchor="middle" fill="#6b6560" fontSize={10}
                    fontFamily="inherit">
                    {label}
                  </text>
                </g>
              );
            });
          })()}

          {/* Lane backgrounds */}
          {lanes.map((tl, i) => {
            const y = TOP_PADDING + i * LANE_HEIGHT;
            const laneEvts = getEventsForTimeline(events, tl.id);
            const isDropTarget = draggingId && dragTargetLane === tl.id;
            return (
              <g key={`lane-${tl.id}`}>
                <rect x={0} y={y} width={svgWidth} height={LANE_HEIGHT}
                  fill={isDropTarget ? `${tl.color || '#c4973b'}12` : i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.15)'}
                  stroke={isDropTarget ? `${tl.color || '#c4973b'}40` : 'transparent'} strokeWidth={1}
                />
                {/* Lane track line */}
                <line x1={LANE_LABEL_WIDTH + 20} y1={getLaneY(i)} x2={svgWidth - 20} y2={getLaneY(i)}
                  stroke={`${tl.color || '#c4973b'}40`} strokeWidth={1.5} />

                {/* Lane label — click opens the rename dialog */}
                <g
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (tl.id === MANUSCRIPT_LANE_ID || isTravelLaneId(tl.id)) return;
                    setRenameTitle(tl.title);
                    setRenameDescription(tl.description ?? '');
                    setRenameFailed(false);
                    setRenamingTimeline(tl);
                  }}
                >
                  <rect x={0} y={y + LANE_PADDING} width={LANE_LABEL_WIDTH} height={LANE_HEIGHT - LANE_PADDING * 2} fill="transparent" />
                  <rect x={14} y={getLaneY(i) - 5} width={9} height={9} rx={2} fill={tl.color || '#c4973b'} />
                  <text x={32} y={getLaneY(i) + 4} fill="var(--color-text-primary)" fontSize={13} fontWeight={600}>
                    {tl.title.length > 18 ? tl.title.slice(0, 17) + '…' : tl.title}
                  </text>
                  {tl.description && (
                    <text x={32} y={getLaneY(i) + 21}
                      fill="var(--color-text-dim)" fontSize={11}>
                      {tl.description.length > 24 ? tl.description.slice(0, 23) + '…' : tl.description}
                    </text>
                  )}
                </g>

                {/* Add event "+" button at end of lane */}
                {tl.id !== MANUSCRIPT_LANE_ID && !isTravelLaneId(tl.id) && (() => {
                  // Position after last event in this lane
                  const lastEvt = laneEvts[laneEvts.length - 1];
                  const lastPos = lastEvt ? positions.get(lastEvt.id) : null;
                  const addX = lastPos ? lastPos.x + EVENT_SPACING - 40 : LANE_LABEL_WIDTH + 20;
                  return (
                    <g className="cursor-pointer opacity-30 hover:opacity-100 transition-opacity"
                      onClick={(e) => { e.stopPropagation(); openAddForm(tl.id); }}>
                      <circle cx={addX} cy={getLaneY(i)} r={14}
                        fill="transparent" stroke={`${tl.color || '#c4973b'}60`}
                        strokeWidth={1.5} strokeDasharray="3 2" />
                      <text x={addX} y={getLaneY(i) + 1}
                        textAnchor="middle" dominantBaseline="middle"
                        fill={`${tl.color || '#c4973b'}80`} fontSize={16} fontWeight={300}>+</text>
                    </g>
                  );
                })()}

                {/* Drag insert indicator */}
                {isDropTarget && dragTargetIdx !== null && (() => {
                  // Position the indicator between events using actual positions
                  const laneEvtsFiltered = laneEvts.filter(e => e.id !== draggingId);
                  const prevEvt = dragTargetIdx > 0 ? laneEvtsFiltered[dragTargetIdx - 1] : null;
                  const nextEvt = laneEvtsFiltered[dragTargetIdx];
                  const prevPos = prevEvt ? positions.get(prevEvt.id) : null;
                  const nextPos = nextEvt ? positions.get(nextEvt.id) : null;
                  const indicatorX = prevPos && nextPos
                    ? (prevPos.x + nextPos.x) / 2
                    : nextPos
                      ? nextPos.x - EVENT_SPACING / 2
                      : prevPos
                        ? prevPos.x + EVENT_SPACING / 2
                        : LANE_LABEL_WIDTH + 40;
                  return (
                    <line x1={indicatorX} y1={getLaneY(i) - 30}
                      x2={indicatorX} y2={getLaneY(i) + 30}
                      stroke="#c4973b" strokeWidth={3} strokeLinecap="round" strokeDasharray="6 3" />
                  );
                })()}
              </g>
            );
          })}

          {/* Connections */}
          {connections.map(conn => {
            const from = positions.get(conn.sourceEventId);
            const to = positions.get(conn.targetEventId);
            if (!from || !to) return null;
            const isHovered = hoveredConnectionId === conn.id;
            const dash = conn.style === 'dashed' ? '8 4' : conn.style === 'dotted' ? '3 3' : undefined;

            return (
              <g key={conn.id} className="cursor-pointer"
                onMouseEnter={(e) => { setHoveredConnectionId(conn.id); showConnectionTooltip(conn, e); }}
                onMouseLeave={() => { setHoveredConnectionId(null); hideTooltip(); }}
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => {
                  e.preventDefault(); e.stopPropagation();
                  setContextMenu(null);
                  setConnContextMenu({ x: e.clientX, y: e.clientY, connId: conn.id });
                  hideTooltip();
                }}>
                {/* Wide hit area */}
                <path d={connectionPath(from.x, from.y, to.x, to.y)}
                  fill="none" stroke="transparent" strokeWidth={20} />
                {/* Visible path */}
                <path d={connectionPath(from.x, from.y, to.x, to.y)}
                  fill="none" stroke={conn.color || '#c4973b'}
                  strokeWidth={isHovered ? 3.5 : 2} strokeDasharray={dash}
                  markerEnd="url(#arrow)"
                  filter={isHovered ? 'url(#glow)' : undefined}
                  opacity={isHovered ? 1 : 0.7} />
                {conn.label && (
                  <text x={(from.x + to.x) / 2} y={(from.y + to.y) / 2 - 10}
                    textAnchor="middle" fill={conn.color || '#c4973b'}
                    fontSize={10} fontStyle="italic" className="pointer-events-none">
                    {conn.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Event nodes */}
          {lanes.map((tl) => {
            const laneEvents = getEventsForTimeline(events, tl.id);
            return laneEvents.map((evt, evtIdx) => {
              const pos = positions.get(evt.id);
              if (!pos) return null;
              const isDragTarget = draggingId !== null && draggingId !== evt.id &&
                dragTargetLane === tl.id && dragTargetIdx === evtIdx;
              return (
                <EventNode key={evt.id} evt={evt} x={pos.x} y={pos.y}
                  stacked={shared.has(`${pos.laneIdx}:${pos.x}`)}
                  isSelected={selectedEventId === evt.id}
                  isConnecting={connectingFromId === evt.id}
                  isDragTarget={isDragTarget}
                  isConnectTarget={!!connectingFromId && connectingFromId !== evt.id}
                  onMouseDown={(e) => handleMouseDown(e, evt.id)}
                  onDoubleClick={() => handleDoubleClick(evt)}
                  onClick={(e) => handleEventClick(e, evt)}
                  onContextMenu={(e) => handleContextMenu(e, evt.id)}
                  onHoverStart={(rect) => showEventTooltip(evt, rect)}
                  onHoverEnd={hideTooltip}
                />
              );
            });
          })}

          {/* Floating action buttons on selected event */}
          {selectedEventId && !connectingFromId && (() => {
            const pos = positions.get(selectedEventId);
            const evt = events.find(e => e.id === selectedEventId);
            if (!pos || !evt) return null;
            const btnY = pos.y + 42;
            const btnSpacing = 30;
            return (
              <g>
                {/* Edit */}
                <g className="cursor-pointer" onClick={(e) => { e.stopPropagation(); openEditForm(evt); }}>
                  <circle cx={pos.x - btnSpacing} cy={btnY} r={12}
                    fill="#1a1a1a" stroke="#c4973b" strokeWidth={1.5} />
                  <text x={pos.x - btnSpacing} y={btnY + 1} textAnchor="middle" dominantBaseline="middle"
                    fill="#c4973b" fontSize={12.5} fontWeight={500}>✎</text>
                </g>
                {/* Connect */}
                <g className="cursor-pointer" onClick={(e) => {
                  e.stopPropagation();
                  setConnectingFromId(selectedEventId);
                  setSelectedEventId(null);
                }}>
                  <circle cx={pos.x} cy={btnY} r={12}
                    fill="#1a1a1a" stroke="#3b82f6" strokeWidth={1.5} />
                  <text x={pos.x} y={btnY + 1} textAnchor="middle" dominantBaseline="middle"
                    fill="#3b82f6" fontSize={13} fontWeight={600}>⤳</text>
                </g>
                {/* Delete */}
                <g className="cursor-pointer" onClick={(e) => {
                  e.stopPropagation();
                  onDeleteEvent(selectedEventId);
                  setSelectedEventId(null);
                }}>
                  <circle cx={pos.x + btnSpacing} cy={btnY} r={12}
                    fill="#1a1a1a" stroke="#ef4444" strokeWidth={1.5} />
                  <text x={pos.x + btnSpacing} y={btnY + 1} textAnchor="middle" dominantBaseline="middle"
                    fill="#ef4444" fontSize={11} fontWeight={700}>✕</text>
                </g>
              </g>
            );
          })()}
        </svg>

        {/* HTML Tooltip overlay */}
        <AnimatePresence>
          {tooltip && (
            <motion.div
              className="absolute pointer-events-none z-40"
              style={{ left: tooltip.x, top: tooltip.y, transform: 'translate(-50%, -100%)' }}
              initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.12 }}
            >
              <div className="bg-surface border border-border rounded-lg shadow-xl px-3 py-2 max-w-[260px]">
                {tooltip.event && (
                  <>
                    <p className="text-sm font-serif font-bold text-text-primary truncate">{tooltip.event.title}</p>
                    {getDisplayDate(tooltip.event, locale) && (
                      <p className="text-xs text-accent-gold mt-0.5 flex items-center gap-1">
                        {tooltip.event.dateMode === 'calendar' && <Calendar size={10} />}
                        {getDisplayDate(tooltip.event, locale)}
                      </p>
                    )}
                    {tooltip.event.description && (
                      <p className="text-xs text-text-muted mt-1 line-clamp-3">{tooltip.event.description}</p>
                    )}
                    <EventDetailsPreview event={tooltip.event} entries={codexEntries} interactive={false} />
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="text-[10px] text-text-dim uppercase tracking-wider">{tooltip.event.lane}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded"
                        style={{ backgroundColor: `${tooltip.event.color}20`, color: tooltip.event.color }}>
                        {TYPE_LABELS[tooltip.event.eventType || 'point']}
                      </span>
                    </div>
                  </>
                )}
                {tooltip.connection && (
                  <>
                    <p className="text-xs text-text-muted">
                      <span className="text-text-primary font-semibold">{tooltip.sourceTitle}</span>
                      {' → '}
                      <span className="text-text-primary font-semibold">{tooltip.targetTitle}</span>
                    </p>
                    {tooltip.connection.label && (
                      <p className="text-xs text-accent-gold mt-0.5 italic">{tooltip.connection.label}</p>
                    )}
                  </>
                )}
              </div>
              {/* Arrow */}
              <div className="w-0 h-0 mx-auto border-l-[6px] border-r-[6px] border-t-[6px] border-l-transparent border-r-transparent border-t-border" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {selectedEventId && (() => {
        const event = events.find(value => value.id === selectedEventId);
        return event ? <aside className="border border-border rounded-lg p-4 bg-surface space-y-2" aria-label={event.title}>
          <div className="flex items-start justify-between gap-3"><div><h4 className="text-text-primary font-semibold">{event.title}</h4><p className="text-xs text-accent-gold">{getDisplayDate(event, locale)}</p></div><button type="button" onClick={() => setSelectedEventId(null)} className="p-1 text-text-muted hover:text-text-primary" aria-label={t('common.close')}><X size={16} /></button></div>
          {event.description && <p className="text-sm text-text-muted">{event.description}</p>}
          <EventDetailsPreview event={event} entries={codexEntries} />
          <button type="button" onClick={() => openEditForm(event)} className="inline-flex items-center gap-2 text-sm text-accent-gold hover:underline"><Edit3 size={14} />{t('timeline.editEvent')}</button>
        </aside> : null;
      })()}

      {/* Context Menu */}
      <AnimatePresence>
        {contextMenu && (() => {
          const evt = events.find(e => e.id === contextMenu.eventId);
          const laneEvts = evt ? getEventsForTimeline(events, evt.timelineId) : [];
          const idx = evt ? laneEvts.findIndex(e => e.id === evt.id) : -1;
          return (
            <motion.div
              className="fixed z-50 bg-surface border border-border rounded-lg shadow-xl py-1 min-w-[180px]"
              style={{ left: contextMenu.x, top: contextMenu.y }}
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-elevated transition"
                onClick={() => { if (evt) openEditForm(evt); }}>
                <Edit3 size={13} /> {t('timeline.editEvent')}
              </button>
              <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-elevated transition"
                onClick={() => { setConnectingFromId(contextMenu.eventId); setContextMenu(null); }}>
                <Link2 size={13} /> {t('timeline.connectTo')}
              </button>
              <div className="border-t border-border my-1" />
              {/* Reorder buttons */}
              <div className="flex items-center px-3 py-1 gap-1">
                <span className="text-[10px] text-text-dim uppercase tracking-wider mr-auto">{t('timeline.reorder')}</span>
                <button
                  className="p-1.5 rounded hover:bg-elevated transition disabled:opacity-20"
                  disabled={idx <= 0}
                  onClick={() => moveEvent(contextMenu.eventId, -1)}
                  title={t('timeline.moveLeft')}
                >
                  <ChevronLeft size={14} className="text-text-muted" />
                </button>
                <button
                  className="p-1.5 rounded hover:bg-elevated transition disabled:opacity-20"
                  disabled={idx >= laneEvts.length - 1}
                  onClick={() => moveEvent(contextMenu.eventId, 1)}
                  title={t('timeline.moveRight')}
                >
                  <ChevronRight size={14} className="text-text-muted" />
                </button>
              </div>
              <div className="border-t border-border my-1" />
              <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-elevated transition" data-testid="timeline-event-duplicate"
                onClick={() => { void duplicateEvent(contextMenu.eventId); }}>
                <Copy size={13} /> {t('timeline.duplicateEvent')}
              </button>
              <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-danger hover:bg-danger/10 transition"
                onClick={() => { onDeleteEvent(contextMenu.eventId); setContextMenu(null); setSelectedEventId(null); }}>
                <Trash2 size={13} /> {t('timeline.deleteEvent')}
              </button>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Connection Context Menu */}
      <AnimatePresence>
        {connContextMenu && (() => {
          const conn = connections.find(c => c.id === connContextMenu.connId);
          if (!conn) return null;
          const srcEvt = events.find(e => e.id === conn.sourceEventId);
          const tgtEvt = events.find(e => e.id === conn.targetEventId);
          return (
            <motion.div
              className="fixed z-50 bg-surface border border-border rounded-lg shadow-xl py-1 min-w-[180px]"
              style={{ left: connContextMenu.x, top: connContextMenu.y }}
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3 py-1.5 text-[10px] text-text-dim uppercase tracking-wider border-b border-border">
                {srcEvt?.title || '?'} → {tgtEvt?.title || '?'}
              </div>

              {/* Label + style + color — the drawer always knew how to paint
                  these (label text, dashed/dotted strokes), but connections
                  were created with an empty label and a fixed style and the
                  only affordance was deleting them. `updateConnection` existed
                  in operations.ts with no caller. */}
              <fieldset disabled={connecting} className="px-3 py-2 space-y-2 border-b border-border" onContextMenu={(e) => e.preventDefault()}>
                <input
                  defaultValue={conn.label ?? ''}
                  placeholder={t('timeline.connectionLabel')}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next !== (conn.label ?? '')) void saveConnection({ kind: 'update', id: conn.id, changes: { label: next } });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  className="w-full px-2 py-1 text-xs bg-elevated border border-border rounded text-text-primary outline-none focus:border-accent-gold transition"
                />
                <div className="flex items-center gap-1">
                  {(['solid', 'dashed', 'dotted'] as const).map((style) => (
                    <button
                      key={style}
                      onClick={() => void saveConnection({ kind: 'update', id: conn.id, changes: { style } })}
                      className={`flex-1 px-1.5 py-1 text-[10px] rounded transition ${
                        conn.style === style
                          ? 'bg-accent-gold/20 text-accent-gold font-semibold'
                          : 'bg-elevated text-text-muted hover:text-text-primary'
                      }`}
                    >
                      {t(`timeline.style.${style}`)}
                    </button>
                  ))}
                  <ColorPicker
                    value={conn.color || '#c4973b'}
                    onChange={(color) => void saveConnection({ kind: 'update', id: conn.id, changes: { color } })}
                    size="sm"
                  />
                </div>
              </fieldset>

              <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-danger hover:bg-danger/10 transition"
                onClick={() => { onDeleteConnection(connContextMenu.connId); setConnContextMenu(null); }}>
                <Trash2 size={13} /> {t('timeline.deleteConnection')}
              </button>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Rename Timeline Modal */}
      <Modal
        open={renamingTimeline !== null}
        busy={renaming}
        onClose={() => { if (!renaming) setRenamingTimeline(null); }}
        title={t('timeline.renameTimeline')}
      >
        <fieldset disabled={renaming} className="space-y-4">
          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('timeline.labelTitle')}</label>
            <input
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              autoFocus
              className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
            />
          </div>
          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('timeline.labelDescription')}</label>
            <textarea
              value={renameDescription}
              onChange={(e) => setRenameDescription(e.target.value)}
              rows={2}
              className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition resize-none"
            />
          </div>
          {renameFailed && <p role="alert" className="text-sm text-danger">{t('common.saveFailed')}</p>}
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => void saveTimelineName()}
              disabled={!renameTitle.trim() || renaming}
              className="flex-1 py-2.5 bg-accent-gold text-deep font-semibold rounded-lg hover:bg-accent-amber transition disabled:opacity-50"
            >
              {t(renaming ? 'common.saving' : 'common.save')}
            </button>
            <button
              onClick={() => setRenamingTimeline(null)}
              className="flex-1 py-2.5 bg-elevated text-text-muted font-medium rounded-lg hover:bg-border transition"
            >
              {t('common.cancel')}
            </button>
          </div>
        </fieldset>
      </Modal>

      {/* Add/Edit Event Modal */}
      <Modal open={showEventForm} onClose={() => { if (!saving) { setShowEventForm(false); setEditingEvent(null); setSaveFailed(false); } }}
        dismissible={!formDirty}
        title={editingEvent ? t('timeline.editEvent') : t('timeline.newEvent')}>
        <fieldset disabled={saving} className="space-y-4">
          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('timeline.labelTitle')}</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={t('timeline.placeholderEventName')}
              className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
              autoFocus />
          </div>

          {/* Timeline selector (move between timelines) */}
          {timelines.length > 1 && (
            <div>
              <label className="block text-sm text-text-muted mb-1.5 flex items-center gap-1.5">
                <ArrowRightLeft size={13} /> {t('timeline.labelTimeline')}
              </label>
              <select
                data-testid="event-timeline" disabled={!!editingEvent?.bannerPreset&&!formBannerBaseline} aria-label={t('timeline.labelTimeline')}
                value={form.timelineId}
                onChange={(e) => {
                  const parsed = form.dateMode === 'world' ? readWorldForm(worldCalendar, form.worldText, form.worldTextEnd) : null;
                  const nextCalendar = calendarFor(e.target.value);
                  setForm({ ...form, timelineId: e.target.value, ...(parsed && !parsed.error ? { worldText: worldDateText(nextCalendar, parsed.fields.worldDate), worldTextEnd: worldDateText(nextCalendar, parsed.fields.worldDateEnd) } : {}) });
                }}
                className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
              >
                {timelines.map(tl => (
                  <option key={tl.id} value={tl.id}>{tl.title}</option>
                ))}
              </select>
            </div>
          )}

          {/* Event Type */}
          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('timeline.labelEventType')}</label>
            <div className="flex items-center gap-1 p-0.5 bg-elevated rounded-lg border border-border w-fit">
              {(['point', 'range', 'milestone'] as const).map(type => (
                <button key={type} onClick={() => setForm({ ...form, eventType: type })}
                  className={`px-3 py-1.5 text-xs rounded-md transition ${
                    form.eventType === type
                      ? 'bg-accent-gold/20 text-accent-gold font-semibold'
                      : 'text-text-muted hover:text-text-primary'
                  }`}>
                  {TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          {/* Date Mode Toggle + Inputs */}
          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('timeline.labelDate')}</label>
            <div className="flex items-center gap-1 mb-2 p-0.5 bg-elevated rounded-lg border border-border w-fit">
              <button onClick={() => setForm({ ...form, dateMode: 'text' })}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition ${
                  form.dateMode === 'text' ? 'bg-accent-gold/20 text-accent-gold font-semibold' : 'text-text-muted hover:text-text-primary'
                }`}>
                <Type size={12} /> {t('timeline.freeText')}
              </button>
              <button onClick={() => setForm({ ...form, dateMode: 'calendar' })}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition ${
                  form.dateMode === 'calendar' ? 'bg-accent-gold/20 text-accent-gold font-semibold' : 'text-text-muted hover:text-text-primary'
                }`}>
                <Calendar size={12} /> {t('timeline.calendar')}
              </button>
              <button onClick={() => setForm({ ...form, dateMode: 'world' })} data-testid="date-mode-world"
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition ${
                  form.dateMode === 'world' ? 'bg-accent-gold/20 text-accent-gold font-semibold' : 'text-text-muted hover:text-text-primary'
                }`}>
                <Globe size={12} /> {t('timeline.world.mode')}
              </button>
            </div>

            {form.dateMode === 'world' ? (
              worldCalendar ? (
                <div className="space-y-2">
                  <WorldDateField calendar={worldCalendar} label={t('timeline.startDate')} value={form.worldText} testId="world-date-start"
                    onChange={(worldText) => setForm({ ...form, worldText })} />
                  <WorldDateField calendar={worldCalendar} label={t('timeline.endDate')} value={form.worldTextEnd} optional testId="world-date-end"
                    onChange={(worldTextEnd) => setForm({ ...form, worldTextEnd })} />
                </div>
              ) : (
                <p className="text-xs text-text-muted">{t('timeline.world.noCalendarHint')}</p>
              )
            ) : form.dateMode === 'text' ? (
              <input value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}
                placeholder={t('timeline.placeholderFreeDateAlt')}
                className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition" />
            ) : (
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] text-text-dim mb-1">{t('timeline.startDate')}</label>
                  <input type="date" value={form.realDate}
                    onChange={(e) => setForm({ ...form, realDate: e.target.value })}
                    className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-[11px] text-text-dim mb-1">{t('timeline.endDate')} <span className="text-text-dim">{t('timeline.endDateOptional')}</span></label>
                  <input type="date" value={form.realDateEnd}
                    onChange={(e) => setForm({ ...form, realDateEnd: e.target.value })}
                    min={form.realDate || undefined}
                    className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition [color-scheme:dark]" />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('timeline.labelDescription')}</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={t('timeline.placeholderDescription')} rows={3}
              className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition resize-none" />
          </div>

          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('timeline.labelColor')}</label>
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} size="sm" />
          </div>

          <EventDetailsFields key={`${projectId}:${bannerScope.eraId??'base'}:${editingEvent?.timelineId??form.timelineId}:${editingEvent?.id??'new'}`} projectId={projectId} eventColor={form.color} event={editingEvent??undefined} banners={banners} tagSuggestions={tagSuggestions} value={form} onChange={details => setForm(current => ({ ...current, ...details }))} entries={codexEntries} mode={form.dateMode} hours={form.dateMode === 'world' ? worldCalendar?.hoursPerDay ?? 24 : 24} />

          {dateError && <p role="alert" className="text-sm text-danger">{t(dateError)}</p>}
          {saveFailed && <p role="alert" className="text-sm text-danger">{t('common.saveFailed')}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={handleSave} disabled={saving || Boolean(dateError)}
              className="flex-1 py-2.5 bg-accent-gold text-deep font-semibold rounded-lg hover:bg-accent-amber transition disabled:opacity-50">
              {saving ? t('common.saving') : editingEvent ? t('timeline.save') : t('timeline.create')}
            </button>
            <button onClick={() => { setShowEventForm(false); setEditingEvent(null); }}
              className="px-6 py-2.5 border border-border text-text-muted rounded-lg hover:bg-elevated transition">
              {t('timeline.cancel')}
            </button>
          </div>
        </fieldset>
      </Modal>
    </div>
  );
}
