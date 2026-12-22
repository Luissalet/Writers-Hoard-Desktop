import { b, n, s, PROJECT_ID, type BridgeTool } from '@/services/aiBridge/schema';
import { TRAIT_PARTS } from '@/engines/codex/traits/types';

const ERA = s('Named era; omit for Shared base.');
const ENTRY = s('Codex card: a character, a place or an object.');
const WRITING = s('Manuscript chapter id.');

/** A card by its traits and since when each holds, what the text says that the card does not, and what the other apps have made of it. */
export const TRAIT_TOOLS: BridgeTool[] = [
  {
    name: 'wh_traits',
    description: `How a character, a place or an object is at a point of the story, trait by trait (ojos, pelo, cicatriz, voz, carácter, ropa, edad...).
With writingId (and paragraph) as they are there: the scar of chapter 3 does not show in chapter 2. Without it, the latest. stages lists each chapter that changes them, with what changes. Read this before writing, drawing or voicing somebody.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, entryId: ENTRY, writingId: WRITING, paragraph: n('Paragraph of the chapter, from 0.', { type: 'integer', minimum: 0 }) }, required: ['entryId'], additionalProperties: false },
  },
  {
    name: 'wh_trait_set',
    description: `Say that a trait is another one from a chapter on (or from a paragraph of it). Undoable.
Without writingId it is how the story starts: a field of the card. part: ${TRAIT_PARTS.join(', ')}. value empty: they no longer have it (a beard shaved off). quote is the sentence that says it. Everything other apps made that shows that part is then reported as left behind; a change of the voice does not touch the portrait.`,
    writes: true,
    schema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID, eraId: ERA, entryId: ENTRY, part: s('What it belongs to.', { enum: [...TRAIT_PARTS] }), trait: s('Name of the trait, as on the card: Pelo, Cicatriz.'), value: s('What it is from there on; empty when it is gone.'),
        writingId: WRITING, paragraph: n('Paragraph from which it holds.', { type: 'integer', minimum: 0 }), quote: s('Words of the manuscript that say so.'),
      },
      required: ['entryId', 'trait', 'value'], additionalProperties: false,
    },
  },
  {
    name: 'wh_trait_remove',
    description: 'Take off a change of a trait: the card goes back to what it was before that chapter. changeId comes from wh_traits. Undoable.',
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, entryId: ENTRY, changeId: s('Change id.') }, required: ['entryId', 'changeId'], additionalProperties: false },
  },
  {
    name: 'wh_trait_findings',
    description: `What the manuscript says about the characters, places and objects that their cards do not: a haircut, a lost finger, a birthday, a new scar, a lighthouse that burned down, a ship that sank.
Found by reading the text, without a model; with model: true the model of the app also reads for what the rules miss (by: model): that chapter with a writingId, else one chapter after another for about a minute. unread says how many it has not read yet: call again to go on. The rules miss a good part of what a novel tells in its own way, so use the model before saying that a card is up to date. kind: changed (something happened to them), missing (the card says nothing of it), differs (the card says another thing, in known). Settle each with wh_trait_finding_decide.`,
    writes: false,
    timeoutMs: 300_000,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, entryId: s('Only this card.'), writingId: s('Only this chapter.'), model: b('Also ask the model of the app.'), dismissed: b('Also the ones the author said no to.') }, additionalProperties: false },
  },
  {
    name: 'wh_trait_finding_decide',
    description: 'Put a finding on the card from its paragraph on (keep: true, with another value if the author words it better), or leave it out for good (keep: false). Undoable.',
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, findingId: s('Id from wh_trait_findings.'), keep: b('Put it on the card.'), value: s('Another wording.') }, required: ['findingId', 'keep'], additionalProperties: false },
  },
  {
    name: 'wh_world_links',
    description: `Everything the other apps have made of a character, a place or an object: portraits, voices, figures, sprites, videos.
Each with the moment of the story it stands for, whether it is up to date, and why not («la cicatriz es posterior»). can_make lists what is still missing. Needs the Hub.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, entryId: ENTRY }, required: ['entryId'], additionalProperties: false },
  },
  {
    name: 'wh_world_redo',
    description: `Make again what a change left behind. The new one arrives beside the old one, as an offer; wh_world_decide keeps one of them.
id is one of wh_world_links; without it, everything of the card that is behind. at (a chapter id) makes it for another moment, and both stay.`,
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, entryId: ENTRY, id: n('Result id.', { type: 'integer' }), at: s('Chapter id, or start.') }, required: ['entryId'], additionalProperties: false },
  },
  {
    name: 'wh_world_decide',
    description: 'Between the new version and the one there was: keep true or false on an offer id of wh_world_links. action accept takes an outdated result as right as it is; undo brings an offer back.',
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, entryId: ENTRY, id: n('Offer or result id.', { type: 'integer' }), keep: b('Keep the new one.'), action: s('What to do.', { enum: ['decide', 'accept', 'undo'] }) }, required: ['entryId', 'id'], additionalProperties: false },
  },
];
