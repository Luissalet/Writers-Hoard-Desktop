// The reading as a thing of the family: its address, its text, and leaving it
// for the night.
import { db } from '@/db';
import { useLocaleStore } from '@/stores/localeStore';
import { reportText } from './report';
import { changeState, readersView, type BookRef } from './store';
import { ROOM_WORDS } from './words';

export const readingUri = ({ projectId, manuscriptId }: BookRef): string => `hoard://writer/reading/${encodeURIComponent(`${projectId}:${manuscriptId}`)}`;
const bookUri = (projectId: string) => `hoard://writer/project/${encodeURIComponent(projectId)}`;
/** The entry of the manifest that has the readers read. */
const ROUTE = 'beta-readers';

export async function bookTitle({ projectId, manuscriptId }: BookRef): Promise<string> {
  const project = await db.projects.get(projectId);
  return project?.manuscriptCatalog?.entries?.find((entry) => entry.id === manuscriptId)?.title || project?.title || '';
}

export async function readingOf(id: string): Promise<{ title: string; text: string } | null> {
  const at = id.lastIndexOf(':'), ref = { projectId: id.slice(0, at), manuscriptId: id.slice(at + 1) };
  if (at < 1 || !(await db.projects.get(ref.projectId))) return null;
  const view = await readersView(ref), words = ROOM_WORDS[useLocaleStore.getState().locale === 'en' ? 'en' : 'es'];
  if (!view.group.some(({ steps }) => steps.some(({ entry }) => entry))) return null;
  const title = words.reportTitle(await bookTitle(ref));
  return { title, text: reportText(view, title, words) };
}

// ---- tonight ---------------------------------------------------------------

/** The Hub is not there, or it has nobody to do it. */
export class NoNight extends Error {
  readonly why: 'hub' | 'route';
  constructor(why: 'hub' | 'route') { super(why); this.name = 'NoNight'; this.why = why; }
}
async function hub<T>(path: string, body?: unknown): Promise<T> {
  let answer: Response;
  try { answer = await fetch(`/api/family/hub${path}`, { ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(20_000) }); } catch { throw new NoNight('hub'); }
  const read = await answer.json().catch(() => null) as (T & { ok?: boolean; error?: string }) | null;
  if (answer.status >= 500 || !read) throw new NoNight('hub');
  if (!answer.ok || read.ok === false) throw new Error(read.error || String(answer.status));
  return read;
}

/** Tonight the family's night shift has them read what is new, when nobody needs the model. */
export async function leaveForTonight(ref: BookRef): Promise<{ start?: string }> {
  const uri = bookUri(ref.projectId), { routes = [] } = await hub<{ routes?: Array<{ id: string; app?: string; steps?: Array<{ app?: string; entry?: string }> }> }>(`/api/materials/routes?uri=${encodeURIComponent(uri)}`);
  const route = routes.find(({ id }) => id.includes(ROUTE)) ?? routes.find(({ steps }) => steps?.length === 1 && steps[0].entry === ROUTE);
  if (!route) throw new NoNight('route');
  const words = ROOM_WORDS[useLocaleStore.getState().locale === 'en' ? 'en' : 'es'];
  const left = await hub<{ mark?: { id?: string }; next?: { start?: string } }>('/api/night/queue', { uri, title: words.reportTitle(await bookTitle(ref)), convert: { route: route.id, args: { manuscriptId: ref.manuscriptId } } });
  await changeState(ref, () => ({ tonight: { at: Date.now(), ...(left.mark?.id ? { mark: left.mark.id } : {}) } }));
  return { start: left.next?.start };
}
export async function notTonight(ref: BookRef, mark?: string): Promise<void> {
  if (mark) await hub(`/api/night/queue/${encodeURIComponent(mark)}/remove`, {}).catch(() => undefined);
  await changeState(ref, () => ({ tonight: undefined }));
}
