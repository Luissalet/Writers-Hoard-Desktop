// Tools other apps use to put their things in here (x-family.materials.accepts).
// `path` is read by the main process; the renderer receives the bytes.

import { arr, b, PROJECT_ID, s, type BridgeTool } from './schema';

const path = s('Absolute path of the file on this computer.');

export const RECEIVE_TOOLS: BridgeTool[] = [
  {
    name: 'wh_receive_image', writes: true, timeoutMs: 60_000,
    description: 'Add a picture from a file to a project’s gallery, or make it the portrait of a character or place.\nGuardar una imagen en la galería o ponerla de retrato. With entryId the picture is linked to that Codex card and becomes its portrait when the card has none (portrait: true forces it, false only links it); the portrait it replaces stays in the gallery. Undoable.',
    schema: { type: 'object', properties: { projectId: PROJECT_ID, entryId: s('Codex card that receives it (character, place, object…).'), path, name: s('Name shown in the gallery.'), portrait: b('Use it as the card’s portrait.'), tags: arr('Gallery tags.') }, required: ['path'], additionalProperties: false },
  },
  {
    name: 'wh_receive_card', writes: true, timeoutMs: 60_000,
    description: 'Create a Codex card from a character or a place of another app (character/json, place/json).\nTraer un personaje o un lugar de otra app como ficha. Reads name, aliases, role, summary, description, appearance, personality, speech, quotes, fields, tags and, for places, lat and lon. Links both records in the Hub when uri is given. Undoable.',
    schema: { type: 'object', properties: { projectId: PROJECT_ID, card: { type: 'object', description: 'The character or place, with at least a name.', additionalProperties: true }, kind: s('character, place or item when the card does not say it.', { enum: ['character', 'place', 'item'] }), uri: s('hoard:// address it comes from.'), path: s('Optional portrait file.') }, required: ['card'], additionalProperties: false },
  },
  {
    name: 'wh_receive_document', writes: true, timeoutMs: 180_000,
    description: 'Import a document file (DOCX, EPUB, text PDF, Markdown, TXT) as new chapters at the end of the manuscript.\nImportar un documento como capítulos nuevos. Splits at first-level headings when there are any (split: "none" keeps it whole). Existing chapters are not touched; the original file is kept as a source. Undoable.',
    schema: { type: 'object', properties: { projectId: PROJECT_ID, manuscriptId: s('Manuscript that receives the chapters; main by default.'), path, name: s('File name, when it differs from the path’s.'), split: s('heading (default) or none.', { enum: ['heading', 'none'] }) }, required: ['path'], additionalProperties: false },
  },
];
