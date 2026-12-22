/// <reference lib="webworker" />
// The drawer's own thread. The window sends chapters and questions; nothing it
// does can hold a key back.

import type { Hand } from './engine';
import { Keeper, type Look } from './keeper';
import { Recall, type Match } from './recall';
import { Replay, type ReplayScope, type ReplayTally } from './replay';
import { cutsDb, type Cut } from './store';

export interface WhisperQuery { projectId: string; writingId: string; text: string; vector?: Int8Array; now: number }
export interface CutsPort {
  look(look: Look): Promise<unknown>;
  settle(projectId: string): Promise<void>;
  keep(projectId: string, writingId: string, eraId?: string, name?: string): Promise<string | null>;
  forget(): void;
  whisper(query: WhisperQuery): Promise<Match | null>;
  search(projectId: string, text: string, vector?: Int8Array): Promise<Match[]>;
  replayOpen(scope: ReplayScope): Promise<number>;
  replayStep(id: number, html: string, at: number, by?: Hand): Promise<void>;
  replayEnd(id: number, gone?: number): Promise<ReplayTally>;
}
const DAY = 86_400_000;

const db = cutsDb();
const indexes = new Map<string, Promise<Recall>>();
const textOf = (cut: Cut) => cut.paragraphs.map(paragraph => paragraph.t).join('\n');
const addTo = (index: Recall, cut: Cut) => {
  if (cut.dropped) { index.remove(cut.id); return; }
  index.add(cut.id, textOf(cut), { writingId: cut.writingId, at: cut.at, words: cut.words, open: !cut.returned && !cut.quiet && cut.kind !== 'clause' });
};
function indexOf(projectId: string): Promise<Recall> {
  let index = indexes.get(projectId);
  if (!index) {
    index = (async () => {
      const made = new Recall();
      await db.cuts.where('projectId').equals(projectId).each(cut => addTo(made, cut));
      await db.vectors.where('projectId').equals(projectId).each(row => { made.model = row.model; made.sense(row.id, row.v); });
      return made;
    })();
    if (indexes.size > 2) indexes.clear();
    indexes.set(projectId, index);
    index.catch(() => indexes.delete(projectId));
  }
  return index;
}
/** Bring the index up to date with some passages, if it exists at all. */
async function renew(projectId: string, ids: readonly string[]): Promise<void> {
  const index = await indexes.get(projectId);
  if (!index || !ids.length) return;
  const keys = ids.map(id => [projectId, id] as [string, string]);
  for (const cut of await db.cuts.bulkGet(keys)) if (cut) addTo(index, cut);
  for (const row of await db.vectors.bulkGet(keys)) if (row) { index.model = row.model; index.sense(row.id, row.v); }
}

const keeper = new Keeper(db, news => { void renew(news.projectId, [...news.cuts, ...news.returned]).finally(() => postMessage({ news })); });
const replays = new Map<number, Replay>();
let nextReplay = 1;

const port: CutsPort & { renew: typeof renew } = {
  look: look => keeper.look(look),
  settle: projectId => keeper.settleBook(projectId, Date.now()),
  keep: (...args) => keeper.keep(...args),
  forget: () => { keeper.forget(); indexes.clear(); },
  renew,
  async whisper({ projectId, writingId, text, vector, now }) {
    const index = await indexOf(projectId);
    // Something taken out of this chapter a few days ago is still in the author's mind.
    return index.best(text, vector, entry => entry.open && entry.words >= 6 && now - entry.at >= (entry.writingId === writingId ? 5 : 1) * DAY);
  },
  search: async (projectId, text, vector) => (await indexOf(projectId)).search(text, vector),
  replayOpen: async scope => { const id = nextReplay++; replays.set(id, new Replay(db, scope, await keeper.living(scope.projectId))); return id; },
  replayStep: async (id, html, at, by) => { await replays.get(id)?.step(html, at, by); },
  replayEnd: async (id, gone) => {
    const replay = replays.get(id);
    replays.delete(id);
    if (!replay) return { cuts: [], turns: 0, drafts: 0 };
    const tally = await replay.end(gone);
    await renew(replay.scope.projectId, tally.cuts);
    return tally;
  },
};

addEventListener('message', event => {
  const { id, op, args } = event.data as { id: number; op: keyof typeof port; args: unknown[] };
  void (async () => {
    try { postMessage({ id, value: await (port[op] as (...values: unknown[]) => unknown)(...args) }); }
    catch (error) { postMessage({ id, error: error instanceof Error ? error.message : String(error) }); }
  })();
});
