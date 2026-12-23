// What is left of a book in somebody's head. A reader's mind is worked out from
// the notes they wrote, scene by scene, and wears away with the words read
// since. What has faded is not in what the model is told: forgetting is not
// acted, it happens.
import { hashText } from '@/services/betaReading/text';
import { alikeNames, foldName, mentions, sameName } from './names';
import { overlap, topicOf } from './topic';
import type { Reader, ReaderTraits, ReadingEntry, Recall } from './types';

/** Words read until a thing met once is a third of what it was, by memory. */
const SPAN = [0, 2_500, 6_000, 14_000, 30_000, 80_000] as const;
/** How many things they can hold at once. */
const ROOM = [0, 10, 15, 21, 30, 42] as const;
const CLEAR = 0.6, FAINT = 0.3;
/** Somebody met this often is not taken for another. */
const FAMILIAR = 5;

interface Trace { text: string; weight: number; at: number }
export interface MindPerson { name: string; traces: Trace[]; times: number; last: number; distrusted?: boolean }
export interface Mind {
  /** Words read so far. */
  clock: number;
  people: MindPerson[];
  events: Trace[];
  questions: Array<{ id: string; text: string; at: number }>;
  guesses: Array<{ id: string; text: string; sure: 1 | 2 | 3; at: number }>;
}

type Read = Pick<ReadingEntry, 'words' | 'names' | 'note'>;

/** Everything they have taken in, before any of it fades. `entries` in reading order. */
export function mindAfter(entries: readonly Read[]): Mind {
  const mind: Mind = { clock: 0, people: [], events: [], questions: [], guesses: [] };
  const person = (name: string): MindPerson => {
    const known = mind.people.find((row) => sameName(row.name, name));
    if (known) { if (name.length > known.name.length && foldName(name).includes(foldName(known.name))) known.name = name; return known; }
    const fresh: MindPerson = { name, traces: [], times: 0, last: mind.clock };
    mind.people.push(fresh);
    return fresh;
  };
  for (const { words, names, note } of entries) {
    const at = mind.clock += words;
    const met = new Set<MindPerson>();
    for (const { name, does } of note.people) { const row = person(name); met.add(row); if (does) row.traces.push({ text: does, weight: 1, at }); }
    for (const name of names) { const row = mind.people.find((known) => sameName(known.name, name)); if (row) met.add(row); }
    for (const row of met) { row.times++; row.last = at; }
    const told: Trace = { text: note.happened, weight: note.pull === 'wants' || note.pull === 'hooked' ? 2 : 1, at };
    if (told.text) mind.events.push(told);
    for (const { text, about, weight } of note.kept) {
      if (about) { person(about).traces.push({ text, weight, at }); continue; }
      if (overlap(topicOf(text), topicOf(told.text)) >= 0.75) told.weight = Math.max(told.weight, weight); else mind.events.push({ text, weight, at });
    }
    for (const { who, text } of note.doubts) { const row = person(who); row.distrusted = true; row.traces.push({ text, weight: 2, at }); }
    for (const { ref } of note.settled) {
      mind.questions = mind.questions.filter(({ id }) => id !== ref);
      mind.guesses = mind.guesses.filter(({ id }) => id !== ref);
    }
    for (const { id, text } of note.questions) mind.questions.push({ id, text, at });
    for (const { id, text, sure } of note.guesses) mind.guesses.push({ id, text, sure, at });
  }
  return mind;
}

const left = (weight: number, at: number, clock: number, span: number) => weight * Math.exp(-(clock - at) / span);
const personWeight = (row: MindPerson) => Math.min(3, 0.8 + 0.4 * row.times + 0.4 * Math.max(0, ...row.traces.map(({ weight }) => weight - 1)));
const blurred = (text: string) => { const words = text.split(/\s+/); return words.length <= 6 ? text : `${words.slice(0, 6).join(' ').replace(/[,;:.]$/, '')}…`; };

/** What a person is to them, the weightiest first and then the latest. */
function summaryOf(row: MindPerson, limit = 3): string {
  const order = row.traces.map((trace, i) => ({ ...trace, i })).sort((a, b) => b.weight - a.weight || b.i - a.i);
  const kept: typeof order = [];
  for (const trace of order) if (kept.length < limit && !kept.some((other) => overlap(topicOf(other.text), topicOf(trace.text)) > 0.7)) kept.push(trace);
  return kept.sort((a, b) => a.i - b.i).map(({ text }) => text.replace(/[.;]\s*$/, '')).join('; ');
}

/** Whether they still have it in mind. */
export const remembers = (reader: Pick<ReaderTraits, 'memory'>, at: number, clock: number): boolean => left(2, at, clock, SPAN[reader.memory] * 1.5) >= FAINT;

/** What comes back to them on the first line of a scene. `text` is that scene, for the names it brings up. */
export function recall(reader: Pick<Reader, 'memory' | 'mixesNames'>, mind: Mind, text: string): Recall {
  const { clock } = mind, span = SPAN[reader.memory];
  const people = mind.people.map((row) => ({ row, s: left(personWeight(row), row.last, clock, span) }));
  const forgotten = people.filter(({ row, s }) => s < FAINT && mentions(text, row.name)).map(({ row }) => row.name);
  let present = people.filter(({ s }) => s >= FAINT);
  const mixed: Recall['mixed'] = [];
  const blurs = reader.mixesNames || reader.memory <= 1;
  for (const one of present) for (const two of present) {
    if (one === two || !present.includes(one) || !present.includes(two) || !alikeNames(one.row.name, two.row.name)) continue;
    const faint = one.s < CLEAR && two.s < CLEAR;
    if (!(blurs || faint) || (one.row.times >= FAMILIAR && two.row.times >= FAMILIAR)) continue;
    mixed.push({ names: [one.row.name, two.row.name], texts: [summaryOf(one.row, 2), summaryOf(two.row, 2)].filter(Boolean) });
    present = present.filter((row) => row !== one && row !== two);
  }
  const recent = mind.events.slice(-2);
  const events = mind.events.map((event, i) => ({ event, i, s: recent.includes(event) ? 9 : left(event.weight, event.at, clock, span) })).filter(({ s }) => s >= FAINT);
  const questions = mind.questions.map((row) => ({ row, s: left(2, row.at, clock, span * 1.5) })).filter(({ s }) => s >= FAINT);
  const guesses = mind.guesses.map((row) => ({ row, s: left(1 + 0.5 * row.sure, row.at, clock, span * 1.5) })).filter(({ s }) => s >= FAINT);

  const room = ROOM[reader.memory];
  const strongest = <T extends { s: number }>(rows: T[], share: number): T[] => { const kept = new Set([...rows].sort((a, b) => b.s - a.s).slice(0, Math.max(2, Math.round(room * share)))); return rows.filter((row) => kept.has(row)); };
  return {
    people: strongest(present, 0.35).map(({ row, s }) => s < CLEAR ? { name: row.name, text: blurred(summaryOf(row, 1)), hazy: true as const } : { name: row.name, text: summaryOf(row) }),
    mixed,
    events: strongest(events, 0.35).sort((a, b) => a.i - b.i).map(({ event, s }) => s < CLEAR ? { text: blurred(event.text), hazy: true as const } : { text: event.text }),
    questions: strongest(questions, 0.2).map(({ row: { id, text: asked } }) => ({ id, text: asked })),
    guesses: strongest(guesses, 0.15).map(({ row: { id, text: said, sure } }) => ({ id, text: said, sure })),
    distrusts: present.filter(({ row }) => row.distrusted).map(({ row }) => row.name),
    forgotten,
  };
}

export const EMPTY_RECALL: Recall = { people: [], mixed: [], events: [], questions: [], guesses: [], distrusts: [], forgotten: [] };
export const recallHash = (value: Recall): string => hashText(JSON.stringify(value));
/** Every word a reader carries from the scenes before. */
export const recallText = (value: Recall): string[] => [
  ...value.people.flatMap(({ name, text }) => [name, text]), ...value.mixed.flatMap(({ names, texts }) => [...names, ...texts]), ...value.events.map(({ text }) => text),
  ...value.questions.map(({ text }) => text), ...value.guesses.map(({ text }) => text), ...value.distrusts, ...value.forgotten,
];

/** The reader as far as what they write depends on it. */
export const readerHash = (reader: ReaderTraits): string =>
  hashText(JSON.stringify([reader.name, reader.about, reader.likes, reader.dislikes, reader.patience, reader.memory, reader.suspicion, reader.experience, reader.mixesNames, reader.voice]));
