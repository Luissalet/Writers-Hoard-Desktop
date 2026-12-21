// Who knows what in this project: the text, the cards and the state ledger put
// together. The continuity panel, the reading and the AI bridge share it.
import { db } from '@/db';
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import { readChapter, type VoiceCharacter } from '@/engines/writings/voice/dialogue';
import { knowledgeAt, readKnowledge, type KnowledgeBook, type KnowledgeFinding, type KnowledgeView } from '@/engines/writings/continuity/knowledge';
import type { PlacedLine } from '@/engines/writings/continuity/ledger';
import type { LearningHow } from '@/engines/writings/continuity/types';
import { readAliases } from '@/services/codexReference/aliases';
import { languageOf } from '@/services/reading/chapter';
import { voiceCharacters, voiceSources } from '@/services/voice/report';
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

export async function buildKnowledgeReport(projectId: string, eraId?: string, live?: { writingId: string; content: string }): Promise<KnowledgeReport> {
  const scope = { projectId, eraId };
  const [project, rows, codex, continuity] = await Promise.all([
    db.projects.get(projectId),
    eraId ? listEraRows<Writing>(scope, 'writings') : db.writings.where('projectId').equals(projectId).toArray(),
    eraId ? listEraRows<CodexEntry>(scope, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(),
    buildContinuityReport(projectId, { eraId, skipTravel: true }),
  ]);
  const writings = live ? rows.map((row) => row.id === live.writingId ? { ...row, content: live.content } : row) : rows;
  const characters = voiceCharacters(codex);
  const cards = Object.fromEntries(codex.filter((e) => e.type === 'character').map((e) => [e.id, `${Object.values(e.fields ?? {}).join(' ')} ${htmlToText(e.content)}`]));
  const days = new Map(continuity.chapters.map((c) => [c.writingId, c]));
  const sources = voiceSources(writings, project?.readingCast?.narratorId);
  const presences = Object.entries(continuity.appearances).flatMap(([characterId, list]) => list.map((a) => ({ characterId, chapter: 0, writingId: a.writingId, lineId: '', label: a.label })));
  const book = readKnowledge({
    chapters: sources.map((source) => ({
      writingId: source.writingId, chapter: source.chapter, title: source.title, paragraphs: readChapter(source, characters), breaks: source.breaks, narratorId: source.narratorId,
      start: days.get(source.writingId)?.start ?? null, end: days.get(source.writingId)?.end ?? null,
    })),
    characters, cards, placed: continuity.placed, presences,
    entities: codex.filter((e) => e.type !== 'character' && ENTITY_TYPES.has(e.type)).map((e) => ({ id: e.id, names: [e.title, ...readAliases(e.fields ?? {})] })),
    locale: languageOf(sources.map((s) => s.text.slice(0, 400)).join(' '), 'es'),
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
