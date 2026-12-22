// What one thing looks like, in the family's blocks. Pictures travel as data
// URLs; the main process keeps them as files and serves them.

import { db } from '@/db';
import { htmlToMarkdown } from '@/engines/writings/manuscriptExport';
import { projectWritingHtml } from '@/engines/writings/revisionProjection';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { isAliasField, readAliases } from '@/services/codexReference/aliases';
import type { CodexEntry } from '@/types';
import { gameMarkdown, headOf } from '@/engines/play/family';
import { readingOf } from '@/services/readers/share';
import { rehearsalMarkdown } from '@/services/rehearsal/family';
import { characterRelations } from './character';
import { both, fieldLabel, getCodexTypeLabel, STATUS_LABEL, type Both } from './labels';

export type PreviewBlock = Record<string, unknown> & { as: string };
const MAX_TEXT = 6000;
const text = (value: string, format: 'plain' | 'markdown' = 'markdown'): PreviewBlock => ({ as: 'text', text: value.slice(0, MAX_TEXT), format, truncated: value.length > MAX_TEXT });
const facts = (items: Array<[Both, string | number | undefined | null]>): PreviewBlock | null => {
  const rows = items.filter(([, value]) => value !== undefined && value !== null && String(value).trim()).slice(0, 12).map(([label, value]) => ({ label, value: String(value).slice(0, 300) }));
  return rows.length ? { as: 'facts', items: rows } : null;
};
const picture = (data: string | undefined, alt: string): PreviewBlock | null => data?.startsWith('data:image/') ? { as: 'image', data, alt } : null;

async function codexBlocks(entry: CodexEntry): Promise<PreviewBlock[]> {
  const linked = await db.inspirationImages.where('linkedEntryIds').equals(entry.id).limit(12).toArray();
  const rows = Object.entries(entry.fields ?? {}).filter(([key, value]) => !isAliasField(key) && typeof value === 'string' && value.trim());
  const aliases = readAliases(entry.fields);
  const relations = entry.type === 'character' ? await characterRelations(entry) : [];
  const body = entry.content ? htmlToMarkdown(entry.content).trim() : '';
  const more = linked.filter(image => (image.thumbnailData || image.imageData)?.startsWith('data:image/'));
  return [
    picture(entry.avatar || entry.avatarOriginal, entry.title),
    body ? text(body) : null,
    facts([
      [both('Tipo', 'Type'), entry.type === 'character' || entry.type === 'location' ? undefined : getCodexTypeLabel(entry.type)],
      [both('También', 'Also known as'), aliases.join(', ')],
      ...rows.map(([key, value]): [Both, string] => [fieldLabel(key), value]),
      [both('Relaciones', 'Relationships'), relations.map(row => row.label ? `${row.name} (${row.label})` : row.name).join(', ')],
      [both('Habla', 'Speech'), entry.voice?.description],
    ]),
    more.length ? { as: 'gallery', images: more.map(image => ({ data: image.thumbnailData || image.imageData, alt: image.name || image.notes || entry.title })), total: more.length } : null,
  ].filter((block): block is PreviewBlock => !!block);
}

export async function familyPreview(kind: string, id: string): Promise<{ title: string; blocks: PreviewBlock[] } | null> {
  if (kind === 'writing' || kind === 'chapter') {
    const row = await db.writings.get(id);
    if (!row) return null;
    const markdown = htmlToMarkdown(projectWritingHtml(row.content)).trim();
    const info = facts([[both('Capítulo', 'Chapter'), row.kicker || row.chapter], [both('Palabras', 'Words'), row.wordCount.toLocaleString('es-ES')], [both('Estado', 'Status'), STATUS_LABEL[row.status]], [both('Sinopsis', 'Synopsis'), row.synopsis]]);
    return { title: row.title, blocks: [markdown ? text(markdown) : null, info].filter((block): block is PreviewBlock => !!block) };
  }
  if (kind === 'character' || kind === 'place' || kind === 'codex') {
    const entry = await db.codexEntries.get(id);
    return entry ? { title: entry.title, blocks: await codexBlocks(entry) } : null;
  }
  if (kind === 'note') {
    const note = await db.notes.get(id);
    if (!note) return null;
    return { title: note.title ?? '', blocks: [picture(note.cover, note.title ?? ''), text(note.richHtml ? htmlToMarkdown(note.richHtml).trim() : note.text, note.richHtml ? 'markdown' : 'plain')].filter((block): block is PreviewBlock => !!block) };
  }
  if (kind === 'play') {
    const [game, told] = [await db.playGames.get(id), await gameMarkdown(id)];
    if (!game || !told) return null;
    const head = await headOf(game);
    return { title: game.title, blocks: [text(told.last, 'plain'), facts([[both('Eres', 'You are'), game.adventure.hero.name], [both('Empieza', 'Starts'), game.momentLabel], [both('Página', 'Page'), head?.n], [both('Final', 'Ending'), head?.state.over?.title]])].filter((block): block is PreviewBlock => !!block) };
  }
  if (kind === 'rehearsal') {
    const [row, told] = [await db.rehearsals.get(id), await rehearsalMarkdown(id)];
    if (!row || !told) return null;
    const chapter = await db.writings.get(row.writingId);
    return { title: row.title, blocks: [told.scene ? text(told.scene) : text(row.setup.opening, 'plain'), facts([[both('Capítulo', 'Chapter'), chapter?.title], [both('Dónde', 'Where'), row.setup.place], [both('Quién está', 'Who is there'), row.setup.roles.map(role => role.name).join(', ')], [both('Tomas', 'Takes'), row.takes.length]])].filter((block): block is PreviewBlock => !!block) };
  }
  if (kind === 'world' || kind === 'relief') return (await import('./reliefs')).reliefPreview(kind, id);
  if (kind === 'map') {
    const map = await db.worldMaps.get(id);
    if (!map) return null;
    const pins = await db.mapPins.where('mapId').equals(id).toArray();
    return { title: map.title, blocks: [picture(map.backgroundImage, map.title), facts([[both('Ancho', 'Width'), map.widthKm ? `${map.widthKm.toLocaleString('es-ES')} km` : undefined], [both('Lugares', 'Places'), pins.map(pin => pin.name).filter(Boolean).slice(0, 12).join(', ')]])].filter((block): block is PreviewBlock => !!block) };
  }
  if (kind === 'reading') {
    const read = await readingOf(id);
    return read && { title: read.title, blocks: [text(read.text)] };
  }
  if (kind === 'translation') {
    if (!await db.translations.get(id)) return null;
    const [{ loadBook }, { renderChapter }, { progressOf, sumProgress }, { languageName }] = await Promise.all([import('@/services/translation/store'), import('@/services/translation/edition'), import('@/services/translation/book'), import('@/services/translation/languages')]);
    const book = await loadBook(id), begun = book.chapters.filter(chapter => chapter.cells.some(cell => cell.segment?.target)), all = sumProgress(book.chapters.map(chapter => progressOf(chapter.cells)));
    const first = begun[0] && renderChapter(book, begun[0]);
    return {
      title: book.translation.title || book.project.title,
      blocks: [
        first ? text(`## ${first.title}\n\n${htmlToMarkdown(first.html).trim()}`) : null,
        facts([[both('Lengua', 'Language'), languageName(book.translation.target, 'es')], [both('Original', 'Original'), book.project.title], [both('Capítulos', 'Chapters'), `${begun.length} de ${book.chapters.length}`], [both('Frases', 'Sentences'), `${(all.total - all.empty).toLocaleString('es-ES')} de ${all.total.toLocaleString('es-ES')}`], [both('Por decidir', 'To decide'), all.offers + all.doubts + all.stale || undefined]]),
      ].filter((block): block is PreviewBlock => !!block),
    };
  }
  if (kind === 'project') {
    const project = await db.projects.get(id);
    if (!project) return null;
    const rows = (await db.writings.where('projectId').equals(id).toArray()).filter(row => row.status !== 'idea').sort(compareManuscriptOrder);
    return {
      title: project.title,
      blocks: [
        picture(project.coverImage, project.title),
        project.blurb || project.description ? text(project.blurb || project.description, 'plain') : null,
        rows.length ? { as: 'table', columns: ['', 'Capítulo', 'Palabras', 'Estado'], rows: rows.slice(0, 50).map(row => [row.kicker || (row.chapter ?? ''), row.title, row.wordCount, STATUS_LABEL[row.status] ?? '']), total: rows.length } : null,
        facts([[both('Autor', 'Author'), project.author], [both('Palabras', 'Words'), rows.reduce((sum, row) => sum + row.wordCount, 0).toLocaleString('es-ES')]]),
      ].filter((block): block is PreviewBlock => !!block),
    };
  }
  return null;
}
