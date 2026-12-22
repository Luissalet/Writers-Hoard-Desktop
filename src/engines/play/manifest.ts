// The tools of a game, for whoever plays by them or helps the author with it.
// Pure data: the main process reads it too.
import { b, n, PROJECT_ID, s, type BridgeTool } from '@/services/aiBridge/schema';

const GAME = s('Game id, from wh_play_list.');
const wishes = {
  hero: s('Who to be: Codex id or name of a character. Omitted: whoever suits the opening.'),
  after: s('Chapter id after which it starts, or "start" for before the first. Omitted: any moment.'),
  wish: s('What the player feels like, in their words ("an escape", "find out what happened that night").'),
  minutes: n('How long the game should last: 10, 20 (default) or 40.', { type: 'integer', minimum: 5, maximum: 90 }),
};

export const PLAY_TOOLS: BridgeTool[] = [
  {
    name: 'wh_play_openings',
    description: 'Propose three openings for a game inside the project\'s world: who the player is, where it starts, what is at stake and by when.\nReads the Codex, the chapters, the timeline and the world rules at that moment of the story. Changes nothing. Start one of them with wh_play_start and its number.',
    writes: false, timeoutMs: 240_000,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, ...wishes }, additionalProperties: false },
  },
  {
    name: 'wh_play_start',
    description: 'Prepare a game from an opening and write its first page.\nPeople get plans of their own, secrets get clues and places, dangers get a clock, and it always ends. It takes a minute or two with a local model. Answers with the first page and what the player can see.',
    writes: true, timeoutMs: 600_000,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, opening: n('Number of the opening from the last wh_play_openings (1 to 3). Omitted: one is chosen from the other arguments.', { type: 'integer', minimum: 1, maximum: 3 }), ...wishes, seed: n('Seed of the dice, to repeat a game.', { type: 'integer' }) }, additionalProperties: false },
  },
  {
    name: 'wh_play_list',
    description: 'List the games of a project: who the player is, the page and the hour they have reached, and how the finished ones ended.',
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID }, additionalProperties: false },
  },
  {
    name: 'wh_play_read',
    description: 'Read a game as its player sees it: the last pages, the place, who is there, the ways out, what is carried, the notebook and the three choices.\nauthor:true adds what the player does not see (plans, secrets, clues, dangers): it spoils the game.',
    writes: false,
    schema: { type: 'object', properties: { gameId: GAME, last: n('How many of the last pages to include with their text. Default 1; 0 for none.', { type: 'integer', minimum: 0, maximum: 200 }), author: b('Include what the player does not see.') }, required: ['gameId'], additionalProperties: false },
  },
  {
    name: 'wh_play_act',
    description: 'Do something in a game: write what the character tries, in free words or as one of the choices.\nIt is an attempt, not a fact: the world has rules, dice decide what is uncertain, and what is not there cannot be used. Answers with the new page, how it turned out and what the player can see.\ncouldEnd, when it comes, is what would end the story now: it only ends if that is done.',
    writes: true, timeoutMs: 300_000,
    schema: { type: 'object', properties: { gameId: GAME, does: s('What the character tries ("search the desk while she makes coffee").') }, required: ['gameId', 'does'], additionalProperties: false },
  },
  {
    name: 'wh_play_return',
    description: 'Go back to an earlier page of a game and go on from there. The pages after it are kept as another branch.',
    writes: true,
    schema: { type: 'object', properties: { gameId: GAME, page: n('Number of the page on the way being read.', { type: 'integer', minimum: 1 }), pageId: s('Id of any page, also of another branch (wh_play_read gives them).') }, required: ['gameId'], additionalProperties: false },
  },
  {
    name: 'wh_play_take',
    description: 'Propose what was played to the novel: the pages told again as a scene in the author\'s voice, new facts for the cards they are about, and an idea.\nNothing is written: it is left as one proposal for the author to keep or discard piece by piece (proposal_get shows it).',
    writes: true, timeoutMs: 420_000,
    schema: {
      type: 'object',
      properties: {
        gameId: GAME,
        pages: { type: 'array', items: { type: 'integer' }, description: 'Page numbers on the way being read. Omitted: the marked ones, all of a finished game, or the last three.' },
        scene: b('Default true.'), asPlayed: b('Keep the text of the pages as it is. Default false.'), chapterId: s('Chapter whose end the scene goes to. Omitted: a chapter of its own.'),
        facts: b('Default true.'), idea: b('Default true.'),
      },
      required: ['gameId'], additionalProperties: false,
    },
  },
];
