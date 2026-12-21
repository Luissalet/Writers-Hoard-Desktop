import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Editor } from '@tiptap/react';
import { AudioLines, FileText, LocateFixed, Pause, Play, Repeat, SkipBack, SkipForward, Undo2, UsersRound, X, Download } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { BrowserSpeechDriver, ReadAloudController, type ReadAloudSegment } from '@/services/readAloud';
import { mapManuscript, placeIn } from '@/engines/writings/voice/navigation';
import { segmentAt, type ReadingSegment } from '@/engines/writings/voice/script';
import { clearFinding, type ClearAs, type MarkedFinding } from '@/services/continuity/knowledgeReport';
import { revertContinuity } from '@/services/continuity/ledgerOps';
import { choiceFor, pronunciations, spokenLine } from '@/services/reading/chapter';
import { setSpeakers, undoSpeakers } from '@/services/reading/ops';
import { CastSpeechDriver, type SpeechPlan } from '@/services/reading/speechDriver';
import CastEditor from './CastEditor';
import ExportReading from './ExportReading';
import FindingCard from './FindingCard';
import ReadingProblem from './ReadingProblem';
import { fill, smallButton, smallField } from './copy';
import { createFollowPlugin, followKey, revealFollow, showFollow } from './followPlugin';
import { useChapterCast } from './useChapterCast';
import { useKnowledge } from './useKnowledge';

const SPEEDS = [0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
const SPEED_KEY = 'writer.reading.speed';
const LIVE_MS = 700;
const iconButton = 'rounded-md p-1.5 text-text-muted hover:bg-elevated hover:text-text-primary disabled:opacity-40';

export interface ReadingBarProps {
  projectId: string;
  writingId: string;
  title: string;
  content: string;
  editor: Editor | null;
  onClose: () => void;
  /** Show a passage: in this chapter or in another. */
  onOpen: (writingId: string, quote: string) => void;
  /** The list of sentences with notes, for whoever prefers it. */
  onList: () => void;
}

const toSegment = (writingId: string, names: Record<string, string>) => (segment: ReadingSegment, index: number): ReadAloudSegment => ({
  id: segment.id, segmentId: segment.id, sourceId: writingId, sourceKind: 'writing', text: segment.text,
  kind: segment.kind === 'narration' ? 'prose' : segment.kind === 'thought' ? 'thought' : 'dialogue',
  ...(segment.speakerId ? { characterId: segment.speakerId, characterName: names[segment.speakerId] } : segment.unknownName ? { characterName: segment.unknownName } : {}),
  blockIndex: segment.paragraph, segmentIndex: index, startOffset: segment.column, endOffset: segment.column + segment.text.length, pauseMs: segment.pauseMs,
});

/**
 * The reading with a cast, under the text it follows: every sentence in the voice
 * of whoever says it, marked on the page as it sounds, with the speaker one
 * choice away from being corrected.
 */
export default function ReadingBar({ projectId, writingId, title, content, editor, onClose, onOpen, onList }: ReadingBarProps) {
  const { t, locale } = useTranslation();
  // Typing settles before the script is rebuilt; the sentence that sounds goes on.
  const [live, setLive] = useState({ content, title });
  useEffect(() => {
    const timer = window.setTimeout(() => setLive({ content, title }), LIVE_MS);
    return () => window.clearTimeout(timer);
  }, [content, title]);
  const state = useChapterCast(projectId, writingId, live);
  const { reading, cast, codex, settings, problem, eraId } = state;
  const knowledge = useKnowledge(projectId, useMemo(() => ({ writingId, content: live.content }), [writingId, live.content]));
  const [system, setSystem] = useState(false);
  const [open, setOpen] = useState<'cast' | 'export' | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [undo, setUndo] = useState<{ label: string; run: () => Promise<void> } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [heldOn, setHeldOn] = useState<string | null>(null);

  const script = useMemo(() => reading?.script ?? [], [reading]);
  const segments = useMemo(() => script.map(toSegment(writingId, reading?.names ?? {})), [script, reading, writingId]);

  const latest = useRef({ reading, cast, script });
  useEffect(() => { latest.current = { reading, cast, script }; });
  const plan = useMemo<SpeechPlan | null>(() => {
    if (!cast || !reading) return null;
    const byId = new Map(reading.script.map((segment) => [segment.id, segment]));
    const dictionary = pronunciations(codex);
    return {
      engine: settings.engine ?? 'cpu', ...(dictionary ? { dictionary } : {}), stamp: JSON.stringify([settings.engine, cast.narrator, cast.byId, dictionary]),
      line: (segment) => {
        const own = byId.get(segment.id) ?? { id: segment.id, kind: segment.kind === 'prose' ? 'narration' : 'speech', speakerId: segment.characterId ?? null, delivery: 'neutral' } as ReadingSegment;
        return spokenLine({ ...own, text: segment.text }, reading, cast);
      },
    };
  }, [cast, codex, reading, settings.engine]);

  // One driver per kind of voice; the plan reaches it as it changes.
  const ready = plan !== null;
  const driver = useMemo(() => {
    if (system) return new BrowserSpeechDriver();
    return ready ? new CastSpeechDriver(`writer:${writingId.replace(/[^A-Za-z0-9_:.-]/g, '-')}:${crypto.randomUUID().slice(0, 8)}`, setWaiting) : null;
  }, [system, ready, writingId]);
  useEffect(() => { if (plan && driver instanceof CastSpeechDriver) driver.setPlan(plan); }, [plan, driver]);
  useEffect(() => {
    if (driver instanceof CastSpeechDriver) return () => driver.close();
  }, [driver]);

  const [controller, setController] = useState<ReadAloudController | null>(null);
  const segmentsRef = useRef(segments);
  const [speed, setSpeed] = useState(() => Number(localStorage.getItem(SPEED_KEY)) || 1);
  useEffect(() => {
    if (!driver) return;
    const made = new ReadAloudController({ driver, segments: segmentsRef.current, locale: latest.current.reading?.lang === 'en-GB' ? 'en' : 'es' });
    setController(made);
    return () => { made.stop(); setController(null); };
  }, [driver]);
  useEffect(() => {
    const before = segmentsRef.current;
    segmentsRef.current = segments;
    if (!controller || before === segments) return;
    controller.replaceSegments(segments, (active) => {
      const exact = segments.findIndex((s) => s.id === active.id && s.text === active.text);
      if (exact >= 0) return exact;
      const near = segments.flatMap((s, index) => (s.text === active.text ? [index] : []));
      return near.sort((a, b) => Math.abs(segments[a].blockIndex - active.blockIndex) - Math.abs(segments[b].blockIndex - active.blockIndex))[0] ?? -1;
    });
  }, [segments, controller]);
  useEffect(() => { controller?.setRate(speed); }, [controller, speed]);
  const snapshot = useSyncExternalStore(useCallback((listener: () => void) => controller?.subscribe(listener) ?? (() => undefined), [controller]), () => controller?.getSnapshot() ?? null);

  const findings = useMemo(() => (knowledge.report?.findings ?? []).filter((f) => f.writingId === writingId && f.intentional === undefined), [knowledge.report, writingId]);
  const passed = useRef(new Set<string>());
  useEffect(() => {
    controller?.setHold(settings.stopOnFindings === false ? undefined : (segment) => {
      const line = latest.current.script.find(({ id }) => id === segment.id)?.lineId;
      const finding = line ? findings.find((f) => f.lineId === line && f.certain && !passed.current.has(f.id)) : undefined;
      if (finding) { passed.current.add(finding.id); setHeldOn(finding.id); setOpen(null); }
      return Boolean(finding);
    });
  }, [controller, findings, settings.stopOnFindings]);

  const activeIndex = snapshot?.activeIndex ?? -1;
  const active = script[activeIndex];
  const status = snapshot?.status ?? 'idle';
  const moving = status === 'playing' || status === 'paused';
  const held = snapshot?.held ? findings.find((f) => f.id === heldOn) : undefined;

  // The text follows the voice.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(createFollowPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(followKey); };
  }, [editor]);
  const names = knowledge.report?.titles;
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    showFollow(editor, {
      now: active && moving ? { paragraph: active.paragraph, column: active.column, quote: active.text } : null,
      notes: findings.map((f) => ({ ...f.anchor, title: fill(t('knows.finding'), { name: names?.[f.characterId] ?? '' }) })),
    });
    if (active && moving) revealFollow(editor);
  }, [editor, active, moving, findings, names, t]);

  const fromCursor = useCallback(() => {
    if (!controller || !editor || editor.isDestroyed) return;
    controller.play(segmentAt(latest.current.script, placeIn(mapManuscript(editor.state.doc), editor.state.selection.from)));
  }, [controller, editor]);
  // Opening the reading starts it where the caret is.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !controller || !segments.length || !editor) return;
    started.current = true;
    fromCursor();
  }, [controller, segments.length, editor, fromCursor]);

  const run = async (label: string, action: () => Promise<() => Promise<void>>) => {
    setFailure(null);
    try { const back = await action(); setUndo({ label, run: back }); }
    catch (error) { setFailure(error instanceof Error ? error.message : String(error)); }
  };
  const speaks = (value: string) => {
    if (!active) return;
    void run(t('reading.speaker'), async () => {
      const receipt = await setSpeakers({ projectId, eraId }, writingId, [{ paragraph: active.paragraph, speakerId: value === 'auto' ? undefined : value === 'narration' ? null : value }], content);
      return () => undoSpeakers(projectId, receipt);
    });
  };
  const clear = (finding: MarkedFinding, as: ClearAs, note?: string) => void run(t(`knows.${as}`), async () => {
    const receipt = await clearFinding(projectId, finding, as, note, eraId);
    return () => revertContinuity(projectId, receipt);
  });

  const correctable = active && reading ? reading.dialogue.has(active.paragraph) : false;
  const corrected = active && reading?.paragraphs.find(({ index }) => index === active.paragraph)?.line?.attribution === 'author';
  const who = !active ? '' : active.kind === 'narration' ? t('reading.narration') : active.speakerId ? reading?.names[active.speakerId] ?? '' : active.unknownName ?? t('reading.nobody');
  const voice = active && cast && !system ? state.voices?.voices.find(({ id }) => id === choiceFor(active, cast).voice)?.name : undefined;
  const toggle = (id: 'cast' | 'export') => setOpen((value) => (value === id ? null : id));

  return (
    <section aria-label={t('reading.title')} data-testid="reading-bar" data-status={status} className="@container sticky -bottom-6 z-20 border-t border-border bg-surface px-3 py-2"
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
      {open && !system && (
        <div className="mb-2 max-h-[40vh] overflow-y-auto border-b border-border pb-2">
          {open === 'cast' ? <CastEditor projectId={projectId} writingId={writingId} state={state} /> : <ExportReading state={state} />}
        </div>
      )}
      {held && !open && knowledge.report && (
        <div className="mb-2 border-b border-border pb-2" role="alert">
          <FindingCard compact report={knowledge.report} finding={held} onSource={() => onOpen(held.source.writingId, held.source.quote)} onClear={(as, note) => clear(held, as, note)}>
            <button type="button" data-testid="reading-continue" className={smallButton} onClick={() => controller?.resume()}>{t('knows.continue')}</button>
          </FindingCard>
        </div>
      )}
      {problem && !system ? (
        <div className="flex items-center justify-between gap-2">
          <ReadingProblem problem={problem} onRetry={state.retry} onSystem={() => setSystem(true)} />
          <button type="button" className={iconButton} aria-label={t('reading.close')} title={t('reading.close')} onClick={onClose}><X size={15} aria-hidden="true" /></button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5">
          <button type="button" className={iconButton} aria-label={t('reading.previous')} title={t('reading.previous')} disabled={!controller || activeIndex <= 0} onClick={() => controller?.skip(-1)}><SkipBack size={15} aria-hidden="true" /></button>
          <button type="button" data-testid="reading-toggle" disabled={!controller || !segments.length} className="inline-flex min-w-[6.5rem] items-center justify-center gap-1.5 rounded-md bg-accent-gold px-3 py-1.5 text-[13px] font-semibold text-deep disabled:opacity-50" onClick={() => controller?.toggle()}>
            {status === 'playing' ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}{t(status === 'playing' ? 'reading.pause' : status === 'paused' ? 'reading.resume' : 'reading.play')}
          </button>
          <button type="button" className={iconButton} aria-label={t('reading.next')} title={t('reading.next')} disabled={!controller || activeIndex >= segments.length - 1} onClick={() => controller?.skip(1)}><SkipForward size={15} aria-hidden="true" /></button>
          <button type="button" className={iconButton} aria-label={t('reading.repeat')} title={t('reading.repeat')} disabled={!controller || !segments.length} onClick={() => controller?.repeat()}><Repeat size={15} aria-hidden="true" /></button>
          <button type="button" data-testid="reading-from-cursor" aria-label={t('reading.fromCursor')} title={t('reading.fromCursor')} className={smallButton} disabled={!controller || !editor} onClick={fromCursor}><LocateFixed size={14} aria-hidden="true" /><span className="@max-[56rem]:hidden">{t('reading.fromCursor')}</span></button>

          <div className="flex min-w-[9rem] flex-1 items-center gap-2 px-1 text-[12px]">
            {correctable ? (
              <select data-testid="reading-speaker" aria-label={t('reading.speaker')} value={active.kind === 'narration' && !reading!.lineParagraphs.has(active.paragraph) ? 'narration' : active.kind === 'narration' ? reading!.speakerOf(active.paragraph) ?? '' : active.speakerId ?? ''} onChange={(event) => speaks(event.target.value)} className={`${smallField} max-w-[11rem]`}>
                <option value="" disabled>{active.unknownName ?? t('reading.nobody')}</option>
                {reading!.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
                <option value="narration">{t('reading.narration')}</option>
                {corrected && <option value="auto">{t('reading.asText')}</option>}
              </select>
            ) : <span className="truncate text-text-primary">{who}</span>}
            {active?.doubtful && <span className="text-[11px] text-[var(--color-warning,#d4a843)]">{t('reading.doubt')}</span>}
            <span role="status" className="truncate text-[11px] text-text-dim">
              {waiting ? t('reading.waiting') : status === 'finished' ? t('reading.finished') : segments.length ? `${voice ? `${voice}, ` : ''}${fill(t('reading.of'), { n: activeIndex + 1, total: segments.length })}` : ''}
            </span>
          </div>

          <select aria-label={t('reading.speed')} title={t('reading.speed')} value={speed} className={smallField} onChange={(event) => { setSpeed(Number(event.target.value)); localStorage.setItem(SPEED_KEY, event.target.value); }}>
            {[...new Set([...SPEEDS, speed])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value.toLocaleString(locale)}×</option>)}
          </select>
          {!system && <button type="button" data-testid="reading-open-cast" aria-label={t('reading.cast')} title={t('reading.cast')} aria-expanded={open === 'cast'} className={smallButton} onClick={() => toggle('cast')}><UsersRound size={14} aria-hidden="true" /><span className="@max-[44rem]:hidden">{t('reading.cast')}</span></button>}
          {!system && <button type="button" data-testid="reading-open-export" aria-label={t('reading.export')} title={t('reading.export')} aria-expanded={open === 'export'} className={smallButton} onClick={() => toggle('export')}><Download size={14} aria-hidden="true" /><span className="@max-[44rem]:hidden">{t('reading.export')}</span></button>}
          {system && <button type="button" className={smallButton} onClick={() => { setSystem(false); state.retry(); }}><AudioLines size={13} aria-hidden="true" />Boltagon</button>}
          <button type="button" className={iconButton} aria-label={t('reading.list')} title={t('reading.list')} onClick={() => { controller?.stop(); onList(); }}><FileText size={15} aria-hidden="true" /></button>
          <button type="button" data-testid="reading-close" className={iconButton} aria-label={t('reading.close')} title={t('reading.close')} onClick={onClose}><X size={15} aria-hidden="true" /></button>
        </div>
      )}
      {(undo ?? failure ?? snapshot?.error) && (
        <p className="mt-1 flex items-center gap-2 text-[11px] text-text-muted">
          {undo && <><span className="truncate">{undo.label}</span><button type="button" data-testid="reading-undo" className={smallButton} onClick={() => { const { run: back } = undo; setUndo(null); back().catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error))); }}><Undo2 size={11} aria-hidden="true" />{t('reading.undo')}</button></>}
          {(failure ?? snapshot?.error) && <span role="alert" className="text-red-300">{failure ?? snapshot?.error}</span>}
        </p>
      )}
    </section>
  );
}
