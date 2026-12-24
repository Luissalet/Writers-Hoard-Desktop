import {localToolAtomKey,localToolAtomPending} from '@/engines/local/blocks/pending';
import ReaderBookCover from './ReaderBookCover';
import {safeReaderPresentation} from '../readerPresentation';
import ManuscriptsPanel from './ManuscriptsPanel';
import {manuscriptProject,manuscriptMetadata,manuscriptSummary,manuscriptChapterUpdatedIso,selectManuscriptWritings,writingManuscriptId} from '../manuscripts';
import {saveAuthoredWriting,cardOnlyChange} from '../toolDock/authoredSave';
import ToolDockPanel from '../toolDock/ToolDockPanel';
import {canLeaveToolDocks} from '../toolDock/pending';
import { useEraNavigate } from '@/services/worldEras/navigation';
import { Suspense, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Trash2,
  Lightbulb,
  PenLine,
  CheckCircle2,
  FileText,
  ArrowLeft,
  Hash,
  Cloud,
  ExternalLink,
  ArrowRightLeft,
  Copy,
  X,
  Maximize2,
  Minimize2,
  Check,
  BookDown,
  BookUp,
  History,
  LoaderCircle,
  CircleAlert,
  Undo2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ListTree,
  ListOrdered,
  FileDown,
  FileType2,
  BookOpen,
  BookOpenText,
  AlignJustify,
  File,
  Volume2,
  Grid3x3,
  List,
  Columns3,
  Rows3,
} from 'lucide-react';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { FootnoteMarkerStyle, FootnotePlacement, Writing, WritingStatus } from '@/types';
import type { PublishingProfile } from '@/types/projectTools';
import { generateId } from '@/utils/idGenerator';
import { countWords, stripHtml } from '@/utils/text';
import TiptapEditor from '@/components/editor/TiptapEditor';
import { useEnginePane, ownsEnginePaneEvent } from '@/engines/_shared/EnginePaneContext';
import { registerPendingFlusher } from '@/services/pendingWrites';
import { FootnoteNode } from '@/components/editor/footnotes/FootnoteNode';
import FootnotesPanel from '@/components/editor/footnotes/FootnotesPanel';
import { collectFootnotes, normalizeFootnotePlacement, normalizeFootnoteStyle } from '@/components/editor/footnotes/footnoteModel';
import type { PageLayoutOptions, PageNote } from '@/components/editor/pageMode/PageLayout';
import { usePageCount } from '@/components/editor/pageMode/usePageCount';
import { useAppStore } from '@/stores/appStore';
import { FOCUS_MODE_SHORTCUT, matchesShortcut, shortcutCaps } from '@/components/common/shortcuts';
import BookEditor from './BookEditor';
import ParallelDraftWorkspace, { type ParallelWorkspaceStart } from './ParallelDraftWorkspace';
import FocusChrome from './FocusChrome';
import FocusControls from './FocusControls';
import { useFocusPage, useFocusPrefs } from './chapterPage';
import { useAskForChange } from '@/components/editor/review/desk';
import { liveChapter, registerLiveTitle } from '../proposals/liveChapters';
import Slot from './extras/Slot';
import { writingsExtras, writingsPage } from './extras/index';
import type { ChapterContext } from './extras/types';
import TagInput from '@/components/common/TagInput';
import Modal from '@/components/common/Modal';
import EmptyState from '@/components/common/EmptyState';
import GoogleDocsPicker from './GoogleDocsPicker';
import GoogleDocBadge from './GoogleDocBadge';
import SyncButton from './SyncButton';
import SprintControl from './SprintControl';
import AiToolbar from './AiToolbar';
import JudgePanel from './JudgePanel';
import ContinuityPanel from './ContinuityPanel';
import VoicePanel from './voice/VoicePanel';
import type { DialogueAnchor } from '../voice/dialogue';
import { mapManuscript, navigateEditorToDialogue, placeIn } from '../voice/navigation';
import PacingPanel from './pacing/PacingPanel';
import EvidenceDraftPanel from './evidenceDraft/EvidenceDraftPanel';
import DriftPanel from './planDrift/DriftPanel';
import ReferencePanel from './ReferencePanel';
import { referenceDockPx, useReferencePrefs } from './referencePrefs';
import { useGhostText } from '@/components/editor/ghostText/useGhostText';
import CompileModal from './CompileModal';
import PublishedEditionsModal from '@/services/publishedEditions/PublishedEditionsModal';
import ManuscriptImportModal from './ManuscriptImportModal';
import HistoryModal from './HistoryModal';
import ReadingView from './ReadingView';
import RecentlyChanged from './RecentlyChanged';
import NarrativeCoveragePanel from './NarrativeCoveragePanel';
import PublishingProfileModal from '@/components/project/PublishingProfileModal';
import { buildManuscriptBoard, type ManuscriptViewMode } from '@/services/narrativeXray/manuscriptViews';
import { useEraWritingOperations, useEraSnapshotOperations } from '@/services/worldEras/writings';
import { useWorldEraScope } from '@/services/worldEras/hooks';
import { generateImageFromSelection } from '../generateImageFromSelection';
import { db } from '@/db';
import { touchProject, updateProject } from '@/db/operations';
import type { OutlineBeat } from '@/engines/outline/types';
import { useProject } from '@/hooks/useProjects';
import { useGoogleStore } from '@/stores/googleStore';
import { fetchGoogleDocForAi } from '@/services/googleDocs';
import { recordEditorActivity } from '@/services/writingActivity';
import { rememberProjectRoute } from '@/services/projectIntelligence';
import {
  closeAppWindow,
  keepAppWindow,
  registerCloseGuard,
  reportUnsavedWork,
} from '@/services/closeGuard';
import { isDesktop } from '@/utils/platform';
import { t as translateNow, useTranslation } from '@/i18n/useTranslation';
import { ConfirmDialog, onDataChanged, useDebouncedField, useDeepLinkParam, useLinkedSearch } from '@/engines/_shared';
import AnnotationSurface from '@/engines/annotations/components/AnnotationSurface';
import type { AnnotationAnchor } from '@/engines/annotations/types';
import { captureContext, getAnchorAdapter } from '@/engines/_shared/anchoring';
import {
  findQuoteRangeInDocument,
  navigateEditorToQuote,
  type JudgeFinding,
} from '@/services/judge';
import GettingStartedChecklist from '@/components/project/GettingStartedChecklist';
import {
  clearWritingRecoveryDraft,
  registerWritingRecoveryOwner,
  inspectWritingRecoveryDraft,
  writeWritingRecoveryDraft,
  type WritingRecoveryDraft,
} from '../recoveryJournal';
import { chapterSaved, onChapterSaved } from '../openChapter';
import {
  WritingConflictError,
  type DeletedWritingBundle,
} from '../operations';
import {
  compareManuscriptOrder,
  moveChapter,
  placeChapter,
  KICKER_MAX,
  numberedInOrder,
  renumberChapters,
  type ChapterAssignment,
  type ChapterDirection,
} from '../chapterOrder';
import {
  exportChapter,
  selectChapterExport,
  type ChapterExportOutput,
} from '../chapterExport';
import { applyChapterNumbers } from '../chapterOrderPersist';
import { chapterWorldLabel } from '../chapterWorldDate';
import ChapterWorldDate from './ChapterWorldDate';
import ProductionHandoff from '@/services/production/ProductionHandoff';
import { clockMinutes, normalizeClock } from '@/engines/timeline/eventDetails';
import { useWorldCalendar } from '@/engines/timeline/useWorldCalendar';
import { toast } from '@/components/common/toast';
import { ReadAloudPanel } from '@/components/read-aloud';
import { writingToReadAloudBlocks, type ReadAloudNoteAnchor } from '@/services/readAloud';

const STATUS_CONFIG: Record<WritingStatus, { icon: typeof Lightbulb; color: string; bg: string }> = {
  idea: { icon: Lightbulb, color: '#d4a843', bg: 'rgba(212, 168, 67, 0.12)' },
  draft: { icon: PenLine, color: '#4a7ec4', bg: 'rgba(74, 126, 196, 0.12)' },
  finished: { icon: CheckCircle2, color: '#4a9e6d', bg: 'rgba(74, 158, 109, 0.12)' },
};

/**
 * The list filter. `all` is not a status: it is the manuscript — every writing
 * of the project in reading order. Without it, moving chapter 3 to *finished*
 * took it out of the only list that also held 2 and 4.
 */
type StatusFilter = WritingStatus | 'all';

/** Accent-gold (`--color-accent-gold`), so the manuscript tab reads as the whole. */
const ALL_TAB_CONFIG = { icon: FileText, color: '#c4973b', bg: 'rgba(196, 151, 59, 0.12)' };

const LIST_TABS: Array<[StatusFilter, { icon: typeof Lightbulb; color: string; bg: string }]> = [
  ['all', ALL_TAB_CONFIG],
  ...(Object.entries(STATUS_CONFIG) as [WritingStatus, typeof STATUS_CONFIG['idea']][]),
];

/**
 * What one chapter can leave the card as, in the order a beta reader is
 * likeliest to want it: Word for the reader who marks up and mails it back,
 * ePub for the one who reads on a device, Markdown for the workshop thread.
 * HTML and PDF stay in the publishing studio, where a whole book is the point.
 */
const CHAPTER_EXPORT_FORMATS: Array<{
  output: ChapterExportOutput;
  icon: typeof Lightbulb;
  labelKey: string;
}> = [
  { output: 'docx', icon: FileType2, labelKey: 'writings.chapterExport.format.docx' },
  { output: 'epub', icon: BookOpen, labelKey: 'writings.chapterExport.format.epub' },
  { output: 'markdown', icon: FileText, labelKey: 'writings.chapterExport.format.markdown' },
];

/**
 * Previous / next chapter. Walks the same filtered + sorted array the list
 * shows, so what the chevrons call "next" is what the author sees next.
 */
function ChapterNav({
  previous,
  next,
  onNavigate,
}: {
  previous?: Writing;
  next?: Writing;
  onNavigate: (writing: Writing) => void;
}) {
  const { t } = useTranslation();
  const buttonClass =
    'p-1.5 rounded-lg transition border text-text-muted border-border hover:text-text-primary hover:bg-elevated disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-text-muted';
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => { if (previous) onNavigate(previous); }}
        disabled={!previous}
        title={previous ? previous.title : t('common.previous')}
        aria-label={t('common.previous')}
        className={buttonClass}
      >
        <ChevronLeft size={15} />
      </button>
      <button
        type="button"
        onClick={() => { if (next) onNavigate(next); }}
        disabled={!next}
        title={next ? next.title : t('common.next')}
        aria-label={t('common.next')}
        className={buttonClass}
      >
        <ChevronRight size={15} />
      </button>
    </div>
  );
}

/**
 * The chapter number, editable where the author reads it.
 *
 * Mounted with the writing's id as its key: switching chapters remounts it, so
 * `useDebouncedField`'s unmount flush writes the pending number to the row it
 * was typed into instead of the one just opened.
 */
function ChapterNumberField({
  writing,
  onUpdate,
}: {
  writing: Writing;
  onUpdate: (id: string, changes: Partial<Writing>) => Promise<void>;
}) {
  const { t } = useTranslation();
  const field = useDebouncedField(
    writing.chapter === undefined ? '' : String(writing.chapter),
    (value) => {
      const digits = value.replace(/\D/g, '');
      // Empty means "no number": Dexie's `update` drops a key set to undefined.
      return onUpdate(writing.id, { chapter: digits ? parseInt(digits, 10) : undefined });
    },
  );

  return (
    <span className="flex items-center gap-1">
      <Hash size={12} />
      {t('writings.chapter')}
      <input
        value={field.value}
        onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ''))}
        onBlur={field.onBlur}
        inputMode="numeric"
        placeholder={t('writings.chapterExample')}
        aria-label={t('writings.chapterOptional')}
        title={t('writings.chapterOptional')}
        className="w-12 px-1 py-0.5 text-center bg-transparent border-b border-border/60 text-text-primary outline-none transition focus:border-accent-gold placeholder:text-text-dim"
      />
    </span>
  );
}

/**
 * How the chapter stands in the book: a kicker read in place of its number
 * ("Prólogo", "Interludio") and whether it is held back from the book (kept in
 * the manuscript, left out of a whole-book export). Keyed by writing id, as
 * the number is, so a pending kicker lands on the chapter it was typed into.
 */
function ChapterBookFields({
  writing,
  onUpdate,
}: {
  writing: Writing;
  onUpdate: (id: string, changes: Partial<Writing>) => Promise<void>;
}) {
  const { t } = useTranslation();
  const field = useDebouncedField(
    writing.kicker ?? '',
    (value) => onUpdate(writing.id, { kicker: value.trim() ? value.trim().slice(0, KICKER_MAX) : undefined }),
  );
  return (
    <>
      <input
        value={field.value}
        onChange={(e) => field.onChange(e.target.value.slice(0, KICKER_MAX))}
        onBlur={field.onBlur}
        data-testid="writing-kicker"
        placeholder={t('writings.kicker.placeholder')}
        aria-label={t('writings.kicker.label')}
        title={t('writings.kicker.hint')}
        className="w-24 px-1 py-0.5 bg-transparent border-b border-border/60 text-text-primary outline-none transition focus:border-accent-gold placeholder:text-text-dim"
      />
      <label className="flex items-center gap-1 cursor-pointer" title={t('writings.heldBack.hint')}>
        <input
          type="checkbox"
          data-testid="writing-held-back"
          checked={writing.heldBack === true}
          onChange={(e) => void onUpdate(writing.id, { heldBack: e.target.checked ? true : undefined })}
          className="accent-accent-gold"
        />
        {t('writings.heldBack.label')}
      </label>
    </>
  );
}

/**
 * Synopsis and tags. Both could be set once, at creation, and never again —
 * the editor showed the synopsis nowhere and the tags nowhere at all. Keyed by
 * writing id for the same flush-on-switch reason as the chapter field.
 */
function WritingMetaFields({
  projectId,
  writing,
  tagSuggestions,
  onUpdate,
}: {
  projectId: string;
  writing: Writing;
  tagSuggestions: string[];
  onUpdate: (id: string, changes: Partial<Writing>) => Promise<void>;
}) {
  const { t } = useTranslation();
  const pane = useEnginePane();
  const hours = useWorldCalendar(projectId)?.calendar.hoursPerDay;
  const timeField = useDebouncedField(writing.sceneTime ?? '', async (value) => {
    const time = value.trim();
    if (clockMinutes(time, hours) !== null) {
      await onUpdate(writing.id, { sceneTime: time ? normalizeClock(time) : undefined });
    }
  });
  const detailsField = useDebouncedField((writing.preserveDetails ?? []).join('\n'), (value) =>
    onUpdate(writing.id, { preserveDetails: [...new Set(value.split('\n').map(line => line.trim()).filter(Boolean))] }));
  const invalidTime = clockMinutes(timeField.value.trim(), hours) === null;
  const synopsisField = useDebouncedField(
    writing.synopsis ?? '',
    (value) => onUpdate(writing.id, { synopsis: value.trim() ? value : undefined }),
  );

  return (
    <>
    <div className={`grid grid-cols-1 gap-4 items-start ${pane?.width !== undefined ? pane.width >= 1024 ? 'grid-cols-[minmax(0,1fr)_320px]' : '' : 'lg:grid-cols-[minmax(0,1fr)_320px]'}`}>
      <label className="block">
        <span className="block mb-1.5 text-[10px] text-text-dim uppercase tracking-wider font-medium">
          {t('writings.synopsisOptional')}
        </span>
        <input
          value={synopsisField.value}
          onChange={(e) => synopsisField.onChange(e.target.value)}
          onBlur={synopsisField.onBlur}
          placeholder={t('writings.synopsisPlaceholder')}
          className="w-full px-3 py-2 bg-elevated border border-border rounded-lg text-sm text-text-primary outline-none focus:border-accent-gold transition"
        />
      </label>
      <div>
        <span className="block mb-1.5 text-[10px] text-text-dim uppercase tracking-wider font-medium">
          {t('common.tags')}
        </span>
        <TagInput
          tags={writing.tags}
          onChange={(tags) => onUpdate(writing.id, { tags })}
          suggestions={tagSuggestions}
        />
      </div>
    </div>
    <ChapterWorldDate projectId={projectId} writing={writing} onUpdate={onUpdate} />
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <label className="block text-sm text-text-muted">
        {t('production.sceneTime')}
        <input
          value={timeField.value}
          onChange={event => timeField.onChange(event.target.value)}
          onBlur={timeField.onBlur}
          aria-invalid={invalidTime}
          placeholder="HH:mm"
          className="mt-1 block w-full rounded-lg border border-border bg-elevated px-3 py-2 text-text-primary"
        />
        {invalidTime && <span className="text-xs text-red-300">{t('production.invalidTime')}</span>}
      </label>
      <label className="block text-sm text-text-muted">
        {t('production.preserveDetails')}
        <textarea
          value={detailsField.value}
          onChange={event => detailsField.onChange(event.target.value)}
          onBlur={detailsField.onBlur}
          rows={2}
          className="mt-1 block w-full rounded-lg border border-border bg-elevated px-3 py-2 text-text-primary"
        />
      </label>
    </div>
    <ProductionHandoff projectId={projectId} writingId={writing.id} invalidTime={invalidTime} />
    </>
  );
}

/**
 * The outline beat this writing is being written against.
 *
 * `outlineBeats.linkedWritingId` has always existed, but only the outline side
 * could see it: sitting in the chapter, the author had no way to tell which
 * beat they were writing. One indexed read scoped to the project — never the
 * whole outline — and nothing at all when no beat points here.
 */
function LinkedBeatChip({ projectId, writingId }: { projectId: string; writingId: string }) {
  const { t } = useTranslation();
  const navigate = useEraNavigate();
  const [beat, setBeat] = useState<OutlineBeat | null>(null);

  useEffect(() => {
    let cancelled = false;
    void db.outlineBeats
      .where('projectId')
      .equals(projectId)
      .filter((row) => row.linkedWritingId === writingId)
      .first()
      .then((match) => {
        if (!cancelled) setBeat(match ?? null);
      })
      .catch((err) => console.error('[writings] linked beat lookup failed', err));
    return () => { cancelled = true; };
  }, [projectId, writingId]);

  if (!beat) return null;

  return (
    <button
      type="button"
      onClick={() => navigate(
        `/project/${encodeURIComponent(projectId)}/outline`
        + `?outline=${encodeURIComponent(beat.outlineId)}&beat=${encodeURIComponent(beat.id)}`,
      )}
      title={t('writings.linkedBeat')}
      aria-label={t('writings.linkedBeat')}
      className="inline-flex max-w-full items-center gap-1.5 px-2.5 py-1 bg-elevated/60 border border-border rounded-full text-[11px] text-text-muted hover:text-accent-gold hover:border-accent-gold/40 transition"
    >
      <ListTree size={11} className="flex-shrink-0" />
      <span className="truncate">{beat.title}</span>
    </button>
  );
}

/**
 * The catch on an edit nobody is waiting for — a status flip, a chapter number,
 * a tag, a synopsis the model wrote.
 *
 * `updateWriting` rejects for a row that is no longer there rather than
 * resolving over a chapter it never reached, so these calls can now fail. Only
 * the autosave has somewhere to SAY so (the indicator, and the dialog that
 * stops the editor closing quietly); these have to stay out of the console's
 * unhandled-rejection channel and leave the reporting to it. At module scope so
 * the `useCallback`s below can use it without a dependency that changes every
 * render.
 */
function reportSideEdit(err: unknown): void {
  console.error('[writings] a chapter edit could not be written', err);
}

/** Debounce for the editor autosave (ms). */
/**
 * The footnotes of the open chapter, for the page layout to print at the foot
 * of each sheet. The page plugin only knows positions; the footnote node is
 * the host's business.
 */
const collectPageNotes = (doc: ProseMirrorNode): PageNote[] =>
  collectFootnotes(doc).map((note) => ({ pos: note.pos, text: note.text }));

/** The chapter editor's extensions. One array for the life of the module: the editor reads it once. */
const CHAPTER_EDITOR_EXTENSIONS = [FootnoteNode];

const AUTOSAVE_MS = 1200;
/**
 * Somebody who types without stopping is saved too, this often. The journal alone
 * does not cover them: the browser takes minutes to put a long chapter's draft on
 * the disk, and a power cut took everything written since the last pause.
 */
const AUTOSAVE_MAX_MS = 8000;
/** A save that failed (a full disk) is tried again by itself: whoever has stopped writing must not have to notice. */
const RETRY_MS = 6000;
/** Throttled journal writes protect active typing without blocking every keypress. */
const RECOVERY_JOURNAL_MS = 250;
/** Cap per-flush "active seconds" so idle pauses don't inflate session time. */
const MAX_FLUSH_SECONDS = 120;

/**
 * `conflict` is not a failed save. It is the one state where the chapter has two
 * live versions — what is in the editor and what is now on disk — and the app
 * refuses to choose between them. Nothing is written while it lasts.
 */
type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

/**
 * The chapter as it stands on disk, when something that is not this editor put
 * it there. Held whole rather than as a flag: the writer is going to be shown a
 * choice between two texts, and both of them have to be in hand to offer it.
 */
interface IncomingChapter {
  /** The row's version, i.e. what the editor must write against to win. */
  version: number;
  title: string;
  content: string;
  wordCount: number;
}

interface EditorSession {
  openId: string | null;
  content: string;
  title: string;
  savedContent: string;
  savedTitle: string;
  savedWordCount: number;
  savedToolDock?: Writing['toolDock'];
  /**
   * The row version this session last saw confirmed — the token every flush
   * writes against, so a flush composed before somebody else's write can never
   * land on top of it. Moves only when a write of ours is confirmed, or when
   * the writer resolves a conflict.
   */
  savedVersion: number;
  /**
   * True from the moment the chapter is known to have moved underneath this
   * session until the writer says which text wins. The flag lives on the ref
   * rather than only in state because `flushSave` runs from unmount and
   * `beforeunload` handlers, where a stale closure over state would be the
   * difference between pausing and overwriting.
   */
  contested: boolean;
  lastFlushAt: number;
  /** When the oldest words not saved yet were written; null when there are none. */
  unsavedSince: number | null;
  savePromise: Promise<boolean> | null;
  journalTimer: number | null;
}

interface WritingsViewProps {
  projectId: string;
  writings: Writing[];
  onAdd: (writing: Writing) => Promise<void>;
  /**
   * The engine's generic `editItem`. Still declared, and still passed, but this
   * view no longer writes chapter rows through it: every write it makes has to
   * name the version it is writing against and hear back the version it
   * produced, and `makeEntityHook`'s `updateFn` contract — shared by every
   * engine in the app — carries neither. `writeWriting` below is the one path,
   * and it ends in the same `updateWriting` this does.
   */
  onEdit: (id: string, changes: Partial<Writing>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
}

export default function WritingsView({ projectId, writings:worldWritings, onAdd, onDelete, onRefresh }: WritingsViewProps) {
  const { t, locale } = useTranslation();
  const pane = useEnginePane();
  const scope = useWorldEraScope(projectId);
  const manuscriptQuery=useDeepLinkParam('manuscript'),linkedChapter=useDeepLinkParam('writing');
  const linkedOwner=worldWritings.find(row=>row.id===linkedChapter);
  const manuscriptId=linkedOwner?writingManuscriptId(linkedOwner):manuscriptQuery&&manuscriptQuery!=='library'?manuscriptQuery:'main';
  const writingScope=useMemo(()=>({kind:'manuscript' as const,id:manuscriptId}),[manuscriptId]);
  const writings=useMemo(()=>selectManuscriptWritings(worldWritings,writingScope),[worldWritings,writingScope]);
  const { expectDeletedWriting, getWriting, getWritingVersion, restoreDeletedWriting, takeLastDeletedWriting, updateWritingAtVersion } = useEraWritingOperations(projectId);
  const { ensureSnapshot, takeSnapshot } = useEraSnapshotOperations(projectId);
  const reportPaneTitle = pane?.reportTitle;
  const recoveryOwner = scope.eraId ? `${pane?.instanceId ?? 'main'}:era:${scope.eraId}` : pane?.primary ? undefined : pane?.instanceId;
  const saveOwner = `chapter:${pane?.instanceId ?? 'main'}:${projectId}`;
  const navigate = useEraNavigate();
  const statusLabel = (status: WritingStatus) => t(`writings.status.${status}`);
  // Drafts stays the landing tab. "All" is new, and making it the default
  // would move the ground under every author who already knows where their
  // work in progress is.
  const [activeStatus, setActiveStatus] = useState<StatusFilter>('draft');
  const [showCoverage, setShowCoverage] = useState(false);
  const [manuscriptView, setManuscriptView] = useState<ManuscriptViewMode>('list');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [openWriting, setOpenWriting] = useState<Writing | null>(null);
  const recoveryWritingId = openWriting?.id;
  useEffect(() => { if (recoveryWritingId) return registerWritingRecoveryOwner(projectId, recoveryWritingId, recoveryOwner); }, [recoveryWritingId, projectId, recoveryOwner]);
  useEffect(() => { reportPaneTitle?.(openWriting?.title); }, [openWriting?.title, reportPaneTitle]);
  const [parallelWorkspace, setParallelWorkspace] = useState<ParallelWorkspaceStart | null>(null);
  const parallelReturnSelection = useRef<{ writingId: string; from: number; to: number } | null>(null);
  const [editedContent, setEditedContent] = useState('');
  const [editedTitle, setEditedTitle] = useState('');
  const [showGooglePicker, setShowGooglePicker] = useState(false);
  const [pendingAnchor, setPendingAnchor] = useState<AnnotationAnchor | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  // What the last delete took away, held for 30 seconds so it can be taken back.
  const [undoBundle, setUndoBundle] = useState<DeletedWritingBundle | null>(null);
  const [pendingLeave, setPendingLeave] = useState(false);
  // The window close is waiting on an answer the writer has to give: the save
  // failed, so there is nothing left for the app to try on its own.
  const [pendingClose, setPendingClose] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const pageSurfaceRef = useRef<HTMLDivElement>(null);
  const askForChange = useAskForChange(pageSurfaceRef);
  const focusRootRef = useRef<HTMLDivElement>(null);
  const [focusPrefs, setFocusPrefs] = useFocusPrefs();
  const [recoveredDraft, setRecoveredDraft] = useState(false);
  // A crash draft whose chapter moved on underneath it. Held here rather than
  // pushed into the editor: the row is what opens, and the writer decides.
  const [recoveryConflict, setRecoveryConflict] = useState<WritingRecoveryDraft | null>(null);
  // The chapter as it now stands on disk, when something that is not this
  // editor rewrote it while it was open — the copilot answering a request, an
  // external client on the AI bridge, a project-wide replace, a second window.
  // Non-null is the whole conflict state: it holds the other text, it is what
  // the banner renders, and it is what pauses the autosave.
  const [incoming, setIncoming] = useState<IncomingChapter | null>(null);
  const [showCompile, setShowCompile] = useState(false);
  const [showPublishedEditions,setShowPublishedEditions]=useState(false);
  // Bringing an existing book in. Deliberately not gated on `writings.length`:
  // the project with nothing in it yet is exactly the one this is for.
  const [showManuscriptImport, setShowManuscriptImport] = useState(false);
  // Renumbering the whole book 1..n. It is a confirmation rather than a side
  // effect of anything else, so it needs a flag of its own; `orderBusy` is what
  // stops a second press from planning against a list the first one is still
  // rewriting.
  const [confirmRenumber, setConfirmRenumber] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyInitialSnapshotId, setHistoryInitialSnapshotId] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [showReadAloud, setShowReadAloud] = useState(false);
  // Reading mode: the manuscript as one scroll, read-only. `readingStartId` is
  // the piece it opens on — the chapter that was in the editor, when reading
  // was entered from there.
  const [reading, setReading] = useState(false);
  const [readingStartId, setReadingStartId] = useState<string | null>(null);
  // The whole book as one document (BookEditor). A full return like reading.
  const [bookMode, setBookMode] = useState(false);
  // The live Tiptap instance of the open chapter, for the panels beside it
  // (footnotes) and the page count. The setter is what TiptapEditor gets:
  // it is stable, so its effect does not re-run per render.
  const [liveEditor, setLiveEditor] = useState<Editor | null>(null);
  const pendingEditor = useRef<Editor|null>(null);
  const acceptEditor = useCallback((editor:Editor|null)=>{pendingEditor.current=editor;setLiveEditor(editor);},[]);
  const canLeaveOwned = useCallback(() => {
    const editor=pendingEditor.current;let pending=false;
    if(editor&&!editor.isDestroyed)editor.state.doc.descendants(node=>{const key=localToolAtomKey(node);if(key&&localToolAtomPending(editor,key))pending=true;});
    if(pending)toast.info(locale==='es'?'Guarda o descarta los cambios del bloque antes de salir.':'Save or discard the block changes before leaving.');
    return !pending;
  }, [locale]);

  useEffect(() => {
    const position = parallelReturnSelection.current;
    if (!liveEditor || !position || openWriting?.id !== position.writingId) return;
    liveEditor.commands.setTextSelection({ from: Math.min(position.from, liveEditor.state.doc.content.size), to: Math.min(position.to, liveEditor.state.doc.content.size) });
    parallelReturnSelection.current = null;
  }, [liveEditor, openWriting?.id]);
  const focusSession = useFocusPage({ active: focusMode, editor: liveEditor, root: focusRootRef, prefs: focusPrefs, words: focusMode ? countWords(editedContent) : 0 });
  const referencePrefs = useReferencePrefs(pane?.primary ? undefined : pane?.instanceId);
  const ghostText = useGhostText(projectId);
  const [pendingJudgeNavigation, setPendingJudgeNavigation] = useState<{
    writingId: string;
    quote: string;
    start?: number;
    dialogue?: DialogueAnchor;
    annotate: boolean;
  } | null>(null);
  // Flow or page, A4 or Letter: the writer's reading preferences (global).
  const readingPrefs = useAppStore((s) => s.reading);
  const setReadingPrefs = useAppStore((s) => s.setReading);
  const pageCount = usePageCount(liveEditor);
  // Only while the panel is open: `editedContent` changes on every keystroke,
  // and re-splitting the whole chapter each time was work nobody was reading.
  const readAloudBlocks = useMemo(
    () => openWriting && showReadAloud
      ? writingToReadAloudBlocks({ id: openWriting.id, title: editedTitle, content: editedContent })
      : [],
    [editedContent, editedTitle, openWriting, showReadAloud],
  );
  // What the buttons that OPEN the panel need to know, without building the
  // blocks: is there any visible text? Stops at the first character found.
  const hasReadableText = Boolean(openWriting) &&
    (editedTitle.trim() !== '' || /(?:^|>)\s*[^<\s]/.test(editedContent));

  const { accessToken } = useGoogleStore();
  const { project:worldProject } = useProject(projectId);
  const project=useMemo(()=>{if(!worldProject)return undefined;try{return manuscriptProject(worldProject,writingScope,scope.eraId);}catch{return undefined;}},[worldProject,writingScope,scope.eraId]);
  const worldCalendar = useWorldCalendar(projectId)?.calendar ?? null;
  const homeSummary=useMemo(()=>worldProject&&project?manuscriptSummary(worldProject,worldWritings,manuscriptId):undefined,[worldProject,project,worldWritings,manuscriptId]);
  const homeUpdatedIso=manuscriptChapterUpdatedIso(homeSummary?.lastChapterUpdatedAt??null);
  const projectTitle = project?.title || t('writings.compile.untitledProject');
  // Footnote marker style is a property of the manuscript, kept on the project row.
  const footnoteStyle = normalizeFootnoteStyle(project?.footnoteStyle);
  const handleFootnoteStyle = (style: FootnoteMarkerStyle) => {
    void updateProject(projectId, { footnoteStyle: style }).catch((error) => {
      toast.error(error instanceof Error ? error.message : String(error));
    });
  };
  // Where the notes are printed on export: under each chapter, or as one
  // "Notes" section at the end of the book. On the project row, like the style.
  const footnotePlacement = normalizeFootnotePlacement(project?.footnotePlacement);
  const handleFootnotePlacement = (placement: FootnotePlacement) => {
    void updateProject(projectId, { footnotePlacement: placement }).catch((error) => {
      toast.error(error instanceof Error ? error.message : String(error));
    });
  };

  // New writing form
  const [newTitle, setNewTitle] = useState('');
  const [newStatus, setNewStatus] = useState<WritingStatus>('draft');
  const [newSynopsis, setNewSynopsis] = useState('');
  const [newChapter, setNewChapter] = useState('');
  const [newTags, setNewTags] = useState<string[]>([]);

  // ---------------------------------------------------------------------
  // Autosave core.
  //
  // Everything the flush needs lives in a ref so unmount/window handlers never
  // see stale closures. One promise owns the session's save loop: writes are
  // serialized, edits made during a write are coalesced into the next write,
  // and the persisted baseline moves only after Dexie confirms success.
  // ---------------------------------------------------------------------
  const editorRef = useRef<EditorSession>({
    openId: null as string | null,
    content: '',
    title: '',
    savedContent: '',
    savedTitle: '',
    savedWordCount: 0,
    savedVersion: 0,
    contested: false,
    lastFlushAt: 0,
    unsavedSince: null,
    savePromise: null,
    journalTimer: null,
  });
  const mountedRef = useRef(true);

  // The list refresh, held in a ref.
  //
  // This view no longer writes chapter rows through `onEdit`. Every write it
  // makes has to name the version it is writing against and hear back the
  // version it produced, and `makeEntityHook`'s `updateFn` — the contract every
  // engine in the app shares — carries neither. So the writes go through
  // `updateWritingAtVersion` and ask for the same table refresh `onEdit` would
  // have done afterwards.
  //
  // Synced in an effect rather than assigned during render: writing a ref while
  // rendering is exactly what `react-hooks/refs` forbids.
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  /**
   * Every write this view makes to a chapter row, in one place, so the session's
   * version token cannot drift.
   *
   * `expectedVersion` is passed by the autosave and left off by the side edits
   * (status, tags, synopsis, chapter number). That split is not laziness: the
   * autosave carries the whole body and composed it seconds ago, so it is the
   * write that can destroy something; a status flip carries one field the writer
   * just chose and has nothing to lose a race with. What both need is for the
   * session to learn the version the write produced — otherwise a status change
   * would leave the autosave writing against a token the row no longer has, and
   * every subsequent flush would report a conflict that never happened.
   */
  const writeWriting = useCallback(
    async (id: string, changes: Partial<Writing>, expectedVersion?: number): Promise<number> => {
      const session = editorRef.current;
      const authored=expectedVersion!==undefined&&session.openId===id&&Object.keys(changes).length===3&&['title','content','wordCount'].every(key=>Object.hasOwn(changes,key));
      const saved=authored?await saveAuthoredWriting(scope,id,{title:session.savedTitle,content:session.savedContent,wordCount:session.savedWordCount,updatedAt:expectedVersion!,toolDock:session.savedToolDock},changes as Pick<Writing,'title'|'content'|'wordCount'>):undefined;
      const version=saved?.version??await updateWritingAtVersion(id,changes,expectedVersion);
      if(saved&&session.openId===id)session.savedToolDock=saved.toolDock;
      if (session.openId === id) session.savedVersion = version;
      if (saved) chapterSaved(id);
      await onRefreshRef.current?.();
      return version;
    },
    [updateWritingAtVersion, scope],
  );

  const persistRecoveryDraft = useCallback((session: EditorSession) => {
    if (!session.openId) return;
    writeWritingRecoveryDraft(
      projectId,
      session.openId,
      session.title,
      session.content,
      session.savedTitle,
      session.savedContent,
      recoveryOwner,
    );
  }, [projectId, recoveryOwner]);

  const flushSave = useCallback((): Promise<boolean> => {
    const session = editorRef.current;
    if (!session.openId) return Promise.resolve(true);
    if (session.savePromise) return session.savePromise;
    if (
      session.content === session.savedContent &&
      session.title === session.savedTitle
    ) {
      return Promise.resolve(true);
    }
    // A contested chapter is not saved, and not silently either: `false` is the
    // same answer a failed write gives, so Back, the chevrons and "Read from
    // here" all take the path they already take for unsaved work rather than
    // walking away from the question. The journal keeps taking the writer's
    // text throughout, so nothing is riding on this write landing.
    if (session.contested) return Promise.resolve(false);

    const saveLoop = async (): Promise<boolean> => {
      // `contested` is re-read on every pass, not only on the way in: the
      // listener below can raise the question while this loop is between two
      // writes, and the second write must not go out after that.
      while (
        session.openId &&
        !session.contested &&
        (session.content !== session.savedContent ||
          session.title !== session.savedTitle)
      ) {
        const writingId = session.openId;
        const content = session.content;
        const title = session.title;
        session.unsavedSince = null;
        const wordCount = countWords(content);
        const previousWordCount = session.savedWordCount;
        const now = Date.now();
        const seconds = session.lastFlushAt
          ? Math.min(MAX_FLUSH_SECONDS, (now - session.lastFlushAt) / 1000)
          : 0;

        // Synchronous fallback before crossing the async persistence boundary.
        if (session.journalTimer !== null) {
          window.clearTimeout(session.journalTimer);
          session.journalTimer = null;
        }
        persistRecoveryDraft(session);
        if (mountedRef.current && editorRef.current === session) {
          setSaveError(null);
          setSaveState('saving');
        }

        try {
          // Against the version this session last saw confirmed, so the write
          // lands on the chapter it was composed from or on nothing at all.
          await writeWriting(writingId, { content, title, wordCount }, session.savedVersion);
        } catch (err) {
          persistRecoveryDraft(session);
          if (err instanceof WritingConflictError) {
            // Somebody else got there first, and this text was refused rather
            // than written over theirs. Neither is lost: `updateWriting` filed
            // ours in the version history on the way out, theirs is the row.
            // From here it is the writer's choice, so stop writing and ask.
            session.contested = true;
            if (mountedRef.current && editorRef.current === session) {
              setSaveError(null);
              setSaveState('conflict');
              setIncoming({
                version: err.current.updatedAt,
                title: err.current.title,
                content: err.current.content,
                wordCount: err.current.wordCount || countWords(err.current.content),
              });
            }
            return false;
          }
          if (mountedRef.current && editorRef.current === session) {
            setSaveError(err instanceof Error ? err.message : String(err));
            setSaveState('error');
          }
          return false;
        }

        // Only a confirmed write advances the persisted baseline.
        session.savedContent = content;
        session.savedTitle = title;
        session.savedWordCount = wordCount;
        session.lastFlushAt = now;

        const wordsDelta = wordCount - previousWordCount;
        if (wordsDelta > 0 || seconds > 0) {
          void recordEditorActivity(projectId, wordsDelta, seconds);
          // Throttled inside; keeps the dashboard's "edited N days ago" honest.
          void touchProject(projectId);
        }

        const hasNewerChanges =
          session.content !== session.savedContent ||
          session.title !== session.savedTitle;
        if (hasNewerChanges) {
          persistRecoveryDraft(session);
          if (mountedRef.current && editorRef.current === session) {
            setSaveState('dirty');
          }
        } else {
          clearWritingRecoveryDraft(projectId, writingId, recoveryOwner);
          if (mountedRef.current && editorRef.current === session) {
            setRecoveredDraft(false);
            setSaveState('saved');
          }
        }
      }
      // A loop that stopped because the chapter became contested has not saved
      // what it was holding, and must not answer as though it had.
      return !session.contested;
    };

    session.savePromise = saveLoop().finally(() => {
      session.savePromise = null;
    });
    return session.savePromise;
  }, [persistRecoveryDraft, projectId, writeWriting, recoveryOwner]);

  // What is typed counts as the author's from its first moment: a text that comes from
  // elsewhere before the page is drawn again must not take that letter away.
  const takeTyped = useCallback((html: string) => {
    if (editorRef.current.openId) editorRef.current.content = html;
    setEditedContent(html);
  }, []);

  // Keep the ref in sync with typed state + debounce the flush.
  // Only for the chapter that is drawn: one opened a moment ago is not on the page yet, and the empty
  // page before it would be taken for its text, kept in the journal and saved over it.
  const drawnId = openWriting?.id;
  useEffect(() => {
    const s = editorRef.current;
    if (!s.openId || s.openId !== drawnId) return;
    s.content = editedContent;
    s.title = editedTitle;
    const dirty = editedContent !== s.savedContent || editedTitle !== s.savedTitle;
    if (!dirty) {
      if (!s.savePromise) {
        if (s.journalTimer !== null) {
          window.clearTimeout(s.journalTimer);
          s.journalTimer = null;
        }
        if (s.openId) clearWritingRecoveryDraft(projectId, s.openId, recoveryOwner);
        setRecoveredDraft(false);
        setSaveState('saved');
      }
      return;
    }
    // While two versions of the chapter are live, typing goes to the journal and
    // nowhere else. The debounce is not merely pointless here — it is the thing
    // that would overwrite somebody's work — and the indicator must keep saying
    // `conflict` rather than flickering back to "unsaved" on every keystroke.
    if (incoming) {
      if (s.journalTimer === null) {
        s.journalTimer = window.setTimeout(() => {
          s.journalTimer = null;
          persistRecoveryDraft(s);
        }, RECOVERY_JOURNAL_MS);
      }
      return;
    }
    setSaveError(null);
    setSaveState('dirty');
    if (s.journalTimer === null) {
      s.journalTimer = window.setTimeout(() => {
        s.journalTimer = null;
        persistRecoveryDraft(s);
      }, RECOVERY_JOURNAL_MS);
    }
    s.unsavedSince ??= Date.now();
    const autosaveTimer = window.setTimeout(() => {
      void flushSave();
    }, Math.max(0, Math.min(AUTOSAVE_MS, s.unsavedSince + AUTOSAVE_MAX_MS - Date.now())));
    return () => window.clearTimeout(autosaveTimer);
  }, [drawnId, editedContent, editedTitle, flushSave, incoming, persistRecoveryDraft, projectId, recoveryOwner]);

  useEffect(() => {
    if (saveState !== 'error') return;
    const timer = window.setTimeout(() => { void flushSave(); }, RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [saveState, flushSave]);

  // Flush on unmount (sidebar navigation, global-search jumps, etc.). The
  // journal is synchronous; the DB flush is best-effort once React is leaving.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const s = editorRef.current;
      if (s.journalTimer !== null) {
        window.clearTimeout(s.journalTimer);
        s.journalTimer = null;
      }
      if (
        s.openId &&
        (s.content !== s.savedContent || s.title !== s.savedTitle)
      ) {
        persistRecoveryDraft(s);
        void flushSave();
      }
    };
  }, [flushSave, persistRecoveryDraft]);

  // Flush on unload. The journal write is synchronous, so it lands whatever
  // happens to the async flush behind it.
  //
  // The `preventDefault()` that used to be here is gone in the desktop shell.
  // In a browser it raises "leave site?"; in an Electron renderer it cancels
  // the close and shows NOTHING, which is how the X came to look dead — and
  // how, with a save that kept failing, it became impossible to close the
  // window at all. Electron's close is answered by `closeGuard` below, where
  // there is a dialog to put the reason in. The web build keeps the prompt,
  // because there the browser really does show it.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const s = editorRef.current;
      if (!s.openId) return;
      const dirty = s.content !== s.savedContent || s.title !== s.savedTitle;
      if (!dirty) return;
      persistRecoveryDraft(s);
      void flushSave();
      if (isDesktop()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [flushSave, persistRecoveryDraft]);

  // ---------------------------------------------------------------------
  // Closing the desktop window.
  //
  // Same shape as the Back button, and for the same reason: a control that
  // silently refuses is worse than one that asks. The flush happens first, so
  // the ordinary unsaved close just works and the writer sees nothing at all.
  // Only a save that FAILED raises a dialog, and that dialog always has a way
  // out — the recovery journal already holds the draft, so closing is safe.
  // ---------------------------------------------------------------------
  useEffect(() => {
    return registerCloseGuard(async () => {
      if(!canLeaveOwned())return false;
      const s = editorRef.current;
      if (!s.openId) return true;
      const dirty = s.content !== s.savedContent || s.title !== s.savedTitle;
      if (!dirty) return true;
      // Synchronous, before anything can go wrong across the await below.
      persistRecoveryDraft(s);
      if (await flushSave()) return true;
      setPendingClose(true);
      return false;
    });
  }, [flushSave, persistRecoveryDraft,canLeaveOwned]);

  // What main is allowed to say if this renderer stops answering. Reported on
  // the transition rather than per keystroke, and cleared the moment the write
  // lands — while it is null main never intercepts the close at all, which is
  // what keeps the ordinary X instant.
  const unsaved = openWriting !== null && saveState !== 'saved';
  useEffect(() => { if (unsaved) return registerPendingFlusher(saveOwner, flushSave); }, [flushSave, saveOwner, unsaved]);
  useEffect(() => () => reportUnsavedWork(null, saveOwner), [saveOwner]);
  useEffect(() => {
    if (!unsaved) {
      reportUnsavedWork(null, saveOwner);
      return;
    }
    reportUnsavedWork({
      title: t('writings.closeWindow.stuckTitle'),
      message: t('writings.closeWindow.stuckMessage'),
      closeAnyway: t('writings.closeWindow.close'),
      keepOpen: t('writings.closeWindow.keepOpen'),
    }, saveOwner);
    // `locale` and not `t`: the translator is a new function every render.
  }, [unsaved, locale, saveOwner]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl/Cmd+S saves immediately; Mod+Shift+F toggles focus mode; Escape
  // leaves it.
  useEffect(() => {
    if (!openWriting) return;
    const handler = (e: KeyboardEvent) => {
      if (!ownsEnginePaneEvent(pane, e)) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void flushSave();
      } else if (matchesShortcut(e, FOCUS_MODE_SHORTCUT)) {
        if (e.repeat) return;
        e.preventDefault();
        if(canLeaveOwned())setFocusMode((on) => !on);
      } else if (e.key === 'Escape') {
        // A consult drawer open over the page closes first; focus mode stays.
        if (referencePrefs.consult) referencePrefs.setConsult(false);
        else if(canLeaveOwned())setFocusMode(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [openWriting, flushSave, pane, referencePrefs,canLeaveOwned]);

  // A proposed title is written into the field that is open, like a proposed text into the page.
  const liveTitleId = openWriting && !scope.eraId ? openWriting.id : undefined;
  useEffect(() => liveTitleId ? registerLiveTitle(liveTitleId, { read: () => editorRef.current.title, write: setEditedTitle }) : undefined, [liveTitleId]);

  // Focus mode is the page and nothing else: the overlay below hides the
  // app's own furniture, and the window goes to full screen for the rest —
  // title bar, taskbar, the other windows' edges. The Fullscreen API rather
  // than a new IPC: Electron answers `requestFullscreen` by putting the whole
  // window in full screen, and the web build gets the browser's for free.
  // `fullscreenchange` is the single way OUT — Esc, F11, our own button and
  // the OS all land there — so the overlay can never outlive the full
  // screen, nor the full screen the overlay.
  useEffect(() => {
    if (!focusMode) return;
    const root = document.documentElement;
    if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
      root.requestFullscreen().catch(() => {
        // Not granted (no user gesture left, or the platform declined): the
        // overlay alone still hides everything the app itself draws.
      });
    }
    const onChange = () => {
      if (!document.fullscreenElement&&canLeaveOwned()) setFocusMode(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [focusMode,canLeaveOwned]);

  const filtered = useMemo(
    () => writings
      .filter(w => activeStatus === 'all' || w.status === activeStatus)
      .sort(compareManuscriptOrder),
    [writings, activeStatus]
  );

  const manuscriptBoard = useMemo(
    () => buildManuscriptBoard(writings, manuscriptView),
    [writings, manuscriptView],
  );

  const counts = useMemo(() => ({
    all: writings.length,
    idea: writings.filter(w => w.status === 'idea').length,
    draft: writings.filter(w => w.status === 'draft').length,
    finished: writings.filter(w => w.status === 'finished').length,
  }), [writings]);

  // ---------------------------------------------------------------------
  // Manuscript order.
  //
  // The reorder arrows read their position from the WHOLE numbered manuscript,
  // never from the row's place in the list on screen: an arrow that swapped a
  // chapter with a neighbour the writer cannot see would look like an arrow
  // that did nothing.
  //
  // So they are offered exactly when the list on screen IS the whole numbered
  // manuscript — which is the condition, not the "All" tab. The app opens on
  // Borradores, and a project whose chapters are all drafts (every project,
  // early on) shows the entire book there; tying the arrows to a tab hid the
  // feature from precisely the writer who has just imported a manuscript and
  // needs it. The moment a numbered chapter is filtered out of view the arrows
  // go, because from then on a move could not mean what it looks like.
  // ---------------------------------------------------------------------
  const manuscriptOrder = useMemo(() => numberedInOrder(writings), [writings]);
  const manuscriptIndex = useMemo(
    () => new Map(manuscriptOrder.map((row, index) => [row.id, index])),
    [manuscriptOrder],
  );
  const wholeBookIsVisible = useMemo(() => {
    const visible = new Set(filtered.map(row => row.id));
    return manuscriptOrder.every(row => visible.has(row.id));
  }, [filtered, manuscriptOrder]);
  /** Empty exactly when the book already reads 1..n, which is what disables the action. */
  const renumberPlan = useMemo(() => renumberChapters(writings), [writings]);

  /** Tags already used in this project — offered while tagging a chapter. */
  const tagSuggestions = useMemo(
    () => [...new Set(writings.flatMap(w => w.tags))].sort((a, b) => a.localeCompare(b)),
    [writings],
  );

  // What reading mode reads: the list on screen, in manuscript order — so the
  // "All" tab reads the whole book and a status tab reads that pass of it.
  // A chapter that has left the current tab (its status was changed while it
  // was open) would otherwise be unreachable from "Read from here", so that
  // one case falls back to the whole manuscript rather than to chapter 1.
  const readingPieces = useMemo(() => {
    if (!readingStartId || filtered.some(w => w.id === readingStartId)) return filtered;
    return [...writings].sort(compareManuscriptOrder);
  }, [filtered, readingStartId, writings]);

  /** Status the New-writing form starts on; "All" is not a status to create into. */
  const newWritingStatus: WritingStatus = activeStatus === 'all' ? 'draft' : activeStatus;

  // Neighbours of the open writing inside the list the author is actually
  // looking at. -1 (the open writing is filtered out by the current tab)
  // leaves both chevrons disabled rather than jumping somewhere unrelated.
  const openIndex = openWriting ? filtered.findIndex(w => w.id === openWriting.id) : -1;
  const previousWriting = openIndex > 0 ? filtered[openIndex - 1] : undefined;
  const nextWriting =
    openIndex >= 0 && openIndex < filtered.length - 1 ? filtered[openIndex + 1] : undefined;

  // ---------------------------------------------------------------------
  // Live project word count — what a writing sprint measures.
  //
  // A sprint counts words added across the WHOLE project, not just the open
  // chapter, so the figure is every writing's saved `wordCount` (the same
  // number the autosave flush writes, and the same one `recordEditorActivity`
  // derives the daily totals from) plus whatever the open document has gained
  // since its last save — otherwise the readout would sit still for the length
  // of the autosave debounce on every sentence.
  //
  // The getter is stable and reads through refs on purpose: the sprint clock
  // calls it once a second from an interval built once per sprint, and a new
  // identity each render would tear that interval down and rebuild it.
  // ---------------------------------------------------------------------
  const projectWords = useMemo(
    () => worldWritings.reduce((sum, writing) => sum + (writing.wordCount || 0), 0),
    [worldWritings],
  );
  // Seeded rather than only synced: a child's effects run before its parent's,
  // and the sprint control reads this on its very first one.
  const projectWordsRef = useRef(projectWords);
  useEffect(() => {
    projectWordsRef.current = projectWords;
  }, [projectWords]);

  const getProjectWords = useCallback(() => {
    const session = editorRef.current;
    const unsaved = session.openId ? countWords(session.content) - session.savedWordCount : 0;
    return projectWordsRef.current + unsaved;
  }, []);

  // Deep link: `/project/:id/writings?writing=<id>`. Global search, Cmd+K and
  // annotation backlinks all navigate here; until now the URL landed on the
  // list and the author had to find the chapter again by hand.
  const deepLinkedWritingId = useDeepLinkParam('writing');
  const deepLinkedWorkspace = useDeepLinkParam('workspace');
  const deepLinkedDraft = useDeepLinkParam('draft');
  const deepLinkedCompare = useDeepLinkParam('compareWriting');
  const deepLinkedCompareDraft = useDeepLinkParam('compareDraft');
  // A page of its own over the list (./extras): the address says which one, so a link opens it and Back leaves it.
  const search = useLinkedSearch();
  const linkedPage = useMemo(() => writingsPage(new URLSearchParams(search)), [search]);
  const deepLinkedQuote = useDeepLinkParam('quote');
  const voiceParagraph = useDeepLinkParam('voiceParagraph');
  const voiceColumn = useDeepLinkParam('voiceColumn');
  const quoteLinkKey = deepLinkedWritingId && deepLinkedQuote
    ? JSON.stringify([deepLinkedWritingId, deepLinkedQuote, voiceParagraph, voiceColumn]) : null;
  const [quoteLinkSeen, setQuoteLinkSeen] = useState<string | null>(null);
  if (quoteLinkKey !== quoteLinkSeen) {
    setQuoteLinkSeen(quoteLinkKey);
    if (deepLinkedWritingId && deepLinkedQuote) {
      const dialogue = voiceParagraph != null && voiceColumn != null
        && /^\d+$/.test(voiceParagraph) && /^\d+$/.test(voiceColumn)
        ? { paragraph: Number(voiceParagraph), column: Number(voiceColumn), quote: deepLinkedQuote } : undefined;
      setPendingJudgeNavigation({ writingId: deepLinkedWritingId, quote: deepLinkedQuote, dialogue, annotate: false });
    }
  }

  const handleOpenWriting = useCallback((writing: Writing) => {
    if(!canLeaveOwned())return;
    // The chapter on screen is where the writer is: the dashboard's "Continue"
    // is only as current as whatever records that.
    rememberProjectRoute(projectId, { engineId: 'writings', entityId: writing.id });
    // A journal only reopens as the writer's text when the row is still where
    // the session that wrote it left off. One whose baseline no longer matches
    // was made against a version of the chapter that something else has since
    // replaced, so the ROW opens and the draft becomes a question — putting it
    // in the editor would autosave the older text over the newer one inside the
    // debounce, before the writer had read a word of either.
    const recovery = inspectWritingRecoveryDraft(writing, recoveryOwner);
    const draft = recovery.kind === 'draft' ? recovery.draft : null;
    const conflict = recovery.kind === 'conflict' ? recovery.draft : null;
    const content = draft?.content ?? writing.content;
    const title = draft?.title ?? writing.title;
    setOpenWriting(writing);
    setEditedContent(content);
    setEditedTitle(title);
    setSaveError(null);
    setRecoveredDraft(Boolean(draft));
    setSaveState(draft ? 'dirty' : 'saved');
    // Asked only where there is an editor to restore it into. A linked Google
    // Doc still gets the version filed below; it just has nowhere to answer.
    setRecoveryConflict(writing.isGoogleDoc ? null : conflict);
    // A question about the chapter being closed has no meaning in the one being
    // opened, and leaving it up would pause the new chapter's autosave.
    setIncoming(null);
    editorRef.current = {
      openId: writing.id,
      content,
      title,
      savedContent: writing.content,
      savedTitle: writing.title,
      savedWordCount: writing.wordCount || countWords(writing.content),
      savedToolDock: writing.toolDock,
      // The version this session is writing against from here on. It is the row
      // as handed to us, which is the row the list last read — if that is
      // already stale the first flush finds out and asks, which is the point.
      savedVersion: writing.updatedAt,
      contested: false,
      lastFlushAt: Date.now(),
      unsavedSince: null,
      savePromise: null,
      journalTimer: null,
    };
    // Version history: one automatic restore point per editing session,
    // capturing the document as it was BEFORE this session's changes.
    const sessionSnapshot = writing.isGoogleDoc
      ? Promise.resolve(null)
      : takeSnapshot(writing, 'auto');
    // A conflicted draft is filed as a version straight after it — before the
    // writer answers, and whichever way they answer. Version history is never
    // pruned, so from here the words survive both buttons, a closed dialog and
    // another crash. Only once that has actually landed does the journal go:
    // dropping it here is what stops a writer who keeps closing the question
    // from collecting one more copy of the same draft on every open, and
    // keeping it when the snapshot failed is what stops the one copy of the
    // text from being thrown away on the strength of a write that did not
    // happen.
    void sessionSnapshot.then(async () => {
      if (!conflict) return;
      const filed = await takeSnapshot(
        {
          id: writing.id,
          projectId: writing.projectId,
          title: conflict.title,
          content: conflict.content,
        },
        'manual',
      );
      if (filed) clearWritingRecoveryDraft(writing.projectId, writing.id, recoveryOwner);
    });
  }, [projectId, recoveryOwner, takeSnapshot,canLeaveOwned]);

  // A new linked chapter takes precedence over its surrounding book query.
  // Repeated params do nothing; a genuine retarget flushes the current draft
  // before opening the destination and ignores stale asynchronous completions.
  const deepLinkOpened = useRef<string | null>(null);
  useEffect(() => {
    if (parallelWorkspace) return;
    if (linkedPage) { deepLinkOpened.current = null; return; }
    if (!deepLinkedWritingId || deepLinkOpened.current === deepLinkedWritingId) return;
    const target = writings.find((w) => w.id === deepLinkedWritingId);
    if (!target) return;
    if(openWriting?.id===target.id){deepLinkOpened.current=target.id;return;}
    let live=true;
    const open=()=>{
      if(!live)return;
      deepLinkOpened.current=target.id;setActiveStatus(target.status);
      if(!bookMode){handleOpenWriting(target);return;}
      // The whole book is open over it: what it holds is saved first, and the chapter opens as it was left there.
      void (async()=>{await liveChapter(target.id)?.save?.();const fresh=await getWriting(target.id).catch(()=>undefined);setBookMode(false);handleOpenWriting(fresh??target);})();
    };
    if(!openWriting)open();
    else if(canLeaveOwned()&&canLeaveToolDocks(projectId,scope.eraId,pane?.instanceId))void flushSave().then(saved=>{
      if(!live)return;
      if(saved)open();else setPendingLeave(true);
    });
    return()=>{live=false;};
  }, [deepLinkedWritingId, writings, openWriting, handleOpenWriting, parallelWorkspace,linkedPage,flushSave,projectId,scope.eraId,pane?.instanceId,canLeaveOwned,bookMode,getWriting]);

  // The writer's answer to a draft whose chapter moved on. Both answers are
  // safe by the time they are offered — the draft is already a version — so
  // this is a choice about what the editor shows next, not about what survives.
  //
  // Restoring is an ordinary edit: the draft lands in the editor dirty and the
  // autosave writes it over a row that was snapshotted on open, so the writer
  // can still walk it back through History. Guarded by id because the question
  // is answered by hand and the chevrons are right there — a chapter's draft
  // must land in that chapter or nowhere.
  const handleRestoreRecoveredDraft = useCallback(() => {
    const draft = recoveryConflict;
    setRecoveryConflict(null);
    if (!draft || editorRef.current.openId !== draft.writingId) return;
    setEditedTitle(draft.title);
    setEditedContent(draft.content);
    setSaveError(null);
    setRecoveredDraft(true);
  }, [recoveryConflict]);

  // Keeping the saved chapter is also what Escape and the backdrop do, which is
  // why it is the cancel side: the non-destructive answer is the one a stray
  // keypress can reach.
  const handleKeepSavedChapter = useCallback(() => {
    setRecoveryConflict(null);
  }, []);

  /**
   * The chapter the editor holds, as a bare id.
   *
   * The subscription below must be torn down and rebuilt when the chapter
   * changes and at no other time; depending on the `openWriting` object would
   * rebuild it on every status flip, tag and synopsis edit as well.
   */
  const openWritingId = openWriting?.id ?? null;

  // ---------------------------------------------------------------------
  // Somebody else wrote to the chapter that is open.
  //
  // `notifyDataChanged` is how every write that goes around the entity hooks
  // announces itself: the AI bridge and the copilot (both arrive through
  // `runBridgeTool`), a project-wide replace, an undo. The list hooks have
  // always listened and refetched — and that was the whole of it. The open
  // editor never heard a thing, which is the other half of the silent
  // overwrite: after the copilot rewrote a chapter the editor still held the
  // pre-copilot text, and 1.2 seconds after the next keystroke it put it back.
  //
  // Listening here is what makes the loss avoidable rather than merely
  // detectable. The compare-and-swap in `updateWriting` is a backstop — by the
  // time it fires the writer has already typed a paragraph into a chapter that
  // was going nowhere. This tells them while both texts are still whole and
  // neither has been written over.
  //
  // The writings tools do not fill in `table` (the audit envelope records it
  // only for deletions), so an event that names no entity at all is CHECKED
  // rather than assumed irrelevant — one keyed read, which is exactly what
  // `dataChanged.ts` means by "refetch when in doubt".
  // ---------------------------------------------------------------------
  useEffect(() => {
    if (!openWritingId) return;
    const look = (entityId: string | undefined, beside: boolean) => {
      if (entityId && entityId !== openWritingId) return;
      void getWriting(openWritingId)
        .then((row) => {
          const session = editorRef.current;
          if (!mountedRef.current) return;
          // A chapter that is gone, or one the writer has already left. The
          // flush's own `WritingGoneError` path owns the deletion and says
          // something better about it than a banner could.
          if (!row || session.openId !== openWritingId) return;
          // Our own write, or an announcement about something else entirely.
          if (row.updatedAt === session.savedVersion) return;
          // A flush is already in the air, and it is the better judge: it wrote
          // against `savedVersion`, so if this other write landed first the
          // compare-and-swap refuses it and raises the question with the row it
          // lost to — and if it landed second, its own announcement brings us
          // back here with nothing in flight. Answering both would put the
          // question up twice.
          if (session.savePromise) return;

          // Only the chapter's card changed (its synopsis, its tags, a tool):
          // the page is still the one that was saved, with or without the
          // author's new words over it.
          if(cardOnlyChange({title:session.savedTitle,content:session.savedContent,wordCount:session.savedWordCount,updatedAt:session.savedVersion,toolDock:session.savedToolDock},row)){
            session.savedVersion=row.updatedAt;session.savedToolDock=row.toolDock;
            setOpenWriting(current=>current?.id===row.id?row:current);
            return;
          }
          const dirty =
            session.content !== session.savedContent || session.title !== session.savedTitle;
          if (!dirty) {
            // Nothing of the writer's is at stake, so showing them the new text
            // IS the non-destructive answer — the same rule `useDebouncedField`
            // has always applied to every other field in the app: adopt the
            // remote value when it changes and the field is clean. A question
            // here would be a question about nothing.
            session.content = row.content;
            session.title = row.title;
            session.savedContent = row.content;
            session.savedTitle = row.title;
            session.savedWordCount = row.wordCount || countWords(row.content);
            session.savedVersion = row.updatedAt;
            session.savedToolDock = row.toolDock;
            clearWritingRecoveryDraft(projectId, openWritingId, recoveryOwner);
            setEditedContent(row.content);
            setEditedTitle(row.title);
            setOpenWriting(current => (current && current.id === row.id ? row : current));
            setRecoveredDraft(false);
            setSaveError(null);
            setSaveState('saved');
            if (!beside) toast.info(translateNow('writings.externalChange.reloaded'));
            return;
          }

          session.contested = true;
          setSaveError(null);
          setSaveState('conflict');
          setIncoming({
            version: row.updatedAt,
            title: row.title,
            content: row.content,
            wordCount: row.wordCount || countWords(row.content),
          });
        })
        .catch(err => console.error('[writings] could not re-read the open chapter', err));
    };
    const changed = onDataChanged(({ entityId }) => look(entityId, false));
    // The panel beside this one saves the same chapter every few seconds: its words just arrive.
    const saved = onChapterSaved((id) => look(id, true));
    return () => { changed(); saved(); };
  }, [openWritingId, projectId, recoveryOwner, getWriting]);

  // ---------------------------------------------------------------------
  // Answering "this chapter changed underneath you".
  //
  // Both answers are non-destructive, and both are non-destructive for the same
  // reason: the text that is about to leave the screen is filed as a version
  // FIRST, and the answer is only carried out once that write is confirmed. A
  // snapshot that failed leaves the banner exactly where it was, because the
  // alternative is throwing away the only copy of something on the strength of
  // a write that did not happen — the mistake `takeSnapshot` was given a return
  // value to prevent.
  //
  // Version history is never pruned, so from the moment either button is
  // pressed both texts are permanent and a click apart in the history panel.
  // ---------------------------------------------------------------------

  /**
   * Keep what is in the editor. The other version is filed first, then the
   * session is rebased onto the row it lost to — same words in the editor, new
   * version token — so the flush that follows wins the compare-and-swap
   * honestly rather than by having the guard switched off.
   */
  const handleKeepMyChapter = useCallback(() => {
    const other = incoming;
    const session = editorRef.current;
    const writingId = session.openId;
    if (!other || !writingId) return;
    void takeSnapshot(
      { id: writingId, projectId, title: other.title, content: other.content },
      'manual',
    )
      .then((filed) => {
        if (!filed) {
          toast.error(translateNow('writings.externalChange.filingFailed'));
          return;
        }
        const s = editorRef.current;
        if (s.openId !== writingId) return;
        // The baseline moves to THEIR text, not ours: what is on disk is not
        // what the editor holds, so the flush has real work to do.
        s.savedContent = other.content;
        s.savedTitle = other.title;
        s.savedWordCount = other.wordCount;
        s.savedVersion = other.version;
        s.contested = false;
        setIncoming(null);
        return flushSave();
      })
      .catch(err => console.error('[writings] could not keep the editor text', err));
  }, [flushSave, incoming, projectId, takeSnapshot]);

  /**
   * Take the version that is on disk. What is in the editor is filed first, so
   * "show me theirs" costs the writer one click in History to get back to
   * their own paragraph.
   */
  const handleTakeIncomingChapter = useCallback(() => {
    const other = incoming;
    const session = editorRef.current;
    const writingId = session.openId;
    if (!other || !writingId) return;
    const mineTitle = session.title;
    const mineContent = session.content;
    void takeSnapshot(
      { id: writingId, projectId, title: mineTitle, content: mineContent },
      'manual',
    )
      .then((filed) => {
        if (!filed) {
          toast.error(translateNow('writings.externalChange.filingFailed'));
          return;
        }
        const s = editorRef.current;
        if (s.openId !== writingId) return;
        s.content = other.content;
        s.title = other.title;
        s.savedContent = other.content;
        s.savedTitle = other.title;
        s.savedWordCount = other.wordCount;
        s.savedVersion = other.version;
        s.contested = false;
        // The journal held the text that has just become a version; leaving it
        // would raise the same question again on the next open.
        clearWritingRecoveryDraft(projectId, writingId, recoveryOwner);
        setIncoming(null);
        setEditedContent(other.content);
        setEditedTitle(other.title);
        setOpenWriting(current =>
          current && current.id === writingId
            ? {
                ...current,
                title: other.title,
                content: other.content,
                wordCount: other.wordCount,
                updatedAt: other.version,
              }
            : current,
        );
        setRecoveredDraft(false);
        setSaveError(null);
        setSaveState('saved');
        toast.success(translateNow('writings.externalChange.tookIncoming'));
      })
      .catch(err => console.error('[writings] could not take the incoming chapter', err));
  }, [incoming, projectId, recoveryOwner, takeSnapshot]);

  const leaveEditor = useCallback(() => {
    setPendingLeave(false);
    // The window close was waiting on a question about this chapter. Closing
    // the editor answers it: there is nothing unsaved left to hold the window,
    // and `reportUnsavedWork(null)` stands the main process down for us.
    setPendingClose(false);
    editorRef.current.openId = null;
    editorRef.current.contested = false;
    setOpenWriting(null);
    setFocusMode(false);
    // Nothing left to answer about a chapter that is no longer open. The
    // writer's text is not lost by walking away: the journal still holds it,
    // and its baseline no longer matches the row, so reopening the chapter
    // raises it again as a recovery conflict — which files it as a version
    // before asking. Both texts survive leaving with the question unanswered.
    setRecoveryConflict(null);
    setIncoming(null);
  }, []);

  // The address stops naming the open chapter (the sidebar's «Escritos», the
  // Back button): the list is what it names now.
  const linkedBefore = useRef(deepLinkedWritingId);
  useEffect(() => {
    const before = linkedBefore.current;
    linkedBefore.current = deepLinkedWritingId;
    if (!before || deepLinkedWritingId || parallelWorkspace || editorRef.current.openId !== before) return;
    if (!canLeaveOwned() || !canLeaveToolDocks(projectId, scope.eraId, pane?.instanceId)) return;
    deepLinkOpened.current = null;
    void flushSave().then(saved => { if (editorRef.current.openId !== before) return; if (saved) leaveEditor(); else setPendingLeave(true); });
  }, [deepLinkedWritingId, parallelWorkspace, flushSave, leaveEditor, canLeaveOwned, projectId, scope.eraId, pane?.instanceId]);

  // And when the author walks away from the chapter it names (Back in the page, the next chapter), the address stops
  // naming it: with the old one left there, a link or the search to that same chapter would change nothing.
  const openBefore = useRef(openWritingId);
  useEffect(() => {
    const before = openBefore.current;
    openBefore.current = openWritingId;
    if (!before || before === openWritingId || before !== deepLinkedWritingId || linkedPage || parallelWorkspace) return;
    const params = new URLSearchParams(search);
    if (params.has('workspace')) return;
    for (const name of ['writing', 'quote', 'at', 'voiceParagraph', 'voiceColumn']) params.delete(name);
    deepLinkOpened.current = null;
    navigate(`/project/${encodeURIComponent(projectId)}/writings${params.size ? `?${params}` : ''}`, { replace: true });
  }, [openWritingId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!linkedPage || !openWriting) return;
    void flushSave().then(saved => { if (saved) leaveEditor(); else setPendingLeave(true); });
  }, [linkedPage, openWriting, flushSave, leaveEditor]);
  const openPage = useCallback((param: string, value = '1', more: Record<string, string> = {}) => {
    if (!canLeaveOwned() || !canLeaveToolDocks(projectId, scope.eraId, pane?.instanceId)) return;
    navigate(`/project/${encodeURIComponent(projectId)}/writings?${new URLSearchParams({ ...(editorRef.current.openId ? { writing: editorRef.current.openId } : {}), [param]: value, ...more })}`);
  }, [canLeaveOwned, navigate, pane?.instanceId, projectId, scope.eraId]);

  const handleOpenParallelWorkspace = useCallback(async (start: ParallelWorkspaceStart) => {
    if (!canLeaveOwned()||!canLeaveToolDocks(projectId,scope.eraId,pane?.instanceId)) return;
    if (!await flushSave()) { setPendingLeave(true); return; }
    const position = liveEditor && !liveEditor.isDestroyed ? { from: liveEditor.state.selection.from, to: liveEditor.state.selection.to } : undefined;
    if (position) parallelReturnSelection.current = { writingId: start.writingId, ...position };
    leaveEditor();
    setParallelWorkspace({ ...start, selection: position });
    const params = new URLSearchParams({ writing: start.writingId, workspace: 'drafts' });
    if (start.draftId) params.set('draft', start.draftId);
    if (start.compareWritingId || start.split) params.set('compareWriting', start.compareWritingId ?? start.writingId);
    if (start.compareDraftId) params.set('compareDraft', start.compareDraftId);
    navigate(`/project/${encodeURIComponent(projectId)}/writings?${params}`, { replace: true });
  }, [flushSave, leaveEditor, liveEditor, navigate, projectId, scope.eraId, pane?.instanceId,canLeaveOwned]);
  const appliedParallelLink = useRef('');
  useEffect(() => {
    if (deepLinkedWorkspace !== 'drafts' || !deepLinkedWritingId || parallelWorkspace || !writings.some(writing => writing.id === deepLinkedWritingId && !writing.isGoogleDoc)) return;
    const signature = [deepLinkedWritingId, deepLinkedDraft, deepLinkedCompare, deepLinkedCompareDraft].join('|');
    if (appliedParallelLink.current === signature) return;
    appliedParallelLink.current = signature;
    void handleOpenParallelWorkspace({ writingId: deepLinkedWritingId, draftId: deepLinkedDraft ?? undefined, compareWritingId: deepLinkedCompare ?? undefined, compareDraftId: deepLinkedCompareDraft ?? undefined });
  }, [deepLinkedWorkspace, deepLinkedWritingId, deepLinkedDraft, deepLinkedCompare, deepLinkedCompareDraft, parallelWorkspace, writings, handleOpenParallelWorkspace]);

  // Back used to be a silent no-op for as long as the save kept failing — the
  // button simply did nothing, with nothing on screen to say why. Ask instead:
  // the recovery journal already holds the draft, so leaving is safe.
  const handleCloseWriting = useCallback(async () => {
    if (!canLeaveOwned()||!canLeaveToolDocks(projectId,scope.eraId,pane?.instanceId)) return;
    const saved = await flushSave();
    if (!saved) {
      setPendingLeave(true);
      return;
    }
    leaveEditor();
  }, [flushSave, leaveEditor, projectId, scope.eraId, pane?.instanceId,canLeaveOwned]);

  // Retry closes the editor if the write finally lands; if it fails again the
  // author stays put with the error indicator, rather than in a dialog loop.
  const handleRetrySave = useCallback(() => {
    setPendingLeave(false);
    void flushSave().then((saved) => {
      if (saved) leaveEditor();
    });
  }, [flushSave, leaveEditor]);

  // The writer read the reason and still wants the window gone. The journal
  // holds the draft, so this is safe — and it is the answer that means the X
  // is never a dead button, however badly the save is going.
  const handleCloseAnyway = useCallback(() => {
    setPendingClose(false);
    closeAppWindow();
  }, []);

  // Staying is the cancel side, so it is what Escape and the backdrop reach —
  // the answer that costs nothing is the one a stray keypress can give.
  //
  // There is deliberately no "retry" button here. Retrying IS pressing the X
  // again: every close asks the guard, and the guard flushes before it answers.
  // A retry button that failed would have to either reopen this dialog (the
  // loop `handleRetrySave` exists to avoid) or swallow the request and leave
  // the X looking dead all over again.
  const handleKeepWindowOpen = useCallback(() => {
    setPendingClose(false);
    keepAppWindow();
  }, []);

  // Walking to the neighbouring chapter is leaving this one: flush first, and
  // when the write fails take exactly the Back button's path — the unsaved
  // dialog, never a chevron that silently does nothing.
  const handleNavigateWriting = useCallback(async (target: Writing) => {
    if (!canLeaveOwned()||!canLeaveToolDocks(projectId,scope.eraId,pane?.instanceId)) return;
    const saved = await flushSave();
    if (!saved) {
      setPendingLeave(true);
      return;
    }
    handleOpenWriting(target);
  }, [flushSave, handleOpenWriting, projectId, scope.eraId, pane?.instanceId,canLeaveOwned]);

  const stageJudgeAnnotation = useCallback((finding: JudgeFinding, body: string) => {
    let start = finding.anchor.start;
    let end = finding.anchor.end;
    if (body.slice(start, end) !== finding.anchor.quote) {
      start = body.indexOf(finding.anchor.quote);
      end = start < 0 ? -1 : start + finding.anchor.quote.length;
    }
    if (start < 0 || end <= start) {
      toast.error(t('judge.action.passageMoved'));
      return false;
    }
    setPendingAnchor({
      type: 'text_range',
      start,
      end,
      selectedText: body.slice(start, end),
      ...captureContext(body, start, end),
    });
    return true;
  }, [t]);

  const handleJudgeNavigate = useCallback((writingId: string, quote: string, start?: number, dialogue?: DialogueAnchor) => {
    if (openWriting?.id === writingId && liveEditor) {
      const found = dialogue ? navigateEditorToDialogue(liveEditor, dialogue) : navigateEditorToQuote(liveEditor, quote, start);
      if (!found) toast.error(t('judge.action.passageMoved'));
      return;
    }
    const target = writings.find(row => row.id === writingId);
    if (!target) {
      toast.error(t('judge.action.sourceMissing'));
      return;
    }
    setPendingJudgeNavigation({ writingId, quote, start, dialogue, annotate: false });
    void handleNavigateWriting(target);
  }, [handleNavigateWriting, liveEditor, openWriting?.id, t, writings]);

  const handleVoiceNavigate = useCallback((writingId: string, anchor: DialogueAnchor) => {
    handleJudgeNavigate(writingId, anchor.quote, undefined, anchor);
  }, [handleJudgeNavigate]);

  const cursorParagraph = useCallback(
    // A cursor nobody has placed is at the very start.
    () => (liveEditor && !liveEditor.isDestroyed && liveEditor.state.selection.from > 1 ? placeIn(mapManuscript(liveEditor.state.doc), liveEditor.state.selection.from).paragraph : undefined),
    [liveEditor],
  );

  const handleJudgeNavigateEntity = useCallback((engineId: string, entityId: string, quote: string) => {
    if (engineId === 'writings') {
      handleJudgeNavigate(entityId, quote);
      return;
    }
    const adapter = getAnchorAdapter(engineId);
    if (adapter) adapter.navigateToEntity(entityId, projectId, navigate);
    else toast.error(t('judge.action.sourceMissing'));
  }, [handleJudgeNavigate, projectId, t, navigate]);

  const handleReadAloudSource = useCallback((anchor: ReadAloudNoteAnchor, annotate: boolean) => {
    const body = stripHtml(editedContent);
    const start = body.indexOf(anchor.quote);
    if (start < 0) {
      toast.error(t('readAloud.integration.passageMoved'));
      return;
    }
    const end = start + anchor.quote.length;
    setShowReadAloud(false);
    if (liveEditor) navigateEditorToQuote(liveEditor, anchor.quote, start);
    if (annotate) {
      setPendingAnchor({
        type: 'text_range',
        start,
        end,
        selectedText: anchor.quote,
        ...captureContext(body, start, end),
      });
    }
  }, [editedContent, liveEditor, t]);

  const handleJudgeAnnotation = useCallback((finding: JudgeFinding) => {
    if (openWriting?.id === finding.writingId && liveEditor) {
      navigateEditorToQuote(liveEditor, finding.anchor.quote, finding.anchor.start);
      stageJudgeAnnotation(finding, stripHtml(editedContent));
      return;
    }
    const target = writings.find(row => row.id === finding.writingId);
    if (!target) {
      toast.error(t('judge.action.sourceMissing'));
      return;
    }
    setPendingJudgeNavigation({
      writingId: finding.writingId,
      quote: finding.anchor.quote,
      start: finding.anchor.start,
      annotate: true,
    });
    void handleNavigateWriting(target);
  }, [editedContent, handleNavigateWriting, liveEditor, openWriting?.id, stageJudgeAnnotation, t, writings]);

  useEffect(() => {
    if (!pendingJudgeNavigation || !liveEditor || openWriting?.id !== pendingJudgeNavigation.writingId) return;
    const pending = pendingJudgeNavigation;
    const frame = window.requestAnimationFrame(() => {
      const found = pending.dialogue
        ? navigateEditorToDialogue(liveEditor, pending.dialogue)
        : navigateEditorToQuote(liveEditor, pending.quote, pending.start);
      if (!found) {
        toast.error(t('judge.action.passageMoved'));
      } else if (pending.annotate) {
        const body = stripHtml(editorRef.current.content);
        const exactAtAnchor = pending.start !== undefined
          && body.slice(pending.start, pending.start + pending.quote.length) === pending.quote;
        const start = exactAtAnchor ? pending.start! : body.indexOf(pending.quote);
        if (start >= 0) {
          setPendingAnchor({
            type: 'text_range',
            start,
            end: start + pending.quote.length,
            selectedText: pending.quote,
            ...captureContext(body, start, start + pending.quote.length),
          });
        }
      }
      setPendingJudgeNavigation(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [liveEditor, openWriting?.id, pendingJudgeNavigation, t]);

  const handleJudgeSuggestion = useCallback(async (finding: JudgeFinding): Promise<boolean> => {
    const suggestion = finding.suggestion;
    if (!suggestion || !liveEditor || openWriting?.id !== finding.writingId) {
      toast.error(t('judge.action.openTargetFirst'));
      return false;
    }
    const range = findQuoteRangeInDocument(liveEditor.state.doc, suggestion.before, finding.anchor.start);
    if (!range) {
      toast.error(t('judge.action.passageMoved'));
      return false;
    }
    try {
      // The exact in-memory text is versioned BEFORE the editor transaction.
      // If IndexedDB rejects the snapshot, no character on screen is changed.
      await ensureSnapshot({
        id: openWriting.id,
        projectId,
        title: editedTitle,
        content: editedContent,
      }, 'pre-ai');
      liveEditor.view.dispatch(
        liveEditor.state.tr.insertText(suggestion.after, range.from, range.to),
      );
      liveEditor.commands.focus();
      toast.success(t('judge.action.applied'));
      return true;
    } catch (error) {
      console.error('[judge] could not snapshot and apply suggestion', error);
      toast.error(t('judge.action.applyFailed'));
      return false;
    }
  }, [editedContent, editedTitle, liveEditor, openWriting?.id, projectId, t, ensureSnapshot]);

  // Opening a piece from the "changed recently" panel, which spans the whole
  // project: land in a tab that contains it, so the editor's prev/next
  // chevrons walk its neighbours instead of sitting disabled. A writer already
  // looking at the whole manuscript is left where they are.
  const handleOpenRecent = useCallback((writing: Writing) => {
    setActiveStatus(current =>
      current === 'all' || current === writing.status ? current : writing.status,
    );
    handleOpenWriting(writing);
  }, [handleOpenWriting]);

  // Reading mode from the list: nothing is open, so nothing has to be saved.
  const handleReadList = useCallback(() => {
    setReadingStartId(null);
    setReading(true);
  }, []);

  // Reading mode from the editor, opening on the chapter that was in it. The
  // editor is left first — the same flush, and the same unsaved-changes dialog
  // on failure, as the Back button — so no draft is left behind a read-only
  // surface that cannot save it.
  const handleReadFromHere = useCallback(async () => {
    const startId = editorRef.current.openId;
    if (!canLeaveOwned()||!canLeaveToolDocks(projectId,scope.eraId,pane?.instanceId)) return;
    const saved = await flushSave();
    if (!saved) {
      setPendingLeave(true);
      return;
    }
    leaveEditor();
    setReadingStartId(startId);
    setReading(true);
  }, [flushSave, leaveEditor, projectId, scope.eraId, pane?.instanceId,canLeaveOwned]);

  // Leaving reading mode for the editor: one piece, at the point it was read.
  const handleReadingOpenInEditor = useCallback((writing: Writing) => {
    setReading(false);
    setReadingStartId(null);
    handleOpenWriting(writing);
  }, [handleOpenWriting]);

  const handleReadingClose = useCallback(() => {
    setReading(false);
    setReadingStartId(null);
  }, []);

  // The whole book from the editor: the open chapter is flushed and closed
  // first, because the book loads every chapter from Dexie and edits it there.
  const handleOpenBookFromEditor = useCallback(async () => {
    if (!canLeaveOwned()||!canLeaveToolDocks(projectId,scope.eraId,pane?.instanceId)) return;
    const saved = await flushSave();
    if (!saved) {
      setPendingLeave(true);
      return;
    }
    leaveEditor();
    setBookMode(true);
  }, [flushSave, leaveEditor, projectId, scope.eraId, pane?.instanceId,canLeaveOwned]);

  // From the row on disk, not from the list: the book flushed the chapter a
  // moment ago, and the list is the refetch BEFORE that write — opening what
  // it holds would put the pre-flush text in the editor and, 1.2 s later,
  // write it back over the flush.
  const handleBookOpenChapter = useCallback(async (id: string) => {
    let target: Writing | undefined;
    try {
      target = await getWriting(id);
    } catch (err) {
      console.error('[writings] could not read the chapter to open', err);
    }
    target ??= writings.find((w) => w.id === id);
    setBookMode(false);
    if (target) handleOpenWriting(target);
  }, [writings, handleOpenWriting, getWriting]);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    const writing: Writing = {
      id: generateId('wrt'),
      ...(manuscriptId!=='main'?{manuscriptId}:{}),
      projectId,
      title: newTitle,
      status: newStatus,
      content: '',
      synopsis: newSynopsis || undefined,
      wordCount: 0,
      chapter: newChapter ? parseInt(newChapter) : undefined,
      tags: newTags,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await onAdd(writing);
    setNewTitle('');
    setNewStatus('draft');
    setNewSynopsis('');
    setNewChapter('');
    setNewTags([]);
    setShowCreateForm(false);
    // Straight into the editor — creating and then hunting for the new doc
    // in the list was a dead-end flow.
    handleOpenWriting(writing);
  };

  const handleSaveContent = async () => {
    if (!canLeaveOwned()||!canLeaveToolDocks(projectId,scope.eraId,pane?.instanceId)) return;
    const saved = await flushSave();
    // A Save button that quietly does nothing is the failure mode this editor
    // has been bitten by before (see the Back button). While the chapter is
    // contested nothing may be written, so say which question is in the way.
    if (!saved && editorRef.current.contested) toast.info(t('writings.externalChange.hint'));
    if (!saved || !openWriting) return;
    setOpenWriting({ ...openWriting, content: editedContent, title: editedTitle, wordCount: countWords(editedContent) });
  };

  const handleStatusChange = (writingId: string, newSt: WritingStatus) => {
    // Unguarded, like the other side edits, but through `writeWriting` all the
    // same: a status flipped on the chapter that is open moves the row's
    // version, and a session that did not hear about it would report its next
    // autosave as a conflict with nobody.
    void writeWriting(writingId, { status: newSt }).catch(reportSideEdit);
    if (openWriting?.id === writingId) {
      setOpenWriting({ ...openWriting, status: newSt });
    }
  };

  const handleDuplicate = (writing: Writing, targetStatus: WritingStatus) => {
    const now = Date.now();
    void onAdd({
      ...writing,
      id: generateId('wrt'),
      status: targetStatus,
      title: `${writing.title} ${t('writings.copyLabel')}`,
      createdAt: now,
      updatedAt: now,
      // Strip Google Doc link from copies
      googleDocId: undefined,
      googleDocUrl: undefined,
      googleDocName: undefined,
      lastSyncedAt: undefined,
      syncDirection: undefined,
      isGoogleDoc: undefined,
    });
  };

  // Card action menu state — close on outside click
  const [cardMenuId, setCardMenuId] = useState<string | null>(null);
  const closeCardMenu = useCallback(() => setCardMenuId(null), []);
  useEffect(() => {
    if (!cardMenuId) return;
    const handler = () => closeCardMenu();
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [cardMenuId, closeCardMenu, projectId, scope.eraId, pane?.instanceId]);

  // ---------------------------------------------------------------------
  // Sending one chapter out.
  //
  // The assembly is `chapterExport.ts`, beside the publishing modules whose
  // composer and format writers it borrows. What is left here is the three
  // things only a view can do: hand the module the reader's language, ask
  // before exporting something with nothing in it, and say what happened.
  // ---------------------------------------------------------------------
  const [pendingChapterExport, setPendingChapterExport] = useState<
    { ids: string[]; output: ChapterExportOutput; title: string } | null
  >(null);

  const runChapterExport = useCallback(async (ids: string[], output: ChapterExportOutput) => {
    const result = await exportChapter(writings, ids, output, {
      projectTitle,
      // The manuscript's own heading word, so a chapter sent on its own reads
      // exactly as it reads inside the compiled book.
      chapterLabel: t('projectTools.publishing.chapterLabel.manuscript'),
      untitledLabel: t('projectTools.publishing.untitled'),
      wordLabel: t('writings.words'),
      notesLabel: t('writings.footnotes.endnotesTitle'),
      footnoteStyle,
      footnotePlacement,
      locale,
    });
    if (result.ok) {
      toast.success(t('projectTools.publishing.exported').replace('{name}', result.filename ?? ''));
      if (result.omittedImageCount) {
        toast.info(t('projectTools.publishing.portableImagesOmitted').replace(
          '{count}',
          String(result.omittedImageCount),
        ));
      }
      return;
    }
    if (result.reason === 'google-docs-without-content') {
      toast.error(t('projectTools.publishing.googleDocsEmptyError').replace(
        '{titles}',
        result.googleDocsWithoutContent.map(doc => doc.title).join(', '),
      ));
      return;
    }
    console.error('[writings] could not export the chapter', result.error);
    toast.error(result.error || t('projectTools.publishing.exportError'));
  }, [footnotePlacement, footnoteStyle, locale, projectTitle, t, writings]);

  const startChapterExport = useCallback((writing: Writing, output: ChapterExportOutput) => {
    setCardMenuId(null);
    // A chapter with no prose in it compiles to a file with no prose in it,
    // and the writer hears about that from the reader. It is the one mis-click
    // a single-press export can make expensive, so it is the one it asks
    // about — and it asks rather than refuses, because a placeholder sent on
    // purpose is a thing a workshop does ask for.
    if (selectChapterExport(writings, [writing.id]).emptyWritings.length > 0) {
      setPendingChapterExport({ ids: [writing.id], output, title: writing.title });
      return;
    }
    void runChapterExport([writing.id], output);
  }, [runChapterExport, writings]);

  // Every editor write that is NOT the autosave loop — chapter number,
  // synopsis, tags, the AI's synopsis. Persist, then keep the open copy in
  // step so the header and the manuscript order show the new value at once.
  //
  // The state update is guarded by id on purpose: a debounced field can flush
  // on its way out, once the author has already moved to the next chapter.
  // That write belongs to the row it was typed into and must not drag the
  // editor back to it.
  //
  // Written through `writeWriting` rather than `onEdit` so the session hears the
  // version each of these produced. Unguarded on purpose: a status flip or a tag
  // is a field the writer chose a moment ago, not a body composed minutes ago,
  // and refusing it because the copilot touched the synopsis would be pedantry.
  const handleMetaUpdate = useCallback((id: string, changes: Partial<Writing>): Promise<void> => {
    const persistence = writeWriting(id, changes).then(() => undefined);
    void persistence.catch(reportSideEdit);
    setOpenWriting(current => (current && current.id === id ? { ...current, ...changes } : current));
    return persistence;
  }, [writeWriting]);

  const handleSynopsisUpdate = (synopsis: string) => {
    if (!openWriting) return;
    handleMetaUpdate(openWriting.id, { synopsis });
  };

  // ---------------------------------------------------------------------
  // Changing the manuscript's order.
  //
  // Both actions take the same path — a plan from `chapterOrder.ts`, one
  // transaction, one refresh — and neither goes through `onEdit`, whose hook
  // refetches the whole table after every single write. On a forty-chapter
  // renumber that is forty reads of forty chapters' html, with the list
  // rearranging itself in front of the writer after each one.
  // ---------------------------------------------------------------------
  const applyOrderPlan = useCallback(async (plan: ChapterAssignment[]): Promise<boolean> => {
    if (plan.length === 0) return false;
    setOrderBusy(true);
    try {
      await applyChapterNumbers(projectId, plan, scope,manuscriptId);
      await onRefresh?.();
      return true;
    } catch (err) {
      // The transaction rolled back: the numbering is exactly as it was, and
      // saying so is the whole point of the message.
      console.error('[writings] could not change the chapter numbers', err);
      toast.error(t('writings.chapterOrder.error'));
      return false;
    } finally {
      setOrderBusy(false);
    }
  }, [onRefresh, projectId, t, scope,manuscriptId]);

  const handleMoveChapter = useCallback(
    (id: string, direction: ChapterDirection) => applyOrderPlan(moveChapter(writings, id, direction)),
    [applyOrderPlan, writings],
  );
  /** A chapter dragged onto another takes its place in the book; the others move along. */
  const handlePlaceChapter = useCallback(
    (id: string, index: number) => applyOrderPlan(placeChapter(writings, id, index)),
    [applyOrderPlan, writings],
  );
  // The chapter held by its grip, and the one it would land on.
  const [draggingChapter, setDraggingChapter] = useState<string | null>(null);
  const [chapterDropAt, setChapterDropAt] = useState<string | null>(null);

  const handleRenumber = useCallback(async () => {
    setConfirmRenumber(false);
    const count = manuscriptOrder.length;
    if (await applyOrderPlan(renumberPlan)) {
      toast.success(t('writings.chapterOrder.renumbered').replace('{count}', String(count)));
    }
  }, [applyOrderPlan, manuscriptOrder.length, renumberPlan, t]);

  const pendingDeleteWriting = pendingDeleteId ? writings.find(w => w.id === pendingDeleteId) : undefined;

  // The delete is undoable for 30 seconds. `deleteWriting` now reads everything
  // it removes — the row, its whole (never-pruned) version history, its margin
  // notes and their reference rows, and the outline beats it unlinks — and
  // parks that bundle for the one id this view armed; `takeLastDeletedWriting(id)`
  // collects it the moment that delete resolves, and answers null for anything
  // else, so a delete made elsewhere (the copilot, through the AI bridge) while
  // ours was in flight can never be offered back here as if it were this one.
  // The window is deliberately short: this is a way back from a mis-click, not
  // a second trash can.
  useEffect(() => {
    if (!undoBundle) return;
    const timer = window.setTimeout(() => setUndoBundle(null), 30_000);
    return () => window.clearTimeout(timer);
  }, [undoBundle]);

  const undoDelete = () => {
    const bundle = undoBundle;
    if (!bundle) return;
    setUndoBundle(null);
    void restoreDeletedWriting(bundle)
      .then(() =>
        toast.success(t('writings.undoDelete.restored').replace('{name}', bundle.writing.title)),
      )
      .catch((err) => {
        console.error('[writings] failed to restore deleted writing', err);
        toast.error(t('writings.undoDelete.error'));
      });
  };

  const confirmDeleteDialog = (
    <>
      <ConfirmDialog
        open={pendingDeleteId !== null}
        destructive
        message={t('writings.confirmDelete').replace('{name}', pendingDeleteWriting?.title ?? '')}
        onConfirm={() => {
          const id = pendingDeleteId;
          setPendingDeleteId(null);
          if (!id) return;
          if (openWriting?.id === id) {
            editorRef.current.openId = null; // don't autosave a deleted doc
            setOpenWriting(null);
          }
          // Armed before the delete, because `onDelete` resolves only after the
          // hook's own full-table refresh — a long window for another delete
          // to land in.
          expectDeletedWriting(id);
          void onDelete(id)
            .then(() => {
              clearWritingRecoveryDraft(projectId, id, recoveryOwner);
              setUndoBundle(takeLastDeletedWriting(id));
            })
            .catch((err) => console.error('[writings] failed to delete writing', err));
        }}
        onCancel={() => setPendingDeleteId(null)}
      />

      {/* The toast helper carries no action, so the Undo gets its own bar —
          offset from the toast stack so the two never sit on top of each other. */}
      {undoBundle && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded-lg border border-border bg-elevated px-3.5 py-2.5 shadow-lg shadow-black/30"
        >
          <span className="text-sm text-text-primary">
            {t('writings.undoDelete.message').replace('{name}', undoBundle.writing.title)}
          </span>
          <button
            type="button"
            onClick={undoDelete}
            className="flex items-center gap-1.5 rounded-md border border-accent-gold/40 px-2.5 py-1 text-xs font-semibold text-accent-gold transition hover:bg-accent-gold/10"
          >
            <Undo2 size={13} />
            {t('writings.undoDelete.action')}
          </button>
          <button
            type="button"
            onClick={() => setUndoBundle(null)}
            className="text-text-dim transition hover:text-text-primary"
            aria-label={t('common.dismiss')}
            title={t('common.dismiss')}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );

  const confirmLeaveDialog = (
    <>
      {/* Leaving with the save refused. A CONTESTED chapter gets its own copy
          of this: nothing failed, so "could not be saved: " with an empty
          reason would be a lie, and "Retry save" would refuse again for as long
          as the banner goes unanswered. Cancel goes back to the banner, and
          leaving stays safe — the journal still holds the writer's text and its
          baseline no longer matches the row, so reopening the chapter raises it
          as a recovery conflict, which files it as a version before asking. */}
      <ConfirmDialog
        open={pendingLeave}
        title={incoming ? t('writings.externalChange.leaveTitle') : t('writings.leaveUnsaved.title')}
        message={
          incoming
            ? t('writings.externalChange.leaveMessage')
            : t('writings.leaveUnsaved.message').replace('{error}', saveError ?? '')
        }
        confirmLabel={
          incoming ? t('writings.externalChange.leaveAnyway') : t('writings.leaveUnsaved.leave')
        }
        cancelLabel={incoming ? t('writings.externalChange.stay') : t('writings.leaveUnsaved.retry')}
        onConfirm={leaveEditor}
        onCancel={incoming ? () => setPendingLeave(false) : handleRetrySave}
      />

      {/* The X, when the save will not go through. The writer gets the reason
          and both real answers; what they never get is the old silence.
          A refusal without a message of its own — a contested chapter — still
          gets a sentence rather than an empty colon. */}
      <ConfirmDialog
        open={pendingClose}
        title={t('writings.closeWindow.title')}
        message={t('writings.closeWindow.message').replace(
          '{error}',
          saveError ?? t('writings.closeWindow.reasonUnknown'),
        )}
        confirmLabel={t('writings.closeWindow.close')}
        cancelLabel={t('writings.closeWindow.keepOpen')}
        onConfirm={handleCloseAnyway}
        onCancel={handleKeepWindowOpen}
      />
    </>
  );

  // Two versions of one chapter, and no way for the app to know which one the
  // writer wants: a draft the recovery journal saved from a crash, and a body
  // that something else has rewritten since. The chapter on disk is what is on
  // screen, so the default answer changes nothing.
  const recoveryConflictDialog = (
    <ConfirmDialog
      open={recoveryConflict !== null}
      title={t('writings.recoveryConflict.title')}
      message={t('writings.recoveryConflict.message')}
      confirmLabel={t('writings.recoveryConflict.restore')}
      cancelLabel={t('writings.recoveryConflict.keep')}
      onConfirm={handleRestoreRecoveredDraft}
      onCancel={handleKeepSavedChapter}
    />
  );

  const openManuscript=(id:string)=>{navigate(`/project/${encodeURIComponent(projectId)}/writings?manuscript=${encodeURIComponent(id)}`);};
  if(manuscriptQuery==='library'&&!linkedOwner)return <ManuscriptsPanel projectId={projectId} writings={worldWritings} eraId={scope.eraId} onOpen={openManuscript} onClose={()=>openManuscript('main')}/>;
  if(worldProject&&!project)return <div role="alert" className="space-y-3"><p>{locale==='es'?'El relato no está disponible.':'The manuscript is unavailable.'}</p><button className="rounded-lg border border-border px-3 py-2" onClick={()=>openManuscript('library')}>{locale==='es'?'Relatos':'Manuscripts'}</button></div>;

  // ---- Whole book ----
  if (parallelWorkspace) return <ParallelDraftWorkspace key={projectId} projectId={projectId} start={parallelWorkspace} onClose={async writingId => {
    const row = await getWriting(writingId);
    setParallelWorkspace(null);
    if (row?.projectId === projectId) handleOpenWriting(row);
    navigate(`/project/${encodeURIComponent(projectId)}/writings?writing=${encodeURIComponent(writingId)}`, { replace: true });
    await onRefresh?.();
  }} />;
  if (linkedPage && !openWriting) {
    const { Page, value } = linkedPage, base = `/project/${encodeURIComponent(projectId)}/writings`;
    const back = (id?: string | null) => navigate(id ? `${base}?writing=${encodeURIComponent(id)}` : base, { replace: true });
    return (
      <Suspense fallback={null}>
        <Page
          projectId={projectId} eraId={scope.eraId} manuscriptId={manuscriptId ?? 'main'} writings={writings}
          value={value} params={new URLSearchParams(search)} writingId={deepLinkedWritingId ?? undefined}
          onClose={(id) => { void Promise.resolve(onRefresh?.()).finally(() => back(id ?? deepLinkedWritingId)); }}
          onOpenPassage={(id, quote) => { if (quote) navigate(`${base}?${new URLSearchParams({ writing: id, quote })}`, { replace: true }); else back(id); }}
          onGo={(params) => navigate(`${base}?${new URLSearchParams(params)}`, { replace: true })}
        />
      </Suspense>
    );
  }
  if (bookMode) {
    return (
      <BookEditor
        manuscriptId={manuscriptId}
        projectId={projectId}
        writings={writings}
        onRefresh={() => onRefresh?.()}
        onClose={() => setBookMode(false)}
        onOpenChapter={(id) => void handleBookOpenChapter(id)}
        footnoteStyle={footnoteStyle}
        footnotePlacement={footnotePlacement}
      />
    );
  }

  // ---- Reading View ----
  // A full return rather than an overlay on top of the list: the list behind it
  // would be a card per chapter — 400 of them on a finished manuscript — laid
  // out and animated under a surface nobody can see through.
  if (reading && readingPieces.length > 0) {
    return (
      <ReadingView
        writingScope={writingScope}
        pieces={readingPieces}
        startId={readingStartId}
        onClose={handleReadingClose}
        onOpenInEditor={handleReadingOpenInEditor}
        footnoteStyle={footnoteStyle}
        footnotePlacement={footnotePlacement}
      />
    );
  }

  // ---- Google Doc Detail View ----
  if (openWriting?.isGoogleDoc) {
    const contentFetcher = accessToken && openWriting.googleDocId
      ? () => fetchGoogleDocForAi(accessToken, openWriting.googleDocId!)
      : undefined;

    return (
      <div className="space-y-5">
        {/* Header */}
        <div className="flex items-center gap-4">
          <button
            onClick={handleCloseWriting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-text-muted hover:text-text-primary transition rounded-lg hover:bg-elevated"
          >
            <ArrowLeft size={16} />
            {t('common.back')}
          </button>

          {/* Same walk as the local editor: a linked doc is a chapter too. */}
          <ChapterNav
            previous={previousWriting}
            next={nextWriting}
            onNavigate={(target) => void handleNavigateWriting(target)}
          />

          <div className="flex-1" />
          {/* A sprint spans the project, so it stays visible here too — the
              words counted are the ones a Google Doc sync brings back. */}
          <SprintControl
            projectId={projectId}
            writingId={openWriting.id}
            getProjectWords={getProjectWords}
          />
          {/* A linked document is a chapter too: read on from it. */}
          <button
            onClick={() => void handleReadFromHere()}
            className="p-1.5 rounded-lg transition border text-text-muted border-border hover:text-text-primary hover:bg-elevated"
            title={t('writings.reading.fromHere')}
          >
            <BookOpen size={15} />
          </button>

          <button
            type="button"
            onClick={() => setShowReadAloud(true)}
            disabled={!hasReadableText}
            className="p-1.5 rounded-lg transition border text-text-muted border-border hover:text-accent-gold hover:border-accent-gold/40 hover:bg-elevated disabled:opacity-40"
            title={t('readAloud.integration.chapter')}
          >
            <Volume2 size={15} aria-hidden="true" />
          </button>
          {/* Status switcher */}
          <div className="flex items-center gap-1 bg-surface border border-border rounded-lg px-1 py-0.5">
            {(Object.entries(STATUS_CONFIG) as [WritingStatus, typeof STATUS_CONFIG['idea']][]).map(([st, cfg]) => {
              const Icon = cfg.icon;
              return (
                <button
                  key={st}
                  onClick={() => handleStatusChange(openWriting.id, st)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs transition ${
                    openWriting.status === st ? 'font-semibold' : 'text-text-muted hover:text-text-primary'
                  }`}
                  style={openWriting.status === st ? { color: cfg.color, backgroundColor: cfg.bg } : {}}
                >
                  <Icon size={13} />
                  {statusLabel(st)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Title */}
        <h1 className="text-2xl font-serif font-bold text-text-primary">{openWriting.title}</h1>

        {/* Which beat this document is written against, when one points here. */}
        <LinkedBeatChip projectId={projectId} writingId={openWriting.id} />

        {/* Metadata.
            SyncButton is mounted here — it existed as a component and was
            never rendered anywhere, so a linked Google Doc kept `content: ''`
            forever: no word count, nothing to search, and silently excluded
            from Compile (which filters out empty writings). */}
        <div className="flex items-center gap-4 text-xs text-text-muted">
          <GoogleDocBadge lastSyncedAt={openWriting.lastSyncedAt} googleDocUrl={openWriting.googleDocUrl} />
          <SyncButton
            writing={openWriting}
            size="md"
            onSynced={(changes) => {
              // The sync service already committed snapshot + compare-and-swap
              // atomically. Writing the same patch a second time here used to
              // advance the version again and could race the editor. This
              // callback only mirrors the committed row into the visible view.
              setOpenWriting(current => (
                current?.id === openWriting.id ? { ...current, ...changes } : current
              ));
            }}
            onReviewConflict={(snapshotId) => {
              setHistoryInitialSnapshotId(snapshotId);
              setShowHistory(true);
            }}
          />
        </div>

        {/* Open in Google Docs */}
        <div className="flex items-center gap-3 p-4 bg-blue-500/5 border border-blue-400/20 rounded-xl">
          <Cloud size={20} className="text-blue-400 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium text-text-primary">{t('writings.gdocLivesHere')}</p>
            <p className="text-xs text-text-muted mt-0.5">{t('writings.gdocHint')}</p>
          </div>
          <a
            href={openWriting.googleDocUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-500 text-white text-sm font-semibold rounded-lg hover:bg-blue-600 transition flex-shrink-0"
          >
            {t('writings.gdocOpen')}
            <ExternalLink size={14} />
          </a>
        </div>

        {/* AI Tools */}
        <div className="space-y-2">
          <p className="text-xs text-text-dim uppercase tracking-wider font-medium">{t('writings.aiTools')}</p>
          <p className="text-xs text-text-muted">
            {t('writings.aiHint')}
          </p>
          {/* Keyed by chapter: the toolbar caches ONE chapter's fetched text
              and its pending AI results, and the chevrons swap `writing` in
              place instead of remounting. Without the key it served chapter
              A's text to chapter B, and "save as synopsis" then wrote a
              summary of A onto B. */}
          <AiToolbar
            key={`linked-ai-toolbar-${openWriting.id}`}
            writing={openWriting}
            projectId={projectId}
            onSynopsisUpdate={handleSynopsisUpdate}
            contentFetcher={contentFetcher}
          />
        </div>

        {confirmLeaveDialog}
      </div>
    );
  }

  // ---- Writing Editor View ----
  if (openWriting) {
    const config = STATUS_CONFIG[openWriting.status];
    const StatusIcon = config.icon;
    const wc = countWords(editedContent);
    const exportTitle = editedTitle.trim() || openWriting.title.trim() || projectTitle;
    // The page plugin is swapped on the live editor by TiptapEditor itself, so
    // neither the layout nor the paper size is part of the key: switching
    // them keeps the document, its history and the unsaved text.
    const pageLayout: PageLayoutOptions = {
      pageSize: readingPrefs.pageSize,
      collectNotes: collectPageNotes,
      footerLabel: (page, total) =>
        t('editor.page.footer').replace('{page}', String(page)).replace('{total}', String(total)),
    };
    const pageMode = readingPrefs.layout === 'page';

    // The publishing studio seeded with this chapter and nothing else. Sending
    // one chapter to a beta reader through the manuscript export meant
    // unchecking every other writing by hand, one at a time.
    const singleWritingProfile: PublishingProfile = {
      writingScope,
      id: '',
      projectId,
      name: exportTitle,
      format: 'manuscript',
      includeTitlePage: true,
      includeSynopsis: false,
      includeBibliography: false,
      citationStyle: 'apa',
      selectionMode: 'selected',
      selectedWritingIds: [openWriting.id],
      writingOrder: [openWriting.id],
      createdAt: 0,
      updatedAt: 0,
    };

    // Focus mode is local to this view — the app has no global immersive
    // layout to borrow, and inventing one for a single editor would put a
    // layout mode in everyone's way. A fixed overlay at the app's own
    // background colour covers the sidebar and the copilot dock, the window
    // goes to full screen (see the effect above), and what is left is the
    // page: the header row below slides in from the top edge when the
    // pointer goes looking for it, the way Word's Focus view brings its
    // ribbon back, and the counts sit in a corner. Esc exits; modals still
    // sit above it at z-50.
    const focusShortcut = (shortcutCaps(FOCUS_MODE_SHORTCUT)[0] ?? [])
      .map((cap) => (cap.localeKey ? t(cap.localeKey) : cap.text))
      .join(' ');
    const headerRow = (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            onClick={handleCloseWriting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-text-muted hover:text-text-primary transition rounded-lg hover:bg-elevated"
          >
            <ArrowLeft size={16} />
            {t('common.back')}
          </button>

          {/* Previous / next chapter — reading two in a row used to mean a
              round trip through the list for every one of them. */}
          <ChapterNav
            previous={previousWriting}
            next={nextWriting}
            onNavigate={(target) => void handleNavigateWriting(target)}
          />

          {/* Autosave indicator. `conflict` is amber rather than red: nothing
              has failed and nothing is lost, the app is simply not writing
              until the question in the banner below is answered. */}
          <span
            className={`flex items-center gap-1 text-xs transition ${
              saveState === 'saved'
                ? 'text-text-dim'
                : saveState === 'error'
                  ? 'text-danger'
                  : saveState === 'saving'
                    ? 'text-blue-400'
                    : 'text-accent-amber'
            }`}
            title={
              saveState === 'conflict'
                ? t('writings.externalChange.hint')
                : saveError ?? t('writings.autosaveHint')
            }
            aria-live="polite"
          >
            {saveState === 'saved' ? (
              <Check size={12} />
            ) : saveState === 'saving' ? (
              <LoaderCircle size={12} className="animate-spin" />
            ) : saveState === 'error' || saveState === 'conflict' ? (
              <CircleAlert size={12} />
            ) : (
              <PenLine size={12} />
            )}
            {saveState === 'saved'
              ? t('writings.savedIndicator')
              : saveState === 'saving'
                ? t('common.saving')
                : saveState === 'error'
                  ? t('writings.saveErrorIndicator')
                  : saveState === 'conflict'
                    ? t('writings.externalChange.indicator')
                    : recoveredDraft
                      ? t('writings.recoveredIndicator')
                      : t('writings.unsavedIndicator')}
          </span>

          <div className="flex-1" />

          {focusMode&&<ToolDockPanel scope={scope} owner={{kind:'writings',documentId:openWriting.id}} temporary/>}
          {!focusMode && (
            /* Status switcher */
            <div className="flex items-center gap-1 bg-surface border border-border rounded-lg px-1 py-0.5">
              {(Object.entries(STATUS_CONFIG) as [WritingStatus, typeof config][]).map(([st, cfg]) => {
                const Icon = cfg.icon;
                return (
                  <button
                    key={st}
                    onClick={() => handleStatusChange(openWriting.id, st)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs transition ${
                      openWriting.status === st
                        ? 'font-semibold'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                    style={openWriting.status === st ? { color: cfg.color, backgroundColor: cfg.bg } : {}}
                  >
                    <Icon size={13} />
                    {statusLabel(st)}
                  </button>
                );
              })}
            </div>
          )}

          {/* Writing sprint — in focus mode it moves to the corner pill,
              which stays on screen; a countdown you cannot see is not a
              countdown. (It seeds itself from the stored sprint, so the
              remount paints the running clock straight away.) */}
          {!focusMode && (
            <SprintControl
              projectId={projectId}
              writingId={openWriting.id}
              getProjectWords={getProjectWords}
            />
          )}

          {/* Read on from here: the manuscript as one scroll, opening on this
              chapter. Read-only, so the editor is closed (and flushed) first. */}
          <button
            onClick={() => void handleReadFromHere()}
            className="p-1.5 rounded-lg transition border text-text-muted border-border hover:text-text-primary hover:bg-elevated"
            title={t('writings.reading.fromHere')}
          >
            <BookOpen size={15} />
          </button>

          <button
            type="button"
            onClick={() => setShowReadAloud(true)}
            disabled={!hasReadableText}
            className="p-1.5 rounded-lg transition border text-text-muted border-border hover:text-accent-gold hover:border-accent-gold/40 hover:bg-elevated disabled:opacity-40"
            title={t('readAloud.integration.chapter')}
          >
            <Volume2 size={15} aria-hidden="true" />
          </button>

          {/* The whole book as one document, with this chapter among the rest. */}
          <button
            onClick={() => void handleOpenBookFromEditor()}
            className="p-1.5 rounded-lg transition border text-text-muted border-border hover:text-text-primary hover:bg-elevated"
            title={t('writings.book.hint')}
          >
            <BookOpenText size={15} />
          </button>

          {/* Continuous text or Word-style sheets. A reading preference, so it
              follows the writer to every chapter and to the settings modal. */}
          <div
            className="flex items-center rounded-lg border border-border overflow-hidden"
            title={t('editor.layout.hint')}
            role="group"
          >
            <button
              onClick={() => void setReadingPrefs({ layout: 'flow' })}
              className={`p-1.5 transition ${
                readingPrefs.layout === 'flow'
                  ? 'text-accent-gold bg-accent-gold/10'
                  : 'text-text-muted hover:text-text-primary hover:bg-elevated'
              }`}
              title={t('editor.layout.flow')}
              aria-pressed={readingPrefs.layout === 'flow'}
            >
              <AlignJustify size={15} />
            </button>
            <button
              onClick={() => void setReadingPrefs({ layout: 'page' })}
              className={`p-1.5 transition ${
                readingPrefs.layout === 'page'
                  ? 'text-accent-gold bg-accent-gold/10'
                  : 'text-text-muted hover:text-text-primary hover:bg-elevated'
              }`}
              title={t('editor.layout.page')}
              aria-pressed={readingPrefs.layout === 'page'}
            >
              <File size={15} />
            </button>
          </div>

          {/* Export just this writing. The studio reads the saved rows from
              Dexie, so the flush has to land before it opens — same rule as
              version history. */}
          <button
            onClick={() => {
              void flushSave().then((saved) => {
                if (saved) setShowExport(true);
              });
            }}
            className="p-1.5 rounded-lg transition border text-text-muted border-border hover:text-text-primary hover:bg-elevated"
            title={t('writings.exportThis')}
          >
            <FileDown size={15} />
          </button>

          {/* Version history */}
          <button type="button" onClick={() => void handleOpenParallelWorkspace({ writingId: openWriting.id })} className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-border text-xs text-text-muted hover:text-accent-gold hover:border-accent-gold/40" title={t('writings.parallel.open')}><Columns3 size={15} />{t('writings.parallel.open')}</button>
          <button
            onClick={() => {
              void flushSave().then((saved) => {
                if (saved) {
                  setHistoryInitialSnapshotId(null);
                  setShowHistory(true);
                }
              });
            }}
            className="p-1.5 rounded-lg transition border text-text-muted border-border hover:text-text-primary hover:bg-elevated"
            title={t('writings.history.title')}
          >
            <History size={15} />
          </button>

          {/* Focus mode toggle. `requestFullscreen` wants a user gesture,
              and this click is one; the effect that calls it runs right
              after the state lands, well inside the gesture's window. */}
          <button
            onClick={() => {if(canLeaveOwned())setFocusMode(!focusMode);}}
            className={`p-1.5 rounded-lg transition border ${
              focusMode
                ? 'text-accent-gold border-accent-gold/40 bg-accent-gold/10'
                : 'text-text-muted border-border hover:text-text-primary hover:bg-elevated'
            }`}
            title={`${focusMode ? t('writings.exitFocusMode') : t('writings.focusMode')} (${focusShortcut})`}
            aria-label={focusMode ? t('writings.exitFocusMode') : t('writings.focusMode')}
            aria-pressed={focusMode}
          >
            {focusMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>

          <button
            onClick={() => void handleSaveContent()}
            disabled={saveState === 'saving'}
            className="px-4 py-1.5 bg-accent-gold text-deep font-semibold text-sm rounded-lg hover:bg-accent-amber transition disabled:opacity-60"
            title="Ctrl+S"
          >
            {saveState === 'saving' ? t('common.saving') : t('writings.save')}
          </button>
        </div>
    );

    // Word count, chapter & Google Doc badge.
    // The chapter used to be a read-only chip: a number could be given at
    // creation and never changed, so renumbering meant recreating the
    // chapter. It is an input now — empty clears the number.
    const metaRow = (
        <div className="flex items-center gap-4 text-xs text-text-muted">
          <span>{wc.toLocaleString()} {t('writings.words')}</span>
          {readingPrefs.layout === 'page' && (
            <span>{t('editor.page.count').replace('{n}', String(pageCount))}</span>
          )}
          <ChapterNumberField
            key={`chapter-number-${openWriting.id}`}
            writing={openWriting}
            onUpdate={handleMetaUpdate}
          />
          <ChapterBookFields
            key={`chapter-book-${openWriting.id}`}
            writing={openWriting}
            onUpdate={handleMetaUpdate}
          />
          <span>
            <StatusIcon size={12} className="inline mr-1" style={{ color: config.color }} />
            {statusLabel(openWriting.status)}
          </span>
          {openWriting.isGoogleDoc && (
            <GoogleDocBadge
              lastSyncedAt={openWriting.lastSyncedAt}
              googleDocUrl={openWriting.googleDocUrl}
            />
          )}
        </div>
    );

    const chapter: ChapterContext = {
      projectId, eraId: scope.eraId, project: worldProject ?? undefined, writing: openWriting, writings, title: editedTitle, content: editedContent, editor: liveEditor, surface: pageSurfaceRef,
      focusMode, locale: locale === 'es' ? 'es' : 'en', save: flushSave, update: handleMetaUpdate, cursorParagraph, openPassage: handleJudgeNavigate, openPage, navigate,
    };

    const editorBody = (
      <>
        {/* Header — in focus mode it lives in the strip at the top edge. */}
        {!focusMode && headerRow}

        {/* Title */}
        <input
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          className="w-full text-2xl font-serif font-bold bg-transparent border-none outline-none text-text-primary placeholder:text-text-dim"
          placeholder={t('writings.untitled')}
        />

        {/* Which beat this chapter is written against, when one points here. */}
        <LinkedBeatChip projectId={projectId} writingId={openWriting.id} />

        {/* Counts and chapter number — in focus mode, the corner pill. */}
        {!focusMode && metaRow}

        {/* Synopsis + tags — planning furniture, so it follows the AI toolbar
            out of the way in focus mode. */}
        {!focusMode && (
          <WritingMetaFields
            key={`writing-meta-${openWriting.id}`}
            projectId={projectId}
            writing={openWriting}
            tagSuggestions={tagSuggestions}
            onUpdate={handleMetaUpdate}
          />
        )}

        {/* AI Toolbar — hidden in focus mode. Keyed by chapter for the same
            reason as the linked-document toolbar above: one instance must not
            carry chapter A's fetched text and pending summary into chapter B. */}
        {!focusMode && (
          <AiToolbar
            key={`ai-toolbar-${openWriting.id}`}
            writing={{ ...openWriting, content: editedContent }}
            projectId={projectId}
            onSynopsisUpdate={handleSynopsisUpdate}
            more={<Slot at="Actions" chapter={chapter} />}
          />
        )}

        {/* Editor + Margin notes.

            Keyed by chapter, for the reason the AI toolbar above is: one
            instance must not carry chapter A into chapter B. Here what it
            carries is the UNDO HISTORY. `useEditor` builds its editor once per
            mount and the chevrons swap `content` in place; `setContent` is a
            ProseMirror transaction like any other, so the swap itself lands on
            the undo stack. One Ctrl+Z in chapter B therefore undid the arrival
            of chapter B — putting chapter A's whole body back on screen, which
            fires `onUpdate`, which is `setEditedContent`, which the autosave
            wrote into chapter B's row 1.2 seconds later under a green "Saved".
            A key gives each chapter its own editor and its own history, so the
            walk back through a chapter now stops where the chapter starts. */}
        {/* Two live versions of this chapter, and a question about them.

            A BANNER, and deliberately not a modal. The writer is mid-sentence:
            a dialog would take the caret away and demand an answer about two
            texts it is covering up, and the honest answer to "which of these
            wins" is often "let me read them first". A banner sits above the
            page, says what happened, and waits — the writer can keep typing
            while they think, and the recovery journal keeps taking every
            keystroke exactly as it did before.

            Nor is it a silent reload. Replacing what is on screen would throw
            away the paragraph the writer is in the middle of, which is the same
            loss the guard was added to prevent, only pointed the other way.
            (When the editor is CLEAN there is nothing to throw away, and the
            reload happens silently with a toast — see the listener above.)

            Autosave is paused while this is up, so neither text can reach the
            row until the question is answered. Both buttons file the version
            that is about to leave the screen before they do anything, so
            neither of them can lose a word; the only difference between them is
            which text stays in the editor and which is one click away in
            History. */}
        {incoming && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 rounded-lg border border-accent-amber/40 bg-accent-amber/10 px-3.5 py-2.5"
          >
            <CircleAlert size={16} className="flex-shrink-0 text-accent-amber" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text-primary">
                {t('writings.externalChange.title')}
              </p>
              <p className="text-xs text-text-muted">
                {t('writings.externalChange.message')
                  .replace('{mine}', wc.toLocaleString())
                  .replace('{theirs}', incoming.wordCount.toLocaleString())}
              </p>
            </div>
            <button
              type="button"
              onClick={handleKeepMyChapter}
              className="rounded-md border border-accent-gold/40 px-2.5 py-1 text-xs font-semibold text-accent-gold transition hover:bg-accent-gold/10"
            >
              {t('writings.externalChange.keepMine')}
            </button>
            <button
              type="button"
              onClick={handleTakeIncomingChapter}
              className="rounded-md border border-border px-2.5 py-1 text-xs text-text-primary transition hover:bg-elevated"
            >
              {t('writings.externalChange.takeIncoming')}
            </button>
          </div>
        )}

        <Slot at="Above" chapter={chapter} />
        {focusMode ? (
          <>
          <div ref={pageSurfaceRef} className="relative space-y-4">
          <TiptapEditor
            key={`focus-editor-${openWriting.id}`}
            entityCandidateContext={{ kind: 'writings', documentId: openWriting.id }} copilotIdentity={{ projectId, objectId: openWriting.id, kind: 'writings' }}
            prepareExternal={flushSave}
            canAcceptExternalBlock={()=>{const session=editorRef.current;return !session.savePromise&&session.content===session.savedContent&&session.title===session.savedTitle;}}
            content={editedContent}
            onChange={takeTyped}
            placeholder={t('writings.startWriting')}
            onOrder={askForChange}
            onGenerateImage={(sel) => void generateImageFromSelection(projectId, sel)}
            extensions={CHAPTER_EDITOR_EXTENSIONS}
            onEditorReady={acceptEditor}
            layout={readingPrefs.layout}
            pageLayout={pageLayout}
            footnoteStyle={footnoteStyle}
            ghostText={ghostText}
          />
          <Slot at="Below" chapter={chapter} />
          </div>
          {/* Focus mode has no side column: "Consultar" is a temporary
              drawer over the page, opened from its own floating button or
              Ctrl+Alt+R, closed with Esc, and never moves the selection. */}
          <ReferencePanel
            key={`reference-focus-${openWriting.id}`}
            projectId={projectId}
            writingId={openWriting.id}
            content={editedContent}
            editor={liveEditor}
            prefs={referencePrefs}
            mode="temporary"
            anchor="left"
          />
          </>
        ) : (
          // A sheet is 794px wide (A4) or 816px (Letter): beside a 320px panel
          // it only fits from 1440px up, so in page mode the panel goes
          // underneath on anything narrower rather than squeezing the paper.
          <div
            className={`grid grid-cols-1 gap-4 items-start ${
              pane?.width !== undefined ? pane.width >= referenceDockPx(pageMode) ? 'grid-cols-[minmax(0,1fr)_var(--wh-side-w,320px)]' : '' : pageMode
                ? 'min-[1440px]:grid-cols-[minmax(0,1fr)_var(--wh-side-w,320px)]'
                : 'lg:grid-cols-[minmax(0,1fr)_var(--wh-side-w,320px)]'
            }`}
            // The reference panel, when open, widens the side column to the
            // width the writer chose (320px otherwise).
            style={
              referencePrefs.open
                ? ({ '--wh-side-w': `${Math.max(320, referencePrefs.width)}px` } as React.CSSProperties)
                : undefined
            }
          >
            <div ref={pageSurfaceRef} className="relative min-w-0 space-y-4">
            <TiptapEditor
              key={`editor-${openWriting.id}`}
              entityCandidateContext={{ kind: 'writings', documentId: openWriting.id }} copilotIdentity={{ projectId, objectId: openWriting.id, kind: 'writings' }}
            prepareExternal={flushSave}
            canAcceptExternalBlock={()=>{const session=editorRef.current;return !session.savePromise&&session.content===session.savedContent&&session.title===session.savedTitle;}}
              content={editedContent}
              onChange={takeTyped}
              placeholder={t('writings.startWriting')}
              onAnnotate={(anchor) => setPendingAnchor(anchor)}
              onOrder={askForChange}
              onGenerateImage={(sel) => void generateImageFromSelection(projectId, sel)}
              extensions={CHAPTER_EDITOR_EXTENSIONS}
              onEditorReady={acceptEditor}
              layout={readingPrefs.layout}
              pageLayout={pageLayout}
              footnoteStyle={footnoteStyle}
              ghostText={ghostText}
            />
            <Slot at="Below" chapter={chapter} />
            </div>
            <div
              className={`space-y-5 ${
                pane?.width !== undefined ? pane.width >= referenceDockPx(pageMode) ? 'sticky top-4' : '' : pageMode ? 'min-[1440px]:sticky min-[1440px]:top-4' : 'lg:sticky lg:top-4'
              }`}
            >
              <ReferencePanel
                key={`reference-${openWriting.id}`}
                projectId={projectId}
                writingId={openWriting.id}
                content={editedContent}
                editor={liveEditor}
                prefs={referencePrefs}
                narrowBreakpoint={referenceDockPx(pageMode)}
              />
              <JudgePanel
                key={`judge-${openWriting.id}`}
                projectId={projectId}
                writing={{ ...openWriting, content: editedContent, title: editedTitle }}
                currentContent={editedContent}
                writings={writings}
                editor={liveEditor}
                onNavigate={handleJudgeNavigate}
                onNavigateEntity={handleJudgeNavigateEntity}
                onCreateAnnotation={handleJudgeAnnotation}
                onApplySuggestion={handleJudgeSuggestion}
              />
              <ContinuityPanel
                key={`continuity-${openWriting.id}`}
                projectId={projectId}
                writing={openWriting}
                onUpdateWriting={handleMetaUpdate}
              />
              <EvidenceDraftPanel
                key={`evidence-draft-${openWriting.id}`}
                writingId={openWriting.id}
                content={editedContent}
                prepare={flushSave}
                onOpen={handleJudgeNavigate}
              />
              <VoicePanel
                key={`voice-${openWriting.id}`}
                projectId={projectId}
                writingId={openWriting.id}
                onOpenLine={handleVoiceNavigate}
              />
              <PacingPanel
                key={`pacing-${openWriting.id}`}
                projectId={projectId}
                writingId={openWriting.id}
                onOpen={handleJudgeNavigate}
              />
              <DriftPanel
                key={`drift-${openWriting.id}`}
                projectId={projectId}
                writingId={openWriting.id}
              />
              <FootnotesPanel
                editor={liveEditor}
                style={footnoteStyle}
                onStyleChange={handleFootnoteStyle}
                placement={footnotePlacement}
                onPlacementChange={handleFootnotePlacement}
              />
              <ToolDockPanel scope={scope} owner={{kind:'writings',documentId:openWriting.id}}/>
              {/* Of its own height, so that what sticks in it does not go over the panels after it. */}
              <div>
              <AnnotationSurface
                projectId={projectId}
                engineId="writings"
                entityId={openWriting.id}
                layout="sidebar"
                pendingAnchor={pendingAnchor}
                onPendingAnchorConsumed={() => setPendingAnchor(null)}
              />
              </div>
              <Slot at="Panel" chapter={chapter} />
            </div>
          </div>
        )}

        {/* Version history */}
        <Modal
          open={showReadAloud}
          onClose={() => setShowReadAloud(false)}
          title={t('readAloud.integration.chapter')}
          wide
        >
          <ReadAloudPanel
            blocks={readAloudBlocks}
            mode="read-aloud"
            locale={locale}
            onCreateNote={(anchor) => handleReadAloudSource(anchor, true)}
            onJumpToSource={(anchor) => handleReadAloudSource(anchor, false)}
          />
        </Modal>

        <HistoryModal
          open={showHistory}
          onClose={() => {
            setShowHistory(false);
            setHistoryInitialSnapshotId(null);
          }}
          writing={openWriting}
          initialSnapshotId={historyInitialSnapshotId}
          currentContent={editedContent}
          currentTitle={editedTitle}
          onRestored={({ title, content, wordCount }) => {
            const restoredId = openWriting.id;
            setEditedTitle(title);
            setEditedContent(content);
            setOpenWriting({ ...openWriting, title, content, wordCount });
            editorRef.current = {
              ...editorRef.current,
              content,
              title,
              savedContent: content,
              savedTitle: title,
              savedWordCount: wordCount,
            };
            clearWritingRecoveryDraft(projectId, restoredId, recoveryOwner);
            setRecoveredDraft(false);
            setSaveError(null);
            setSaveState('saved');
            setShowHistory(false);
            // A restore writes the row without going through this session, so
            // the version token it is holding is now a version behind. Read the
            // new one back rather than guessing at it: leaving it stale would
            // make the next flush report a conflict that never happened, and
            // guessing would put the guard back to sleep.
            void getWritingVersion(restoredId)
              .then((version) => {
                const s = editorRef.current;
                if (version === undefined || s.openId !== restoredId) return;
                s.savedVersion = version;
              })
              .catch(err => console.error('[writings] could not re-read the restored version', err));
          }}
        />

        {/* Export this writing. Mounted only while open so it re-seeds on the
            chapter the author is in, not the one it first opened on. */}
        {showExport && (
          <PublishingProfileModal
            key={`single-export-${openWriting.id}`}
            open
            onClose={() => setShowExport(false)}
            project={{ id: projectId, title: projectTitle }}
            writings={writings}
            variant="quick"
            titleOverride={exportTitle}
            initialProfile={singleWritingProfile}
            writingScope={writingScope}
            eraId={scope.eraId}
          />
        )}

        {confirmDeleteDialog}
        {confirmLeaveDialog}
        {recoveryConflictDialog}
      </>
    );

    return focusMode ? (
      <div ref={focusRootRef} className="fixed inset-0 z-40 overflow-y-auto bg-deep" data-focus-mode data-focus-dim={focusPrefs.dim} data-focus-typewriter={focusPrefs.typewriter || undefined}>
        {/* The header, at the top edge, out of sight until asked for. */}
        <FocusChrome hint={t('writings.focusHint').replace('{shortcut}', focusShortcut)}>
          {headerRow}
          <div className="mt-2 flex items-center gap-3"><FocusControls prefs={focusPrefs} onChange={setFocusPrefs} locale={locale === 'es' ? 'es' : 'en'} /></div>
        </FocusChrome>
        {/* The reading column in flow; in page mode a sheet plus the desk's
            padding, or the paper would be clipped by its own column. */}
        <div className={`${pageMode ? 'max-w-[calc(816px+4rem)]' : 'max-w-3xl'} mx-auto px-6 pt-20 pb-16 space-y-4`}>
          {editorBody}
        </div>
        {/* The counts, where a status bar keeps them: a corner, dim, and
            not in the way of the last line on the page. */}
        <div className="fixed bottom-3 right-4 z-10 flex items-center gap-4 rounded-full border border-border/60 bg-surface/80 px-3 py-1.5 backdrop-blur opacity-60 transition hover:opacity-100 focus-within:opacity-100">
          <SprintControl
            projectId={projectId}
            writingId={openWriting.id}
            getProjectWords={getProjectWords}
            menuPlacement="above"
          />
          {focusSession(wc, locale === 'es') && <span className="hidden text-xs text-text-muted sm:inline" data-testid="focus-session">{focusSession(wc, locale === 'es')}</span>}
          {metaRow}
        </div>
      </div>
    ) : (
      <div className="space-y-4">{editorBody}</div>
    );
  }

  // ---- List View ----
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center gap-3"><h1 className="mr-auto min-w-0 break-words font-serif text-2xl text-text-primary">{projectTitle}</h1><button className="min-h-9 rounded-lg border border-border px-3 py-2 text-sm text-text-primary hover:border-accent-gold focus-visible:outline-2 focus-visible:outline-accent-gold" onClick={()=>openManuscript('library')}>{locale==='es'?'Relatos':'Manuscripts'}</button></header>
      {project&&homeSummary&&<section aria-label={locale==='es'?'Resumen del relato':'Manuscript overview'} className="flex flex-col gap-5 border-b border-border pb-5 sm:flex-row sm:items-center">
        <div className="w-full shrink-0 sm:w-64"><ReaderBookCover title={projectTitle} artwork={project.coverImage} cover={safeReaderPresentation(project.readerPresentation).cover} locale={locale}/></div>
        <div className="min-w-0 flex-1 space-y-3">
          {project.author&&<p className="break-words text-sm text-text-primary">{project.author}</p>}
          {project.blurb&&<p className="max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed text-text-muted">{project.blurb}</p>}
          <p className="text-sm text-text-muted">{homeSummary.chapterCount.toLocaleString(locale)} {homeSummary.chapterCount===1?(locale==='es'?'capítulo':'chapter'):(locale==='es'?'capítulos':'chapters')} · {homeSummary.wordCount.toLocaleString(locale)} {locale==='es'?'palabras':'words'}</p>
          <p className="text-xs text-text-muted">{locale==='es'?'Última edición de capítulos':'Chapters last updated'}: {homeSummary.lastChapterUpdatedAt===null?(locale==='es'?'Sin capítulos disponibles':'No available chapters'):!homeUpdatedIso?(locale==='es'?'Fecha no disponible':'Date unavailable'):<time dateTime={homeUpdatedIso}>{new Date(homeSummary.lastChapterUpdatedAt).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</time>}</p>
          {homeSummary.lastChapterId&&<button type="button" className="min-h-9 rounded-lg border border-border px-3 py-2 text-sm text-text-primary transition hover:border-accent-gold focus-visible:outline-2 focus-visible:outline-accent-gold" onClick={()=>{const last=writings.find(row=>row.id===homeSummary.lastChapterId);if(last)handleOpenRecent(last);}}>{locale==='es'?'Abrir último capítulo editado':'Open last edited chapter'}</button>}
        </div>
      </section>}
      {worldProject&&manuscriptMetadata(worldProject,manuscriptId).archivedAt&&<p className="text-sm text-text-muted">{locale==='es'?'Relato archivado. Sus capítulos siguen disponibles; puedes restaurarlo desde Relatos.':'Archived manuscript. Its chapters remain available; restore it from Manuscripts.'}</p>}
      {/* Getting Started checklist — auto-hides outside essentials mode */}
      <GettingStartedChecklist projectId={projectId} />

      {/* Status tabs, with "All" first: the manuscript in reading order, the
          one list where marking chapter 3 finished leaves it beside 2 and 4.
          Wrapping since the manuscript-import control joined the row: on a
          narrow window the last button must move to a second line rather than
          off the edge of the panel. */}
      <div className="flex flex-wrap items-center gap-2">
        {LIST_TABS.map(([st, cfg]) => {
          const Icon = cfg.icon;
          return (
            <button
              key={st}
              onClick={() => setActiveStatus(st)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm transition ${
                activeStatus === st
                  ? 'font-semibold border'
                  : 'text-text-muted hover:text-text-primary hover:bg-elevated border border-transparent'
              }`}
              style={activeStatus === st ? { color: cfg.color, backgroundColor: cfg.bg, borderColor: `${cfg.color}30` } : {}}
            >
              <Icon size={16} />
              {st === 'all' ? t('common.all') : statusLabel(st)}
              <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full ${
                activeStatus === st ? 'opacity-80' : 'bg-elevated'
              }`}>
                {counts[st]}
              </span>
            </button>
          );
        })}

        <div className="flex-1" />

        {/* Same Writing rows: list, binder (ordered spine) or kanban by status. */}
        <div className="flex items-center rounded-lg border border-border p-0.5">
          {(
            [
              ['list', List, 'List'],
              ['binder', Rows3, 'Binder'],
              ['kanban', Columns3, 'Kanban'],
            ] as const
          ).map(([mode, Icon, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setManuscriptView(mode)}
              className={`flex items-center gap-1 rounded-md px-2 py-1.5 text-xs transition ${
                manuscriptView === mode
                  ? 'bg-accent-gold/20 text-accent-gold'
                  : 'text-text-muted hover:text-text-primary'
              }`}
              title={`${label} view of the same writings`}
              aria-pressed={manuscriptView === mode}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        {/* The same sprint control the editor carries. A sprint runs across the
            whole project, so walking back to the list to open another chapter
            must not be where the countdown disappears. */}
        <SprintControl projectId={projectId} getProjectWords={getProjectWords} />

        <button
          onClick={() => setShowCoverage(true)}
          className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition"
          title="Character×chapter coverage and timeline evidence"
        >
          <Grid3x3 size={16} />
          Coverage
        </button>

        {/* Read what is in this tab, in manuscript order, as one scroll. */}
        <button
          onClick={handleReadList}
          disabled={filtered.length === 0}
          className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition disabled:opacity-40 disabled:hover:text-text-muted disabled:hover:border-border"
          title={t('writings.reading.hint')}
        >
          <BookOpen size={16} />
          {t('writings.reading.button')}
        </button>

        {/* Every numbered chapter as one document. */}
        <button
          onClick={() => setBookMode(true)}
          disabled={manuscriptOrder.length === 0}
          className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition disabled:opacity-40 disabled:hover:text-text-muted disabled:hover:border-border"
          title={t('writings.book.hint')}
        >
          <BookOpenText size={16} />
          {t('writings.book.button')}
        </button>

        {/* The way in for a book that already exists — a .docx, a folder of
            Markdown chapters, or the whole thing pasted. Never disabled: an
            empty project is the case it was built for. */}
        <button
          onClick={() => setShowManuscriptImport(true)}
          className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition"
          title={t('writings.manuscriptImport.hint')}
        >
          <BookUp size={16} />
          {t('writings.manuscriptImport.button')}
        </button>

        {/* The tidy-up an import leaves behind: it appends its chapters after
            the highest number the project already used, so a novel brought
            into six scratch drafts arrives as 7..46. Sits beside the import
            button because that is where the writer will be looking for it, and
            disables itself the moment the book already reads 1..n. */}
        <button
          onClick={() => setConfirmRenumber(true)}
          disabled={orderBusy || renumberPlan.length === 0}
          className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition disabled:opacity-40 disabled:hover:text-text-muted disabled:hover:border-border"
          title={t('writings.chapterOrder.renumberHint')}
        >
          <ListOrdered size={16} />
          {t('writings.chapterOrder.renumber')}
        </button>

        <button
          onClick={() => setShowCompile(true)}
          className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition"
          title={t('writings.compile.hint')}
        >
          <BookDown size={16} />
          {t('writings.compile.button')}
        </button>

        <button type="button" onClick={()=>setShowPublishedEditions(true)} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm text-text-muted transition hover:border-accent-gold/40 hover:text-accent-gold">
          <BookOpen size={16}/>{locale==='es'?'Ediciones publicadas':'Published editions'}
        </button>

        <button
          onClick={() => setShowGooglePicker(true)}
          className="flex items-center gap-1.5 px-3 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-blue-400 hover:border-blue-400/30 transition"
        >
          <Cloud size={16} />
          {t('writings.googleDocs')}
        </button>

        <button
          onClick={() => { setNewStatus(newWritingStatus); setShowCreateForm(true); }}
          data-tour="writings-new"
          className="flex items-center gap-1.5 px-4 py-2 bg-accent-gold text-deep font-semibold text-sm rounded-lg hover:bg-accent-amber transition"
        >
          <Plus size={16} />
          {t('writings.newWriting')}
        </button>
        {writingsExtras.map(({ id, ListActions }) => ListActions && <ListActions key={id} projectId={projectId} eraId={scope.eraId} manuscriptId={manuscriptId ?? 'main'} writings={writings} openPage={openPage} />)}
      </div>

      {/* What moved lately — the question the manuscript order cannot answer. */}
      <RecentlyChanged projectId={projectId} writings={writings} onOpen={handleOpenRecent} />

      {/* List */}
      {filtered.length === 0 && (
        <EmptyState
          icon={<FileText size={40} />}
          title={
            activeStatus === 'all'
              ? t('writings.noWritings')
              : activeStatus === 'idea'
              ? t('writings.noIdeas')
              : activeStatus === 'draft'
              ? t('writings.noDrafts')
              : t('writings.noFinished')
          }
          message={
            activeStatus === 'all'
              ? t('writings.noWritings.message')
              : activeStatus === 'idea'
              ? t('writings.noIdeas.message')
              : activeStatus === 'draft'
              ? t('writings.noDrafts.message')
              : t('writings.noFinished.message')
          }
          action={{ label: t('writings.createOne'), onClick: () => { setNewStatus(newWritingStatus); setShowCreateForm(true); } }}
        />
      )}

      {/* Second half of the empty state: not everyone starts from a blank
          page. Sits under the empty list, where a writer holding a finished
          .docx is looking. */}
      {filtered.length === 0 && (
        <div className="flex flex-col items-center gap-2 -mt-8 pb-4 text-center">
          <p className="text-sm text-text-muted">{t('writings.manuscriptImport.emptyPrompt')}</p>
          <button
            onClick={() => setShowManuscriptImport(true)}
            className="flex items-center gap-1.5 px-4 py-2 border border-border text-text-muted text-sm rounded-lg hover:text-accent-gold hover:border-accent-gold/40 transition"
          >
            <BookUp size={16} />
            {t('writings.manuscriptImport.button')}
          </button>
        </div>
      )}

      {manuscriptView === 'kanban' && writings.length > 0 && (
        <div className="grid gap-3 md:grid-cols-3">
          {manuscriptBoard.columns.map((column) => {
            const cfg = STATUS_CONFIG[column.status];
            const Icon = cfg.icon;
            const cards =
              activeStatus === 'all'
                ? column.cards
                : column.cards.filter((c) => c.status === activeStatus);
            return (
              <div key={column.status} className="rounded-xl border border-border bg-surface/60 p-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium" style={{ color: cfg.color }}>
                  <Icon size={14} />
                  {statusLabel(column.status)}
                  <span className="text-xs text-text-muted">({cards.length})</span>
                </div>
                <div className="space-y-2">
                  {cards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        const row = writings.find((w) => w.id === card.id);
                        if (row) handleOpenWriting(row);
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-left text-sm hover:border-accent-gold/40"
                    >
                      <div className="font-medium text-text-primary">
                        {card.chapter != null ? `${card.chapter}. ` : ''}
                        {card.title}
                      </div>
                      <div className="text-xs text-text-muted">{card.wordCount} words</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {manuscriptView === 'binder' && filtered.length > 0 && (
        <div className="rounded-xl border border-border bg-surface/40 p-3">
          <ol className="space-y-1">
            {filtered.map((writing) => (
              <li key={writing.id}>
                <button
                  type="button"
                  onClick={() => handleOpenWriting(writing)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-elevated"
                >
                  <span className="w-8 shrink-0 text-xs text-text-muted">
                    {writing.chapter != null ? writing.chapter : '—'}
                  </span>
                  <span className="flex-1 text-text-primary">{writing.title}</span>
                  <span className="text-xs" style={{ color: STATUS_CONFIG[writing.status].color }}>
                    {statusLabel(writing.status)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {manuscriptView === 'list' && filtered.length > 0 && (
        <div className="space-y-2">
          <AnimatePresence>
            {filtered.map((writing, i) => {
              const cfg = STATUS_CONFIG[writing.status];
              // Where this chapter sits in the whole book. `undefined` for a
              // writing that carries no number: an idea with no chapter is not
              // chapter zero, and giving it one is the writer's decision, not
              // an arrow's.
              const chapterAt = wholeBookIsVisible ? manuscriptIndex.get(writing.id) : undefined;
              return (
                <motion.div
                  key={writing.id}
                  data-testid={`chapter-row-${writing.id}`}
                  onDragOver={(event: React.DragEvent) => {
                    if (!draggingChapter || draggingChapter === writing.id || chapterAt === undefined) return;
                    event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setChapterDropAt(writing.id);
                  }}
                  onDragLeave={() => setChapterDropAt((at) => (at === writing.id ? null : at))}
                  onDrop={(event: React.DragEvent) => {
                    event.preventDefault();
                    const id = draggingChapter ?? event.dataTransfer.getData('text/plain');
                    setDraggingChapter(null); setChapterDropAt(null);
                    if (id && id !== writing.id && chapterAt !== undefined) void handlePlaceChapter(id, chapterAt);
                  }}
                  className={`w-full p-4 bg-surface border rounded-xl hover:border-accent-gold/40 transition group flex items-start gap-4 ${chapterDropAt === writing.id ? 'border-accent-gold' : 'border-border'} ${draggingChapter === writing.id ? 'opacity-50' : ''}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                >
                  {/* Reordering, without a drag. Dim rather than hidden until
                      hover, unlike the actions on the right: these arrows are
                      the only thing on screen that says the manuscript can be
                      rearranged at all. They cannot live inside the button
                      that opens the chapter — a button does not nest — so they
                      sit before it, against the number they change. */}
                  {chapterAt !== undefined && (
                    <div className="flex flex-col items-center flex-shrink-0 -mr-2 -my-1 cursor-grab"
                      draggable={!orderBusy}
                      data-testid={`chapter-grip-${writing.id}`}
                      title={t('writings.chapterOrder.drag')}
                      onDragStart={(event) => { setDraggingChapter(writing.id); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', writing.id); }}
                      onDragEnd={() => { setDraggingChapter(null); setChapterDropAt(null); }}>
                      <button
                        type="button"
                        onClick={() => void handleMoveChapter(writing.id, -1)}
                        disabled={orderBusy || chapterAt === 0}
                        title={t('writings.chapterOrder.moveUp')}
                        aria-label={t('writings.chapterOrder.moveUp')}
                        className="p-1 rounded text-text-dim opacity-60 group-hover:opacity-100 group-focus-within:opacity-100 transition hover:bg-elevated hover:text-accent-gold disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-text-dim"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMoveChapter(writing.id, 1)}
                        disabled={orderBusy || chapterAt === manuscriptOrder.length - 1}
                        title={t('writings.chapterOrder.moveDown')}
                        aria-label={t('writings.chapterOrder.moveDown')}
                        className="p-1 rounded text-text-dim opacity-60 group-hover:opacity-100 group-focus-within:opacity-100 transition hover:bg-elevated hover:text-accent-gold disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-text-dim"
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenWriting(writing)}
                    className="flex flex-1 min-w-0 items-start gap-4 text-left"
                  >
                    {/* Chapter number or icon */}
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: cfg.bg }}>
                      {writing.chapter !== undefined ? (
                        <span className="font-serif font-bold text-sm" style={{ color: cfg.color }}>
                          {writing.chapter}
                        </span>
                      ) : (
                        <cfg.icon size={18} style={{ color: cfg.color }} />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      {writing.kicker && (
                        <span data-testid="chapter-kicker" className="block text-[10px] uppercase tracking-wider text-accent-gold">{writing.kicker}</span>
                      )}
                      <h3 className="font-serif font-bold text-text-primary group-hover:text-accent-gold transition truncate">
                        {writing.title}
                      </h3>
                      <div className="flex items-center gap-3 mt-1">
                        {writing.synopsis && (
                          <p className="text-xs text-text-muted truncate max-w-xs">{writing.synopsis}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-2 flex-wrap">
                        <span className="text-[10px] text-text-dim">
                          {writing.wordCount.toLocaleString()} {t('writings.words')}
                        </span>
                        <span className="text-[10px] text-text-dim">
                          {t('writings.updated')} {new Date(writing.updatedAt).toLocaleDateString()}
                        </span>
                        {chapterWorldLabel(worldCalendar, writing) && (
                          <span data-testid="chapter-world-date-badge" className="text-[10px] px-1.5 py-0.5 bg-elevated rounded text-accent-gold">
                            {chapterWorldLabel(worldCalendar, writing)}
                          </span>
                        )}
                        {writing.isGoogleDoc && (
                          <GoogleDocBadge compact />
                        )}
                        {writing.heldBack && (
                          <span data-testid="chapter-held-back-badge" title={t('writings.heldBack.hint')} className="text-[10px] px-1.5 py-0.5 rounded border border-border text-text-muted">
                            {t('writings.heldBack.badge')}
                          </span>
                        )}
                        {writing.tags.length > 0 && (
                          <div className="flex gap-1">
                            {writing.tags.filter(t => t !== 'google-doc').slice(0, 3).map(tag => (
                              <span key={tag} className="text-[10px] px-1.5 py-0.5 bg-elevated rounded text-text-dim">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Actions */}
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition relative">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setCardMenuId(cardMenuId === writing.id ? null : writing.id);
                      }}
                      className="p-1.5 hover:bg-elevated rounded-lg transition"
                      title={t('writings.cardActions')}
                      aria-label={t('writings.cardActions')}
                    >
                      <ArrowRightLeft size={14} className="text-text-muted" aria-hidden="true" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setPendingDeleteId(writing.id); }}
                      className="p-1.5 hover:bg-danger/20 rounded-lg transition"
                      title={t('common.delete')}
                    >
                      <Trash2 size={14} className="text-danger" />
                    </button>

                    {/* Status action popover */}
                    {cardMenuId === writing.id && (
                      <div
                        className="absolute right-0 top-full mt-2 z-50 bg-surface border border-border/80 rounded-2xl shadow-2xl w-64 overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Header */}
                        <div className="flex items-center justify-between px-4 pt-3 pb-2">
                          <span className="text-xs font-semibold text-text-primary">{t('writings.moveOrCopy')}</span>
                          <button
                            onClick={() => setCardMenuId(null)}
                            className="p-1 hover:bg-elevated rounded-lg transition"
                          >
                            <X size={12} className="text-text-dim" />
                          </button>
                        </div>

                        {/* Move section */}
                        <div className="px-4 pb-3">
                          <p className="text-[10px] uppercase tracking-widest text-text-dim font-semibold mb-2">
                            <ArrowRightLeft size={10} className="inline mr-1 -mt-px" />
                            {t('writings.moveTo')}
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(Object.entries(STATUS_CONFIG) as [WritingStatus, typeof STATUS_CONFIG['idea']][]).map(([st, stCfg]) => {
                              const StIcon = stCfg.icon;
                              const isCurrent = writing.status === st;
                              return (
                                <button
                                  key={st}
                                  disabled={isCurrent}
                                  onClick={() => {
                                    handleStatusChange(writing.id, st);
                                    setCardMenuId(null);
                                  }}
                                  className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl text-[11px] transition ${
                                    isCurrent
                                      ? 'font-semibold ring-1'
                                      : 'text-text-muted hover:bg-elevated'
                                  }`}
                                  style={isCurrent
                                    ? { color: stCfg.color, backgroundColor: stCfg.bg, boxShadow: `inset 0 0 0 1px ${stCfg.color}40` }
                                    : {}
                                  }
                                >
                                  <StIcon size={16} />
                                  {statusLabel(st)}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Divider */}
                        <div className="border-t border-border/60 mx-4" />

                        {/* Copy section */}
                        <div className="px-4 pt-3 pb-3">
                          <p className="text-[10px] uppercase tracking-widest text-text-dim font-semibold mb-2">
                            <Copy size={10} className="inline mr-1 -mt-px" />
                            {t('writings.copyTo')}
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(Object.entries(STATUS_CONFIG) as [WritingStatus, typeof STATUS_CONFIG['idea']][]).map(([st, stCfg]) => {
                              const StIcon = stCfg.icon;
                              return (
                                <button
                                  key={st}
                                  onClick={() => {
                                    handleDuplicate(writing, st);
                                    setCardMenuId(null);
                                  }}
                                  className="flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl text-[11px] text-text-muted hover:bg-elevated transition"
                                >
                                  <StIcon size={16} />
                                  {statusLabel(st)}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Divider */}
                        <div className="border-t border-border/60 mx-4" />

                        {/* Send section — this chapter as a file, in one press
                            and without the publishing studio. The third thing
                            a writer does to a single chapter, so it takes the
                            same grid as moving and copying rather than a
                            second menu on the same card. */}
                        <div className="px-4 pt-3 pb-4">
                          <p className="text-[10px] uppercase tracking-widest text-text-dim font-semibold mb-2">
                            <FileDown size={10} className="inline mr-1 -mt-px" />
                            {t('writings.chapterExport.section')}
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {CHAPTER_EXPORT_FORMATS.map(({ output, icon: FormatIcon, labelKey }) => (
                              <button
                                key={output}
                                onClick={() => startChapterExport(writing, output)}
                                title={t('writings.chapterExport.hint')}
                                className="flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl text-[11px] text-text-muted hover:bg-elevated transition"
                              >
                                <FormatIcon size={16} />
                                {t(labelKey)}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Create Modal */}
      <Modal open={showCreateForm} onClose={() => setShowCreateForm(false)} title={t('writings.newWriting')}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('common.title')}</label>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={t('writings.titlePlaceholder')}
              className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition font-serif text-lg"
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') void handleCreate(); }}
            />
          </div>

          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('writings.category')}</label>
            <div className="flex gap-2">
              {(Object.entries(STATUS_CONFIG) as [WritingStatus, typeof STATUS_CONFIG['idea']][]).map(([st, cfg]) => {
                const Icon = cfg.icon;
                return (
                  <button
                    key={st}
                    onClick={() => setNewStatus(st)}
                    className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm transition border ${
                      newStatus === st
                        ? 'font-semibold'
                        : 'border-border text-text-muted hover:text-text-primary'
                    }`}
                    style={newStatus === st ? { color: cfg.color, backgroundColor: cfg.bg, borderColor: `${cfg.color}30` } : {}}
                  >
                    <Icon size={16} />
                    {statusLabel(st)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-muted mb-1.5">{t('writings.chapterOptional')}</label>
              <input
                value={newChapter}
                onChange={(e) => setNewChapter(e.target.value.replace(/\D/g, ''))}
                placeholder={t('writings.chapterExample')}
                className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
              />
            </div>
            <div>
              <label className="block text-sm text-text-muted mb-1.5">{t('writings.synopsisOptional')}</label>
              <input
                value={newSynopsis}
                onChange={(e) => setNewSynopsis(e.target.value)}
                placeholder={t('writings.synopsisPlaceholder')}
                className="w-full px-4 py-2.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm text-text-muted mb-1.5">{t('common.tags')}</label>
            <TagInput tags={newTags} onChange={setNewTags} />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              onClick={() => void handleCreate()}
              className="flex-1 py-2.5 bg-accent-gold text-deep font-semibold rounded-lg hover:bg-accent-amber transition"
            >
              {t('common.create')}
            </button>
            <button
              onClick={() => setShowCreateForm(false)}
              className="px-6 py-2.5 border border-border text-text-muted rounded-lg hover:bg-elevated transition"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Google Docs Picker.
          Mounted conditionally on purpose: kept always-mounted it retained the
          previous search text and selection from one open to the next — its
          load effect only refires on open/auth changes, never resetting state.
          Unmounting on close is the same remount pattern the fact/panel
          editors use. */}
      {showGooglePicker && (
        <GoogleDocsPicker
          open={showGooglePicker}
          onClose={() => setShowGooglePicker(false)}
          projectId={projectId}
          existingWritings={writings}
          onImported={() => {
            void onRefresh?.();
          }}
        />
      )}

      {/* Import an existing manuscript. Mounted only while open, like the
          Google Docs picker: closing is how its parse, its preview and its
          chosen splitting rule are thrown away. */}
      {showManuscriptImport && (
        <ManuscriptImportModal
          manuscriptId={manuscriptId}
          open
          onClose={() => setShowManuscriptImport(false)}
          projectId={projectId}
          eraId={scope.eraId}
          onImported={async () => {
            await onRefresh?.();
          }}
        />
      )}

      {/* Compile / Export manuscript */}
      {showPublishedEditions&&<PublishedEditionsModal writingScope={writingScope} projectId={projectId} eraId={scope.eraId} writings={[...manuscriptOrder,...writings.filter(writing=>!manuscriptOrder.some(chapter=>chapter.id===writing.id))]} onClose={()=>setShowPublishedEditions(false)} onRestored={()=>{void onRefresh?.();}}/>}
      <CompileModal
        open={showCompile}
        onClose={() => setShowCompile(false)}
        writings={writings}
        projectId={projectId}
        projectTitle={projectTitle}
        writingScope={writingScope}
        eraId={scope.eraId}
      />

      {/* Renumbering is asked for, never inferred. 1, 5, 10 can be act
          numbering the writer chose, and the message says exactly how many
          chapters are in scope and what stays untouched. */}
      <ConfirmDialog
        open={confirmRenumber}
        title={t('writings.chapterOrder.renumberTitle')}
        message={t('writings.chapterOrder.renumberConfirm').replace('{count}', String(manuscriptOrder.length))}
        confirmLabel={t('writings.chapterOrder.renumber')}
        onConfirm={() => void handleRenumber()}
        onCancel={() => setConfirmRenumber(false)}
      />

      {/* The only thing standing between a mistyped click and a beta reader
          opening an empty file. Not destructive — the confirm button says what
          it does rather than warning about it. */}
      <ConfirmDialog
        open={pendingChapterExport !== null}
        title={t('writings.chapterExport.emptyTitle')}
        message={t('writings.chapterExport.emptyConfirm').replace('{name}', pendingChapterExport?.title ?? '')}
        confirmLabel={t('writings.chapterExport.exportAnyway')}
        onConfirm={() => {
          const pending = pendingChapterExport;
          setPendingChapterExport(null);
          if (pending) void runChapterExport(pending.ids, pending.output);
        }}
        onCancel={() => setPendingChapterExport(null)}
      />

      {confirmDeleteDialog}

      <NarrativeCoveragePanel
        projectId={projectId}
        open={showCoverage}
        onClose={() => setShowCoverage(false)}
      />
    </div>
  );
}
