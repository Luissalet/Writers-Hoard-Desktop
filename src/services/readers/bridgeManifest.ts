import { arr, PROJECT_ID, s, type BridgeTool } from '@/services/aiBridge/schema';

const BOOK = { projectId: PROJECT_ID, manuscriptId: s('Another book of the project (wh_writing_manuscripts). Without it, the main one.') };
const level = (what: string) => ({ type: 'integer' as const, minimum: 1, maximum: 5, description: what });
const TRAITS = {
  name: s('First name.'), about: s('Who they are and how they read, in a sentence or two.'), likes: s('What they enjoy in a book.'), dislikes: s('What they cannot stand.'),
  patience: level('1 leaves after two dull scenes and skims long description; 5 never does.'), memory: level('1 forgets within a day; 5 forgets nothing.'), suspicion: level('1 believes everything; 5 looks for the trick.'), experience: level('1 reads very little; 5 has read hundreds.'),
  mixesNames: { type: 'boolean' as const, description: 'Takes people with similar names for one another.' }, voice: arr('Notes they left in other books: how they sound.'),
  resting: { type: 'boolean' as const, description: 'Out of the group for now; what they read is kept.' },
};
const AT = { sceneId: s('Scene id, as wh_beta_reading gives it.'), writingId: s('Chapter id (wh_list_writings); with `scene`, one of its scenes.'), scene: { type: 'integer' as const, minimum: 1, description: 'Scene of the chapter, from 1. Without it, the last one.' } };

export const BETA_READER_TOOLS: BridgeTool[] = [
  { name: 'wh_beta_readers', writes: false,
    description: 'The invented readers of a book, who go through it in order without knowing the end: who each one is, how patient they are, how much they remember, how far they have read and what is left to read. Lectores beta inventados.',
    schema: { type: 'object', properties: BOOK, additionalProperties: false } },
  { name: 'wh_beta_readers_propose', writes: true,
    description: 'Add readers of different tastes, patience and memory, chosen for the genres of the project. With preview, only shows them.',
    schema: { type: 'object', properties: { ...BOOK, size: { type: 'integer', minimum: 1, maximum: 8, description: 'How many; 5 without it.' }, preview: { type: 'boolean' } }, additionalProperties: false } },
  { name: 'wh_beta_reader_save', writes: true,
    description: 'Create a reader (without readerId) or change one. Changing who they are makes them read the book again next time; resting only takes them out of the group.',
    schema: { type: 'object', properties: { ...BOOK, readerId: s('Reader id or name, to change one.'), ...TRAITS }, additionalProperties: false } },
  { name: 'wh_beta_reader_remove', writes: true,
    description: 'Remove a reader and their notes. To keep the notes, make them rest with wh_beta_reader_save.',
    schema: { type: 'object', properties: { ...BOOK, readerId: s('Reader id or name.') }, required: ['readerId'], additionalProperties: false } },
  { name: 'wh_beta_read', writes: true,
    description: 'Have the readers read. Each one goes scene by scene in order, knowing only what they have read and still remember, and notes what they feel, what they expect, whom they distrust, where they get lost and what they skip. Scenes that have not changed are not read again. Answers at once with a job; ask wh_beta_read_status until it is done and then read wh_beta_reading. It uses the text model of the project for one call per scene and reader.',
    schema: { type: 'object', properties: { ...BOOK, scope: s('all: what is new or changed (default); changed: only the scenes already read that have changed, with what each reader remembered then; shaken: those and the later notes that leaned on them; again: everything from the first page.', { enum: ['all', 'changed', 'shaken', 'again'] }), readerIds: arr('Only these readers, by id or name.'), upToWritingId: s('Stop at the end of this chapter.') }, additionalProperties: false } },
  { name: 'wh_beta_read_status', writes: false,
    description: 'How a reading goes: state (reading, done, stopped, no-model, failed, idle), readings done and in total, and what to do next.',
    schema: { type: 'object', properties: { ...BOOK, job: s('The job wh_beta_read gave.') }, additionalProperties: false } },
  { name: 'wh_beta_read_stop', writes: true,
    description: 'Stop the reading in progress. What has been read is kept and wh_beta_read goes on from there.',
    schema: { type: 'object', properties: { ...BOOK, job: s('The job wh_beta_read gave.') }, additionalProperties: false } },
  { name: 'wh_beta_reading', writes: false,
    description: 'What happened to the readers, on the text: where more than one gets lost, a turn guessed too early and the words that gave it away, a question the book never answers, two people taken for one another, where they would put the book down, what they skip, where they disagree. With the interest and the understanding of each scene (0 to 1, worked out from what they did, not a mark they gave) and, for a scene rewritten since, what stopped happening. They are reactions, never advice. Qué les pasa a los lectores con el libro.',
    schema: { type: 'object', properties: { ...BOOK, writingId: s('Only this chapter.'), kinds: { type: 'array', items: { type: 'string', enum: ['lost', 'twist', 'open', 'mixed', 'left', 'forgot', 'skipped', 'split', 'distrust'] }, description: 'Only these kinds.' }, curves: { type: 'boolean', description: 'false leaves out the lines of interest and understanding.' }, putAway: { type: 'boolean', description: 'Also what the author has put away.' } }, additionalProperties: false } },
  { name: 'wh_beta_notes', writes: false,
    description: 'The notes the readers left in a scene or a whole chapter, one by one, each at its paragraph and its words; in people, the open comments of the real ones who have read it. With remembered, also what each one had in mind when the scene began.',
    schema: { type: 'object', properties: { ...BOOK, ...AT, readerId: s('Only this reader, by id or name.'), remembered: { type: 'boolean' } }, additionalProperties: false } },
  { name: 'wh_beta_ask', writes: true, timeoutMs: 180_000,
    description: 'Ask a reader something about what they have read («why did you not trust him in chapter 7?»). They answer from the end of the scene you name, with what they had read and remembered by then. The answer is kept with the reader.',
    schema: { type: 'object', properties: { ...BOOK, readerId: s('Reader id or name.'), question: s('The question.'), ...AT }, required: ['readerId', 'question'], additionalProperties: false } },
  { name: 'wh_beta_finding_set', writes: true,
    description: 'Put away one thing of wh_beta_reading because the author wants it so, or bring it back.',
    schema: { type: 'object', properties: { ...BOOK, id: s('Its id in wh_beta_reading.'), putAway: { type: 'boolean', description: 'true (default) puts it away; false brings it back.' }, why: s('Why it is so on purpose.') }, required: ['id'], additionalProperties: false } },
];
