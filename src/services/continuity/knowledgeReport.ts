// Who knows what in this project: the text, the cards and the state ledger put
// together. The continuity panel, the reading and the AI bridge share it.
import { db } from '@/db';
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import { readChapter, type ReadParagraph, type VoiceCharacter, type VoiceSource } from '@/engines/writings/voice/dialogue';
import { knowledgeAt, readKnowledge, type KnowledgeBook, type KnowledgeFinding, type KnowledgeView } from '@/engines/writings/continuity/knowledge';
import type { PlacedLine } from '@/engines/writings/continuity/ledger';
import type { LearningHow } from '@/engines/writings/continuity/types';
import { readAliases } from '@/services/codexReference/aliases';
import { languageOf } from '@/services/reading/chapter';
import { inStoryOrder, voiceCharacters, voiceSource } from '@/services/voice/report';
import { listEraRows } from '@/services/worldEras/store';
import type { CodexEntry, Writing } from '@/types';
import { addLedgerEntry, setIntentional, type ContinuityReceipt } from './ledgerOps';
import { buildContinuityReport } from './report';

export type MarkedFinding = KnowledgeFinding & { intentional?: string };
export interface KnowledgeReport {
  projectId: string;
  eraId?: string;
  characters: VoiceCharacter[];
  titles: Record<string, string>;
  /** Chapter label by writing id. */
  chapters: Record<string, string>;
  findings: MarkedFinding[];
  book: KnowledgeBook;
  placed: PlacedLine[];
}

const ENTITY_TYPES = new Set(['item', 'location', 'faction', 'creature', 'event', 'concept', 'object', 'place', 'organization']);

interface ChapterRead { content: string; stamp: string; source: VoiceSource; paragraphs: ReadParagraph[] }
let kept: { cast: string; chapters: Map<string, ChapterRead> } = { cast: '', chapters: new Map() };
/** Every chapter as read, from memory while neither its text nor the cast change. */
function readChapters(writings: readonly Writing[], characters: VoiceCharacter[], narratorId?: string): ChapterRead[] {
  const cast = JSON.stringify(characters), before = kept.cast === cast ? kept.chapters : new Map<string, ChapterRead>();
  const reads = inStoryOrder(writings).map((writing): ChapterRead => {
    const stamp = JSON.stringify([writing.title, writing.chapter, writing.narratorId ?? narratorId, writing.speakers]), same = before.get(writing.id);
    if (same && same.stamp === stamp && same.content === writing.content) return same;
    const source = voiceSource(writing, narratorId);
    return { content: writing.content, stamp, source, paragraphs: readChapter(source, characters) };
  });
  kept = { cast, chapters: new Map(reads.map((read) => [read.source.writingId, read])) };
  return reads;
}

/** `live` is a chapter as it is in the editor; `tellers`, who says “I” in the chapters that do not say it themselves. */
export async function buildKnowledgeReport(projectId: string, eraId?: string, live?: { writingId: string; content: string }, tellers: Readonly<Record<string, string>> = {}): Promise<KnowledgeReport> {
  const scope = { projectId, eraId };
  const [project, rows, codex, continuity] = await Promise.all([
    db.projects.get(projectId),
    eraId ? listEraRows<Writing>(scope, 'writings') : db.writings.where('projectId').equals(projectId).toArray(),
    eraId ? listEraRows<CodexEntry>(scope, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(),
    buildContinuityReport(projectId, { eraId, skipTravel: true }),
  ]);
  const writings = (live ? rows.map((row) => row.id === live.writingId ? { ...row, content: live.content } : row) : rows).map((row) => tellers[row.id] && !row.narratorId ? { ...row, narratorId: tellers[row.id] } : row);
  const characters = voiceCharacters(codex);
  const cards = Object.fromEntries(codex.filter((e) => e.type === 'character').map((e) => [e.id, `${Object.values(e.fields ?? {}).join(' ')} ${htmlToText(e.content)}`]));
  const days = new Map(continuity.chapters.map((c) => [c.writingId, c]));
  const reads = readChapters(writings, characters, project?.readingCast?.narratorId);
  const presences = Object.entries(continuity.appearances).flatMap(([characterId, list]) => list.map((a) => ({ characterId, chapter: 0, writingId: a.writingId, lineId: '', label: a.label })));
  const book = readKnowledge({
    chapters: reads.map(({ source, paragraphs }) => ({
      writingId: source.writingId, chapter: source.chapter, title: source.title, paragraphs, breaks: source.breaks, narratorId: source.narratorId,
      start: days.get(source.writingId)?.start ?? null, end: days.get(source.writingId)?.end ?? null,
    })),
    characters, cards, placed: continuity.placed, presences,
    entities: codex.filter((e) => e.type !== 'character' && ENTITY_TYPES.has(e.type)).map((e) => ({ id: e.id, names: [e.title, ...readAliases(e.fields ?? {})] })),
    locale: languageOf(reads.map(({ source }) => source.text.slice(0, 400)).join(' '), 'es'),
  });
  const notes = new Map(continuity.characters.map((c) => [c.id, c.continuity.intentional ?? {}]));
  return {
    projectId, ...(eraId ? { eraId } : {}), characters, titles: continuity.titles,
    chapters: Object.fromEntries(writings.map((w) => [w.id, typeof w.chapter === 'number' ? `${w.chapter}. ${w.title}` : w.title])),
    findings: book.findings.map((finding) => {
      const note = notes.get(finding.characterId)?.[finding.id];
      return note === undefined ? finding : { ...finding, intentional: note };
    }),
    book, placed: continuity.placed,
  };
}

export function characterKnowledge(report: KnowledgeReport, characterId: string, until: { writingId: string; paragraph?: number } | null, limit?: number): KnowledgeView {
  return knowledgeAt(report.book, characterId, until, report.placed, limit);
}

/** Findings nobody has cleared, in reading order. */
export const openFindings = (report: KnowledgeReport, writingId?: string): MarkedFinding[] => report.findings.filter((f) => f.intentional === undefined && (!writingId || f.writingId === writingId));

export type ClearAs = LearningHow | 'intended';

/**
 * Clear a finding. Told outside the scene, there after all, or worked out: it goes
 * into the state ledger as something they learn, so every later line about it is
 * right too. Intended: only this line is let through, with a note.
 */
export function clearFinding(projectId: string, finding: KnowledgeFinding, as: ClearAs, note = '', eraId?: string): Promise<ContinuityReceipt> {
  if (as === 'intended') return setIntentional(projectId, finding.characterId, finding.id, note || '✓', eraId);
  return addLedgerEntry(projectId, finding.characterId, {
    kind: 'learns', writingId: finding.writingId, how: as, fact: finding.source.quote.slice(0, 300), quote: finding.quote.slice(0, 300), source: 'author', ...(note.trim() ? { text: note.trim() } : {}),
  }, eraId);
}
