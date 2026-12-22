import { arr, b, n, PROJECT_ID, s, type BridgeTool } from '@/services/aiBridge/schema';

const TRANSLATION = s('Translation id from wh_translations. Omit when the project has only one.');
const WRITING = s('Manuscript chapter id.');
const object = (properties: Record<string, unknown>, required: string[] = []): BridgeTool['schema'] => ({ type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false });

/** The book in another language. */
export const TRANSLATION_TOOLS: BridgeTool[] = [
  {
    name: 'wh_translations',
    description: `The translations of a project and how far each one has gone.
Per chapter: sentences done, old (their original changed), empty, doubts and offers waiting, and the pieces it is translated in. With letter: true, also the charter every page is translated under and the list of decided words.`,
    writes: false,
    schema: object({ projectId: PROJECT_ID, translationId: TRANSLATION, letter: b('Include the charter and the decided words.') }),
  },
  {
    name: 'wh_translation_create',
    description: `Start a translation of the manuscript into another language. Undoable.
Reads the whole manuscript without a model and writes a first charter: who narrates and in what tense, who calls whom «usted» and where it changes, how each character talks, and every name, nickname, place and refrain with what to do about it. propose: true also asks the app's own model to fill it in. Any pair of languages, as tags: es, en-GB, en-US, fr, pt-BR.`,
    writes: true, timeoutMs: 420_000,
    schema: object({ projectId: PROJECT_ID, target: s('Language to translate into, as a tag.'), source: s('Language of the original; found from the text when omitted.'), title: s('Title of the book in the other language.'), propose: b('Ask the app\'s model to propose the charter too.') }, ['target']),
  },
  {
    name: 'wh_translation_charter',
    description: `Change the charter a translation is made under. Undoable. Only the fields given change.
narrator, tense, units, keep (what stays in the original language) and notes are prose. address and voices take the ids wh_translations lists with letter: true. skip lists chapters left out. propose: true has the app's model fill whatever the author has not written.`,
    writes: true, timeoutMs: 420_000,
    schema: object({
      projectId: PROJECT_ID, translationId: TRANSLATION, title: s('Title of the book in the other language.'), blurb: s('Back-cover text in the other language.'), narrator: s('Register and person of the narrator.'), tense: s('What each tense becomes.'), units: s('Measures and money.'), keep: s('What is left in the original language.'), notes: s('Anything else.'),
      dialogue: s('How dialogue is set.', { enum: ['double', 'single', 'dash', 'guillemets', 'low', 'corner'] }),
      address: { type: 'array', items: object({ id: s('Pair id.'), target: s('What the translation does with it.') }, ['id', 'target']) },
      voices: { type: 'array', items: object({ characterId: s('Character card.'), target: s('How they sound in the other language.') }, ['characterId', 'target']) },
      skip: arr('Chapter ids left out of the translation.'), propose: b('Fill the rest with the app\'s model.'),
    }),
  },
  {
    name: 'wh_translation_term',
    description: `Decide what a name, a place or an expression is called in the whole book. Undoable.
rule: keep, translate or adapt. When the book already used another word, every sentence that has it gets the change as an offer the author keeps or discards; sentencesToRedo counts the ones that need a new translation instead. With source alone it answers where the word is and what each place reads now.`,
    writes: true,
    schema: object({ projectId: PROJECT_ID, translationId: TRANSLATION, source: s('The word or expression of the original.'), target: s('What it is called in the translation.'), rule: s('What is done with it.', { enum: ['keep', 'translate', 'adapt'] }), forms: arr('Other ways the original says it.'), accepts: arr('Other renderings that are right too.'), why: s('Short reason.'), remove: b('Take it off the list.') }, ['source']),
  },
  {
    name: 'wh_translation_scene',
    description: `Everything needed to translate one piece of a chapter by hand: the charter, the decided words it uses, who says each line to whom, what comes just before already translated, where the book has said it before, and the original with a mark ⟦n⟧ per sentence.
Translate it as continuous prose keeping each mark before the words of its sentence, then send it with wh_translation_write. piece defaults to the first one with something left.`,
    writes: false,
    schema: object({ projectId: PROJECT_ID, translationId: TRANSLATION, writingId: WRITING, piece: n('Piece of the chapter, from 1.', { type: 'integer', minimum: 1 }) }, ['writingId']),
  },
  {
    name: 'wh_translation_write',
    description: `Save the translation of a piece, with the marks wh_translation_scene gave. Undoable. Answers with what the mechanical checks see, so it can be corrected at once.
Two sentences in one: ⟦4⟧⟦5⟧ text. Only the marks sent are written. Sentences the author wrote themselves, and every sentence with offer: true, receive the text as an offer beside the current one. doubts carries puns, proverbs and ambiguities with two or three whole sentences to choose from.`,
    writes: true,
    schema: object({
      projectId: PROJECT_ID, translationId: TRANSLATION, writingId: WRITING, piece: n('Piece of the chapter.', { type: 'integer', minimum: 1 }), text: s('The translation, with its marks.'), offer: b('Leave the current text and offer this one beside it.'), why: s('Reason, shown to the author with an offer.'),
      doubts: { type: 'array', items: object({ n: n('Sentence mark.', { type: 'integer' }), kind: s('What it is.', { enum: ['pun', 'proverb', 'ambiguity', 'culture', 'register', 'other'] }), about: s('Words of the original.'), why: s('What is at stake, in the author\'s language.'), options: { type: 'array', items: object({ text: s('Whole sentence.'), note: s('What it wins and loses.') }, ['text']) } }, ['n', 'why', 'options']) },
    }, ['writingId', 'piece', 'text']),
  },
  {
    name: 'wh_translation_run',
    description: `Translate with the app's own model: a draft, a comparison with the original, a reading of the translation alone and a last word, piece by piece, saved as it goes.
Starts and answers at once; call again with action: status to follow it (wait holds the answer up to that many seconds) or stop. Without writingIds, the whole book from where it was left. kind: refresh offers new versions of just the sentences whose original changed.`,
    writes: true, timeoutMs: 120_000,
    schema: object({ projectId: PROJECT_ID, translationId: TRANSLATION, action: s('start by default.', { enum: ['start', 'status', 'stop'] }), kind: s('translate by default.', { enum: ['translate', 'refresh'] }), writingIds: arr('Only these chapters.'), draftOnly: b('Stop after the draft.'), wait: n('Seconds to wait before answering, up to 60.', { minimum: 0, maximum: 60 }) }),
  },
  {
    name: 'wh_translation_read',
    description: `A chapter with its translation, sentence by sentence, and what is waiting on each one.
only narrows it: doubts, offers, old (the original changed), empty or findings (what the mechanical checks see: something missing or copied, figures, names, decided words, a line given to somebody else, punctuation, length, the same sentence said in two ways).`,
    writes: false,
    schema: object({ projectId: PROJECT_ID, translationId: TRANSLATION, writingId: WRITING, only: s('Only sentences with this.', { enum: ['doubts', 'offers', 'old', 'empty', 'findings'] }), from: n('First sentence, from 0.', { type: 'integer', minimum: 0 }), limit: n('Most sentences (default 80).', { type: 'integer', minimum: 1, maximum: 400 }) }, ['writingId']),
  },
  {
    name: 'wh_translation_decide',
    description: `Settle sentences of a translation. Undoable. Only on the author's word.
Each decision names a sentence and one of: keep true or false for its offer, option (index) for a doubt or -1 to leave it as it is, text to write it by hand, or allow with a finding's key to let it be.`,
    writes: true,
    schema: object({
      projectId: PROJECT_ID, translationId: TRANSLATION, writingId: WRITING,
      decisions: { type: 'array', items: object({ segmentId: s('Sentence id.'), keep: b('Keep its offer, or discard it.'), doubtId: s('Doubt being settled.'), option: n('Option chosen; -1 leaves the current one.', { type: 'integer', minimum: -1 }), text: s('The sentence as the author writes it.'), allow: s('Key of a finding that is fine.') }, ['segmentId']) },
    }, ['writingId', 'decisions']),
  },
  {
    name: 'wh_translation_export',
    description: `The translated book as a file: epub, docx, pdf, html or markdown.
edition: translation (alone), side (original and translation in two columns) or under (the original in small under each paragraph). Chapters without any translation are left out; untranslated counts the sentences that kept their original. Returns the path of the file in the desktop app.`,
    writes: false, timeoutMs: 240_000,
    schema: object({ projectId: PROJECT_ID, translationId: TRANSLATION, format: s('File format.', { enum: ['epub', 'docx', 'pdf', 'html', 'markdown'] }), edition: s('translation by default.', { enum: ['translation', 'side', 'under'] }), writingIds: arr('Only these chapters.') }, ['format']),
  },
  {
    name: 'wh_translate_text',
    description: `Translate any text, not only a chapter: an article, a letter, a summary. Markdown in, Markdown out; nothing is stored.
The same passes as a book: a draft, a comparison with the original, a reading of the result alone. Returns the text, the doubts with other ways out and what the mechanical checks see. Uses the app's own model and takes about a minute per page.`,
    writes: false, timeoutMs: 1_800_000,
    schema: object({ text: s('The text, in Markdown.'), target: s('Language to translate into, as a tag.'), source: s('Language of the text; found from it when omitted.'), title: s('Its title, translated too.'), notes: s('Who it is for, the register, anything to respect.'), terms: { type: 'array', items: object({ source: s('Word of the original.'), target: s('What to call it.') }, ['source', 'target']) }, draftOnly: b('Only a first version, much faster.') }, ['text', 'target']),
  },
];
