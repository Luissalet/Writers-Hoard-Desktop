// The book as somebody goes through it: its scenes, one after another, with the
// same paragraph numbers every anchor of the manuscript uses. Pure.
import { readManuscriptText } from '@/engines/writings/voice/manuscriptText';
import { numberedInOrder } from '@/engines/writings/chapterOrder';
import { MAIN_MANUSCRIPT, writingManuscriptId } from '@/engines/writings/manuscripts';
import { hashText } from '@/services/betaReading/text';
import type { Writing } from '@/types';

export interface StoryParagraph { index: number; text: string }

export interface StoryScene {
  /** `<writingId>#<n>`, n from 0 inside its chapter. */
  id: string;
  writingId: string;
  chapter: number | null;
  /** The chapter's title. */
  title: string;
  /** Place in the book, from 0. */
  order: number;
  n: number;
  /** The chapter's first scene, one after a break the author put, or one cut here because the stretch was too long. */
  opens: 'chapter' | 'break' | 'cut';
  paragraphs: StoryParagraph[];
  words: number;
  /** Changes when, and only when, its words do. */
  hash: string;
}
export interface StoryBook { scenes: StoryScene[] }
export interface BookChapter { writingId: string; chapter: number | null; title: string; html: string }

export interface SceneOptions {
  /** A stretch without breaks longer than this is read in parts. */
  maxWords?: number;
}

const MAX_WORDS = 1500, TINY = 40;
const EMPTY_PARAGRAPH = /<p(?:\s[^>]*)?>(?:\s|&nbsp;|\u00a0|<br\s*\/?>)*<\/p>/gi;
/** «***», «* * *», «#», «⁂», a rule of dashes: a break typed by hand. */
const SEPARATOR = /^(?:[*·•~#⁂✦❦❧◆◇●○§_=+.\s]{1,15}|[—–-]{1,10}|[—–-]\s?[*·•~#]\s?[—–-])$/u;
/** A number alone on its line opens a scene and stays in it. */
const NUMBERED = /^(?:\d{1,3}|[IVXLC]{1,6})\.?$/u;
const SPOKEN = /^\s*(?:[—―–-]|[“"«»])/u;

export const countStoryWords = (text: string): number => text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)?.length ?? 0;
const wordsIn = (list: readonly StoryParagraph[]) => list.reduce((sum, { text }) => sum + countStoryWords(text), 0);

/** Paragraphs of a chapter and where the author changes scene. */
function readChapterScenes(html: string): StoryParagraph[][] {
  const empty = html.match(EMPTY_PARAGRAPH)?.length ?? 0, all = html.match(/<p[\s>]/gi)?.length ?? 0;
  // An empty line is a change of scene unless the whole chapter is written with them.
  const marked = empty && empty <= Math.max(4, all * 0.12) ? html.replace(EMPTY_PARAGRAPH, '<hr>') : html;
  const { text, breaks } = readManuscriptText(marked);
  const opens = new Set(breaks), scenes: StoryParagraph[][] = [];
  let current: StoryParagraph[] = [];
  const close = () => { if (current.length) scenes.push(current); current = []; };
  text.split(/\n+/).forEach((raw, index) => {
    const line = raw.trim();
    if (opens.has(index)) close();
    if (!line) return;
    if (SEPARATOR.test(line)) { close(); return; }
    if (NUMBERED.test(line)) close();
    current.push({ index, text: raw });
  });
  close();
  for (let i = 0; i < scenes.length && scenes.length > 1;) {
    if (wordsIn(scenes[i]) >= TINY) { i++; continue; }
    if (i + 1 < scenes.length) scenes[i + 1] = [...scenes[i], ...scenes[i + 1]];
    else scenes[i - 1] = [...scenes[i - 1], ...scenes[i]];
    scenes.splice(i, 1);
  }
  return scenes;
}

/**
 * Cut a long stretch in parts. Each cut is chosen by the words around it and not
 * by counting from the start, so editing one part leaves the others as they were.
 */
function cutLong(paragraphs: StoryParagraph[], max: number): StoryParagraph[][] {
  const parts: StoryParagraph[][] = [];
  let rest = paragraphs;
  for (let left = wordsIn(rest); left > max * 1.25 && rest.length > 1;) {
    let count = 0, at = -1, best = '';
    for (let i = 0; i < rest.length - 1; i++) {
      count += countStoryWords(rest[i].text);
      if (count > Math.min(max * 1.2, left - max * 0.35) && at > 0) break;
      if (count < max * 0.6) continue;
      const next = rest[i + 1].text, rank = `${SPOKEN.test(next) ? 1 : 0}${hashText(next)}`;
      if (at < 0 || rank < best) { at = i + 1; best = rank; }
    }
    if (at <= 0) break;
    parts.push(rest.slice(0, at));
    rest = rest.slice(at);
    left = wordsIn(rest);
  }
  return [...parts, rest];
}

/** The book's scenes. `chapters` come in reading order. */
export function readBook(chapters: readonly BookChapter[], { maxWords = MAX_WORDS }: SceneOptions = {}): StoryBook {
  const scenes: StoryScene[] = [];
  for (const { writingId, chapter, title, html } of chapters) {
    let n = 0;
    readChapterScenes(html).forEach((stretch, index) => cutLong(stretch, maxWords).forEach((paragraphs, part) => {
      scenes.push({
        id: `${writingId}#${n}`, writingId, chapter, title, order: scenes.length, n: n++, opens: part ? 'cut' : index ? 'break' : 'chapter',
        paragraphs, words: wordsIn(paragraphs), hash: hashText(paragraphs.map(({ text }) => text.replace(/\s+/g, ' ').trim()).join('\n')),
      });
    }));
  }
  return { scenes };
}

/** The numbered chapters of a manuscript in reading order; ideas without a number and what is held back are not in the book. */
export function bookChapters(writings: readonly Pick<Writing, 'id' | 'title' | 'content' | 'chapter' | 'kicker' | 'heldBack' | 'manuscriptId'>[], manuscriptId: string = MAIN_MANUSCRIPT): BookChapter[] {
  return numberedInOrder(writings.filter((row) => !row.heldBack && writingManuscriptId(row) === manuscriptId))
    .map((row) => ({ writingId: row.id, chapter: row.chapter, title: row.title, html: row.content ?? '' }));
}
