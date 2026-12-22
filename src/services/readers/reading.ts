// One reader reads one scene. What reaches this file is the book up to that
// scene and their own notes: the rest of the book is not passed in, so there is
// nothing here that could tell it.
import type { Giveaway, StoryPast } from '@/services/upTo';
import { look } from './eye';
import { mindAfter, readerHash, recall as recallNow, recallText } from './memory';
import { mentions } from './names';
import { NOTE_SCHEMA, parseNote } from './note';
import { promptWords, retryMessages, sceneMessages, type ChatMessage } from './prompt';
import { overlap, topicOf } from './topic';
import type { Reader, ReadingEntry, ReadingLocale, Recall } from './types';

export interface ModelAnswer { text: string; model: string }
export type AskModel = (messages: ChatMessage[], options: { schema?: Record<string, unknown>; maxTokens: number; signal?: AbortSignal }) => Promise<ModelAnswer>;
/** What a text gives away of what comes after this scene. */
export type LeakCheck = (text: string, known: readonly string[]) => Giveaway[];

export interface SceneReading {
  reader: Reader;
  /** The book up to the end of the scene. */
  past: StoryPast;
  /** Their notes on what comes before it, in order. */
  previous: readonly ReadingEntry[];
  /** What they noted when the scene said something else. */
  before?: ReadingEntry;
  leaks: LeakCheck;
}
export interface ReadingOptions { locale: ReadingLocale; signal?: AbortSignal; machine?: (text: string) => boolean; now?: () => number; newId?: () => string }
export interface ReadScene { entry: ReadingEntry; calls: number; dropped: number; leaked: string[] }

const TRIES = 2;
const certain = (list: readonly Giveaway[]) => list.filter((item) => item.certain).map(({ text }) => text);

/** The model answered twice with something that is not a note. */
export class UnreadableNote extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) { super(problems[0] ?? 'unreadable_note'); this.name = 'UnreadableNote'; this.problems = problems; }
}
/** Something of a later page was about to reach a reader. Never sent. */
export class LeakedPage extends Error {
  readonly found: readonly string[];
  constructor(found: readonly string[]) { super(`later_page: ${found.join(', ')}`); this.name = 'LeakedPage'; this.found = found; }
}

/** What they remember, without anything that belongs to a later page. */
function safeRecall(value: Recall, leaks: (text: string) => string[]): Recall {
  if (!recallText(value).some((text) => leaks(text).length)) return value;
  const fine = (...texts: string[]) => !texts.some((text) => leaks(text).length);
  return {
    people: value.people.filter(({ name, text }) => fine(name, text)), mixed: value.mixed.filter(({ names, texts }) => fine(...names, ...texts)), events: value.events.filter(({ text }) => fine(text)),
    questions: value.questions.filter(({ text }) => fine(text)), guesses: value.guesses.filter(({ text }) => fine(text)), distrusts: value.distrusts.filter((name) => fine(name)), forgotten: value.forgotten.filter((name) => fine(name)),
  };
}

const numberOf = (id: string) => Number(id.slice(1)) || 0;

export async function readScene({ reader, past, previous, before, leaks }: SceneReading, ask: AskModel, options: ReadingOptions): Promise<ReadScene> {
  const { locale, signal, machine, now = Date.now, newId = () => `${reader.id}:${now().toString(36)}:${Math.random().toString(36).slice(2, 8)}` } = options;
  const scene = past.scenes.at(-1)!, text = scene.paragraphs.map((row) => row.text).join('\n');
  const words = promptWords(reader, locale), gives = (said: string) => certain(leaks(said, words));

  const mind = mindAfter(previous);
  const recall = safeRecall(recallNow(reader, mind, text), gives);
  const people = mind.people.map(({ name }) => name);
  const { seen, skipped } = look(reader, scene.paragraphs, previous.slice(-2).map(({ note }) => note.pull), (line) => people.some((name) => mentions(line, name)));
  const messages = sceneMessages(reader, { title: scene.title, opens: scene.n === 0, first: scene.order === 0, seen }, recall, locale);
  const found = gives(messages.at(-1)!.content);
  if (found.length) throw new LeakedPage(found);

  let next = Math.max(0, ...[...previous, ...(before ? [before] : [])].flatMap(({ note }) => [...note.questions, ...note.guesses].map(({ id }) => numberOf(id)))) + 1;
  let turn: ChatMessage[] = messages, last: ReturnType<typeof parseNote> | null = null, model = '', calls = 0, dropped = 0;
  const leaked: string[] = [];
  for (let i = 0; i < TRIES; i++) {
    signal?.throwIfAborted();
    const answer = await ask(turn, { schema: NOTE_SCHEMA, maxTokens: 1800, signal });
    calls++;
    model = answer.model;
    const parsed = parseNote(answer.text, { seen, recall, slid: skipped, nextId: (kind) => `${kind}${next++}`, leaks: gives, machine, locale });
    dropped += parsed.dropped;
    leaked.push(...parsed.leaked);
    if (parsed.note || !last?.note) last = parsed;
    if (parsed.note && !parsed.problems.length) break;
    turn = retryMessages(messages, answer.text, parsed.problems, locale);
  }
  const note = last?.note;
  if (!note) throw new UnreadableNote(last?.problems ?? []);
  // The same doubt in the new version of a scene is the same doubt: later notes go on pointing to it.
  if (before) for (const kind of ['questions', 'guesses'] as const) for (const row of note[kind]) {
    const same = before.note[kind].find((old) => !note[kind].some(({ id }) => id === old.id) && overlap(topicOf(old.text), topicOf(row.text)) >= 0.5);
    if (same) row.id = same.id;
  }
  return {
    entry: {
      id: newId(), projectId: reader.projectId, manuscriptId: reader.manuscriptId, readerId: reader.id, writingId: scene.writingId, sceneId: scene.id, sceneHash: scene.hash, order: scene.order,
      at: scene.paragraphs.map(({ index }) => index), words: scene.words, names: [...new Set([...people, ...note.people.map(({ name }) => name)])].filter((name) => mentions(text, name)),
      recall, note, readerHash: readerHash(reader), model, readAt: now(), ...(before ? { before: before.id } : {}),
    },
    calls, dropped, leaked,
  };
}
