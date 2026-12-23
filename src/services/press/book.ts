// The manuscript and its settings, put together as a book the press can set.
import { db } from '@/db';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { manuscriptProject, selectManuscriptWritings } from '@/engines/writings/manuscripts';
import { chapterOf, wordsOf } from '@/engines/writings/press/manuscript';
import type { BlockAdjust, PressBook, ProofFinding } from '@/engines/writings/press/types';
import { proofWords } from '@/engines/writings/press/wording';
import { projectWritingHtml } from '@/engines/writings/revisionProjection';
import { listEraRows } from '@/services/worldEras/store';
import type { Project, Writing } from '@/types';
import { DEFAULT_PRESS, normalizePress, pictureKey, wordsKey, type PressSettings } from './settings';

const PICTURE = /^data:image\/(?:png|jpe?g|gif|webp);base64,/i;

export interface PressScope { projectId: string; eraId?: string; manuscriptId: string }
export interface PressManuscript { project: Project; rows: Writing[]; /** The titles of the chapters left out because they are still ideas, in order. */ ideas?: string[]; settings: PressSettings; map?: { src: string; title: string } }

/** The chapters that go in the book, in order; ideas and pieces held back stay out. */
export async function loadManuscript(scope: PressScope): Promise<PressManuscript> {
  const [stored, writings] = await Promise.all([
    db.projects.get(scope.projectId),
    scope.eraId ? listEraRows<Writing>({ projectId: scope.projectId, eraId: scope.eraId }, 'writings') : db.writings.where('projectId').equals(scope.projectId).toArray(),
  ]);
  if (!stored) throw Error('The project no longer exists.');
  const selection = { kind: 'manuscript' as const, id: scope.manuscriptId };
  const all = selectManuscriptWritings(writings, selection).filter(row => !row.heldBack).sort(compareManuscriptOrder), rows = all.filter(row => row.status !== 'idea');
  const ideas = all.filter(row => row.status === 'idea' && row.chapter !== undefined).map(row => row.title);
  const settings = normalizePress(stored.press?.[scope.manuscriptId] ?? DEFAULT_PRESS), map = settings.map && await db.worldMaps.get(settings.map.id);
  return { project: manuscriptProject(stored, selection, scope.eraId), rows, ideas, settings, ...(map?.projectId === scope.projectId && map.backgroundImage && PICTURE.test(map.backgroundImage) ? { map: { src: map.backgroundImage, title: map.title } } : {}) };
}

const COMMON = { es: /\b(?:que|los|las|una|con|por|para|pero|había|como)\b/giu, en: /\b(?:the|and|that|with|was|had|for|from|but|his|her)\b/giu };
/** The language the manuscript is written in, from its commonest words. */
export function languageOf(rows: readonly Pick<Writing, 'content'>[]): 'es' | 'en' {
  const sample = rows.slice(0, 6).map(row => row.content.replace(/<[^>]+>/g, ' ').slice(0, 6000)).join(' ');
  return (sample.match(COMMON.en)?.length ?? 0) > (sample.match(COMMON.es)?.length ?? 0) ? 'en' : 'es';
}

export function buildBook({ project, rows, settings, map }: PressManuscript, purpose: 'screen' | 'print' = 'screen'): PressBook {
  const language = settings.language ?? languageOf(rows), pictures = project.readerPresentation?.chapters ?? {};
  const chapters = rows.map(row => {
    const picture = settings.chapterImages ? pictures[row.id]?.image : undefined;
    return chapterOf({ id: row.id, title: row.title, html: projectWritingHtml(row.content), number: row.chapter, kicker: row.kicker, image: picture && PICTURE.test(picture) ? picture : undefined });
  });
  // A part or a prologue takes a place in the order, not a number: the chapters after it count on.
  let named = 0;
  chapters.forEach((chapter, i) => {
    if (chapter.number !== undefined) chapter.number -= named;
    else if (rows[i].kicker?.trim() && (rows[i].chapter ?? 0) >= 1 && rows.filter(row => row.chapter === rows[i].chapter).length === 1) named += 1;
  });
  if (settings.pictures) for (const chapter of chapters) for (const block of chapter.blocks) { const fit = block.t === 'image' && block.src && settings.pictures[pictureKey(block.src)]; if (fit) { block.fit = fit; delete block.width; } }
  if (map && settings.map) chapters.unshift({ id: 'map', kind: 'map', image: { src: map.src, alt: map.title }, ...(settings.map.spread ? { spread: true } : {}), blocks: [] });
  const adjust: Record<string, BlockAdjust> = {};
  if (settings.adjust) for (const chapter of chapters) for (const block of chapter.blocks) if (block.t === 'p' && block.id) { const kept = settings.adjust[wordsKey(settings.design, block)]; if (kept) adjust[block.id] = kept; }
  const { picture: withPicture = true, ...cover } = settings.cover ?? {};
  const options: Record<string, unknown> = {
    trim: settings.trim, size: settings.size, leading: settings.leading, open: settings.open, 'drop-cap': settings.dropCap === undefined ? undefined : settings.dropCap ? 3 : 0,
    scene: settings.scene, running: settings.running, notes: settings.notes ?? (project.footnotePlacement === 'book' ? 'end' : undefined),
  };
  return {
    v: 1, title: project.title.trim() || '—', ...(settings.subtitle ? { subtitle: settings.subtitle } : {}), ...(project.author?.trim() ? { author: project.author.trim() } : {}),
    lang: language, design: settings.design, options: Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)),
    front: { 'half-title': settings.halfTitle ?? true, 'title-page': settings.titlePage ?? true, contents: settings.contents ?? (chapters.some(c => c.title) ? 'front' : 'none') },
    ...(settings.dedication ? { dedication: settings.dedication } : {}), ...(settings.epigraph ? { epigraph: settings.epigraph } : {}), ...(settings.imprint ? { imprint: settings.imprint } : {}),
    ...(settings.colophon ? { colophon: settings.colophon } : {}),
    cover: { ...cover, ...(withPicture && project.coverImage && PICTURE.test(project.coverImage) ? { image: { src: project.coverImage } } : {}), ...(cover.back || !project.blurb?.trim() ? {} : { back: project.blurb.trim() }) },
    chapters, adjust, print: purpose === 'print' ? { bleed: 3, marks: true, black: 'k' } : { bleed: 0, marks: false, black: 'gray' },
  };
}

/** The pictures of a book, in order, each with its key. */
export function picturesOf(book: PressBook): { key: string; src: string; block: string }[] {
  const seen = new Map<string, { key: string; src: string; block: string }>();
  for (const chapter of book.chapters) for (const block of chapter.blocks) if (block.t === 'image' && block.src) { const key = pictureKey(block.src); if (!seen.has(key)) seen.set(key, { key, src: block.src, block: block.id ?? '' }); }
  return [...seen.values()];
}

/** The marks in the text itself, chapter by chapter. */
export function wordingProofs(rows: readonly Writing[], language: string): ProofFinding[] {
  return rows.flatMap(row => wordsOf(projectWritingHtml(row.content), row.id).flatMap(({ block, text, breaks }) => {
    if (!breaks) return proofWords(text, language, block);
    // Read with its line ends, and measured again without them.
    const lines = [0, ...breaks].map((from, i) => text.slice(from, breaks[i])).join('\n');
    return proofWords(lines, language, block).map(f => ({ ...f, text: f.text.replace(/\n/g, ' '), ...(f.fix ? { fix: { ...f.fix, at: f.fix.at - breaks.filter((at, i) => at + i < f.fix!.at).length } } : {}) }));
  }));
}

/** `<writing id>:<n>` back to the chapter it is in. */
export const chapterIdOf = (block: string): string => block.slice(0, block.indexOf(':') < 0 ? undefined : block.indexOf(':'));

/** The nudges of a composed book, kept by the words of each paragraph. */
export function keepAdjust(book: PressBook, adjust: Record<string, BlockAdjust>): Record<string, BlockAdjust> {
  const out: Record<string, BlockAdjust> = {};
  for (const chapter of book.chapters) for (const block of chapter.blocks) if (block.id && adjust[block.id]) out[wordsKey(book.design, block)] = adjust[block.id];
  return out;
}
