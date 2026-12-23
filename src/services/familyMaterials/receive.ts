// ============================================================================
// What other apps can put in here
// ============================================================================
//
// wh_receive_image     a picture for a project, or the portrait of a card
// wh_receive_card      a character or a place from another app, as a Codex card
// wh_receive_document  a document as new chapters
//
// A file arrives as a path; the main process reads it before the call gets
// here (electron/aibridge/files.ts), so these handlers only see its bytes.

import { db } from '@/db';
import { createCodexEntry, updateCodexEntry } from '@/db/operations';
import { makeThumbnail } from '@/engines/image-studio/operations';
import { whManuscriptApply, whManuscriptInspect } from '@/engines/writings/manuscriptReview/bridge';
import { assertEngineEnabled, assertRowInScope, BridgeError, optBoolean, optString, optStringArray, requireString, resolveProjectForEngine, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { replaceAliases } from '@/services/codexReference/aliases';
import { generateId } from '@/utils/idGenerator';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import { markdownToTiptapHtml } from '@/services/aiBridge/markdown';
import { START } from '@/engines/codex/traits/types';
import { settleOwnResult } from '@/services/cardTraits/ops';
import type { CodexEntry, InspirationImage } from '@/types';

const IMAGE = /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,/;

async function bitmapOf(dataUrl: string): Promise<ImageBitmap> {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) throw new BridgeError('bad-args', 'The picture is not an image this app reads.');
  const binary = atob(match[2]), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  try { return await createImageBitmap(new Blob([bytes], { type: match[1] })); }
  catch { throw new BridgeError('bad-args', 'The picture could not be read.'); }
}

/** A square portrait around the upper middle of the picture, where a face usually is. */
async function portraitOf(dataUrl: string, edge = 512): Promise<string> {
  const bitmap = await bitmapOf(dataUrl);
  try {
    const side = Math.min(bitmap.width, bitmap.height), canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(edge, side);
    const x = (bitmap.width - side) / 2, y = Math.max(0, (bitmap.height - side) * 0.2);
    canvas.getContext('2d')!.drawImage(bitmap, x, y, side, side, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally { bitmap.close(); }
}

async function fileImage(projectId: string, dataUrl: string, name: string, tags: string[], entryId?: string): Promise<InspirationImage> {
  const row: InspirationImage = {
    id: generateId('img'), projectId, name: name.slice(0, 160) || undefined, imageData: dataUrl, thumbnailData: await makeThumbnail(dataUrl), tags, notes: '',
    linkedEntryIds: entryId ? [entryId] : [], createdAt: Date.now(), source: 'uploaded',
  };
  await db.inspirationImages.add(row);
  return row;
}

export async function whReceiveImage(args: ToolArgs): Promise<unknown> {
  const dataUrl = requireString(args, 'dataUrl');
  if (!IMAGE.test(dataUrl)) throw new BridgeError('bad-args', 'Pass a PNG, JPEG, WebP, GIF or AVIF picture.');
  const entryId = optString(args, 'entryId')?.trim();
  const entry = entryId ? await db.codexEntries.get(entryId) : undefined;
  if (entryId && !entry) throw new BridgeError('not-found', `No codex entry with id "${entryId}".`);
  if (entry) assertRowInScope(args, entry.projectId);
  const projectId = entry?.projectId ?? await resolveProjectForEngine(args, 'gallery');
  const name = optString(args, 'name')?.trim() || entry?.title || '', at = optString(args, 'at')?.trim();
  const image = await fileImage(projectId, dataUrl, name, optStringArray(args, 'tags') ?? [], entry?.id);
  const portrait = entry && (optBoolean(args, 'portrait') ?? !entry.avatar);
  if (!entry || !portrait) {
    return withAudit({ id: image.id, created: true, projectId, entryId: entry?.id }, { projectId, entityId: image.id, table: 'inspirationImages', summary: `added the picture "${name || image.id}"` });
  }
  // The picture that leaves the card stays in the gallery, linked to it.
  if (entry.avatar) {
    const old = entry.avatarOriginal || entry.avatar;
    const known = await db.inspirationImages.where('linkedEntryIds').equals(entry.id).filter(row => row.imageData === old).count();
    if (!known) await fileImage(projectId, old, entry.title, ['retrato'], entry.id);
  }
  const before = { avatar: entry.avatar ?? '', avatarOriginal: entry.avatar ?? '' };
  await updateCodexEntry(entry.id, { avatar: await portraitOf(dataUrl), avatarOriginal: dataUrl });
  await settleOwnResult({ projectId }, entry.id, 'portrait', at && at !== START ? at : undefined);
  return withAudit({ id: entry.id, imageId: image.id, title: entry.title, portrait: true }, { projectId, entityId: entry.id, kind: 'update', table: 'codexEntries', summary: `changed the portrait of "${entry.title}"`, before });
}

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : Array.isArray(value) ? value.filter(item => typeof item === 'string').join(', ') : '';

/** Reads the family's character/json and place/json, and the close cousins other apps write. */
export async function whReceiveCard(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'codex');
  const card = (args.card && typeof args.card === 'object' && !Array.isArray(args.card) ? args.card : null) as Record<string, unknown> | null;
  if (!card) throw new BridgeError('bad-args', '"card" must be an object with at least a name.');
  const title = text(card.name) || text(card.title);
  if (!title) throw new BridgeError('bad-args', 'The card has no name.');
  const kind = optString(args, 'kind') ?? text(card.kind);
  const type: CodexEntry['type'] = /place|location|lugar/.test(kind) || (typeof card.lat === 'number' && typeof card.lon === 'number') ? 'location' : /item|object/.test(kind) ? 'item' : 'character';
  const fields: Record<string, string> = {};
  const set = (key: string, value: unknown) => { const clean = text(value); if (clean) fields[key] = clean; };
  set('role', card.role ?? card.occupation); set('physicalDescription', card.appearance ?? card.look); set('personality', card.personality);
  set('Voz', card.speech ?? card.voice);
  if (card.fields && typeof card.fields === 'object' && !Array.isArray(card.fields)) for (const [key, value] of Object.entries(card.fields)) if (!fields[key]) set(key, value);
  if (typeof card.lat === 'number' && typeof card.lon === 'number') fields.Coordenadas = `${card.lat}, ${card.lon}`;
  const summary = text(card.summary), description = text(card.description);
  if (summary && summary !== description) fields.summary = summary;
  const quotes = (Array.isArray(card.quotes) ? card.quotes : []).map(quote => text(typeof quote === 'object' && quote ? (quote as { text?: unknown }).text : quote)).filter(Boolean).slice(0, 20);
  const markdown = [description, quotes.length ? `## Frases\n\n${quotes.map(quote => `- ${quote}`).join('\n')}` : ''].filter(Boolean).join('\n\n');
  const uri = optString(args, 'uri') || text(card.uri);
  const source = /^hoard:\/\/([^/]+)\//.exec(uri);
  const aliases = Array.isArray(card.aliases) ? card.aliases.filter((alias): alias is string => typeof alias === 'string' && !!alias.trim()) : [];
  const now = Date.now();
  const picture = optString(args, 'dataUrl');
  const entry: CodexEntry = {
    id: generateId('codex'), projectId, type, title, fields: aliases.length ? replaceAliases(fields, aliases) : fields, content: markdown ? sanitizeRichHtml(markdownToTiptapHtml(markdown)) : '',
    ...(picture && IMAGE.test(picture) ? { avatar: await portraitOf(picture), avatarOriginal: picture } : {}),
    tags: Array.isArray(card.tags) ? card.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 20) : [], relations: [], createdAt: now, updatedAt: now,
  };
  await createCodexEntry(entry);
  if (source && source[1] !== 'writer') {
    const { linkRefs } = await import('@/services/familyBridge/client');
    void linkRefs({ from: `hoard://writer/${type === 'location' ? 'place' : type === 'character' ? 'character' : 'codex'}/${entry.id}`, to: uri, rel: 'imported_from', fromLabel: title, toLabel: title }).catch(() => false);
  }
  return withAudit({ id: entry.id, title, type, created: true, projectId, kind: type === 'location' ? 'place' : type === 'character' ? 'character' : 'codex' }, { projectId, entityId: entry.id, summary: `received "${title}"` });
}

export async function whReceiveDocument(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'writings');
  await assertEngineEnabled(projectId, 'writings');
  const files = [{ name: requireString(args, 'name'), dataBase64: requireString(args, 'dataBase64') }];
  const heading = optString(args, 'split') !== 'none';
  const base = { projectId, files, ...(optString(args, 'manuscriptId') ? { manuscriptId: args.manuscriptId } : {}) };
  let split = { mode: heading ? 'heading' : 'file', headingLevel: 1, separator: '' };
  let plan = await whManuscriptInspect({ ...base, split }) as { digest: string; chapters: Array<{ title: string; words: number }>; findings: unknown[] };
  if (!plan.chapters.length) { split = { ...split, mode: 'file' }; plan = await whManuscriptInspect({ ...base, split }) as typeof plan; }
  const before = new Set(await db.writings.where('projectId').equals(projectId).primaryKeys());
  await whManuscriptApply({ ...base, split, choices: [], expectedDigest: plan.digest });
  const ids = (await db.writings.where('projectId').equals(projectId).primaryKeys()).filter(id => !before.has(id));
  const rows = (await db.writings.bulkGet(ids)).filter(row => !!row).sort((a, b) => (a!.chapter ?? 0) - (b!.chapter ?? 0));
  return withAudit({ projectId, id: rows[0]?.id, chapters: rows.map(row => ({ id: row!.id, title: row!.title, words: row!.wordCount })), findings: plan.findings, created: true },
    { projectId, entityIds: rows.map(row => row!.id), entityId: rows[0]?.id, kind: 'create', table: 'writings', summary: `imported ${rows.length} chapter(s) from "${files[0].name}"` });
}

export const RECEIVE_HANDLERS: Record<string, (args: ToolArgs) => Promise<unknown>> = {
  wh_receive_image: whReceiveImage, wh_receive_card: whReceiveCard, wh_receive_document: whReceiveDocument,
};
