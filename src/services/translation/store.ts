// The translations of a project in its database. Every write reads the chapter
// as it is at that moment, so a sentence the author has just changed is never
// filled with a translation of the old one, and gives back what it replaced.
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { selectManuscriptWritings } from '@/engines/writings/manuscripts';
import { readVoiceInputs, summarizeVoice, voiceCharacters } from '@/services/voice/report';
import { stagesOf } from '@/engines/codex/traits/model';
import { sharedTraitContext } from '@/services/cardTraits/store';
import type { CodexEntry, Writing } from '@/types';
import { generateId } from '@/utils/idGenerator';
import { chapterOf, type Book, type BookChapter } from './book';
import { proposeCharter } from './charter';
import * as edit from './edit';
import { guessLanguage, normalizeTag, profileOf } from './languages';
import { plainOf } from './markup';
import { segmentsFor, sourceKey } from './match';
import type { NewTerm, SavedLine } from './pipeline';
import { hasTarget, replaceTarget, sourceForms, targetForms, termsIn } from './terms';
import { chapterRowId, type Hand, type OfferFrom, type Segment, type Term, type TranslatedChapter, type Translation } from './types';

export class TranslationError extends Error { readonly code: 'not-found' | 'bad-args' | 'conflict'; constructor(code: 'not-found' | 'bad-args' | 'conflict', message: string) { super(message); this.code = code; } }

const told = (projectId: string, entityId: string, source: 'ai' | 'other' | 'undo' = 'other') => notifyDataChanged({ source, projectId, table: 'translations', entityId });
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The chapters of the book, in order: the main manuscript without loose ideas or chapters held back. */
export async function manuscriptOf(projectId: string): Promise<Writing[]> {
  return selectManuscriptWritings(await db.writings.where('projectId').equals(projectId).toArray(), { kind: 'manuscript', id: 'main' }).filter((row) => row.status !== 'idea' && !row.heldBack).sort(compareManuscriptOrder);
}
export const listTranslations = async (projectId: string): Promise<Translation[]> => (await db.translations.where('projectId').equals(projectId).toArray()).sort((a, b) => a.createdAt - b.createdAt);

async function translationOf(id: string): Promise<Translation> {
  const row = await db.translations.get(id);
  if (!row) throw new TranslationError('not-found', `No translation "${id}".`);
  return row;
}

const read = new Map<string, BookChapter>();
function cachedChapter(writing: Writing, row: TranslatedChapter | undefined, translation: Translation, voices: { characters: Book['characters'] }, stamp: string, narratorId?: string): BookChapter {
  const key = [translation.id, translation.source, writing.id, writing.updatedAt, writing.title, writing.kicker, writing.content.length, writing.speakers?.length, writing.narratorId, row?.updatedAt, narratorId, stamp].join('|');
  let made = read.get(key);
  if (!made) {
    made = chapterOf(writing, row, translation, voices.characters, narratorId);
    if (read.size > 160) for (const old of [...read.keys()].slice(0, 60)) read.delete(old);
    read.set(key, made);
  }
  return made;
}

export async function loadBook(translationId: string): Promise<Book> {
  const translation = await translationOf(translationId);
  // Who there is comes from the cards; how they talk is only measured for the letter.
  const [project, writings, rows, codex] = await Promise.all([
    db.projects.get(translation.projectId), manuscriptOf(translation.projectId), db.translatedChapters.where('translationId').equals(translationId).toArray(), db.codexEntries.where('projectId').equals(translation.projectId).toArray(),
  ]);
  const report = { characters: voiceCharacters(codex), titles: Object.fromEntries(codex.map((entry) => [entry.id, entry.title])) };
  if (!project) throw new TranslationError('not-found', 'The project no longer exists.');
  const byWriting = new Map(rows.map((row) => [row.writingId, row])), stamp = JSON.stringify(report.characters);
  return {
    project, translation, codex, characters: report.characters, names: report.titles,
    chapters: writings.filter((w) => !translation.skip?.includes(w.id)).map((w) => cachedChapter(w, byWriting.get(w.id), translation, report, stamp, project.readingCast?.narratorId)),
  };
}

/** «Desde “La partida”: tutea»: the turns of a voice, as the cards tell them chapter by chapter. */
async function turnsOf(projectId: string, codex: readonly CodexEntry[], locale: 'es' | 'en'): Promise<Record<string, string>> {
  const changing = codex.filter((entry) => entry.type === 'character' && entry.traits?.changes?.some((change) => change.part === 'voice'));
  if (!changing.length) return {};
  const context = await sharedTraitContext(projectId);
  return Object.fromEntries(changing.map((entry) => [entry.id, stagesOf(entry, context).flatMap(({ moment, set }) => {
    const said = Object.values(set.voice ?? {}).filter((value): value is string => Boolean(value?.trim()));
    return moment && said.length ? [locale === 'es' ? `Desde «${moment.title}»: ${said.join(', ')}` : `From “${moment.title}” on: ${said.join(', ')}`] : [];
  }).join('. ')]));
}

/** What the manuscript itself proposes, over the letter there is: what the author wrote stays. */
export async function proposeFor(translation: Translation, locale: 'es' | 'en') {
  const [writings, inputs, project] = await Promise.all([manuscriptOf(translation.projectId), readVoiceInputs(translation.projectId), db.projects.get(translation.projectId)]);
  const report = summarizeVoice(inputs), { codex } = inputs;
  const chapters = writings.filter((w) => !translation.skip?.includes(w.id)).map((w) => chapterOf(w, undefined, translation, report.characters, project?.readingCast?.narratorId));
  const proposal = proposeCharter({ chapters, codex, profiles: report.profiles, descriptions: report.descriptions, turns: await turnsOf(translation.projectId, codex, locale), source: translation.source, target: translation.target, locale });
  const { charter } = translation, own = new Set(charter.own ?? []);
  const kept = translation.terms.filter((t) => t.by === 'author' || t.target), known = new Set(kept.map((t) => t.source.toLowerCase()));
  const plan = <T extends { by: string; target: string }>(list: T[], idOf: (item: T) => string, now: T[]) => now.map((item) => { const old = list.find((x) => idOf(x) === idOf(item)); return old && (old.by !== 'proposal' || old.target) ? { ...item, target: old.target, by: old.by } : item; });
  const next: Translation = {
    ...translation, terms: [...kept, ...proposal.terms.filter((t) => !known.has(t.source.toLowerCase()))],
    charter: {
      ...proposal.charter, own: charter.own, dialogue: own.has('dialogue') ? charter.dialogue : proposal.charter.dialogue,
      ...Object.fromEntries((['narrator', 'tense', 'units', 'keep', 'notes'] as const).map((key) => [key, own.has(key) || charter[key] ? charter[key] : proposal.charter[key]])),
      address: plan(charter.address, (a) => a.id, proposal.charter.address), voices: plan(charter.voices, (v) => v.characterId, proposal.charter.voices),
    },
  };
  return { translation: next, facts: proposal.facts, counts: proposal.counts };
}

export async function createTranslation(projectId: string, options: { source?: string; target: string; title?: string; locale: 'es' | 'en' }): Promise<Translation> {
  const project = await db.projects.get(projectId);
  if (!project) throw new TranslationError('not-found', 'The project no longer exists.');
  const target = normalizeTag(options.target), writings = await manuscriptOf(projectId);
  const source = options.source ? normalizeTag(options.source) : guessLanguage(writings.slice(0, 4).map((w) => w.content.replace(/<[^>]+>/g, ' ')).join(' '), options.locale);
  if (!target || !source) throw new TranslationError('bad-args', 'source and target are language tags such as «es» or «en-GB».');
  if (target.toLowerCase() === source.toLowerCase()) throw new TranslationError('bad-args', 'The translation needs another language.');
  if ((await listTranslations(projectId)).some((t) => t.target === target)) throw new TranslationError('conflict', `This project already has a translation into ${target}.`);
  const now = Date.now();
  const blank: Translation = {
    id: generateId('tr'), projectId, source, target, title: options.title?.trim() ?? '', terms: [], createdAt: now, updatedAt: now,
    charter: { narrator: '', tense: '', units: '', keep: '', notes: '', dialogue: profileOf(target).dialogue, address: [], voices: [] },
  };
  const row = writings.length ? (await proposeFor(blank, options.locale)).translation : blank;
  await db.translations.add(row);
  told(projectId, row.id);
  return row;
}

export interface TranslationReceipt { translationId: string; projectId: string; before: Partial<Translation>; after: Partial<Translation> }
export async function updateTranslation(id: string, change: (row: Translation) => Partial<Omit<Translation, 'id' | 'projectId' | 'createdAt'>>, hand: 'ai' | 'other' = 'other'): Promise<TranslationReceipt> {
  const receipt = await db.transaction('rw', [db.translations], async () => {
    const row = await translationOf(id), patch = change(row), keys = Object.keys(patch).filter((key) => !same(row[key as keyof Translation], patch[key as keyof typeof patch])) as Array<keyof Translation>;
    const pick = (from: object) => Object.fromEntries(keys.map((key) => [key, (from as Record<string, unknown>)[key]])) as Partial<Translation>;
    if (keys.length) await db.translations.update(id, { ...pick(patch), updatedAt: Date.now() });
    return { translationId: id, projectId: row.projectId, before: pick(row), after: pick(patch) };
  });
  told(receipt.projectId, id, hand);
  return receipt;
}
export async function undoTranslation(receipt: TranslationReceipt): Promise<void> {
  await updateTranslation(receipt.translationId, (row) => {
    for (const [key, value] of Object.entries(receipt.after)) if (!same(row[key as keyof Translation], value)) throw new TranslationError('conflict', 'The translation changed again since; undo the later change first.');
    return receipt.before;
  });
}

// ---- Sentences --------------------------------------------------------------

export interface SegmentsReceipt { translationId: string; projectId: string; writingId: string; changes: Array<{ id: string; before: Segment | null; after: Segment | null }> }

/** Change some sentences of a chapter. `change` gets every sentence as the original reads now and returns the ones it leaves. */
export async function editChapter(translationId: string, writingId: string, change: (segments: Segment[], chapter: BookChapter) => Segment[], hand: 'ai' | 'other' = 'other'): Promise<SegmentsReceipt> {
  const translation = await translationOf(translationId);
  const receipt = await db.transaction('rw', [db.translatedChapters, db.writings], async () => {
    const writing = await db.writings.get(writingId);
    if (!writing || writing.projectId !== translation.projectId) throw new TranslationError('not-found', 'The chapter no longer exists.');
    const id = chapterRowId(translationId, writingId), row = await db.translatedChapters.get(id);
    // Nobody's dialogue is needed to place sentences.
    const chapter = chapterOf(writing, row, translation, []);
    const before = segmentsFor(chapter.blocks, row?.segments ?? [], () => generateId('ts')), after = change(before.map((s) => s), chapter);
    const old = new Map((row?.segments ?? []).map((s) => [s.id, s])), now = new Map(after.map((s) => [s.id, s]));
    const changes = [...new Set([...old.keys(), ...now.keys()])].flatMap((key) => { const a = old.get(key) ?? null, b = now.get(key) ?? null; return same(a, b) ? [] : [{ id: key, before: a, after: b }]; });
    if (changes.length) await db.translatedChapters.put({ id, projectId: translation.projectId, translationId, writingId, segments: after, updatedAt: Math.max(Date.now(), (row?.updatedAt ?? 0) + 1) });
    return { translationId, projectId: translation.projectId, writingId, changes: changes.filter((c) => c.before || c.after?.target || c.after?.joined) };
  });
  if (receipt.changes.length) told(receipt.projectId, translationId, hand);
  return receipt;
}
export async function undoSegments(receipt: SegmentsReceipt): Promise<void> {
  const { translationId, writingId, projectId } = receipt, id = chapterRowId(translationId, writingId);
  await db.transaction('rw', [db.translatedChapters], async () => {
    const row = await db.translatedChapters.get(id);
    if (!row) throw new TranslationError('not-found', 'This chapter is no longer translated.');
    const undo = new Map(receipt.changes.map((c) => [c.id, c]));
    const segments = row.segments.flatMap((segment) => {
      const change = undo.get(segment.id);
      if (!change) return [segment];
      if (!same(segment, change.after)) throw new TranslationError('conflict', 'A sentence changed again since; undo the later change first.');
      return [change.before ?? { id: segment.id, role: segment.role, ...(segment.note !== undefined ? { note: segment.note } : {}), source: segment.source, target: '' }];
    });
    const here = new Set(segments.map((s) => s.id));
    for (const change of receipt.changes) if (change.before && !here.has(change.id)) segments.push(change.before);
    await db.translatedChapters.put({ ...row, segments, updatedAt: Math.max(Date.now(), row.updatedAt + 1) });
  });
  told(projectId, translationId, 'undo');
}

export const editSegment = (translationId: string, writingId: string, segmentId: string, change: (segment: Segment) => Segment | null, hand?: 'ai' | 'other') =>
  editChapter(translationId, writingId, (segments) => segments.flatMap((s) => s.id === segmentId ? change(s) ?? [] : [s]), hand);

/** What a pass, an agent or an import leaves. A sentence whose original is no longer the same is skipped. */
export async function saveLines(translationId: string, writingId: string, lines: readonly SavedLine[], hand: Hand, options: { over?: boolean } = {}): Promise<SegmentsReceipt & { skipped: number }> {
  let skipped = 0;
  const receipt = await editChapter(translationId, writingId, (segments, chapter) => {
    const next = new Map(segments.map((s) => [s.id, s])), placed = new Map<string, string>();
    let k = 0;
    // `segments` lists every sentence in order; the ones that are gone stand between them.
    const gone = new Set(chapter.cells.filter((c) => c.state === 'gone').map((c) => c.segment!.id));
    const live = segments.filter((s) => !gone.has(s.id));
    for (const cell of chapter.cells) if (cell.state !== 'gone') placed.set(`${cell.block}:${cell.at}`, live[k++].id);
    const heads = new Map<string, string>();
    for (const line of lines) {
      const id = placed.get(`${line.block}:${line.at}`), segment = id ? next.get(id) : undefined, now = chapter.blocks[line.block]?.sentences[line.at]?.text;
      if (!segment || !id || now === undefined || sourceKey(now) !== sourceKey(line.source) || (hand !== 'author' && segment.by === 'author' && segment.target && !options.over)) { skipped++; continue; }
      if (line.joinTo) { const head = placed.get(`${line.joinTo.block}:${line.joinTo.at}`); if (head && head !== id) { next.set(id, edit.join(segment, head, line.stage, hand, now)); heads.set(id, head); } continue; }
      if (line.text === undefined) continue;
      next.set(id, line.text === segment.target && !line.doubts && !segment.offer
        ? { ...segment, stage: line.stage, by: segment.by === 'author' ? 'author' : hand, source: now }
        : edit.write(segment, { text: line.text, stage: line.stage, by: hand, source: now, ...(line.why ? { why: line.why } : {}), ...(line.doubts ? { doubts: line.doubts } : {}) }));
    }
    return segments.map((s) => next.get(s.id)!);
  }, hand === 'author' ? 'other' : 'ai');
  return { ...receipt, skipped };
}

export const offerLines = (translationId: string, writingId: string, lines: ReadonlyArray<{ block: number; at: number; source: string; text: string; why?: string }>, from: OfferFrom, why: string) => editChapter(translationId, writingId, (segments, chapter) => {
  const gone = new Set(chapter.cells.filter((c) => c.state === 'gone').map((c) => c.segment!.id)), live = segments.filter((s) => !gone.has(s.id));
  const byPlace = new Map(chapter.cells.filter((c) => c.state !== 'gone').map((c, i) => [`${c.block}:${c.at}`, live[i].id]));
  const wanted = new Map(lines.flatMap((line) => { const id = byPlace.get(`${line.block}:${line.at}`); return id && sourceKey(chapter.blocks[line.block].sentences[line.at].text) === sourceKey(line.source) ? [[id, line] as const] : []; }));
  return segments.map((s) => {
    const line = wanted.get(s.id);
    if (!line) return s;
    const stale = sourceKey(s.source) !== sourceKey(line.source);
    return edit.offer(s, { text: line.text, why: line.why || why, from, ...(stale ? { source: line.source } : {}) });
  });
}, 'ai');

// ---- Words with a decision ----------------------------------------------------

/** New words a pass has had to name. What the book already decided is not touched. */
export async function learnTerms(translationId: string, found: readonly NewTerm[]): Promise<void> {
  if (!found.length) return;
  await updateTranslation(translationId, (row) => {
    const terms = [...row.terms];
    for (const { source, target, why } of found) {
      const i = terms.findIndex((t) => [t.source, ...(t.forms ?? [])].some((form) => form.toLowerCase() === source.toLowerCase()));
      if (i >= 0) { if (!terms[i].target) terms[i] = { ...terms[i], target, by: 'model', ...(why ? { why } : {}) }; }
      else terms.push({ id: generateId('tt'), source, target, kind: source.split(/\s+/).length > 4 ? 'phrase' : 'other', rule: 'translate', by: 'model', ...(why ? { why } : {}) });
    }
    return { terms };
  }, 'ai');
}

export interface TermReceipt { translation: TranslationReceipt; chapters: SegmentsReceipt[]; offered: number; untouched: number }
/**
 * Decide a word. Where the book already used another one, each sentence gets
 * the change as an offer. `untouched` counts the ones that need a new
 * translation because the old word is not in them.
 */
export async function setTerm(translationId: string, change: Partial<Term> & ({ id: string } | { source: string }), options: { offer?: boolean; why: (old: string, next: string) => string; hand?: 'ai' | 'other' }): Promise<TermReceipt & { term: Term }> {
  let before: Term | undefined, after: Term | undefined;
  const receipt = await updateTranslation(translationId, (row) => {
    before = row.terms.find((t) => 'id' in change && change.id ? t.id === change.id : t.source.toLowerCase() === change.source!.trim().toLowerCase());
    if (!before && !change.source?.trim()) throw new TranslationError('not-found', 'That word is not on the list.');
    after = { ...(before ?? { id: generateId('tt'), source: change.source!.trim(), target: '', kind: 'other', rule: 'translate' }), ...Object.fromEntries(Object.entries(change).filter(([key, value]) => key !== 'id' && value !== undefined)), by: change.by ?? 'author' } as Term;
    if (after.rule === 'keep' && !after.target) after.target = after.source;
    return { terms: before ? row.terms.map((t) => t.id === before!.id ? after! : t) : [...row.terms, after] };
  }, options.hand);
  const old = before?.target ? targetForms(before, receiptTarget(await translationOf(translationId))) : [], next = after!.target;
  const out: SegmentsReceipt[] = [];
  let offered = 0, untouched = 0;
  if (options.offer !== false && next && next !== before?.target) {
    const book = await loadBook(translationId), { source, target } = book.translation;
    for (const { writing, cells } of book.chapters) {
      const hits = new Map<string, string>();
      for (const { state, segment, sentence } of cells) {
        if (state === 'gone' || !segment?.target || !termsIn(sentence!.plain, [after!], source).length) continue;
        const text = segment.offer?.text ?? segment.target;
        const changed = old.length ? replaceTarget(text, old, next, target) : null;
        if (changed) hits.set(segment.id, changed); else if (!hasTarget(plainOf(text), after!, target)) untouched++;
      }
      if (!hits.size) continue;
      offered += hits.size;
      out.push(await editChapter(translationId, writing.id, (segments) => segments.map((s) => hits.has(s.id) ? edit.offer(s, { text: hits.get(s.id)!, why: options.why(before?.target ?? '', next), from: 'term', ...(s.offer?.source !== undefined ? { source: s.offer.source } : {}) }) : s), options.hand));
    }
  }
  return { translation: receipt, chapters: out, offered, untouched, term: after! };
}
const receiptTarget = (translation: Translation) => translation.target;
export async function undoTerm(receipt: Pick<TermReceipt, 'translation' | 'chapters'>): Promise<void> {
  for (const chapter of [...receipt.chapters].reverse()) await undoSegments(chapter);
  await undoTranslation(receipt.translation);
}
export const removeTerm = (translationId: string, termId: string) => updateTranslation(translationId, (row) => ({ terms: row.terms.filter((t) => t.id !== termId) }));

export interface TermPlace { writingId: string; block: number; segmentId?: string; source: string; target: string; honoured: boolean }
/** Everywhere a word of the original is, with what each sentence reads in the other language. */
export function placesOf(book: Book, forms: readonly string[], term?: Term): TermPlace[] {
  const probe = { source: forms[0] ?? '', forms: forms.slice(1), target: '', id: '', kind: 'other', rule: 'translate', by: 'author' } as Term, { source, target } = book.translation;
  return book.chapters.flatMap(({ writing, cells }) => cells.flatMap((cell): TermPlace[] => cell.state !== 'gone' && termsIn(cell.sentence!.plain, [probe], source).length
    ? [{ writingId: writing.id, block: cell.block, segmentId: cell.segment?.id, source: cell.sentence!.plain, target: plainOf(cell.segment?.target ?? ''), honoured: !term?.target || !cell.segment?.target || hasTarget(plainOf(cell.segment.target), term, target) }] : []));
}
export const formsOf = (term: Term, tag: string): string[] => sourceForms(term, tag);

export async function removeTranslation(id: string): Promise<{ translation: Translation; chapters: TranslatedChapter[] }> {
  const saved = await db.transaction('rw', [db.translations, db.translatedChapters], async () => {
    const translation = await translationOf(id), chapters = await db.translatedChapters.where('translationId').equals(id).toArray();
    await db.translatedChapters.bulkDelete(chapters.map((c) => c.id));
    await db.translations.delete(id);
    return { translation, chapters };
  });
  told(saved.translation.projectId, id);
  return saved;
}
export async function restoreTranslation(saved: { translation: Translation; chapters: TranslatedChapter[] }): Promise<void> {
  await db.transaction('rw', [db.translations, db.translatedChapters], async () => { await db.translations.put(saved.translation); await db.translatedChapters.bulkPut(saved.chapters); });
  told(saved.translation.projectId, saved.translation.id, 'undo');
}
