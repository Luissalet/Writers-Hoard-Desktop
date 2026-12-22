import { b, s, PROJECT_ID, type BridgeTool } from '@/services/aiBridge/schema';
import { BOOK_DESIGNS, PROOF_KINDS } from '@/engines/writings/press/types';

const ERA = s('Named era; omit for Shared base.');
const MANUSCRIPT = s('Manuscript id; "main" by default.');
const scope = { projectId: PROJECT_ID, eraId: ERA, manuscriptId: MANUSCRIPT };

/** The manuscript set as a printed book: its design, the marks of a proofreader and the files. */
export const PRESS_TOOLS: BridgeTool[] = [
  {
    name: 'wh_book_settings',
    description: `How a manuscript is set as a book: interior, measures, front matter, imprint and cover, with the interiors to choose from.
Change it with wh_book_set, see it with wh_book_proofs and get the files with wh_book_export.`,
    writes: false,
    schema: { type: 'object', properties: scope, additionalProperties: false },
  },
  {
    name: 'wh_book_set',
    description: `Change how the manuscript is set as a book. Undoable. Only the settings given change; null takes one off.
settings: design (${BOOK_DESIGNS.join(', ')}), trim [width, height] in mm, size and leading in points, open (recto, any), dropCap, scene (blank, line or a sign), running, notes (foot, end), halfTitle, titlePage, contents (front, back, none), chapterImages, pictures {key: top|page|spread} and map {id, spread} with the keys and ids of wh_book_settings, language (es, en), subtitle, dedication, epigraph {text, source}, imprint {publisher, city, year, edition, copyright, isbn, deposit, rights, credits[]}, colophon (text or true), cover {picture, layout full|band, background, ink, back, quote, paper, spine, flaps, front-flap, back-flap}.`,
    writes: true,
    schema: { type: 'object', properties: { ...scope, settings: { type: 'object', description: 'Settings to change.' } }, required: ['settings'], additionalProperties: false },
  },
  {
    name: 'wh_book_proofs',
    description: `Set the book and list what a proofreader would mark, with the page and the words.
On the page: loose and tight lines, runs of hyphens, bad word breaks, paragraphs ending in a syllable, rivers, widows, short last pages, uneven facing pages, pictures without points enough to print (count is their dots per inch). In the text: dashes, quotes, spaces, doubled signs and repeated words; correctable marks carry fix. weight 3 should not be printed, 1 is taste. Page marks go away with wh_book_compose and correctable ones with wh_book_correct.`,
    writes: false,
    timeoutMs: 180_000,
    schema: { type: 'object', properties: { ...scope, writingId: s('Only this chapter.'), kinds: { type: 'array', items: { type: 'string', enum: [...PROOF_KINDS] }, description: 'Only these marks.' }, limit: { type: 'integer', minimum: 1, maximum: 1000, description: 'Most marks to return (default 150).' } }, additionalProperties: false },
  },
  {
    name: 'wh_book_compose',
    description: `Do the compositor's work: tighten or open paragraphs by thousandths of an em so that loose lines, hyphen runs, stray syllables, two-line chapter endings and uneven pages go away. Undoable.
The text does not change. Returns the marks before and after. release: true removes the adjustments.`,
    writes: true,
    timeoutMs: 280_000,
    schema: { type: 'object', properties: { ...scope, release: b('Remove the adjustments instead.') }, additionalProperties: false },
  },
  {
    name: 'wh_book_correct',
    description: `Put the safe corrections of wh_book_proofs (the marks with fix) into the manuscript. Undoable; the text before is kept in each chapter's history.
Pass kinds or writingId to narrow it. Chapters with pending revisions are left alone.`,
    writes: true,
    schema: { type: 'object', properties: { ...scope, writingId: s('Only this chapter.'), kinds: { type: 'array', items: { type: 'string', enum: [...PROOF_KINDS] }, description: 'Only these marks.' } }, additionalProperties: false },
  },
  {
    name: 'wh_book_export',
    description: `The finished book as files, with their paths. outputs: pdf (pages to read), print (3 mm of bleed, crop marks, page boxes, black ink only), cover (back, spine and front for the printer; the spine comes from the pages and the paper) and epub (EPUB 3).`,
    writes: false,
    timeoutMs: 280_000,
    schema: { type: 'object', properties: { ...scope, outputs: { type: 'array', items: { type: 'string', enum: ['pdf', 'print', 'cover', 'epub'] }, minItems: 1, description: 'Files to make.' } }, required: ['outputs'], additionalProperties: false },
  },
];
