import { arr, b, n, s, PROJECT_ID, type BridgeTool } from '@/services/aiBridge/schema';

const ID = s('Rehearsal id, from wh_rehearsal_list or wh_rehearsal_create.');
const TURN = s('Turn id, from wh_rehearsal_get.');
const ROLE = s('A character of the rehearsal, by name or id.');
const LONG = 600_000;

/** Rehearsing a scene: characters who improvise, each knowing only what they have lived, and an author who directs. */
export const REHEARSAL_TOOLS: BridgeTool[] = [
  {
    name: 'wh_rehearsal_list',
    description: 'Scene rehearsals of a project, or of one chapter: who is in them, how many turns and takes, newest first.',
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, writingId: s('Only this chapter.') }, required: [], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_create',
    description: `Set up a scene to be improvised from a chapter. Undoable. The opening is the author's own text from the last change of scene to a paragraph.
Each character starts from their card as they know it themselves, their lines before that page and what they have seen or been told up to it. Say what each one wants out of the scene (something another one can give or refuse) and what they keep quiet; wh_rehearsal_suggest proposes both.
Without characters, those named in the opening are taken. Nothing is played yet: call wh_rehearsal_play.`,
    writes: true,
    schema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID, eraId: s('Named era; omit for Shared base.'), writingId: s('Manuscript chapter id.'), paragraph: n('Paragraph the scene goes on from, from 0; the last one by default.', { type: 'integer', minimum: 0 }), title: s('Name of the rehearsal.'),
        characters: { type: 'array', items: { type: 'object', properties: { character: s('Card id or name, or the name of somebody without a card.'), who: s('Who they are, for somebody without a card.'), wants: s('What they are after in this scene.'), hides: s('What they keep quiet.'), away: b('Not in the room when it starts.') }, required: ['character'], additionalProperties: false } },
        place: s('Where and when. Read from the opening when left out.'), things: arr('What is within reach. Read from the opening when left out.'), teller: s('Whose shoulder the narration sits on, by name or id; "nobody" for none.'), length: n('Turns, more or less.', { type: 'integer', minimum: 4, maximum: 60 }),
      },
      required: ['writingId'], additionalProperties: false,
    },
  },
  {
    name: 'wh_rehearsal_suggest',
    description: 'Three ways of setting the characters of a rehearsal against each other: what each one wants and what they hide. Nothing is changed. Asks the project\'s text model.',
    writes: false, timeoutMs: 180_000,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_get',
    description: `A take as it stands: every turn with what is seen and heard, who is in the room, what each one wants now, the takes and the figures.
inner adds what each one noticed and kept to themselves, which no other character knows. what: "file" gives instead everything one character has in their head (role).`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, take: s('Take id or name; the active one by default.'), inner: b('Add thoughts, aims and what was sent back.'), what: s('"scene" (default) or "file".', { enum: ['scene', 'file'] }), role: ROLE }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_play',
    description: `Let the scene go on. Undoable. Each character is played by a call of its own that carries only their file and what they have seen and heard; a director keeps the rhythm and cuts when somebody has won or lost.
turns limits how many are played; without it the scene runs until the cut. role gives the floor to one of them, note tells only that one how to play this turn. A line with stock phrases, borrowed knowledge or tired gestures is sent back before anybody hears it. Returns the new turns.
reread plays nothing: a reader goes over the whole scene and says which turns do not stand, and why. It happens by itself after a cut when the family's model plays.`,
    writes: true, timeoutMs: LONG,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, turns: n('Turns to play.', { type: 'integer', minimum: 1, maximum: 40 }), role: ROLE, note: s('For this one turn, in the ear of role.'), reread: b('Go over the scene as it is instead of playing.') }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_direct',
    description: `Step in between turns. Undoable. kind:
event: something happens (text); heard limits who notices.
turn: a turn written by hand for role (says, does); the others answer it when the scene goes on.
note: a direction only role hears, for the rest of the take (text); without role, for everybody.
goal: role now wants or hides something else (wants, hides).
enter, exit: role comes in or leaves, with an optional text.`,
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, kind: s('What to do.', { enum: ['event', 'turn', 'note', 'goal', 'enter', 'exit'] }), role: ROLE, says: s('turn: what they say.'), does: s('turn: what they do, in the third person.'), text: s('What happens, or what is said in their ear.'), heard: arr('Who notices the event; everybody by default.'), wants: s('goal: what they want now.'), hides: s('goal: what they hide now.') }, required: ['id', 'kind'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_retry',
    description: `Play one turn again. Undoable: the turn as it was stays beside the new ones.
With note ("drier", "she would not explain it") the same character does it once more and the take follows. Without it, count other ways are played, each with a different aim; choose one with wh_rehearsal_go.`,
    writes: true, timeoutMs: LONG,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, turn: TURN, note: s('What to do differently.'), count: n('How many other ways, 3 by default.', { type: 'integer', minimum: 1, maximum: 6 }) }, required: ['id', 'turn'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_go',
    description: 'Go to a turn: back to try another branch, or to one of the other ways it was played. Undoable. Leaving more than one turn behind keeps them as they were and opens a new take. With take, choose that take instead.',
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, turn: TURN, take: s('Take id or name.') }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_mend',
    description: `Change one turn by hand. Undoable. says and does replace the line and the gesture; the change teaches that character how they talk from then on.
lie marks the line as a lie (true, or what the truth is): only whoever said it knows. out leaves the turn out of the chapter.
bring puts turns of any take right after this one, in the active take; the take they come from keeps them.`,
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, turn: TURN, says: s('The line, word for word.'), does: s('What can be seen.'), lie: s('The truth, "true" when it is not known, "" when it was not a lie.'), out: b('Leave it out of the chapter, or put it back.'), bring: arr('Turn ids to put after this one, in order.') }, required: ['id', 'turn'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_tell',
    description: `Tell a take as pages of the book, in the author's own narration: person, tense, length of sentence and share of dialogue read from the chapter. Undoable.
Up to three manners: spoken (almost all dialogue), told (more narration), close (close to whoever tells it). No line nobody said, nothing from a head that is not the teller's. Returns the paragraphs with what still looks wrong in each. Nothing goes to the chapter yet.`,
    writes: true, timeoutMs: LONG,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, take: s('Take id or name; the active one by default.'), manners: { type: 'array', items: { type: 'string', enum: ['spoken', 'told', 'close'] } } }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_to_chapter',
    description: 'Take the pages to the chapter as a proposal, after the paragraph the scene went on from. The text does not change until the author keeps it there. paragraphs chooses some of them, from 0.',
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID, manner: s('Which telling; the one on show by default.', { enum: ['spoken', 'told', 'close'] }), paragraphs: { type: 'array', items: { type: 'integer', minimum: 0 } } }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'wh_rehearsal_remove',
    description: 'Discard a rehearsal with all its takes. Undoable. The chapter keeps whatever was already taken to it.',
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, id: ID }, required: ['id'], additionalProperties: false },
  },
];
