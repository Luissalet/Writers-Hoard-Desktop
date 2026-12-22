// Games and their pages in the project's database. A game is a tree of pages:
// `head` is the one being read, and the way to it from the first is the story
// so far. Nothing is overwritten when somebody goes back.
import { db } from '@/db';
import type { Page } from './core/types';
import type { PlayGame, PlayPage } from './types';

export const listGames = async (projectId: string): Promise<PlayGame[]> => (await db.playGames.where('projectId').equals(projectId).toArray()).sort((x, y) => y.updatedAt - x.updatedAt);
export const getGame = (id: string): Promise<PlayGame | undefined> => db.playGames.get(id);
export const gamePages = async (gameId: string): Promise<PlayPage[]> => (await db.playPages.where('gameId').equals(gameId).toArray()).sort((x, y) => x.n - y.n || x.at - y.at);

/** From the first page to `id`. */
export function trailTo(pages: readonly PlayPage[], id: string | null): PlayPage[] {
  const byId = new Map(pages.map((page) => [page.id, page]));
  const out: PlayPage[] = [];
  for (let page = id ? byId.get(id) : undefined; page && out.length < 1000; page = page.parent ? byId.get(page.parent) : undefined) out.push(page);
  return out.reverse();
}

export async function addPage(game: Pick<PlayGame, 'id' | 'projectId'>, page: Page): Promise<PlayPage> {
  const row: PlayPage = { ...page, projectId: game.projectId, gameId: game.id };
  await db.transaction('rw', db.playPages, db.playGames, async () => {
    await db.playPages.put(row);
    await db.playGames.update(game.id, { head: row.id, status: row.state.over ? 'over' : 'playing', updatedAt: Date.now() });
  });
  return row;
}

/** What arrives after a page was written: its choices, what it added to the world, or its epilogue. Marks made meanwhile stay. */
export async function finishRow(id: string, page: Page): Promise<PlayPage | undefined> {
  await db.playPages.update(id, { choices: page.choices, state: page.state, ...(page.last ? { last: page.last } : {}) });
  return db.playPages.get(id);
}

export async function turnTo(gameId: string, pageId: string): Promise<void> {
  const page = await db.playPages.get(pageId);
  if (!page || page.gameId !== gameId) throw new Error('That page is not in this game.');
  await db.playGames.update(gameId, { head: pageId, status: page.state.over ? 'over' : 'playing', updatedAt: Date.now() });
}

export async function deleteGame(id: string): Promise<{ game: PlayGame; pages: PlayPage[] } | null> {
  return db.transaction('rw', db.playPages, db.playGames, async () => {
    const game = await db.playGames.get(id);
    if (!game) return null;
    const pages = await db.playPages.where('gameId').equals(id).toArray();
    await db.playPages.bulkDelete(pages.map((page) => page.id));
    await db.playGames.delete(id);
    return { game, pages };
  });
}
export const restoreGame = (kept: { game: PlayGame; pages: PlayPage[] }): Promise<void> => db.transaction('rw', db.playPages, db.playGames, async () => { await db.playGames.put(kept.game); await db.playPages.bulkPut(kept.pages); });
