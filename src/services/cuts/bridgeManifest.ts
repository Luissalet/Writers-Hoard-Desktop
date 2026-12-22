// The drawer and the drafts of a scene, for agents. Reading never writes;
// anything that changes a chapter arrives there as a proposal.

import { PROJECT_ID, arr, b, n, s, type BridgeTool } from '@/services/aiBridge/schema';

const cutId = s('Id of the cut passage, from wh_cuts_list.');
const writingId = s('Chapter id.');
const eraId = s('Era of the chapter; the Base world when omitted.');
const scene = n('Scene of the chapter, from 0 (first scene by default).');
const tool = (name: string, writes: boolean, description: string, properties: Record<string, unknown>, required: string[] = [], timeoutMs?: number): BridgeTool => ({ name, writes, description, ...(timeoutMs ? { timeoutMs } : {}), schema: { type: 'object', properties: { projectId: PROJECT_ID, ...properties }, required, additionalProperties: false } });

export const CUTS_TOOLS: BridgeTool[] = [
  tool('wh_cuts_list', false, 'Browse or search the passages the author has taken out of the book: clauses, sentences, paragraphs, scenes.\nBuscar en lo que se ha quitado de los capítulos. `q` searches by words and, when the encoder answers, by sense. Each passage comes with its chapter, date, what surrounded it, who and where it is about, tone, and whether it is back in the book.', {
    q: s('What the passage is about, or words from it.'), writingId, person: s('Codex id or name of a character.'), place: s('Codex id or name of a place.'),
    tone: s('Tone.', { enum: ['tension', 'tenderness', 'humour', 'sadness', 'fear', 'anger', 'calm', 'desire'] }), manner: s('How it is told.', { enum: ['dialogue', 'description', 'narration'] }),
    kind: s('Size.', { enum: ['clause', 'sentence', 'paragraph', 'scene'] }), by: s('Who took it out.', { enum: ['author', 'agent'] }), starred: b('Only the marked ones.'), returned: b('true: only what is back in the book; false: only what is still out.'),
    since: s('From this date (ISO).'), until: s('Up to this date (ISO).'), limit: n('1 to 100, 30 by default.'),
  }),
  tool('wh_cuts_get', false, 'Read one cut passage whole, with what was before, after and in its place.\nLeer entero algo que se quitó.', { id: cutId }, ['id']),
  tool('wh_cuts_update', true, 'Mark a cut passage as a good one, add a note, or take it out of the drawer (it can come back with drop: false).\nMarcar, anotar o apartar algo del cajón. Undoable.', { id: cutId, star: b('Mark or unmark.'), note: s('Note; empty removes it.'), drop: b('true takes it out of the drawer, false puts it back.') }, ['id']),
  tool('wh_cuts_bring_back', true, 'Propose putting a cut passage back in its chapter, beside the lines it was beside, or in another chapter.\nRecuperar algo que se quitó: llega al capítulo como propuesta. The chapter does not change until the author keeps it.', { id: cutId, writingId: s('Another chapter to put it in; its own by default.'), near: s('Text of the paragraph it should follow.') }, ['id'], 60_000),
  tool('wh_cuts_begin', true, 'Start a new piece (an idea) with one or more cut passages.\nEmpezar algo nuevo con lo que se quitó. Undoable.', { ids: arr('Cut passage ids, in order.'), title: s('Title; the first words by default.') }, ['ids']),
  tool('wh_cuts_collect', true, 'Go through the versions Writer already keeps (history, versions, deleted chapters) and gather what was cut and the drafts that matter. Without confirm it only says how much there is.\nRescatar lo quitado antes de que existiera el cajón. Reads only; chapters are not touched. A long book takes minutes.', { writingId, confirm: b('true to do it.') }, [], 1_800_000),
  tool('wh_scene_drafts', false, 'List the drafts of a scene worth reading: only those where something that matters changed, newest first, with what changed from each to the next.\nLos borradores de una escena.', { writingId, scene, eraId }, ['writingId']),
  tool('wh_scene_draft_get', false, 'Read a scene, or its whole chapter, as it was in one draft; with `against`, the changes from one to the other, each with its id.\nLeer una escena en un borrador, o comparar dos.', { writingId, scene, eraId, draft: s('Draft key from wh_scene_drafts, or "now".'), against: s('Another draft key, or "now".'), whole: b('The whole chapter.') }, ['writingId', 'draft']),
  tool('wh_sentence_history', false, 'How a sentence of a chapter came to read as it does: its earlier readings with their dates.\nCómo una frase llegó a ser lo que es.', { writingId, eraId, sentence: s('The sentence, as it is now (or the words that begin it).') }, ['writingId', 'sentence']),
  tool('wh_scene_mix', true, 'Propose a scene made from two of its drafts: the opening of one with the ending of the other, or change by change.\nMezclar dos borradores de una escena: llega al capítulo como propuesta.', { writingId, scene, eraId, first: s('Draft that gives the opening ("now" for the present text).'), second: s('Draft that gives the ending.'), from: s('Change id of wh_scene_draft_get (draft: first, against: second): what comes before it is as in the first, and from there on as in the second.'), keep: arr('Instead of `from`: only these changes, by id.') }, ['writingId', 'first', 'second'], 60_000),
];
