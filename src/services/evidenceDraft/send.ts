// ============================================================================
// Evidence drafts — sending a chapter on (Cicero, Kafka)
// ============================================================================
//
// A chapter leaves as the family's sections: heading, text, the quotes its
// citations stand for and its figures. Cicero makes an editable presentation
// of them; Kafka files the chapter as a document with its citations and links
// it to the version filed before. Files travel through the shared project the
// person chose, and the destination's answer stays on the chapter so the
// result can be opened from here.

import type { Node as PmNode } from '@tiptap/pm/model';
import { db } from '@/db';
import { createWritingEditor } from '@/services/aiBridge/tools/editorialDocument';
import { callFamily, linkRefs } from '@/services/familyBridge/client';
import { sha256Hex } from '@/services/judge/text';
import type { Writing } from '@/types';
import type { Citation } from '@/types/projectTools';
import { citationNodes, clean, wordsOf } from './document';
import { canonical } from './receive';
import { DeliveryProblem, type EvidenceSection, type FamilyAsset, type FamilyQuote, type FamilyRef, type FamilySent } from './types';

export interface AtlasProject { ref: FamilyRef; id: string; name: string; sphere: string }
export interface KafkaDossier { ref: FamilyRef; title: string }

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const CHUNK = 512 * 1024;

async function ask(app: 'atlas' | 'cicero' | 'kafka', tool: string, args: Record<string, unknown>, timeoutS = 60): Promise<Record<string, unknown>> {
  const answer = await callFamily(app, tool, args, { timeoutS });
  if (!answer.ok) throw new DeliveryProblem(answer.code === 'desktop-only' ? 'desktop_only' : answer.code === 'tool_failed' ? 'destination_refused' : `${app}_unavailable`, true);
  return record(answer.result);
}

/** The shared projects a chapter's files can travel through. */
export async function atlasProjects(): Promise<AtlasProject[]> {
  const rows = (await ask('atlas', 'atlas_projects', { state: 'active' }, 20)).projects;
  return (Array.isArray(rows) ? rows : []).map(record).filter(row => typeof row.id === 'string')
    .map(row => ({ id: String(row.id), name: String(row.name ?? row.id), sphere: String(row.sphere ?? 'personal'), ref: { uri: `hoard://atlas/project/${encodeURIComponent(String(row.id))}`, revision: String(row.created ?? '1') } }));
}

export async function kafkaDossiers(): Promise<KafkaDossier[]> {
  const rows = (await ask('kafka', 'kafka_dossier_status', {}, 20)).dossiers;
  return (Array.isArray(rows) ? rows : []).map(record).filter(row => row.id !== undefined || row.dossier_id !== undefined)
    .map(row => { const id = String(row.id ?? row.dossier_id); return { title: String(row.title ?? row.question ?? id), ref: { uri: `hoard://kafka/dossier/${encodeURIComponent(id)}`, revision: String(row.revision ?? row.updated_at ?? row.updated ?? '1') } }; });
}

function quoteOf(citation: { sourceId: string; evidenceId?: string; locator?: string; label: string }, sources: ReadonlyMap<string, Citation>): FamilyQuote | null {
  const source = sources.get(citation.sourceId);
  if (!source) return null;
  const evidence = source.researchEvidence?.find(row => row.id === citation.evidenceId);
  const excerpt = evidence?.quote || evidence?.statement || source.title;
  const locator = citation.locator || evidence?.locator || undefined;
  if (source.familySource) return { source: { uri: source.familySource.uri, revision: source.familySource.revision ?? String(source.updatedAt), ...(locator ? { locator } : {}) }, excerpt };
  return { source: { uri: `hoard://writer/citation/${encodeURIComponent(source.id)}`, revision: String(source.updatedAt), ...(evidence ? { locator: `evidence/${evidence.id}` } : {}) }, excerpt };
}

interface Picture { mime: string; base64: string }
interface Draft extends Omit<EvidenceSection, 'figures'> { figures: Array<FamilyAsset | Picture> }

const pictureOf = (src: unknown): Picture | null => {
  const match = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/i.exec(typeof src === 'string' ? src : '');
  return match ? { mime: match[1].toLowerCase(), base64: match[2] } : null;
};

const bytesOf = (base64: string): Uint8Array => Uint8Array.from(atob(base64), char => char.charCodeAt(0));

function bodyText(node: PmNode): string {
  if (node.type.name === 'bulletList' || node.type.name === 'orderedList') {
    const lines: string[] = [];
    node.forEach((item, _offset, index) => { lines.push(`${node.type.name === 'orderedList' ? `${index + 1}.` : '-'} ${wordsOf(item)}`); });
    return lines.join('\n');
  }
  if (node.type.name === 'table') {
    const rows: string[] = [];
    node.forEach(row => { const cells: string[] = []; row.forEach(cell => { cells.push(wordsOf(cell)); }); rows.push(`| ${cells.join(' | ')} |`); if (rows.length === 1) rows.push(`|${cells.map(() => ' --- |').join('')}`); });
    return rows.join('\n');
  }
  return wordsOf(node);
}

/** The chapter cut at its headings, in the order it is in now. A received section keeps the key it came with. */
export async function chapterSections(writing: Writing): Promise<Draft[]> {
  const sources = new Map((await db.citations.where('projectId').equals(writing.projectId).toArray()).map(row => [row.id, row]));
  const blocks = writing.evidenceDraft?.blocks ?? [];
  const partOf = (mark: unknown) => {
    const [blockId, partId] = typeof mark === 'string' ? mark.split('/') : [];
    const block = blocks.find(item => item.id === blockId);
    return { block, part: block?.parts.find(item => item.id === partId) };
  };
  const editor = createWritingEditor(writing.content);
  const sections: Array<Draft & { text: string[] }> = [];
  try {
    const open = (heading: string, key: string) => { const section = { key, heading, body: '', text: [] as string[], citations: [] as FamilyQuote[], figures: [] as Draft['figures'] }; sections.push(section); return section; };
    const uniqueKey = (wanted: string) => { let key = wanted, n = 2; while (sections.some(item => item.key === key)) { key = `${wanted}-${n}`; n += 1; } return key; };
    let current: ReturnType<typeof open> | null = null;
    editor.state.doc.forEach(node => {
      const { block, part } = partOf(node.attrs.evidencePart);
      if (node.type.name === 'heading') { current = open(wordsOf(node), uniqueKey(block?.key ?? `section-${sections.length + 1}`)); }
      else current ??= open(writing.title, uniqueKey(block?.key ?? 'section-1'));
      for (const { citation } of citationNodes(node)) {
        const quote = quoteOf(citation, sources);
        if (quote && !current.citations.some(item => canonical(item) === canonical(quote))) current.citations.push(quote);
      }
      const pictures: Array<{ src: unknown; asset?: FamilyAsset }> = [];
      const asset = part?.kind === 'figure' && part.file && part.sha256 ? { file: part.file, mime: part.mime ?? 'image/png', sha256: part.sha256, size_bytes: part.sizeBytes ?? 0 } : undefined;
      if (node.type.name === 'image') pictures.push({ src: node.attrs.src, asset });
      else node.descendants(child => { if (child.type.name === 'image') pictures.push({ src: child.attrs.src }); return true; });
      for (const picture of pictures) { const figure = picture.asset ?? pictureOf(picture.src); if (figure) current.figures.push(figure); }
      if (node.type.name !== 'heading' && node.type.name !== 'image') { const words = bodyText(node); if (words) current.text.push(words); }
    });
  } finally { editor.destroy(); }
  return sections.map(({ text, ...section }) => ({ ...section, body: text.join('\n\n') })).filter(section => section.body || section.figures.length || section.citations.length);
}

async function upload(project: AtlasProject, envelope: Record<string, unknown>, uploadId: string, name: string, mime: string, bytes: Uint8Array): Promise<FamilyAsset> {
  const sha256 = await sha256Hex(bytes);
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    let binary = '';
    for (const byte of bytes.subarray(offset, offset + CHUNK)) binary += String.fromCharCode(byte);
    await ask('atlas', 'atlas_file_upload', { project_id: project.id, upload_id: uploadId, name, size: bytes.length, offset, data: btoa(binary) });
  }
  const saved = await ask('atlas', 'register_work_file', {
    ...envelope, request_id: `${uploadId}-file`, payload: { upload_id: uploadId, label: name, mime, sha256, size_bytes: bytes.length },
  });
  if (saved.status !== 'done' || !record(saved.result).uri) throw new DeliveryProblem('file_not_stored', true);
  return { file: saved.result as FamilyRef, mime, sha256, size_bytes: bytes.length };
}

export interface SendRequest {
  destination: 'cicero' | 'kafka';
  /** Id of the shared project; without it, the one the chapter's sections came through, or the one named like the writing project. */
  atlasProject?: string;
  /** Kafka: the dossier to file it in (id or `hoard://kafka/dossier/…`), or the title of a new one. */
  dossier?: string;
  newDossier?: string;
  title?: string;
}

async function pickProject(writing: Writing, wanted?: string): Promise<AtlasProject> {
  const all = await atlasProjects();
  const id = wanted?.replace(/^hoard:\/\/atlas\/project\//, '');
  if (id) { const found = all.find(item => item.id === id || item.name === id); if (!found) throw new DeliveryProblem('atlas_project_missing'); return found; }
  const came = [...(writing.evidenceDraft?.blocks ?? [])].reverse().map(block => all.find(item => item.ref.uri === block.project.uri)).find(Boolean);
  const project = await db.projects.get(writing.projectId);
  const found = came ?? all.find(item => clean(item.name).toLocaleLowerCase() === clean(project?.title ?? '').toLocaleLowerCase()) ?? (all.length === 1 ? all[0] : undefined);
  if (!found) throw new DeliveryProblem('choose_atlas_project');
  return found;
}

async function pickDossier(request: SendRequest, project: AtlasProject): Promise<FamilyRef> {
  if (request.newDossier?.trim()) {
    const made = await ask('kafka', 'kafka_dossier_prepare', { title: request.newDossier.trim() });
    const ref = record(made.ref ?? made.dossier ?? made.result);
    const uri = typeof ref.uri === 'string' ? ref.uri : typeof made.uri === 'string' ? made.uri : made.id !== undefined || ref.id !== undefined ? `hoard://kafka/dossier/${String(made.id ?? ref.id)}` : '';
    if (!uri) throw new DeliveryProblem('dossier_missing');
    return { uri, revision: String(ref.revision ?? made.revision ?? project.ref.revision) };
  }
  const all = await kafkaDossiers();
  const uri = request.dossier?.startsWith('hoard://') ? request.dossier : `hoard://kafka/dossier/${request.dossier ?? ''}`;
  const found = request.dossier ? all.find(item => item.ref.uri === uri || item.title === request.dossier) : undefined;
  if (!found) throw new DeliveryProblem(request.dossier ? 'dossier_missing' : 'choose_dossier');
  return found.ref;
}

async function remember(writingId: string, entry: FamilySent): Promise<void> {
  // Housekeeping on the row, not an edit of the chapter: its version does not move.
  await db.writings.where('id').equals(writingId).modify(row => { row.familySent = [...(row.familySent ?? []).filter(item => item.requestId !== entry.requestId), entry].slice(-40); });
}

const turns = new Map<string, Promise<FamilySent>>();

/** Send a chapter. The same chapter to the same place is the same delivery; a changed one is a new version. */
export function sendChapter(writingId: string, request: SendRequest): Promise<FamilySent> {
  const key = canonical([writingId, request]);
  const running = turns.get(key);
  if (running) return running;
  const turn = send(writingId, request).finally(() => { turns.delete(key); });
  turns.set(key, turn);
  return turn;
}

async function send(writingId: string, request: SendRequest): Promise<FamilySent> {
  const writing = await db.writings.get(writingId);
  if (!writing) throw new DeliveryProblem('writing_missing');
  const title = clean(request.title ?? '') || writing.title;
  const sections = await chapterSections(writing);
  if (!sections.length) throw new DeliveryProblem('chapter_empty');
  const project = await pickProject(writing, request.atlasProject);
  const dossier = request.destination === 'kafka' ? await pickDossier(request, project) : undefined;
  const content = await sha256Hex(canonical([title, sections]));
  const requestId = `writer-${request.destination}-${(await sha256Hex(canonical([writingId, content, project.id, dossier?.uri ?? '']))).slice(0, 32)}`;
  const earlier = writing.familySent?.find(item => item.requestId === requestId);
  if (earlier?.status === 'done') return earlier;

  const origin: FamilyRef = { uri: `hoard://writer/writing/${encodeURIComponent(writingId)}`, revision: `sha256:${content}` };
  const envelope = { v: 1, flow_id: `writer-${writingId}`, origin, scope: { sphere: project.sphere, project: project.id }, project: project.ref };
  const stem = clean(title).replace(/[^\p{L}\p{N} _-]+/gu, '').slice(0, 60).trim() || 'chapter';
  let payload: Record<string, unknown>;
  let operation: string;
  if (request.destination === 'cicero') {
    const ready: EvidenceSection[] = [];
    let n = 0;
    for (const section of sections) {
      const figures: FamilyAsset[] = [];
      for (const figure of section.figures) {
        if ('file' in figure) { figures.push(figure); continue; }
        n += 1;
        figures.push(await upload(project, envelope, `${requestId}-${n}`, `${stem}-${n}.${figure.mime.split('/')[1].replace('jpeg', 'jpg')}`, figure.mime, bytesOf(figure.base64)));
      }
      ready.push({ ...section, figures });
    }
    operation = 'deck_from_sections';
    payload = { deck_title: title, sections: ready };
  } else {
    const [{ buildChapterExport }, { buildPublishingDocx }] = await Promise.all([import('@/engines/writings/chapterExport'), import('@/engines/writings/publishingDocx')]);
    const owner = await db.projects.get(writing.projectId);
    const artifacts = buildChapterExport([writing], { projectTitle: owner?.title ?? title, untitledLabel: title, chapterLabel: '', wordLabel: '', locale: navigator.language || 'en' } as Parameters<typeof buildChapterExport>[1]);
    const blob = await buildPublishingDocx(artifacts.document);
    const rendered = await upload(project, envelope, requestId, artifacts.docxFilename, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', new Uint8Array(await blob.arrayBuffer()));
    const previous = [...(writing.familySent ?? [])].reverse().find(item => item.destination === 'kafka' && item.status === 'done' && item.target?.uri === dossier!.uri)?.result;
    operation = 'archive_revision';
    payload = { dossier, rendered, citations: sections.flatMap(section => section.citations), ...(previous ? { previous } : {}) };
  }
  const answer = await ask(request.destination, operation, { ...envelope, request_id: requestId, payload }, 180);
  const status = answer.status === 'done' || answer.status === 'pending' ? answer.status : 'failed';
  const entry: FamilySent = {
    requestId, destination: request.destination, at: Date.now(), content, status, title,
    ...(record(answer.result).uri ? { result: answer.result as FamilyRef } : {}), ...(dossier ? { target: dossier } : {}),
    ...(status === 'failed' ? { code: String(answer.code ?? 'destination_refused') } : {}),
  };
  await remember(writingId, entry);
  if (entry.result) void linkRefs({ from: origin.uri, to: entry.result.uri, rel: 'sent_to', fromLabel: title });
  return entry;
}

/** Ask the destination about a delivery it had not confirmed. */
export async function refreshSent(writingId: string, requestId: string): Promise<FamilySent | null> {
  const entry = (await db.writings.get(writingId))?.familySent?.find(item => item.requestId === requestId);
  if (!entry || entry.status === 'done') return entry ?? null;
  const answer = await ask(entry.destination, 'family_delivery_get', { request_id: requestId }, 20);
  if (answer.status !== 'done' || !record(answer.result).uri) return entry;
  const next: FamilySent = { ...entry, status: 'done', result: answer.result as FamilyRef, code: undefined };
  await remember(writingId, next);
  return next;
}
