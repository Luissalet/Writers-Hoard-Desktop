// The translated book as chapters any exporter of the app takes: alone, or
// with the original beside it or under each paragraph. Nothing is stored.
import { composePublishingDocument, type PublishingDocument } from '@/engines/writings/publishingDocument';
import { projectWritingHtml } from '@/engines/writings/revisionProjection';
import type { Writing } from '@/types';
import { countWords } from '@/utils/text';
import type { Book, BookChapter } from './book';
import { baseOf } from './languages';
import { renderBlocks, type RenderedChapter } from './source';

export const EDITIONS = ['translation', 'side', 'under'] as const;
export type Edition = (typeof EDITIONS)[number];
export const EDITION_FORMATS = ['epub', 'docx', 'pdf', 'html', 'markdown'] as const;
export type EditionFormat = (typeof EDITION_FORMATS)[number];

const WORDS: Record<string, { chapter: string; notes: string; contents: string; words: string; untitled: string }> = {
  en: { chapter: 'Chapter', notes: 'Notes', contents: 'Contents', words: 'words', untitled: 'Untitled' }, es: { chapter: 'Capítulo', notes: 'Notas', contents: 'Índice', words: 'palabras', untitled: 'Sin título' },
  fr: { chapter: 'Chapitre', notes: 'Notes', contents: 'Table des matières', words: 'mots', untitled: 'Sans titre' }, de: { chapter: 'Kapitel', notes: 'Anmerkungen', contents: 'Inhalt', words: 'Wörter', untitled: 'Ohne Titel' },
  it: { chapter: 'Capitolo', notes: 'Note', contents: 'Indice', words: 'parole', untitled: 'Senza titolo' }, pt: { chapter: 'Capítulo', notes: 'Notas', contents: 'Índice', words: 'palavras', untitled: 'Sem título' },
  ca: { chapter: 'Capítol', notes: 'Notes', contents: 'Índex', words: 'paraules', untitled: 'Sense títol' }, gl: { chapter: 'Capítulo', notes: 'Notas', contents: 'Índice', words: 'palabras', untitled: 'Sen título' },
  nl: { chapter: 'Hoofdstuk', notes: 'Noten', contents: 'Inhoud', words: 'woorden', untitled: 'Zonder titel' }, pl: { chapter: 'Rozdział', notes: 'Przypisy', contents: 'Spis treści', words: 'słów', untitled: 'Bez tytułu' },
};

/** A chapter in the other language. A sentence with no translation keeps its original, so nothing goes missing unseen. */
export function renderChapter(book: Pick<Book, 'translation'>, chapter: Pick<BookChapter, 'writing' | 'cells'>): RenderedChapter & { untranslated: number } {
  const cells = new Map(chapter.cells.filter((c) => c.state !== 'gone').map((c) => [`${c.block}:${c.at}`, c]));
  let untranslated = 0;
  const rendered = renderBlocks(chapter.writing, book.translation.source, book.translation.target, (block, at) => {
    const segment = cells.get(`${block}:${at}`)?.segment;
    if (segment?.target) return segment.target;
    if (segment?.joined) return undefined;
    untranslated++;
    return null;
  });
  return { ...rendered, untranslated };
}

const GREY = '#6a6a66';
/** Both texts paragraph by paragraph. The two trees have the same shape: only the words changed. */
function bilingual(original: string, translated: string, edition: 'side' | 'under', source: string, target: string): string {
  const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;
  const a = parse(original), b = parse(translated), doc = b.ownerDocument, out = doc.createElement('div');
  let table: Element | null = null;
  [...b.children].forEach((right, i) => {
    const left = a.children[i];
    if (!left || !/[\p{L}\p{N}]/u.test(right.textContent ?? '')) { table = null; out.appendChild(right.cloneNode(true)); return; }
    // The notes are printed once, from the translation.
    const own = left.cloneNode(true) as Element, other = right.cloneNode(true) as Element;
    for (const mark of own.querySelectorAll('sup[data-footnote-id]')) mark.remove();
    own.setAttribute('lang', source); other.setAttribute('lang', target);
    if (edition === 'side') {
      if (!table) { const made = doc.createElement('table'); made.setAttribute('data-wh-bilingual', 'true'); table = made.appendChild(doc.createElement('tbody')); out.appendChild(made); }
      const row = table.appendChild(doc.createElement('tr'));
      row.appendChild(doc.createElement('td')).appendChild(own);
      row.appendChild(doc.createElement('td')).appendChild(other);
      return;
    }
    out.appendChild(other);
    for (const block of own.matches('p,h1,h2,h3,h4,h5,h6') ? [own] : [...own.querySelectorAll('p,h1,h2,h3,h4,h5,h6')]) {
      const small = doc.createElement('span');
      small.setAttribute('data-wh-color', GREY); small.setAttribute('data-wh-size', '9.5');
      small.append(...block.childNodes); block.append(small);
      block.setAttribute('data-wh-first-line-indent', '0');
    }
    out.appendChild(own);
  });
  return out.innerHTML;
}

export interface EditionOptions { edition?: Edition; writingIds?: readonly string[] }
export interface EditionDocument { document: PublishingDocument; chapters: number; untranslated: number; filename: string }

export function composeEdition(book: Book, options: EditionOptions = {}): EditionDocument {
  const { translation, project } = book, edition = options.edition ?? 'translation', words = WORDS[baseOf(translation.target)] ?? WORDS.en;
  let untranslated = 0;
  const writings = book.chapters.filter((c) => (!options.writingIds || options.writingIds.includes(c.writing.id)) && c.cells.some((x) => x.segment?.target)).map((chapter): Writing => {
    const done = renderChapter(book, chapter), { writing } = chapter;
    untranslated += done.untranslated;
    const content = edition === 'translation' ? done.html : bilingual(projectWritingHtml(writing.content), done.html, edition, translation.source, translation.target);
    return { ...writing, title: edition === 'translation' || done.title === writing.title ? done.title : `${writing.title} / ${done.title}`, ...(done.kicker ? { kicker: done.kicker } : {}), content, wordCount: countWords(content), synopsis: undefined, evidenceDraft: undefined };
  });
  const title = translation.title || project.title;
  const document = composePublishingDocument(writings, {
    identifier: `urn:writers-hoard:${encodeURIComponent(project.id)}:${encodeURIComponent(translation.id)}`, projectTitle: edition === 'translation' || title === project.title ? title : `${project.title} / ${title}`,
    author: project.author, ...(translation.blurb ? { blurb: { title, text: translation.blurb } } : {}), includeTitlePage: !options.writingIds || writings.length > 1, includeToc: writings.length > 1, tocTitle: words.contents, includeSynopsis: false,
    chapterLabel: words.chapter, untitledLabel: words.untitled, wordLabel: words.words, notesLabel: words.notes, footnoteStyle: project.footnoteStyle, footnotePlacement: project.footnotePlacement, locale: translation.target, includeInlineImages: true,
  });
  const only = options.writingIds?.length === 1 && writings.length === 1 ? writings[0].title : title;
  return { document, chapters: writings.length, untranslated, filename: `${only.replace(/[<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim() || 'book'} (${translation.target})` };
}

export const EDITION_MIME: Record<EditionFormat, string> = {
  epub: 'application/epub+zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pdf: 'application/pdf', html: 'text/html', markdown: 'text/markdown',
};
export async function encodeEdition(document: PublishingDocument, format: EditionFormat, signal?: AbortSignal): Promise<Uint8Array> {
  const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
  if (format === 'epub') return bytes(await (await import('@/engines/writings/publishingEpub')).buildPublishingEpub(document));
  if (format === 'docx') return bytes(await (await import('@/engines/writings/publishingDocx')).buildPublishingDocx(document));
  if (format === 'pdf') return (await (await import('@/engines/writings/pdf/publishingPdf')).renderPublishingPdf(document, { signal })).bytes;
  const { renderPublishingHtml, renderPublishingMarkdown } = await import('@/engines/writings/manuscriptExport');
  return new TextEncoder().encode(format === 'html' ? renderPublishingHtml(document) : renderPublishingMarkdown(document));
}
export const extensionOf = (format: EditionFormat): string => format === 'markdown' ? 'md' : format;
