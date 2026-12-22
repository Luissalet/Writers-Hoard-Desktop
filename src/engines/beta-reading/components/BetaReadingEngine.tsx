// Beta reading: a group of readers who go through the book without knowing how it
// ends, who they are, and the people the author sends it to.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EngineSpinner } from '@/engines/_shared';
import { useDeepLinkParam } from '@/engines/_shared/useDeepLinkParam';
import { usePaneNavigate } from '@/engines/_shared/usePaneNavigate';
import type { EngineComponentProps } from '@/engines/_types';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { MAIN_MANUSCRIPT } from '@/engines/writings/manuscripts';
import { addReaders, proposeFor } from '@/services/readers/store';
import { leaveForTonight, NoNight, notTonight } from '@/services/readers/share';
import { minutesFor, startReading, stopReading, type StartOptions } from '@/services/readers/session';
import { toast } from '@/components/common/toast';
import '../i18n';
import PeopleTab from './PeopleTab';
import type { Measure } from './readers/CurveStrip';
import GroupTab from './readers/GroupTab';
import ReadingRoom from './readers/ReadingRoom';
import { useReadersView } from './readers/useReadersView';
import { useRoomWords } from '@/services/readers/words';
import './readers/readers.css';

const TABS = ['reading', 'readers', 'people'] as const;
type Tab = typeof TABS[number];

export default function BetaReadingEngine({ projectId }: EngineComponentProps) {
  const words = useRoomWords(), navigate = usePaneNavigate(), root = useRef<HTMLDivElement>(null);
  const [manuscriptId, setManuscriptId] = useState(MAIN_MANUSCRIPT), [tab, setTab] = useState<Tab>('reading'), [readerId, setReaderId] = useState('');
  const [shown, setShown] = useState<Record<Measure, boolean>>({ interest: true, followed: true }), [narrow, setNarrow] = useState(false), [starting, setStarting] = useState(false), [now] = useState(() => Date.now());
  // A link may ask for a tab, a book or a scene; each link is followed once.
  const link = { tab: useDeepLinkParam('tab'), book: useDeepLinkParam('book'), scene: useDeepLinkParam('scene'), reader: useDeepLinkParam('reader') }, asked = [link.tab, link.book, link.scene, link.reader].join('|'), [followed, setFollowed] = useState('|||');
  if (asked !== followed) { setFollowed(asked); const next = link.scene ? 'reading' : TABS.find((id) => id === link.tab); if (next) setTab(next); if (link.book) setManuscriptId(link.book); }
  const ref = useMemo(() => ({ projectId, manuscriptId }), [projectId, manuscriptId]);
  const { view, error, run } = useReadersView(ref);
  const books = useLiveQuery(async () => { const project = await db.projects.get(projectId); return [{ id: MAIN_MANUSCRIPT, title: project?.manuscriptCatalog?.main?.title ?? project?.title ?? '' }, ...(project?.manuscriptCatalog?.entries ?? []).filter(({ archivedAt }) => !archivedAt).map(({ id, title }) => ({ id, title }))]; }, [projectId]);
  useLayoutEffect(() => {
    if (!root.current) return;
    const watch = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 860));
    watch.observe(root.current);
    return () => watch.disconnect();
  }, []);

  const reading = run?.status === 'reading', pending = view?.pending;
  const measures = (['interest', 'followed'] as const).filter((key) => shown[key]);
  const start = async (options: StartOptions) => {
    setStarting(true);
    try { await startReading(ref, options); } catch (reason) { toast.error(words.failed(reason instanceof Error ? reason.message : String(reason))); } finally { setStarting(false); }
  };
  const propose = async () => { await addReaders(ref, await proposeFor(ref)); setTab('readers'); };
  const own = async () => { await addReaders(ref, [{ name: `${words.tabs.readers.replace(/e?s$/, '')} 1`, about: '', likes: '', dislikes: '', patience: 3, memory: 3, suspicion: 3, experience: 3, mixesNames: false, voice: [] }]); setTab('readers'); };
  const begun = Boolean(view?.group.some(({ steps }) => steps.some(({ entry }) => entry)));
  const lanes = 4, estimate = (n: number) => words.readings(n, minutesFor(n, Math.min(lanes, view?.group.length ?? 1)));
  const name = (id: string) => view?.readers.find((reader) => reader.id === id)?.name ?? '';

  const tonight = view?.state.tonight && view.state.tonight.at > now - 86_400_000 ? view.state.tonight : null;
  const night = async () => {
    setStarting(true);
    try { if (tonight) await notTonight(ref, tonight.mark); else await leaveForTonight(ref); } catch (reason) { toast.error(reason instanceof NoNight ? words.noNight[reason.why] : reason instanceof Error ? reason.message : String(reason)); } finally { setStarting(false); }
  };
  const actions = view && view.group.length > 0 && view.book.scenes.length > 0 && tab !== 'people' && pending && <>
    {reading ? <><div className="rd-prog" role="progressbar" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done}><i style={{ width: `${(run.done / Math.max(1, run.total)) * 100}%` }} /></div><span className="rd-quiet" data-testid="readers-progress" aria-live="polite">{words.progress(run.done, run.total)}</span><button type="button" className="rd-btn" data-testid="readers-stop" onClick={() => stopReading(ref)}>{words.stop}</button></>
      : pending.changed > 0 && begun ? <><span className="rd-quiet">{estimate(pending.changed)}</span><button type="button" className="rd-btn" data-main data-testid="readers-reread" disabled={starting} onClick={() => void start({ scope: 'changed' })}>{words.reread}</button></>
        : pending.all > 0 ? <><span className="rd-quiet">{estimate(pending.all)}</span><button type="button" className="rd-btn" data-main data-testid="readers-start" disabled={starting} onClick={() => void start({ scope: 'all' })}>{begun ? words.goOn : words.start}</button></>
          : pending.shaken > 0 ? <button type="button" className="rd-btn" data-testid="readers-shaken" disabled={starting} onClick={() => void start({ scope: 'shaken' })}>{words.shaken(pending.shaken)}</button> : begun ? <span className="rd-quiet">{words.upToDate}</span> : null}
    {!reading && pending.all > 0 && <>{tonight && <span className="rd-quiet" data-testid="readers-tonight-on">{words.tonightOn}</span>}<button type="button" className="rd-btn" data-plain data-testid="readers-tonight" disabled={starting} onClick={() => void night()}>{tonight ? words.notTonight : words.tonight}</button></>}
  </>;

  return <div ref={root} className="rd" data-narrow={narrow || undefined} data-testid="beta-engine">
    <div className="rd-bar">
      <div className="rd-tabs" role="tablist" aria-label={words.tabsLabel}>{TABS.map((id) => <button key={id} type="button" role="tab" aria-selected={tab === id} data-testid={`beta-tab-${id}`} onClick={() => setTab(id)}>{words.tabs[id]}{id === 'readers' && !!view?.readers.length && <small>{view.readers.length}</small>}</button>)}</div>
      {(books?.length ?? 0) > 1 && tab !== 'people' && <select className="rd-field" aria-label={words.book} value={manuscriptId} onChange={(event) => { setManuscriptId(event.target.value); setReaderId(''); }}>{books!.map((book) => <option key={book.id} value={book.id}>{book.title || words.untitled}</option>)}</select>}
      {tab === 'reading' && begun && <>
        <select className="rd-field" aria-label={words.filter} data-testid="readers-filter" value={readerId} onChange={(event) => setReaderId(event.target.value)}><option value="">{words.everybody}</option>{view!.group.map(({ reader }) => <option key={reader.id} value={reader.id}>{reader.name}</option>)}</select>
        <div role="group" aria-label={words.curves} style={{ display: 'flex', gap: 2 }}>{(['interest', 'followed'] as const).map((key) => <button key={key} type="button" className="rd-btn" data-plain data-small aria-pressed={shown[key]} style={{ opacity: shown[key] ? 1 : 0.55 }} onClick={() => setShown((now) => (now[key] && !now[key === 'interest' ? 'followed' : 'interest'] ? now : { ...now, [key]: !now[key] }))}><i style={{ width: 12, height: 2, background: key === 'interest' ? 'var(--rd-tinta)' : 'var(--rd-sigue)' }} data-look="data" />{words[key]}</button>)}</div>
      </>}
      <span className="rd-grow" />
      {actions}
    </div>
    {run && tab !== 'people' && !reading && (run.status === 'no-model' || run.status === 'failed') && <div className="rd-warn" role="alert" data-testid="readers-no-model"><span className="rd-grow">{run.status === 'no-model' ? (run.error === 'no-connection' ? words.noRoute : words.noModel) : words.failed(run.error ?? '')}</span><button type="button" className="rd-btn" data-plain data-small onClick={() => navigate('/settings/ai')}>{words.settings}</button><button type="button" className="rd-btn" data-small onClick={() => void start({ scope: run.scope })}>{words.retry}</button></div>}
    {run && tab !== 'people' && !reading && run.stuck.length > 0 && <div className="rd-warn" role="status"><span className="rd-grow">{run.stuck.map((row) => words.stuck(name(row.readerId), view?.book.scenes.find(({ id }) => id === row.sceneId)?.title ?? '')).join(' ')}</span><button type="button" className="rd-btn" data-small onClick={() => void start({ scope: 'all' })}>{words.retry}</button></div>}
    {tab === 'people' ? <div style={{ flex: '1 1 0', minHeight: 0, overflowY: 'auto' }}><PeopleTab projectId={projectId} /></div>
      : error ? <div className="rd-empty" role="alert">{words.failed(error)}</div>
        : !view ? <EngineSpinner />
          : !view.book.scenes.length ? <div className="rd-empty" data-testid="readers-no-chapters"><b>{words.noChapters.title}</b><p>{words.noChapters.body}</p><button type="button" className="rd-btn" onClick={() => navigate(`/project/${encodeURIComponent(projectId)}/writings`)}>{words.noChapters.open}</button></div>
            : !view.readers.length ? <div className="rd-empty" data-testid="readers-empty"><b>{words.empty.title}</b><p>{words.empty.body}</p><div style={{ display: 'flex', gap: 8 }}><button type="button" className="rd-btn" data-main data-testid="readers-propose" onClick={() => void propose()}>{words.empty.propose}</button><button type="button" className="rd-btn" onClick={() => void own()}>{words.empty.own}</button></div></div>
              : tab === 'readers' ? <GroupTab view={view} busy={Boolean(reading) || starting} onAgain={(id) => void start({ scope: 'again', readerIds: [id] })} />
                : <ReadingRoom view={view} readerId={view.group.some(({ reader }) => reader.id === readerId) ? readerId : ''} measures={measures.length ? measures : ['interest']} narrow={narrow} run={run} linked={link.scene} asked={link.reader} />}
  </div>;
}
