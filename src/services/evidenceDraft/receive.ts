// ============================================================================
// Evidence drafts — receiving sections (`draft_from_evidence`)
// ============================================================================
//
// One delivery becomes a chapter of editable sections, or renews the chapter
// that already holds them. The same request asked twice gives the same answer;
// a new request for the same origin and section key is a revision: paragraphs
// still as delivered take the new words, paragraphs the author changed keep
// theirs (the new wording waits beside them), figures are renewed in place,
// and each citation goes on opening its own source.

import { db } from '@/db';
import { citationFromReference } from '@/engines/writings/editorial';
import { createWriting, updateWritingAtVersion, WritingConflictError } from '@/engines/writings/operations';
import { takeSnapshot } from '@/engines/writings/snapshots';
import { createWritingEditor } from '@/services/aiBridge/tools/editorialDocument';
import { filePack, type EvidencePack } from '@/services/evidencePack';
import { callFamily, linkRefs } from '@/services/familyBridge/client';
import { parseFamilyUri } from '@/services/familyOpen/targets';
import { sha256Hex } from '@/services/judge/text';
import type { Writing } from '@/types';
import { generateId } from '@/utils/idGenerator';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import { countWords } from '@/utils/text';
import type { Editor } from '@tiptap/core';
import {
  blockEnd, bodyParts, citationNodes, clean, endOfText, escapeHtml, findCitation, findPart, insertPart, isEdited, nextLabel,
  partMark, placeCitation, removeMarkers, removeRange, replaceFigure, replaceWords, updateCitation, withoutMarkers,
} from './document';
import {
  DeliveryProblem, type DeliveryReply, type DeliveryScope, type EvidenceBlock, type EvidenceBlockCitation, type EvidenceDelivery, type EvidenceDraft, type EvidencePart,
  type EvidenceReceipt, type EvidenceSection, type FamilyAsset, type FamilyQuote, type FamilyRef, type PartReport, type SectionStatus,
} from './types';

const RASTER = /^image\/(?:png|jpe?g|webp|gif|avif|bmp)$/i;
const MAX_RECEIPTS = 60;

const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const text = (value: unknown): string => typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';

/** JSON with its keys in order, so the same delivery always has the same fingerprint. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const row = record(value);
  if (!row) return JSON.stringify(value ?? null);
  return `{${Object.keys(row).filter(key => row[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonical(row[key])}`).join(',')}}`;
}

function refOf(value: unknown, code: string): FamilyRef {
  const row = record(value);
  const parsed = parseFamilyUri(row?.uri, row?.locator);
  if (!row || !parsed) throw new DeliveryProblem(code);
  return { uri: parsed.uri, ...(parsed.locator ? { locator: parsed.locator } : {}), ...(text(row.revision) ? { revision: text(row.revision) } : {}) };
}

function quoteOf(value: unknown): FamilyQuote {
  const row = record(value);
  if (!row || !text(row.excerpt).trim()) throw new DeliveryProblem('citation_invalid');
  return { source: refOf(row.source, 'citation_invalid'), excerpt: text(row.excerpt) };
}

function assetOf(value: unknown): FamilyAsset {
  const row = record(value);
  if (!row || !text(row.mime) || !/^[a-f0-9]{64}$/i.test(text(row.sha256))) throw new DeliveryProblem('figure_invalid');
  return { file: refOf(row.file, 'figure_invalid'), mime: text(row.mime), sha256: text(row.sha256).toLowerCase(), size_bytes: Number(row.size_bytes) || 0 };
}

/** The envelope, checked: every reference names something, every section has a key and something to say. */
export function readDelivery(raw: unknown): EvidenceDelivery {
  const root = record(raw);
  if (!root || !text(root.request_id).trim()) throw new DeliveryProblem('request_invalid');
  if (Number(root.v ?? 1) !== 1) throw new DeliveryProblem('unsupported_version');
  const payload = record(root.payload);
  if (!payload) throw new DeliveryProblem('request_invalid');
  const rows = Array.isArray(payload.sections) ? payload.sections : [];
  if (!rows.length) throw new DeliveryProblem('sections_empty');
  const sections = rows.map((value): EvidenceSection => {
    const row = record(value);
    const key = text(row?.key).trim();
    if (!row || !key) throw new DeliveryProblem('section_invalid');
    const section = {
      key, heading: clean(text(row.heading)), body: text(row.body),
      citations: (Array.isArray(row.citations) ? row.citations : []).map(quoteOf),
      figures: (Array.isArray(row.figures) ? row.figures : []).map(assetOf),
    };
    if (!section.heading && !section.body.trim() && !section.figures.length) throw new DeliveryProblem('section_invalid');
    return section;
  });
  if (new Set(sections.map(section => section.key)).size !== sections.length) throw new DeliveryProblem('section_repeated');
  const scope = record(root.scope) ?? {};
  return {
    v: 1, request_id: text(root.request_id), flow_id: text(root.flow_id) || text(root.request_id), origin: refOf(root.origin, 'origin_invalid'),
    scope: Object.fromEntries(Object.entries(scope).filter(([, value]) => typeof value === 'string')) as DeliveryScope,
    project: refOf(root.project, 'project_invalid'),
    payload: { project: refOf(payload.project, 'project_missing'), sections, ...(clean(text(payload.title)) ? { title: clean(text(payload.title)).slice(0, 300) } : {}) },
  };
}

// ---- The answer ------------------------------------------------------------

const writingUri = (id: string): string => `hoard://writer/writing/${encodeURIComponent(id)}`;

export function replyOf(writing: Pick<Writing, 'id' | 'projectId' | 'title' | 'evidenceDraft'>, receipt: EvidenceReceipt): DeliveryReply {
  const blocks = new Map((writing.evidenceDraft?.blocks ?? []).map(block => [block.id, block]));
  return {
    status: 'done', request_id: receipt.requestId,
    result: { uri: `hoard://writer/project/${encodeURIComponent(writing.projectId)}`, locator: `writing/${writing.id}`, revision: receipt.revision },
    outputs: [
      { uri: writingUri(writing.id), revision: receipt.revision },
      ...receipt.sections.map(section => ({ uri: writingUri(writing.id), locator: `block/${section.block}`, revision: receipt.revision })),
    ],
    details: {
      writing_id: writing.id, title: writing.title, created: receipt.created,
      sections: receipt.sections.map(section => {
        const block = blocks.get(section.block);
        return {
          key: section.key, status: section.status, parts: section.parts, address: { uri: writingUri(writing.id), locator: `block/${section.block}` },
          citations: (block?.citations ?? []).map(item => ({ citation_id: item.id, label: item.label, source_id: item.sourceId, evidence_id: item.evidenceId, source: item.source })),
        };
      }),
    },
  };
}

async function receiptOf(requestId: string, projectId?: string): Promise<{ writing: Writing; receipt: EvidenceReceipt } | null> {
  const rows = projectId ? db.writings.where('projectId').equals(projectId) : db.writings.toCollection();
  const writing = await rows.filter(row => row.evidenceDraft?.receipts.some(item => item.requestId === requestId) === true).first();
  const receipt = writing?.evidenceDraft?.receipts.find(item => item.requestId === requestId);
  return writing && receipt ? { writing, receipt } : null;
}

/** `family_delivery_get`: what became of a delivery, without repeating it. */
export async function deliveryStatus(requestId: string): Promise<DeliveryReply> {
  const found = await receiptOf(requestId);
  return found ? replyOf(found.writing, found.receipt) : { status: 'missing', request_id: requestId };
}

// ---- Material the sections need --------------------------------------------

const familyName = (uri: string): string => { const app = parseFamilyUri(uri)?.app ?? ''; return app.charAt(0).toUpperCase() + app.slice(1); };

/** The quotes as a research pack: one source per document and revision, one evidence row per passage. */
function packOf(delivery: EvidenceDelivery, quotes: FamilyQuote[]): EvidencePack {
  const sources = new Map<string, EvidencePack['sources'][number]>();
  const id = (quote: FamilyQuote) => `${quote.source.uri}@${quote.source.revision ?? ''}`;
  for (const quote of quotes) {
    if (sources.has(id(quote))) continue;
    const words = clean(quote.excerpt);
    sources.set(id(quote), {
      id: id(quote), title: `${familyName(quote.source.uri)} · ${words.length > 70 ? `${words.slice(0, 69)}…` : words}`, publisher: familyName(quote.source.uri),
      familySource: { uri: quote.source.uri, revision: quote.source.revision },
    });
  }
  const seen = new Set<string>();
  const claims = quotes.filter(quote => { const key = canonical([quote.source, quote.excerpt]); if (seen.has(key)) return false; seen.add(key); return true; })
    .map(quote => ({ text: clean(quote.excerpt).slice(0, 10_000), quote: quote.excerpt, sourceId: id(quote), locator: quote.source.locator }));
  return { ref: delivery.origin.uri, sources: [...sources.values()], claims };
}

interface Figure { asset: FamilyAsset; html: string; src?: string }

/** A chart handed over as data (categories and series) is kept as the table it is. */
function chartTable(raw: string): string {
  const chart = record(JSON.parse(raw));
  const categories = Array.isArray(chart?.categories) ? chart.categories : [];
  const series = (Array.isArray(chart?.series) ? chart.series : []).map(record).filter((row): row is Record<string, unknown> => row !== null && Array.isArray(row.values));
  if (!series.length) throw new DeliveryProblem('figure_format');
  const cell = (value: unknown) => escapeHtml(value === null || value === undefined ? '' : String(value));
  return `<table><tbody><tr><th>${cell(chart?.title)}</th>${series.map(row => `<th>${cell(row.name)}</th>`).join('')}</tr>`
    + categories.map((name, i) => `<tr><td>${cell(name)}</td>${series.map(row => `<td>${cell((row.values as unknown[])[i])}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
}

async function figureOf(asset: FamilyAsset, heading: string): Promise<Figure> {
  const file = parseFamilyUri(asset.file.uri);
  if (file?.app !== 'atlas' || file.kind !== 'file') throw new DeliveryProblem('figure_invalid');
  const answer = await callFamily('atlas', 'atlas_file_download', {
    file_id: file.id, ...(asset.file.revision ? { revision: asset.file.revision } : {}),
  }, { timeoutS: 60 });
  if (!answer.ok) throw new DeliveryProblem('atlas_unavailable', true);
  const result = record(answer.result);
  const base64 = text(result?.base64);
  if (!base64 || (text(result?.sha256) && text(result?.sha256) !== asset.sha256)) throw new DeliveryProblem('revision_unavailable', true);
  const name = text(result?.filename) || heading;
  if (RASTER.test(asset.mime)) {
    const src = `data:${asset.mime.toLowerCase().replace('jpg', 'jpeg')};base64,${base64}`;
    return { asset, src, html: `<img src="${src}" alt="${escapeHtml(heading || name)}">` };
  }
  if (/json/i.test(asset.mime)) {
    try { return { asset, html: chartTable(new TextDecoder().decode(Uint8Array.from(atob(base64), char => char.charCodeAt(0)))) }; }
    catch (error) { if (error instanceof DeliveryProblem) throw error; }
  }
  return { asset, html: `<p>${escapeHtml(name)}</p>` };
}

// ---- Writing the blocks ----------------------------------------------------

/** Pair the paragraphs already delivered with the new ones: equal words first, then whatever lies between them in order. */
export function pairParts(before: readonly string[], after: readonly string[]): Array<[number | null, number | null]> {
  const length = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i -= 1) for (let j = after.length - 1; j >= 0; j -= 1) {
    length[i][j] = before[i] === after[j] ? length[i + 1][j + 1] + 1 : Math.max(length[i + 1][j], length[i][j + 1]);
  }
  const pairs: Array<[number | null, number | null]> = [];
  let i = 0, j = 0;
  const gap = (toI: number, toJ: number) => {
    while (i < toI || j < toJ) { pairs.push([i < toI ? i : null, j < toJ ? j : null]); if (i < toI) i += 1; if (j < toJ) j += 1; }
  };
  for (let a = 0, b = 0; a < before.length || b < after.length;) {
    if (a < before.length && b < after.length && before[a] === after[b]) { gap(a, b); pairs.push([a, b]); i += 1; j += 1; a += 1; b += 1; }
    else if (b >= after.length || (a < before.length && length[a + 1][b] >= length[a][b + 1])) a += 1;
    else b += 1;
  }
  gap(before.length, after.length);
  return pairs;
}

interface Filed { sourceId: string; evidenceId: string }
type Reference = Parameters<typeof citationFromReference>[0];

/** For each quote of the section, the citation that already stands for it in the chapter. */
function knownCitations(block: EvidenceBlock, section: EvidenceSection): Array<EvidenceBlockCitation | null> {
  const free = [...block.citations];
  return section.citations.map(quote => {
    const same = (item: EvidenceBlockCitation) => item.source.uri === quote.source.uri;
    const at = [
      free.findIndex(item => same(item) && item.source.locator === quote.source.locator && item.excerpt === quote.excerpt),
      free.findIndex(item => same(item) && item.source.locator === quote.source.locator),
      free.findIndex(item => same(item) && item.excerpt === quote.excerpt),
    ].find(index => index >= 0);
    return at === undefined ? null : free.splice(at, 1)[0];
  });
}

interface Written { parts: PartReport[]; status: SectionStatus; marks: string[] }

function writeSection(editor: Editor, block: EvidenceBlock, section: EvidenceSection, figures: Figure[], known: Array<EvidenceBlockCitation | null>, after: number | null): Written {
  const report: PartReport[] = [];
  const marks: string[] = [];
  const count = section.citations.length;
  const fresh = !block.parts.length;
  const quotes = new Map(block.citations.map(item => [item.id, { excerpt: item.excerpt } as { excerpt: string; marker?: string }]));
  known.forEach((item, index) => { if (item) quotes.set(item.id, { excerpt: section.citations[index].excerpt, marker: `[${index + 1}]` }); });
  const incoming = [
    ...(section.heading && !block.asTitle ? [{ html: `<h2>${escapeHtml(section.heading)}</h2>`, text: section.heading }] : []),
    ...bodyParts(section.body).map(part => ({ html: part.html, text: withoutMarkers(part.text, count) })),
  ];
  const note = (part: EvidencePart, change: PartReport['change']) => {
    report.push({ part: part.id, change });
    if (change === 'inserted' || change === 'updated') marks.push(partMark(block, part));
  };
  const found = new Map(block.parts.map(part => [part.id, findPart(editor.state.doc, block, part)]));
  const words = block.parts.filter(part => part.kind === 'text');
  const pictures = block.parts.filter(part => part.kind === 'figure');
  const pairs = pairParts(words.map(part => part.text ?? ''), incoming.map(part => part.text));

  if (!fresh && ![...found.values()].some(Boolean)) {
    // The author took the whole section out: it stays out, and only what it would say now is remembered.
    for (const [was, will] of pairs) if (was !== null && will !== null) words[was].text = incoming[will].text;
    block.parts.forEach(part => note(part, 'removed'));
    return { parts: report, status: 'kept', marks };
  }

  const firstOf = () => Math.min(...block.parts.map(part => findPart(editor.state.doc, block, part)?.pos ?? Infinity));
  let cursor = fresh ? after ?? endOfText(editor.state.doc) : firstOf();
  const advance = (part: EvidencePart) => {
    const here = findPart(editor.state.doc, block, part);
    if (!here) return;
    const at = editor.state.doc.resolve(here.pos);
    cursor = at.depth ? at.after(1) : here.pos + here.node.nodeSize;
  };
  const add = (data: Omit<EvidencePart, 'id'>, html: string): EvidencePart => {
    const part: EvidencePart = { ...data, id: `p${block.nextPart}` };
    block.nextPart += 1;
    cursor = insertPart(editor, cursor, html, partMark(block, part));
    note(part, 'inserted');
    return part;
  };
  const next: EvidencePart[] = [];
  for (const [was, will] of pairs) {
    const now = will === null ? null : incoming[will];
    if (was === null) { next.push(add({ kind: 'text', text: now!.text }, now!.html)); continue; }
    const part = words[was];
    const here = findPart(editor.state.doc, block, part);
    if (!here) {
      // The author took this paragraph out: it stays out.
      if (now) next.push({ id: part.id, kind: 'text', text: now.text });
      note(part, 'removed');
      continue;
    }
    const edited = isEdited(here, part);
    if (!now) {
      if (edited) { next.push(part); note(part, 'kept'); advance(part); }
      else { cursor = here.pos; removeRange(editor, here.pos, here.pos + here.node.nodeSize); note(part, 'removed'); }
      continue;
    }
    if (now.text === part.text) { next.push(part); note(part, edited ? 'kept' : 'unchanged'); }
    else if (edited) { next.push({ ...part, pending: { html: now.html, text: now.text, requestId: block.requestId } }); note(part, 'kept'); }
    else {
      replaceWords(editor, here, now.html, partMark(block, part), quotes);
      next.push({ id: part.id, kind: 'text', text: now.text });
      note(part, 'updated');
    }
    advance(part);
  }

  const free = [...pictures];
  const take = (uri: string): EvidencePart | undefined => {
    const exact = free.findIndex(part => part.file?.uri === uri);
    const index = exact >= 0 ? exact : free.findIndex(part => !figures.some(figure => figure.asset.file.uri === part.file?.uri));
    return index < 0 ? undefined : free.splice(index, 1)[0];
  };
  for (const figure of figures) {
    const data = { kind: 'figure' as const, file: figure.asset.file, sha256: figure.asset.sha256, mime: figure.asset.mime, sizeBytes: figure.asset.size_bytes };
    const same = take(figure.asset.file.uri);
    if (!same) { next.push(add(data, figure.html)); continue; }
    next.push({ ...data, id: same.id });
    const here = findPart(editor.state.doc, block, same);
    if (!here) { note(same, 'removed'); continue; }
    if (same.sha256 === figure.asset.sha256) note(same, 'unchanged');
    else {
      // The frame, width and alignment the author gave it stay.
      if (here.node.type.name === 'image' && figure.src) replaceFigure(editor, here, figure.src);
      else replaceWords(editor, here, figure.html, partMark(block, same), quotes);
      note(same, 'updated');
    }
    advance(same);
  }
  for (const part of free) {
    const here = findPart(editor.state.doc, block, part);
    if (here) removeRange(editor, here.pos, here.pos + here.node.nodeSize);
    note(part, 'removed');
  }
  block.parts = next;
  const changed = report.some(item => item.change === 'updated' || item.change === 'inserted');
  return { parts: report, marks, status: fresh ? 'inserted' : changed ? 'updated' : report.some(item => item.change === 'kept') ? 'kept' : 'unchanged' };
}

function writeCitations(editor: Editor, block: EvidenceBlock, section: EvidenceSection, known: Array<EvidenceBlockCitation | null>, written: string[], filed: Filed[], references: ReadonlyMap<string, Reference>): boolean {
  const before = block.citations;
  const marks = block.parts.map(part => partMark(block, part));
  let changed = false;
  block.citations = section.citations.map((quote, index) => {
    const { sourceId, evidenceId } = filed[index];
    const reference = references.get(sourceId)!;
    const same = known[index];
    if (same) {
      if (same.sourceId !== sourceId || same.evidenceId !== evidenceId) {
        changed = updateCitation(editor, same.id, citation => citationFromReference(reference, { id: citation.id, label: citation.label, locator: quote.source.locator, evidenceId })) || changed;
      }
      return { ...same, source: quote.source, excerpt: quote.excerpt, sourceId, evidenceId };
    }
    const id = generateId('citation');
    const label = `[${nextLabel(editor.state.doc)}]`;
    const citation = citationFromReference(reference, { id, label, locator: quote.source.locator, evidenceId });
    const marker = `[${index + 1}]`;
    changed = (written.length > 0 && placeCitation(editor, written, citation, quote.excerpt, marker, true))
      || placeCitation(editor, marks, citation, quote.excerpt) || changed;
    return { id, label, source: quote.source, excerpt: quote.excerpt, sourceId, evidenceId };
  });
  removeMarkers(editor, written, section.citations.length);
  // A quote the new revision no longer makes leaves the paragraphs that are still as delivered.
  for (const gone of before.filter(item => !known.includes(item))) {
    const found = findCitation(editor.state.doc, gone.id);
    if (!found) continue;
    const holder = block.parts.map(part => ({ part, at: findPart(editor.state.doc, block, part) })).find(({ at }) => at && citationNodes(at.node).some(item => item.citation.id === gone.id));
    if (holder?.at && !isEdited(holder.at, holder.part)) { removeRange(editor, found.pos, found.pos + found.size); changed = true; }
    else block.citations.push(gone);
  }
  return changed;
}

async function targetWriting(delivery: EvidenceDelivery): Promise<{ projectId: string; writing: Writing | null }> {
  const target = parseFamilyUri(delivery.payload.project.uri);
  if (target?.app !== 'writer') throw new DeliveryProblem('project_missing');
  const named = target.kind === 'writing' || target.kind === 'chapter' ? target.id : /^writing\/(.+)$/.exec(delivery.payload.project.locator ?? '')?.[1];
  const chosen = named ? await db.writings.get(named) : undefined;
  if (named && !chosen) throw new DeliveryProblem('writing_missing');
  const projectId = chosen?.projectId ?? (target.kind === 'project' ? target.id : '');
  const project = projectId ? await db.projects.get(projectId) : undefined;
  if (!project) throw new DeliveryProblem('project_missing');
  if (!project.enabledEngines.includes('writings')) throw new DeliveryProblem('writings_off');
  if (chosen) return { projectId, writing: chosen };
  const keys = new Set(delivery.payload.sections.map(section => section.key));
  const holding = await db.writings.where('projectId').equals(projectId)
    .filter(row => row.evidenceDraft?.blocks.some(block => block.origin.uri === delivery.origin.uri && keys.has(block.key)) === true).first();
  return { projectId, writing: holding ?? null };
}

export interface ReceivedDraft {
  reply: DeliveryReply;
  /** What the bridge needs for its log: absent when nothing was written. */
  change?: { projectId: string; writingId: string; created: boolean; sourceIds: string[]; before?: Pick<Writing, 'content' | 'wordCount' | 'evidenceDraft'> };
}

async function receive(raw: unknown): Promise<ReceivedDraft> {
  const delivery = readDelivery(raw);
  const fingerprint = await sha256Hex(canonical(delivery));
  const earlier = await receiptOf(delivery.request_id);
  if (earlier) {
    if (earlier.receipt.fingerprint !== fingerprint) throw new DeliveryProblem('request_mismatch');
    return { reply: replyOf(earlier.writing, earlier.receipt) };
  }
  const { projectId, writing } = await targetWriting(delivery);
  const { sections } = delivery.payload;
  // Everything is in hand before the chapter is touched.
  const figures = new Map<string, Figure[]>();
  for (const section of sections) {
    const ready: Figure[] = [];
    for (const asset of section.figures) ready.push(await figureOf(asset, section.heading));
    figures.set(section.key, ready);
  }
  const quotes = sections.flatMap(section => section.citations);
  const filed = quotes.length ? await filePack(projectId, packOf(delivery, quotes)) : null;
  const filedAs = (quote: FamilyQuote): Filed => {
    const claim = filed!.claims.find(item => item.origin?.uri === quote.source.uri && item.origin.revision === quote.source.revision
      && (item.locator ?? '') === (quote.source.locator ?? '') && item.quote === quote.excerpt)!;
    return { sourceId: claim.sourceId, evidenceId: claim.evidenceId };
  };
  const references = new Map((await db.citations.where('projectId').equals(projectId).toArray()).map(item => [item.id, item as Reference]));

  const draft: EvidenceDraft = writing?.evidenceDraft ? structuredClone(writing.evidenceDraft) : { v: 1, blocks: [], receipts: [] };
  const editor = createWritingEditor(writing?.content ?? '');
  const now = Date.now();
  let content: string;
  const done: EvidenceReceipt['sections'] = [];
  try {
    let after: number | null = null;
    for (const section of sections) {
      let block = draft.blocks.find(item => item.origin.uri === delivery.origin.uri && item.key === section.key);
      const origin = { origin: delivery.origin, project: delivery.project, scope: delivery.scope, flowId: delivery.flow_id, requestId: delivery.request_id, heading: section.heading, receivedAt: now };
      if (block) Object.assign(block, origin);
      else {
        // A chapter made for one section is called like it: its heading is not repeated in the text.
        const asTitle = !writing && sections.length === 1 && !delivery.payload.title && !!section.heading;
        block = { ...origin, id: `block-${crypto.randomUUID()}`, key: section.key, parts: [], citations: [], nextPart: 1, ...(asTitle ? { asTitle } : {}) };
        draft.blocks.push(block);
      }
      const known = knownCitations(block, section);
      const { marks, ...wrote } = writeSection(editor, block, section, figures.get(section.key) ?? [], known, after);
      const cited = writeCitations(editor, block, section, known, marks, section.citations.map(filedAs), references);
      if (cited && wrote.status !== 'inserted') wrote.status = 'updated';
      after = blockEnd(editor.state.doc, block) ?? after;
      done.push({ key: section.key, block: block.id, ...wrote });
    }
    content = sanitizeRichHtml(editor.getHTML());
  } finally { editor.destroy(); }

  const receipt: EvidenceReceipt = { requestId: delivery.request_id, fingerprint, at: now, sections: done, created: !writing, revision: `sha256:${await sha256Hex(content)}` };
  const sourceIds = filed?.createdCitationIds ?? [];
  let saved: Writing;
  if (!writing) {
    const rows = await db.writings.where('projectId').equals(projectId).count();
    saved = {
      id: generateId('writing'), projectId, title: (delivery.payload.title ?? sections[0].heading) || familyName(delivery.origin.uri), status: 'draft', content, wordCount: countWords(content),
      tags: [], createdAt: now, updatedAt: now, ...(rows ? {} : { chapter: 1 }), evidenceDraft: { ...draft, receipts: [receipt] },
    };
    await createWriting(saved);
  } else {
    const evidenceDraft = { ...draft, receipts: [...draft.receipts, receipt].slice(-MAX_RECEIPTS) };
    await takeSnapshot(writing, 'pre-ai');
    try { await updateWritingAtVersion(writing.id, { content, wordCount: countWords(content), evidenceDraft }, writing.updatedAt); }
    catch (error) { if (error instanceof WritingConflictError) throw new DeliveryProblem('writing_changed', true); throw error; }
    saved = (await db.writings.get(writing.id))!;
  }
  void linkRefs({ from: writingUri(saved.id), to: delivery.origin.uri, rel: 'derived_from', fromLabel: saved.title });
  return {
    reply: replyOf(saved, receipt),
    change: { projectId, writingId: saved.id, created: !writing, sourceIds, ...(writing ? { before: { content: writing.content, wordCount: writing.wordCount, evidenceDraft: writing.evidenceDraft } } : {}) },
  };
}

let queue: Promise<unknown> = Promise.resolve();

/** One delivery at a time: two retries arriving together are one chapter. */
export function receiveEvidenceDraft(raw: unknown): Promise<ReceivedDraft> {
  const turn = queue.then(() => receive(raw)).catch((error: unknown): ReceivedDraft => {
    if (!(error instanceof DeliveryProblem)) throw error;
    return { reply: { status: 'failed', request_id: text(record(raw)?.request_id), code: error.code, retryable: error.retryable } };
  });
  queue = turn.catch(() => undefined);
  return turn;
}
