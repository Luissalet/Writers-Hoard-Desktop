// AI bridge — sections received with their sources, and a chapter sent on.
// `draft_from_evidence` and `family_delivery_get` keep the names the family's
// delivery contract gives them: the other apps call them through the Hub.
// Pure data, same rules as manifest.ts.

import { n, s, type BridgeTool } from './schema';

const REF = { type: 'object', description: 'Family reference: {uri, locator?, revision}.', properties: { uri: s('hoard://<app>/<kind>/<id>'), locator: s('Exact place inside it.'), revision: { type: ['string', 'number'], description: 'Revision the sender read.' } }, required: ['uri'] };
const WRITING = s('Chapter id (wh_list_writings).');
const SECTION = s('Section id or key, from wh_get_evidence_draft.');
const VERSION = n('updatedAt you read: the change is refused if the chapter moved on since.');

export const EVIDENCE_DRAFT_TOOLS: BridgeTool[] = [
  {
    name: 'draft_from_evidence',
    description: `Receive sections with quotes and figures as an editable chapter, or renew the chapter that holds them.
Family delivery (version 1). payload.project names the Writer project (hoard://writer/project/<id>; add locator writing/<id> to write in that chapter). Each section becomes a heading, paragraphs, figures and one citation per quote that opens its own source; a quote is placed after its words, or where the body says [n]. A new request_id with the same origin and section key is a revision: paragraphs still as delivered take the new text, the ones the author edited keep theirs with the new wording waiting beside them, figures are renewed in place. The same request repeated returns the same answer. Returns {status, result, outputs, details}; a refusal is status "failed" with its code.`,
    writes: true,
    timeoutMs: 240_000,
    schema: {
      type: 'object',
      properties: {
        v: n('Contract version, 1.'), request_id: s('Id of this delivery. Reuse it only to retry.'), flow_id: s('Workflow it belongs to.'),
        origin: REF, scope: { type: 'object', description: '{sphere, project?, world?}' }, project: { ...REF, description: 'Shared (Atlas) project of the delivery.' },
        payload: {
          type: 'object', description: '{project: Ref, sections: [{key, heading, body, citations: [{source: Ref, excerpt}], figures: [{file: Ref, mime, sha256, size_bytes}]}], title?}',
          properties: { project: REF, title: s('Chapter title. Default: the first heading.'), sections: { type: 'array', items: { type: 'object' } } }, required: ['project', 'sections'],
        },
      },
      required: ['request_id', 'origin', 'project', 'payload'],
      additionalProperties: true,
    },
  },
  {
    name: 'family_delivery_get',
    description: 'Ask what became of a delivery to Writer by its request_id, without repeating it: done, failed or missing.',
    writes: false,
    schema: { type: 'object', properties: { request_id: s('Id the delivery was sent with.') }, required: ['request_id'], additionalProperties: true },
  },
  {
    name: 'wh_get_evidence_draft',
    description: `Read the sections a chapter received with their sources, in their current order.
For each section: what is as delivered, what the author edited or removed, newer wording waiting, every citation with the source it opens, and where the chapter was sent.`,
    writes: false,
    schema: { type: 'object', properties: { id: WRITING }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'wh_edit_evidence_draft',
    description: `Reorder a received section, or take or drop the newer wording waiting beside an edited paragraph.
move puts the section before another one (or at the end) with its citations, figures and the paragraphs written under it. take replaces the edited paragraph with the newer text; keep forgets that text and leaves the author's.`,
    writes: true,
    schema: {
      type: 'object',
      properties: { id: WRITING, action: s('What to do.', { enum: ['move', 'take', 'keep'] }), section: SECTION, before: s('move: the section it goes before. Omit for the end.'), part: s('take/keep: one paragraph. Omit for all of the section.'), expectedUpdatedAt: VERSION },
      required: ['id', 'action', 'section'], additionalProperties: false,
    },
  },
  {
    name: 'wh_send_chapter',
    description: `Send a chapter on with its quotes and figures: to Cicero as an editable presentation, or to Kafka's archive.
cicero makes one slide or more per heading. kafka files the chapter as DOCX in a dossier with its citations, linked to the version filed before. Files go through a shared Atlas project. An unchanged chapter is not sent twice. The answer (an address that opens the result) stays on the chapter.`,
    writes: true,
    timeoutMs: 300_000,
    schema: {
      type: 'object',
      properties: {
        id: WRITING, destination: s('Where to.', { enum: ['cicero', 'kafka'] }), title: s('Title there. Default: the chapter title.'),
        atlasProject: s('Shared project id or name. Default: the one its sections came through, or the one named like this project.'),
        dossier: s('kafka: existing dossier, by id, address or title.'), newDossier: s('kafka: title of a dossier to prepare for it.'),
      },
      required: ['id', 'destination'], additionalProperties: false,
    },
  },
];
