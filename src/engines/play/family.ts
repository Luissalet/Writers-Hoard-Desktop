// A game as the rest of the family sees it: one more thing of this app, with a
// line that says where it has got to, a look at its last page and its text.
import { db } from '@/db';
import { clock } from './core/text';
import { gamePages, getGame, trailTo } from './store';
import type { PlayGame, PlayPage } from './types';

export function gameLine(game: PlayGame, head: PlayPage | undefined): string {
  const lang = game.adventure.style.lang, name = game.adventure.hero.name;
  if (!head) return lang === 'en' ? `${name}, not begun` : `${name}, sin empezar`;
  if (head.state.over) return lang === 'en' ? `${name}, ended: ${head.state.over.title}` : `${name}, acabó: ${head.state.over.title}`;
  return lang === 'en' ? `${name}, page ${head.n}, ${clock(head.state.at, lang)}` : `${name}, página ${head.n}, ${clock(head.state.at, lang)}`;
}
export const headOf = async (game: PlayGame): Promise<PlayPage | undefined> => (game.head ? db.playPages.get(game.head) : undefined);

/** The way being read, from its first page: what the lead did in italics over what came of it. */
export async function gameMarkdown(id: string): Promise<{ title: string; text: string; pages: number; last: string } | null> {
  const game = await getGame(id);
  if (!game) return null;
  const trail = trailTo(await gamePages(id), game.head);
  const body = trail.map((page) => `${page.input ? `*${page.input}*\n\n` : ''}${page.text.trim()}`).join('\n\n');
  return { title: game.title, text: `# ${game.title}\n\n${body || game.adventure.premise}\n`, pages: trail.length, last: trail[trail.length - 1]?.text ?? game.adventure.premise };
}
