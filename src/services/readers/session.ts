// A reading in progress. It belongs to the window and not to a screen: changing
// screens does not stop it, and closing the app only leaves it for later.
import { create } from 'zustand';
import { leakGuard, until } from '@/services/upTo';
import type { FamilyJob } from '@/services/familyBridge/protocol';
import { useLocaleStore } from '@/stores/localeStore';
import { generateId } from '@/utils/idGenerator';
import { db } from '@/db';
import { readersModel } from './model';
import { plainCheck } from './plain';
import { toRead, type ReadScope } from './plan';
import { ModelDown, readTogether, type RunOptions } from './run';
import { appStore, changeState, readersView, talksWith, type BookRef } from './store';
import { bookTitle, readingUri } from './share';
import { askReader } from './talk';
import type { ReaderTalk } from './types';
import { ROOM_WORDS } from './words';

export type RunStatus = 'reading' | 'done' | 'stopped' | 'no-model' | 'failed';
export interface RunState extends BookRef {
  status: RunStatus;
  scope: ReadScope;
  total: number;
  done: number;
  startedAt: number;
  endedAt?: number;
  model: string;
  /** Scene each reader read last. */
  at: Record<string, string>;
  stuck: Array<{ readerId: string; sceneId: string; why: string }>;
  error?: string;
}
const uiLocale = () => (useLocaleStore.getState().locale === 'en' ? 'en' : 'es');
export const runKey = ({ projectId, manuscriptId }: BookRef) => `${projectId}:${manuscriptId}`;
export const useReadersRun = create<{ runs: Record<string, RunState> }>(() => ({ runs: {} }));
const stops = new Map<string, AbortController>();
const patch = (key: string, change: Partial<RunState> | ((run: RunState) => Partial<RunState>)) => useReadersRun.setState(({ runs }) => (runs[key] ? { runs: { ...runs, [key]: { ...runs[key], ...(typeof change === 'function' ? change(runs[key]) : change) } } } : { runs }));

const PACE = 'writers-hoard:readers:pace';
/** Milliseconds a reading takes on one lane, from the last ones here. */
export function paceNow(): number { try { return Number(window.localStorage.getItem(PACE)) || 45_000; } catch { return 45_000; } }
function learnPace(ms: number) { try { window.localStorage.setItem(PACE, String(Math.round(paceNow() * 0.7 + ms * 0.3))); } catch { /* only an estimate */ } }
export const minutesFor = (readings: number, lanes: number): number => Math.max(1, Math.round((readings * paceNow()) / Math.max(1, lanes) / 60_000));

export interface StartOptions { scope?: ReadScope; upTo?: RunOptions['upTo']; readerIds?: readonly string[] }

/** Starts the group reading and answers at once; the run goes on. `done` settles when it ends. */
export async function startReading(ref: BookRef, { scope = 'all', upTo, readerIds }: StartOptions = {}): Promise<{ run: RunState; done: Promise<RunState> }> {
  const key = runKey(ref), running = useReadersRun.getState().runs[key];
  if (running?.status === 'reading') throw new Error('already_reading');
  const [view, name] = await Promise.all([readersView(ref), bookTitle(ref)]), title = ROOM_WORDS[uiLocale()].reportTitle(name);
  if (useReadersRun.getState().runs[key]?.status === 'reading') throw new Error('already_reading');
  const group = view.group.filter(({ reader }) => !readerIds?.length || readerIds.includes(reader.id));
  if (!group.length) throw new Error('no_readers');
  if (!view.book.scenes.length) throw new Error('no_chapters');
  const last = upTo ? ('sceneId' in upTo ? view.book.scenes.find(({ id }) => id === upTo.sceneId) : view.book.scenes.filter(({ writingId }) => writingId === upTo.writingId).at(-1))?.order : undefined;
  if (upTo && last === undefined) throw new Error('story_point_missing');
  const total = group.reduce((sum, progress) => sum + toRead(progress, scope, last).length, 0);
  const run: RunState = { ...ref, status: total ? 'reading' : 'done', scope, total, done: 0, startedAt: Date.now(), model: '', at: {}, stuck: [], ...(total ? {} : { endedAt: Date.now() }) };
  useReadersRun.setState(({ runs }) => ({ runs: { ...runs, [key]: run } }));
  if (!total) return { run, done: Promise.resolve(run) };
  const stop = new AbortController();
  stops.set(key, stop);
  // The Hub lists it with everybody else's work; nobody waits for that.
  let told = 0;
  const tell = (state: FamilyJob['state'], error?: string) => {
    const { done } = useReadersRun.getState().runs[key];
    told = Date.now();
    void window.electronAPI?.family?.job?.({ id: `readers:${key}:${run.startedAt}`, title, kind: 'beta-reading', state, progress: done / total, etaS: state === 'started' || state === 'progress' ? minutesFor(total - done, Math.min(4, group.length)) * 60 : undefined, uri: readingUri(ref), error })?.catch(() => undefined);
  };
  const end = async (change: Partial<RunState>): Promise<RunState> => {
    // The reading is a thing of the family from its first note: it says when it was last read and how much there is.
    if (useReadersRun.getState().runs[key]?.done) await readersView(ref).then(({ group: now }) => {
      const some = now.filter(({ steps }) => steps.some(({ entry }) => entry)), scenes = now.reduce((most, { steps }) => Math.max(most, steps.filter(({ entry }) => entry).length), 0);
      return changeState(ref, () => ({ read: { at: Date.now(), readers: some.length, scenes }, ...(change.status === 'done' ? { tonight: undefined } : {}) }));
    }).catch(() => undefined);
    patch(key, { ...change, endedAt: Date.now() });
    tell(change.status === 'done' ? 'done' : change.status === 'stopped' ? 'cancelled' : change.status === 'no-model' ? 'paused' : 'failed', change.error);
    stops.delete(key);
    return useReadersRun.getState().runs[key];
  };
  const work = (async (): Promise<RunState> => {
    try {
      const [model, machine] = await Promise.all([readersModel(ref.projectId), plainCheck()]);
      patch(key, { model: model.label });
      tell('started');
      let since = Date.now();
      const report = await readTogether(view.book, group.map(({ reader }) => reader), appStore, model.ask, {
        locale: view.locale, scope, upTo, machine, lanes: model.lanes, signal: stop.signal, newId: () => generateId('reading'),
        onRead: (entry) => { const now = Date.now(); learnPace((now - since) * Math.min(model.lanes, group.length)); since = now; patch(key, (state) => ({ done: state.done + 1, at: { ...state.at, [entry.readerId]: entry.sceneId } })); if (now - told > 10_000) tell('progress'); },
        onStuck: (readerId, sceneId, why) => patch(key, (state) => ({ stuck: [...state.stuck, { readerId, sceneId, why }] })),
      });
      return end({ status: report.stopped === 'model' ? 'no-model' : report.stopped === 'cancelled' ? 'stopped' : 'done', ...(report.error ? { error: report.error } : {}) });
    } catch (error) {
      return end({ status: error instanceof ModelDown ? 'no-model' : stop.signal.aborted ? 'stopped' : 'failed', error: error instanceof Error ? error.message : String(error) });
    }
  })();
  return { run: useReadersRun.getState().runs[key], done: work };
}

export function stopReading(ref: BookRef): void { stops.get(runKey(ref))?.abort(); }

/** Ask a reader, from the end of a scene they have read. The question changes nothing of their reading. */
export async function askAReader(ref: BookRef, readerId: string, sceneId: string, question: string, signal?: AbortSignal): Promise<ReaderTalk> {
  const view = await readersView(ref), progress = view.group.find(({ reader }) => reader.id === readerId);
  if (!progress) throw new Error('reader_missing');
  const at = progress.steps.findIndex(({ scene }) => scene.id === sceneId), read = progress.steps.slice(0, at + 1).filter(({ entry }) => entry);
  if (at < 0 || !progress.steps[at].entry) throw new Error('scene_not_read');
  const model = await readersModel(ref.projectId, 'ask'), guard = leakGuard(view.book), point = { sceneId };
  const history = (await talksWith(readerId)).filter((talk) => talk.sceneId === sceneId);
  const { answer, quotes } = await askReader({
    reader: progress.reader, past: until(view.book, point), entries: read.map(({ entry }) => entry!), question, history, leaks: (text, known) => guard.leaks(text, point, known),
  }, model.ask, { locale: view.locale, signal, machine: await plainCheck() });
  const { scene } = progress.steps[at];
  const talk: ReaderTalk = { id: generateId('talk'), ...ref, readerId, writingId: scene.writingId, sceneId, sceneHash: scene.hash, question: question.trim(), answer, quotes, createdAt: Date.now() };
  await db.betaTalks.add(talk);
  return talk;
}
