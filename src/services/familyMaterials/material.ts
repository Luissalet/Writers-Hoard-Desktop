// One thing, handed over in a format. Text and data go as they are; files go as
// base64 and the main process writes them where the other app can read them.

import { db } from '@/db';
import { base64FromBytes } from '@/services/documents/client';
import { dataUrlToPngBase64 } from '@/services/familyBridge/images';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { buildChapterExport } from '@/engines/writings/chapterExport';
import { htmlToMarkdown, renderPublishingHtml, renderPublishingMarkdown } from '@/engines/writings/manuscriptExport';
import { selectManuscriptWritings, writingManuscriptId } from '@/engines/writings/manuscripts';
import { composePublishingDocument, type PublishingDocument } from '@/engines/writings/publishingDocument';
import { projectWritingHtml } from '@/engines/writings/revisionProjection';
import { readingOf } from '@/services/readers/share';
import { useLocaleStore } from '@/stores/localeStore';
import { gameMarkdown } from '@/engines/play/family';
import { rehearsalMarkdown } from '@/services/rehearsal/family';
import type { Project, Writing } from '@/types';
import { buildBook, loadManuscript, type PressManuscript } from '@/services/press/book';
import { pressReady, runPress } from '@/services/press/client';
import { codexDocument } from './character';
import { codexRevision, contentStamp, writingRevision } from './index';

export interface FamilyMaterial { text?: string; json?: unknown; base64?: string; /** HTML the main process prints. */ print?: string; title?: string; revision?: string }

const words = () => useLocaleStore.getState().locale === 'es'
  ? { chapterLabel: 'Capítulo', untitledLabel: 'Sin título', wordLabel: 'palabras', notesLabel: 'Notas', locale: 'es' }
  : { chapterLabel: 'Chapter', untitledLabel: 'Untitled', wordLabel: 'words', notesLabel: 'Notes', locale: 'en' };

async function publication(document: PublishingDocument, type: string): Promise<FamilyMaterial | null> {
  if (type === 'text/markdown') return { text: renderPublishingMarkdown(document) };
  if (type === 'text/html' || type === 'document/html') return { text: renderPublishingHtml(document) };
  if (type === 'document/pdf') return { print: renderPublishingHtml(document) };
  const encode = async (blob: Blob) => ({ base64: base64FromBytes(new Uint8Array(await blob.arrayBuffer())) });
  if (type === 'document/docx') return encode(await (await import('@/engines/writings/publishingDocx')).buildPublishingDocx(document));
  if (type === 'document/epub') return encode(await (await import('@/engines/writings/publishingEpub')).buildPublishingEpub(document));
  return null;
}

/** The pages of the book, set as its owner has them. Null when there is no press here: the caller prints the HTML instead. */
async function setPages(manuscript: PressManuscript, alone = false): Promise<FamilyMaterial | null> {
  if (!pressReady() || !manuscript.rows.length) return null;
  const book = buildBook(manuscript);
  const made = await runPress({ action: 'set', proofs: false, book: alone ? { ...book, front: { 'half-title': false, 'title-page': false, contents: 'none' }, dedication: undefined, epigraph: undefined, colophon: undefined, options: { ...book.options, open: 'any' } } : book });
  return made.ok ? { base64: base64FromBytes(made.pdf) } : null;
}

async function ownerOf(row: Pick<Writing, 'projectId'>): Promise<Project | undefined> { return db.projects.get(row.projectId); }

/** `locator` is the moment of the story of a card: `at:<chapter>`. */
export async function familyMaterial(kind: string, id: string, type: string, locator?: string | null): Promise<FamilyMaterial | null> {
  if (kind === 'writing' || kind === 'chapter') {
    const row = await db.writings.get(id);
    if (!row) return null;
    const revision = writingRevision(row);
    if (type === 'text/plain') return { text: (await import('@/engines/writings/proposals/chapterText')).chapterPlainText(projectWritingHtml(row.content)), title: row.title, revision };
    const owner = await ownerOf(row);
    if (type === 'text/markdown') return { text: `# ${row.title}\n\n${htmlToMarkdown(projectWritingHtml(row.content)).trim()}\n`, title: row.title, revision };
    if (type === 'document/pdf' && owner) {
      const pages = await setPages({ ...await loadManuscript({ projectId: owner.id, manuscriptId: writingManuscriptId(row) }), rows: [row], map: undefined }, true);
      if (pages) return { ...pages, title: row.title, revision };
    }
    const { document } = buildChapterExport([row], { ...words(), projectTitle: owner?.title ?? row.title, footnoteStyle: owner?.footnoteStyle, footnotePlacement: owner?.footnotePlacement });
    const out = await publication(document, type);
    return out && { ...out, title: row.title, revision };
  }
  if (kind === 'reading') {
    const read = await readingOf(id);
    return read && type === 'text/markdown' ? { text: read.text, title: read.title } : null;
  }
  if (kind === 'project') {
    const project = await db.projects.get(id);
    if (!project) return null;
    const rows = selectManuscriptWritings(await db.writings.where('projectId').equals(id).toArray(), { kind: 'manuscript', id: 'main' })
      .filter(row => row.status !== 'idea' && !row.heldBack).sort(compareManuscriptOrder);
    if (!rows.length) return null;
    const label = words();
    const document = composePublishingDocument(rows, {
      ...label, identifier: `urn:writers-hoard:${encodeURIComponent(id)}`, projectTitle: project.title, includeTitlePage: true, includeSynopsis: false,
      footnoteStyle: project.footnoteStyle, footnotePlacement: project.footnotePlacement,
    });
    const out = (type === 'document/pdf' ? await setPages(await loadManuscript({ projectId: id, manuscriptId: 'main' })) : null) ?? await publication(document, type);
    return out && { ...out, title: project.title, revision: contentStamp(project.title, project.author ?? '', rows.map(row => [row.id, writingRevision(row)])) };
  }
  if (kind === 'translation') {
    if (!await db.translations.get(id)) return null;
    const [{ loadBook }, { composeEdition }] = await Promise.all([import('@/services/translation/store'), import('@/services/translation/edition')]);
    const book = await loadBook(id), made = composeEdition(book);
    if (!made.chapters) return null;
    const out = await publication(made.document, type);
    return out && { ...out, title: book.translation.title || book.project.title };
  }
  if (kind === 'character' || kind === 'place' || kind === 'codex') {
    const entry = await db.codexEntries.get(id);
    if (!entry) return null;
    const revision = codexRevision(entry), title = entry.title;
    if (type === 'image/png') {
      const base64 = await dataUrlToPngBase64(entry.avatarOriginal || entry.avatar, 2048);
      return base64 ? { base64, title, revision } : null;
    }
    const data = await codexDocument(entry, 12, locator);
    if (!data) return null;
    if (type.endsWith('/json')) return { json: data, title, revision };
    if (type !== 'text/markdown') return null;
    const lines = [`# ${title}`];
    const add = (heading: string, value: unknown) => { if (typeof value === 'string' && value.trim()) lines.push('', `**${heading}.** ${value.trim()}`); };
    const at = data.at as { label: { es: string } } | null | undefined;
    if (at) lines.push('', `*${at.label.es}*`);
    add('Papel', data.role); add('Aspecto', data.appearance); add('Ropa', data.clothes); add('Carácter', data.personality); add('Habla', data.speech);
    for (const [key, value] of Object.entries((data.fields ?? {}) as Record<string, string>)) add(key, value);
    if (typeof data.description === 'string') lines.push('', data.description);
    const quotes = (data.quotes ?? []) as Array<{ text: string }>;
    if (quotes.length) lines.push('', '## Frases', '', ...quotes.map(quote => `- ${quote.text}`));
    return { text: `${lines.join('\n')}\n`, title, revision };
  }
  if (kind === 'note') {
    const note = await db.notes.get(id);
    if (!note) return null;
    if (type === 'text/plain') return { text: note.text };
    return { text: note.richHtml ? htmlToMarkdown(note.richHtml) : note.text };
  }
  if (kind === 'play') {
    const told = await gameMarkdown(id);
    return told && (type === 'text/markdown' || type === 'text/plain') ? { text: told.text, title: told.title, revision: contentStamp(told.text) } : null;
  }
  if (kind === 'rehearsal') {
    const told = await rehearsalMarkdown(id);
    return told && (type === 'text/markdown' || type === 'text/plain') ? { text: told.text, title: told.title, revision: contentStamp(told.text) } : null;
  }
  if (kind === 'world' || kind === 'relief' || (kind === 'map' && type === 'place/relief')) return (await import('./reliefs')).reliefMaterial(kind as 'world' | 'relief' | 'map', id, type);
  if (kind === 'map') {
    const map = await db.worldMaps.get(id);
    const base64 = type === 'image/png' ? await dataUrlToPngBase64(map?.backgroundImage, 8192) : null;
    return base64 ? { base64, title: map!.title } : null;
  }
  return null;
}
