// What each tool of a game does. The same operations as the screen, through
// runner.ts: a game played by hand and by an agent is the same game.
import { db } from '@/db';
import { BridgeError, optBoolean, optNumber, optString, requireString, resolveProjectForEngine, type ToolArgs } from '@/services/aiBridge/tools/shared';
import type { Premise } from './core/prepare';
import { callName, carried, detailsOf, endingsOffered, exitsFrom, peopleAt, placeById, thingsAt } from './core/state';
import { clock, pick } from './core/text';
import { PlayError } from './core/turn';
import { act, beginGame, gamesChanged, premisesFor, settled, startGame, take, usePlay } from './runner';
import { gamePages, getGame, listGames, trailTo, turnTo } from './store';
import { gameUri } from './take';
import type { PlayGame, PlayPage } from './types';

/** The openings last proposed for each project, to start one by its number. */
const proposed = new Map<string, { premises: Premise[]; pages: number }>();
const pagesOf = (minutes: number | undefined) => Math.max(8, Math.min(100, Math.round((minutes ?? 20) * 1.2)));

const TROUBLE: Record<string, string> = {
  'no-model': 'No model is answering. Start the Hub, or choose a text model in AI settings.',
  model: 'The model gave no usable answer. The game is still on the page before; try again.',
  over: 'This game has ended. wh_play_return goes back to a page; wh_play_start begins another.',
};
async function told<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); } catch (error) {
    if (!(error instanceof PlayError)) throw error;
    if (error.message === 'busy') throw new BridgeError('conflict', 'A page of this game is being written. Wait for it.');
    if (error.message === 'no-people') throw new BridgeError('bad-args', 'The project has no characters in its Codex.');
    if (error.message === 'nothing' || error.message === 'no-pages') throw new BridgeError('bad-args', 'Nothing new comes out of those pages.');
    throw new BridgeError(error.code === 'over' ? 'conflict' : 'failed', TROUBLE[error.message] ?? TROUBLE[error.code] ?? error.message);
  }
}

async function wishesOf(projectId: string, args: ToolArgs) {
  const hero = optString(args, 'hero'), after = optString(args, 'after');
  const people = hero ? (await db.codexEntries.where('projectId').equals(projectId).toArray()).filter((row) => row.type === 'character').map((row) => ({ id: row.id, name: row.title })) : [];
  const found = hero ? pick(people, hero) : undefined;
  if (hero && !found) throw new BridgeError('not-found', `No character is called "${hero}". There are: ${people.map((row) => row.name).slice(0, 30).join(', ')}.`);
  if (after && after !== 'start' && (await db.writings.get(after))?.projectId !== projectId) throw new BridgeError('not-found', 'That chapter is not in this project (wh_list_writings).');
  return { hero: found?.id, ...(after ? { moment: after === 'start' ? null : after } : {}), wish: optString(args, 'wish'), pages: pagesOf(optNumber(args, 'minutes')) };
}

async function openings(args: ToolArgs) {
  const project = await resolveProjectForEngine(args, 'play'), wishes = await wishesOf(project, args);
  const premises = await told(() => premisesFor(project, wishes));
  proposed.set(project, { premises, pages: wishes.pages });
  return { projectId: project, openings: premises.map((row, index) => ({ opening: index + 1, title: row.title, you: row.heroName, situation: row.situation, atStake: row.stake, from: clock(row.start), until: clock(row.end), deadline: row.deadline })) };
}

async function start(args: ToolArgs) {
  const project = await resolveProjectForEngine(args, 'play'), number = optNumber(args, 'opening'), before = proposed.get(project);
  let premise = number ? before?.premises[number - 1] : undefined, pages = before?.pages ?? pagesOf(undefined);
  if (number && !premise) throw new BridgeError('bad-args', 'There is no such opening. Call wh_play_openings first.');
  if (args.minutes !== undefined) pages = pagesOf(optNumber(args, 'minutes'));
  if (!premise) { const wishes = await wishesOf(project, args); premise = (await told(() => premisesFor(project, wishes)))[0]; pages = wishes.pages; }
  if (!premise) throw new BridgeError('failed', TROUBLE.model);
  const chosen = premise, game = await told(() => startGame(project, chosen, pages, { seed: optNumber(args, 'seed') }));
  await told(() => beginGame(game.id));
  await settled(game.id);
  return view(game.id, 1, false);
}

async function list(args: ToolArgs) {
  const project = await resolveProjectForEngine(args, 'play'), games = await listGames(project), preparing = usePlay.getState().preparing[project];
  const heads = new Map((await db.playPages.bulkGet(games.flatMap((game) => (game.head ? [game.head] : [])))).flatMap((page) => (page ? [[page.gameId, page] as const] : [])));
  return {
    projectId: project, ...(preparing ? { preparing: { title: preparing.title, step: preparing.step } } : {}),
    games: games.map((game) => {
      const page = heads.get(game.id);
      return { gameId: game.id, uri: gameUri(game.id), title: game.title, you: game.adventure.hero.name, startsAt: game.momentLabel, page: page?.n ?? 0, time: page ? clock(page.state.at, game.adventure.style.lang) : null, status: page?.state.over ? 'over' : page ? 'playing' : 'ready', ...(page?.state.over ? { ending: page.state.over.title } : {}), updatedAt: game.updatedAt };
    }),
  };
}

async function open(args: ToolArgs): Promise<PlayGame> {
  const game = await getGame(requireString(args, 'gameId'));
  if (!game) throw new BridgeError('not-found', 'That game does not exist (wh_play_list).');
  return game;
}

const OUTCOME: Record<string, string> = { win: 'it works', price: 'it works, at a price', miss: 'it fails', refused: 'not possible' };
/** A page as it is told to whoever asked: what happened, never what was hidden. */
function pageView(game: PlayGame, page: PlayPage) {
  const done = page.act;
  return {
    page: page.n, pageId: page.id, time: clock(page.state.at, game.adventure.style.lang), ...(page.input ? { tried: page.input } : {}),
    ...(done && done.outcome !== 'done' ? { outcome: OUTCOME[done.outcome], ...(done.roll ? { dice: done.roll.dice, total: done.roll.total } : {}) } : {}),
    ...(done?.minutes ? { minutes: done.minutes } : {}), text: page.text, ...(page.kept !== undefined ? { marked: true } : {}),
    ...(page.state.over ? { ending: page.state.over.title } : {}), ...(page.last ? { after: page.last.after, apartFromTheNovel: page.last.apart } : {}),
  };
}

async function view(gameId: string, count: number, author: boolean) {
  const [game, pages] = await Promise.all([getGame(gameId), gamePages(gameId)]);
  if (!game) throw new BridgeError('not-found', 'That game does not exist (wh_play_list).');
  const trail = trailTo(pages, game.head), page = trail[trail.length - 1], a = game.adventure, lang = a.style.lang;
  if (!page) return { gameId, uri: gameUri(gameId), title: game.title, status: 'ready', premise: a.premise, you: a.hero.name };
  const s = page.state, place = placeById(a, s, s.place), proof = (fact: string) => a.clues.filter((clue) => clue.fact === fact && clue.id in s.clues).map((clue) => clue.shows);
  return {
    gameId, uri: gameUri(gameId), title: game.title, status: s.over ? 'over' : 'playing', you: `${a.hero.name}. ${a.hero.who}`, wants: a.hero.wants, time: clock(s.at, lang), deadline: `${clock(a.end, lang)}: ${a.deadline}`,
    place: { name: place?.name, look: place?.look, details: detailsOf(a, s) },
    people: peopleAt(a, s, s.place).map((person) => ({ name: callName(a, s, person.id), ...(s.people[person.id].alive ? {} : { dead: true }), ...(s.people[person.id].marks.length ? { marks: s.people[person.id].marks } : {}) })),
    ways: exitsFrom(a, s, s.place).map((exit) => ({ to: exit.name, minutes: exit.minutes, ...(exit.closed ? { closed: true } : {}) })),
    things: thingsAt(a, s, s.place).map((thing) => thing.name), carries: carried(a, s).map((thing) => thing.name), ...(s.marks.length ? { marks: s.marks } : {}),
    notebook: {
      open: a.facts.filter((fact) => fact.secret && !(fact.id in s.known) && proof(fact.id).length).map((fact) => ({ question: fact.question, evidence: proof(fact.id) })),
      settled: a.facts.filter((fact) => fact.secret && fact.id in s.known).map((fact) => fact.text), told: s.said.slice(-12).map((row) => `${callName(a, s, row.who)}: ${row.text}`),
    },
    choices: page.choices, ...(endingsOffered(a, s).length ? { couldEnd: endingsOffered(a, s).map((row) => row.last) } : {}), pages: trail.length, elsewhere: pages.filter((row) => !trail.includes(row)).map((row) => ({ page: row.n, pageId: row.id, tried: row.input })).slice(0, 60),
    read: count > 0 ? trail.slice(-count).map((row) => pageView(game, row)) : [],
    ...(author ? { author: {
      question: a.question, secrets: a.facts.filter((fact) => fact.secret).map((fact) => ({ text: fact.text, known: fact.id in s.known })),
      clues: a.clues.map((clue) => ({ shows: clue.shows, how: clue.how, found: clue.id in s.clues })),
      people: a.people.map((person) => ({ name: person.name, at: placeById(a, s, s.people[person.id].place)?.name ?? null, wants: person.wants, trust: s.people[person.id].trust, plan: s.people[person.id].plan.map((step) => `${clock(step.at, lang)} ${step.does}`) })),
      dangers: a.threats.map((threat) => ({ name: threat.name, at: s.threats[threat.id] ?? 0, of: threat.size })), endings: a.endings.map((row) => row.title), offstage: s.log.filter((row) => !row.seen).slice(-20).map((row) => `${clock(row.at, lang)} ${row.text}`),
      why: page.act?.reactions.map((row) => ({ who: callName(a, s, row.who), why: row.why })) ?? [], mended: game.mended,
    } } : {}),
  };
}

async function read(args: ToolArgs) { const game = await open(args); return view(game.id, optNumber(args, 'last') ?? 1, optBoolean(args, 'author') === true); }

async function doIt(args: ToolArgs) {
  const game = await open(args), does = requireString(args, 'does');
  await told(() => act(game.id, does));
  await settled(game.id);
  return view(game.id, 1, false);
}

async function goBack(args: ToolArgs) {
  const game = await open(args), pages = await gamePages(game.id), number = optNumber(args, 'page'), id = optString(args, 'pageId');
  const to = id ? pages.find((page) => page.id === id) : trailTo(pages, game.head).find((page) => page.n === number);
  if (!to) throw new BridgeError('not-found', id ? 'That page is not in this game.' : 'Say a page number of the way being read, or a pageId.');
  await turnTo(game.id, to.id);
  gamesChanged();
  return view(game.id, 1, false);
}

async function takeOut(args: ToolArgs) {
  const game = await open(args), numbers = Array.isArray(args.pages) ? args.pages.map(Number) : null;
  const trail = trailTo(await gamePages(game.id), game.head), chosen = numbers ? trail.filter((page) => numbers.includes(page.n)).map((page) => page.id) : null;
  if (chosen && !chosen.length) throw new BridgeError('bad-args', `Those pages are not on the way being read (1 to ${trail.length}).`);
  const taken = await told(() => take(game.id, chosen, { scene: optBoolean(args, 'scene') !== false, asPlayed: optBoolean(args, 'asPlayed') === true, to: optString(args, 'chapterId') ?? null, facts: optBoolean(args, 'facts') !== false, idea: optBoolean(args, 'idea') !== false }));
  return { gameId: game.id, uri: gameUri(game.id), ...(taken.proposal ? { proposal: taken.proposal, waiting: true } : { waiting: false }), title: taken.title, scene: taken.scene, facts: taken.facts.map((fact) => ({ kind: fact.kind, text: fact.text, why: fact.why })), idea: taken.idea };
}

export const PLAY_HANDLERS = { wh_play_openings: openings, wh_play_start: start, wh_play_list: list, wh_play_read: read, wh_play_act: doIt, wh_play_return: goBack, wh_play_take: takeOut };
