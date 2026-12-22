import { PROJECT_ID, s, type BridgeTool } from '@/services/aiBridge/schema';

export const MARGIN_ORDER_TOOLS: BridgeTool[] = [
  { name: 'wh_margin_orders', group: 'core', writes: false,
    description: 'What the author has asked for at the margin of their chapters: each order with its words, its passage as numbered paragraphs, a little of what surrounds it, the cards of who it names and what was already tried and not wanted. Orders without an answer first; answer them with wh_margin_order_answer. Órdenes al margen de los capítulos.',
    schema: { type: 'object', properties: { projectId: PROJECT_ID, writingId: s('Only the orders of this chapter.'), all: { type: 'boolean', description: 'Also those answered and not decided yet.' } }, additionalProperties: false } },
  { name: 'wh_margin_order_answer', group: 'core', writes: true,
    description: 'Answer an order of the margin. Give only the paragraphs that change, each with its number from wh_margin_orders, its whole new text (*italics* and **bold** as in the passage; a blank line starts a new paragraph; an empty text removes it) and one sentence with the reason, in the language of the chapter. It becomes a proposal in the text: the author keeps or discards each change. With no changes, `note` answers a question.',
    schema: { type: 'object', properties: { id: s('The order.'), changes: { type: 'array', maxItems: 60, items: { type: 'object', properties: { n: { type: 'integer', minimum: 1 }, text: { type: 'string' }, why: { type: 'string' } }, required: ['n', 'text', 'why'], additionalProperties: false } }, note: s('An answer in words, when nothing has to change.'), agent: s('Who answers, as the author knows you.') }, required: ['id'], additionalProperties: false } },
  { name: 'wh_margin_order_add', group: 'core', writes: true,
    description: 'Leave an order at the margin of a chapter, as the author would: about an exact quote of it or, without one, about the whole chapter. when: now has it done by the model of the app, tonight by the night shift, later leaves it for whoever reads the margin.',
    schema: { type: 'object', properties: { writingId: s('The chapter.'), words: s('What should change, in the author\'s words.'), quote: s('The passage, copied exactly from the chapter without its emphasis marks.'), when: { type: 'string', enum: ['now', 'tonight', 'later'] } }, required: ['writingId', 'words'], additionalProperties: false } },
];
