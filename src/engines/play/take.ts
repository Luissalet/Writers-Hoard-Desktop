// ============================================================================
// What was played, proposed to the novel
// ============================================================================
//
// A scene for a chapter, facts for the cards they are about, an idea for the
// notes. All of it is one proposal of the family (services/proposals): nothing
// touches the book until the author keeps it, piece by piece.
import { db } from '@/db';
import { applyItems, atTheEnd, cardText, makeProposal } from '@/services/proposals/make';
import type { ProposalItem } from '@/services/proposals/protocol';
import { chapterPlainText } from '@/engines/writings/proposals/chapterText';
import { cardsIn, readNews, writeScene, type TakeCard, type TakenFact, type TakenNews } from './core/take';
import { clip } from './core/text';
import { PlayError } from './core/turn';
import type { Lang, Llm } from './core/types';
import { getGame, gamePages, trailTo } from './store';
import type { PlayGame, PlayPage } from './types';
import { readWorld } from './world';

export interface TakeWishes {
  scene: boolean;
  /** The pages as they were written, without telling them again. */
  asPlayed?: boolean;
  /** Chapter whose end the scene goes to; null: a chapter of its own. */
  to: string | null;
  facts: boolean;
  idea: boolean;
}
export type TakeStep = 'scene' | 'facts' | 'proposing';
export interface Taken {
  /** Null where nothing can wait: then it is already done. */
  proposal: string | null;
  title: string;
  scene: string;
  facts: TakenFact[];
  idea: TakenNews['idea'];
}

export const gameUri = (id: string) => `hoard://writer/play/${encodeURIComponent(id)}`;
/** Pages worth taking when nobody says which: the marked ones, or all of a finished game, or the last three. */
export function likelyPages(trail: readonly PlayPage[]): PlayPage[] {
  const marked = trail.filter((page) => page.kept !== undefined);
  return marked.length ? marked : trail[trail.length - 1]?.state.over ? [...trail] : trail.slice(-3);
}

const WORDS = {
  es: { pages: (n: number[], title: string) => `${n.length === 1 ? `Página ${n[0]}` : `Páginas ${runs(n, 'y')}`} de «${title}»`, from: 'De la partida' },
  en: { pages: (n: number[], title: string) => `${n.length === 1 ? `Page ${n[0]}` : `Pages ${runs(n, 'and')}`} of "${title}"`, from: 'From the game' },
} satisfies Record<Lang, unknown>;
/** 3, 4, 5, 9 → "3-5 y 9". */
function runs(numbers: number[], and: string): string {
  const out: string[] = [];
  for (let at = 0; at < numbers.length; at += 1) { let to = at; while (numbers[to + 1] === numbers[to] + 1) to += 1; out.push(to > at ? `${numbers[at]}-${numbers[to]}` : String(numbers[at])); at = to; }
  return out.length > 1 ? `${out.slice(0, -1).join(', ')} ${and} ${out[out.length - 1]}` : out[0] ?? '';
}

export async function takeToNovel(gameId: string, pageIds: readonly string[] | null, wishes: TakeWishes, model: Llm, options: { step?: (step: TakeStep) => void; text?: (soFar: string) => void; signal?: AbortSignal } = {}): Promise<Taken> {
  const game = await getGame(gameId);
  if (!game) throw new Error('This game no longer exists.');
  const trail = trailTo(await gamePages(gameId), game.head), pages = pageIds?.length ? trail.filter((page) => pageIds.includes(page.id)) : likelyPages(trail);
  if (!pages.length) throw new PlayError('empty', 'no-pages');
  const a = game.adventure, world = await readWorld(game.projectId), lang = world.lang;
  const all: TakeCard[] = [...world.people.map((row) => ({ id: row.id, name: row.name, kind: lang === 'es' ? 'personaje' : 'character', gist: row.gist })), ...world.places, ...world.things, ...world.ideas];
  const cards = cardsIn(a, pages, all);
  options.step?.(wishes.scene && !wishes.asPlayed ? 'scene' : 'facts');
  const [told, news] = await Promise.allSettled([
    !wishes.scene ? '' : wishes.asPlayed ? pages.map((page) => page.text).join('\n\n') : writeScene(a, world.style, pages, cards, model, options.text, options.signal).then((text) => { options.step?.('facts'); return text; }),
    readNews(a, pages, cards, model, options.signal),
  ]);
  if (options.signal?.aborted) throw new PlayError('stopped', 'stopped');
  const scene = told.status === 'fulfilled' ? told.value : '', found = news.status === 'fulfilled' ? news.value : null;
  // Half of it is worth proposing; nothing of it is a failure that has to be told.
  if (wishes.scene && !scene && told.status === 'rejected') throw told.reason;
  if (!scene && !found) throw news.status === 'rejected' ? news.reason : new PlayError('empty', 'nothing');
  const title = found?.title || game.title, facts = wishes.facts ? found?.facts ?? [] : [], idea = wishes.idea ? found?.idea ?? null : null;
  options.step?.('proposing');
  const from = WORDS[lang].pages(pages.map((page) => page.n), game.title);
  const items = await itemsOf(game, { title, scene, facts, idea }, wishes.to, from, lang);
  if (!items.length) throw new PlayError('empty', 'nothing');
  const made = await makeProposal({ uri: gameUri(game.id), request: from, title: game.title, agent: 'play', items });
  if (!made) await applyItems(items);
  const at = Date.now();
  await db.transaction('rw', db.playGames, db.playPages, async () => {
    if (made) await db.playGames.where('id').equals(game.id).modify((row) => { row.takes = [...(row.takes ?? []), { id: made.id, title, pages: pages.map((page) => page.n), at }].slice(-30); });
    for (const page of pages) await db.playPages.update(page.id, { taken: at });
  });
  return { proposal: made?.id ?? null, title, scene, facts, idea };
}

/** Each piece in its place: text at the end of a chapter or a card, or the call that makes something new. */
async function itemsOf(game: PlayGame, taken: Omit<Taken, 'proposal'>, to: string | null, from: string, lang: Lang): Promise<ProposalItem[]> {
  const { projectId } = game, items: ProposalItem[] = [], why = (fact: TakenFact) => fact.why || WORDS[lang].from;
  if (taken.scene) {
    const chapter = to ? await db.writings.get(to) : undefined;
    if (chapter?.projectId === projectId) {
      const text = chapterPlainText(chapter.content), { anchor, lead } = atTheEnd(text);
      items.push({ uri: `hoard://writer/writing/${encodeURIComponent(chapter.id)}`, path: 'text', after: lead + taken.scene, ...(anchor ? { anchor } : {}), reason: from, split: false });
    } else items.push({ tool: 'wh_create_writing', arguments: { projectId, title: taken.title, content: taken.scene, status: 'draft' }, reason: from });
  }
  // Two changes at the same point of a card would take each other's place: what is said of one card goes together.
  const byCard = new Map<string, TakenFact[]>();
  const timelines = taken.facts.some((fact) => fact.kind === 'event') ? await db.timelines.where('projectId').equals(projectId).toArray() : [];
  for (const fact of taken.facts) {
    if (fact.kind === 'card') items.push({ tool: 'wh_create_codex_entry', arguments: { projectId, type: fact.type ?? 'character', title: fact.name, content: fact.text }, reason: why(fact) });
    else if (fact.kind === 'relation' && fact.card && fact.other) items.push({ tool: 'wh_create_relationship', arguments: { projectId, entityAId: fact.card, entityBId: fact.other, label: clip(fact.text, 60), notes: fact.text }, reason: why(fact) });
    else if (fact.kind === 'event' && timelines[0]) items.push({ tool: 'wh_create_event', arguments: { timelineId: timelines[0].id, title: clip(fact.text, 80), ...(fact.text.length > 80 ? { description: fact.text } : {}), ...(fact.card ? { linkedEntryId: fact.card } : {}) }, reason: why(fact) });
    else if (fact.card) byCard.set(fact.card, [...(byCard.get(fact.card) ?? []), fact]);
    else items.push({ tool: 'wh_create_note', arguments: { projectId, kind: 'note', text: fact.text }, reason: why(fact) });
  }
  for (const [id, facts] of byCard) {
    const entry = await db.codexEntries.get(id);
    if (entry?.projectId !== projectId) continue;
    const { uri, text } = cardText(entry), { anchor, lead } = atTheEnd(text);
    items.push({ uri, path: 'text', after: lead + facts.map((fact) => fact.text).join('\n\n'), ...(anchor ? { anchor } : {}), label: entry.title, reason: [...new Set(facts.map(why))].join('; '), split: false });
  }
  if (taken.idea) items.push({ tool: 'wh_create_note', arguments: { projectId, kind: 'idea', ...(taken.idea.title ? { title: taken.idea.title } : {}), text: taken.idea.text }, reason: from });
  return items;
}
