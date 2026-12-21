import { b, n, s, PROJECT_ID, type BridgeTool } from '@/services/aiBridge/schema';

const ERA = s('Named era; omit for Shared base.');
const WRITING = s('Manuscript chapter id.');

/** Reading a chapter with a voice per character, and who knows what. */
export const READING_TOOLS: BridgeTool[] = [
  {
    name: 'wh_reading_script',
    description: `A chapter as it is read aloud: every sentence with who says it, how sure that is and how it is said.
kind is narration, speech or thought. Lines without a sure speaker come with doubtful and, when there is one, a likely speaker. onlyDoubtful lists just those, to settle them with wh_reading_set_speaker.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, writingId: WRITING, onlyDoubtful: b('Only lines nobody is sure about.') }, required: ['writingId'], additionalProperties: false },
  },
  {
    name: 'wh_reading_set_speaker',
    description: `Say who speaks in one or more paragraphs of a chapter. Undoable. The correction follows the line when the text moves, and the voice profiles use it too.
Take paragraph from wh_reading_script. characterId is a character card, "narration" when nobody says it, or "text" to go back to what the text says.`,
    writes: true,
    schema: {
      type: 'object',
      properties: { projectId: PROJECT_ID, eraId: ERA, writingId: WRITING, lines: { type: 'array', items: { type: 'object', properties: { paragraph: n('Paragraph index.', { type: 'integer', minimum: 0 }), characterId: s('Character id, "narration" or "text".') }, required: ['paragraph', 'characterId'], additionalProperties: false } } },
      required: ['writingId', 'lines'], additionalProperties: false,
    },
  },
  {
    name: 'wh_reading_cast',
    description: `Who reads each character of a chapter, and the voices to choose from.
Voices kept on the cards come first; the others are proposed from sex, age and personality on the card, with the reasons, and marked proposed. Needs Boltagon open.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, writingId: WRITING }, required: ['writingId'], additionalProperties: false },
  },
  {
    name: 'wh_reading_set_voice',
    description: `Keep who reads a character on their card, or the narrator of the project. Undoable.
Pass characterId, or narrator: true. voice is an id from wh_reading_cast; an empty voice removes it. speed is the character's own pace, 1 by default.`,
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, characterId: s('Character card.'), narrator: b('Set the narrator instead.'), voice: s('Voice id; empty removes it.'), speed: n('Pace, 0.5 to 2.', { minimum: 0.5, maximum: 2 }) }, required: ['voice'], additionalProperties: false },
  },
  {
    name: 'wh_reading_export',
    description: `Read a whole chapter with its cast into an audio file with subtitles and marks.
Starts the export and returns exportId; call again with exportId to follow it. When it is done, files has the paths: audio, srt, labels and marks (start and end of every sentence). format: wav, mp3, m4b or opus.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, writingId: WRITING, format: s('Audio format; mp3 by default.', { enum: ['wav', 'mp3', 'm4b', 'opus'] }), exportId: s('An export already started.') }, additionalProperties: false },
  },
  {
    name: 'wh_knowledge',
    description: `What a character has seen, said or been told up to a place in the story, each with the passage that shows it, and what the reader knows and they cannot.
Read from the text, the cards and the state ledger. Only passages the story comes back to are listed. writingId and paragraph set the place; without them, the whole manuscript.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, characterId: s('Character card.'), writingId: s('Up to this chapter.'), paragraph: n('Up to this paragraph of it.', { type: 'integer', minimum: 0 }), limit: n('Most passages of each kind (default 40).', { type: 'integer', minimum: 1, maximum: 300 }) }, required: ['characterId'], additionalProperties: false },
  },
  {
    name: 'wh_knowledge_check',
    description: `Lines in which a character uses something they had no way of knowing, with the passage where the reader learns it and who was there.
certain is false when the evidence is thin. Findings already cleared carry their note. Clear one with wh_knowledge_clear.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, writingId: s('Only lines of this chapter.'), characterId: s('Only this character.') }, additionalProperties: false },
  },
  {
    name: 'wh_knowledge_clear',
    description: `Settle a finding of wh_knowledge_check. Undoable. Only on the author's word.
as: offpage (they were told outside the scene), witnessed (they were there) or deduced write it to the state ledger as something they learn, so later lines are right too; intended lets only this line through. An intended mark comes off with wh_continuity_mark.`,
    writes: true,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, findingId: s('Finding id.'), as: s('How it is settled.', { enum: ['offpage', 'witnessed', 'deduced', 'intended'] }), note: s('Why, in the author\'s words.') }, required: ['findingId', 'as'], additionalProperties: false },
  },
  {
    name: 'wh_voice_similarity',
    description: `Pairs of characters by how alike they speak, measured. accuracy is how often a blind reader names the right one of the two (0.5 is chance).
alike marks the pairs that cannot be told apart and whose figures sit close; traits puts those figures side by side and swaps lists lines the other could say. Needs at least 8 lines each.`,
    writes: false,
    schema: { type: 'object', properties: { projectId: PROJECT_ID, eraId: ERA, characterId: s('Only pairs with this character.'), onlyAlike: b('Only pairs that sound the same.') }, additionalProperties: false },
  },
];
