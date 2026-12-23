// The invented readers of a book: having them read it, what happened to them and
// who they are.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { toast } from '@/components/common/toast';
import { EngineSpinner } from '@/engines/_shared';
import { usePaneNavigate } from '@/engines/_shared/usePaneNavigate';
import { MAIN_MANUSCRIPT } from '@/engines/writings/manuscripts';
import { minutesFor, startReading, stopReading, type StartOptions } from '@/services/readers/session';
import { leaveForTonight, NoNight, notTonight } from '@/services/readers/share';
import { addReaders, proposeFor } from '@/services/readers/store';
import { useRoomWords } from '@/services/readers/words';
import type { Measure } from './CurveStrip';
import GroupTab from './GroupTab';
import ReadingRoom from './ReadingRoom';
import { buttonClass, cardClass, fieldClass, INK, noticeClass, primaryClass, smallClass } from './ui';
import { useReadersView } from './useReadersView';

/** How many read at once. */
const LANES = 4;
const quiet = 'text-xs text-text-dim';

export default function ReadersRoom({ projectId, tab, onTab, book, scene, reader }: { projectId: string; tab: 'reading' | 'readers'; onTab: (tab: 'reading' | 'readers') => void; /** What a link asked for. */ book: string | null; scene: string | null; reader: string | null }) {
  const words = useRoomWords(), navigate = usePaneNavigate(), root = useRef<HTMLDivElement>(null);
  const [manuscriptId, setManuscriptId] = useState(book ?? MAIN_MANUSCRIPT), [readerId, setReaderId] = useState(''), [shown, setShown] = useState<Record<Measure, boolean>>({ interest: true, followed: true });
  const [narrow, setNarrow] = useState(false), [starting, setStarting] = useState(false), [now] = useState(() => Date.now()), [linked, setLinked] = useState(book);
  if (book !== linked) { setLinked(book); if (book) setManuscriptId(book); }
  const ref = useMemo(() => ({ projectId, manuscriptId }), [projectId, manuscriptId]);
  const { view, error, run } = useReadersView(ref);
  const books = useLiveQuery(async () => { const project = await db.projects.get(projectId); return [{ id: MAIN_MANUSCRIPT, title: project?.manuscriptCatalog?.main?.title ?? project?.title ?? '' }, ...(project?.manuscriptCatalog?.entries ?? []).filter(({ archivedAt }) => !archivedAt).map(({ id, title }) => ({ id, title }))]; }, [projectId]);
  useLayoutEffect(() => {
    if (!root.current) return;
    const watch = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 780));
    watch.observe(root.current);
    return () => watch.disconnect();
  }, []);

  const reading = run?.status === 'reading', pending = view?.pending, measures = (['interest', 'followed'] as const).filter((key) => shown[key]);
  const begun = Boolean(view?.group.some(({ steps }) => steps.some(({ entry }) => entry)));
  const start = async (options: StartOptions) => {
    setStarting(true);
    try { await startReading(ref, options); } catch (reason) { toast.error(words.failed(reason instanceof Error ? reason.message : String(reason))); } finally { setStarting(false); }
  };
  const propose = async () => { await addReaders(ref, await proposeFor(ref)); onTab('readers'); };
  const own = async () => { await addReaders(ref, [{ name: `${words.tabs.readers.replace(/e?s$/, '')} 1`, about: '', likes: '', dislikes: '', patience: 3, memory: 3, suspicion: 3, experience: 3, mixesNames: false, voice: [] }]); onTab('readers'); };
  const estimate = (n: number) => words.readings(n, minutesFor(n, Math.min(LANES, view?.group.length ?? 1)));
  const name = (id: string) => view?.readers.find((row) => row.id === id)?.name ?? '';
  const tonight = view?.state.tonight && view.state.tonight.at > now - 86_400_000 ? view.state.tonight : null;
  const night = async () => {
    setStarting(true);
    try { if (tonight) await notTonight(ref, tonight.mark); else await leaveForTonight(ref); } catch (reason) { toast.error(reason instanceof NoNight ? words.noNight[reason.why] : reason instanceof Error ? reason.message : String(reason)); } finally { setStarting(false); }
  };
  const next = !pending || reading ? null
    : pending.changed > 0 && begun ? <><span className={quiet}>{estimate(pending.changed)}</span><button type="button" className={primaryClass} data-testid="readers-reread" disabled={starting} onClick={() => void start({ scope: 'changed' })}>{words.reread}</button></>
      : pending.all > 0 ? <><span className={quiet}>{estimate(pending.all)}</span><button type="button" className={primaryClass} data-testid="readers-start" disabled={starting} onClick={() => void start({ scope: 'all' })}>{begun ? words.goOn : words.start}</button></>
        : pending.shaken > 0 ? <button type="button" className={buttonClass} data-testid="readers-shaken" disabled={starting} onClick={() => void start({ scope: 'shaken' })}>{words.shaken(pending.shaken)}</button>
          : begun ? <span className={quiet}>{words.upToDate}</span> : null;

  const several = (books?.length ?? 0) > 1, filters = tab === 'reading' && begun, controls = Boolean(view?.group.length && view.book.scenes.length);
  return (
    <div ref={root} className="@container space-y-4" data-testid="readers-room">
      {(several || filters || controls) && (
        <div className="flex flex-wrap items-center gap-2">
          {several && <select className={fieldClass} aria-label={words.book} value={manuscriptId} onChange={(event) => { setManuscriptId(event.target.value); setReaderId(''); }}>{books!.map((row) => <option key={row.id} value={row.id}>{row.title || words.untitled}</option>)}</select>}
          {filters && <>
            <select className={fieldClass} aria-label={words.filter} data-testid="readers-filter" value={readerId} onChange={(event) => setReaderId(event.target.value)}><option value="">{words.everybody}</option>{view!.group.map(({ reader: row }) => <option key={row.id} value={row.id}>{row.name}</option>)}</select>
            <div role="group" aria-label={words.curves} className="flex gap-1">{(['interest', 'followed'] as const).map((key) => (
              <button key={key} type="button" aria-pressed={shown[key]} className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs hover:bg-elevated ${shown[key] ? 'text-text-primary' : 'text-text-dim opacity-60'}`}
                onClick={() => setShown((was) => (was[key] && !was[key === 'interest' ? 'followed' : 'interest'] ? was : { ...was, [key]: !was[key] }))}><i className="h-0.5 w-3" style={{ background: INK[key] }} />{words[key]}</button>
            ))}</div>
          </>}
          {controls && <div className="ml-auto flex flex-wrap items-center gap-2">
            {reading && <><div role="progressbar" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done} className="h-1.5 w-28 overflow-hidden rounded-full bg-elevated"><div className="h-full bg-accent-gold transition-all" style={{ width: `${(run.done / Math.max(1, run.total)) * 100}%` }} /></div><span className={quiet} data-testid="readers-progress" aria-live="polite">{words.progress(run.done, run.total)}</span><button type="button" className={buttonClass} data-testid="readers-stop" onClick={() => stopReading(ref)}>{words.stop}</button></>}
            {next}
            {!reading && !!pending?.all && <>{tonight && <span className={quiet} data-testid="readers-tonight-on">{words.tonightOn}</span>}<button type="button" className={buttonClass} data-testid="readers-tonight" disabled={starting} onClick={() => void night()}>{tonight ? words.notTonight : words.tonight}</button></>}
          </div>}
        </div>
      )}
      {run && !reading && (run.status === 'no-model' || run.status === 'failed') && <div className={noticeClass} role="alert" data-testid="readers-no-model"><span className="min-w-0 flex-1">{run.status === 'no-model' ? (run.error === 'no-connection' ? words.noRoute : words.noModel) : words.failed(run.error ?? '')}</span><button type="button" className={smallClass} onClick={() => navigate('/settings/ai')}>{words.settings}</button><button type="button" className={smallClass} onClick={() => void start({ scope: run.scope })}>{words.retry}</button></div>}
      {run && !reading && run.stuck.length > 0 && <div className={noticeClass} role="status"><span className="min-w-0 flex-1">{run.stuck.map((row) => words.stuck(name(row.readerId), view?.book.scenes.find(({ id }) => id === row.sceneId)?.title ?? '')).join(' ')}</span><button type="button" className={smallClass} onClick={() => void start({ scope: 'all' })}>{words.retry}</button></div>}
      {error ? <p role="alert" className="text-sm text-text-primary">{words.failed(error)}</p>
        : !view ? <EngineSpinner />
          : !view.book.scenes.length ? <Empty testId="readers-no-chapters" {...words.noChapters}><button type="button" className={buttonClass} onClick={() => navigate(`/project/${encodeURIComponent(projectId)}/writings`)}>{words.noChapters.open}</button></Empty>
            : !view.readers.length ? <Empty testId="readers-empty" {...words.empty}><button type="button" className={primaryClass} data-testid="readers-propose" onClick={() => void propose()}>{words.empty.propose}</button><button type="button" className={buttonClass} onClick={() => void own()}>{words.empty.own}</button></Empty>
              : tab === 'readers' ? <GroupTab view={view} busy={reading || starting} onAgain={(id) => void start({ scope: 'again', readerIds: [id] })} />
                : <ReadingRoom view={view} readerId={view.group.some(({ reader: row }) => row.id === readerId) ? readerId : ''} measures={measures} narrow={narrow} run={run} linked={scene} asked={reader} />}
    </div>
  );
}

function Empty({ title, body, testId, children }: { title: string; body: string; testId: string; children: React.ReactNode }) {
  return <section className={`${cardClass} space-y-3 p-4`} data-testid={testId}><h3 className="text-base font-semibold text-text-primary">{title}</h3><p className="text-sm text-text-dim">{body}</p><div className="flex flex-wrap gap-2">{children}</div></section>;
}
