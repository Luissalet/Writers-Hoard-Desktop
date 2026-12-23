import { PROJECT_ID, s, type BridgeTool } from '@/services/aiBridge/schema';

export const PROSE_TOOLS: BridgeTool[] = [
  { name: 'wh_prose_check', group: 'core', writes: false,
    description: 'What makes a text read as if a machine had written it (stock phrases, morals, threes, empty words, translated English, worn images…), each with its words, why and what to do; and how far it is from the author\'s own voice when they have worked it out. No model, instant. Pass it over what you write BEFORE you deliver it, correct what it says and pass it again: twice at most, a third time makes a text worse. Give a text or a chapter. ¿Suena a máquina? ¿Suena al autor?',
    schema: { type: 'object', properties: { projectId: PROJECT_ID, writingId: s('A chapter of the book.'), text: s('Or a text, before it is anywhere.'), genre: { type: 'string', enum: ['novel', 'essay', 'diary', 'mail', 'report', 'line', 'gesture', 'general'], description: 'novel by default; line for one line of dialogue.' }, min: { type: 'string', enum: ['fault', 'check', 'note'], description: 'The mildest grade to tell. check by default.' }, voice: { type: 'boolean', description: 'false leaves the author\'s voice out.' } }, additionalProperties: false } },
  { name: 'wh_author_voice', group: 'core', writes: false,
    description: 'How the author of a book writes, or how one of its characters speaks: their measures in plain words, the words that are theirs, those they never write and some passages of theirs, picked to look like what you are going to write (`about`). Ask for it before writing in their name. Only the author can have it worked out; this never does. Cómo escribe el autor, cómo habla un personaje.',
    schema: { type: 'object', properties: { projectId: PROJECT_ID, characterId: s('The Codex card of a character: how they speak in the book.'), about: s('What you are going to write, in a sentence.') }, additionalProperties: false } },
];
