// Writes of the reading: who says a line, who reads a character, who narrates.
// Each returns what it replaced, so the caller can offer Undo.
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { markQuote, readChapter, resolveMarks, type SpeakerMark } from '@/engines/writings/voice/dialogue';
import { readManuscriptText } from '@/engines/writings/voice/manuscriptText';
import { mutateEraRows, readEraRow } from '@/services/worldEras/store';
import { eraWritingOperations } from '@/services/worldEras/writings';
import type { WorldEraScope } from '@/services/worldEras/types';
import { madeNow } from '@/engines/codex/traits/model';
import { traitContext } from '@/services/cardTraits/store';
import type { CodexEntry } from '@/types';
import type { ReadingSettings, SpeakerReceipt, VoiceChoice, VoiceChoiceReceipt } from './types';

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

async function changeMarks(scope: WorldEraScope, writingId: string, change: (marks: SpeakerMark[], content: string) => SpeakerMark[]): Promise<SpeakerReceipt> {
  const ops = eraWritingOperations(scope);
  const receipt = await db.transaction('rw', scope.eraId ? db.tables : [db.writings], async () => {
    const writing = await ops.getWriting(writingId);
    if (!writing || writing.projectId !== scope.projectId) throw new Error('The chapter no longer exists in this project.');
    const next = change([...(writing.speakers ?? [])], writing.content);
    const after = next.length ? next : undefined;
    if (!same(writing.speakers, after)) await ops.updateWriting(writingId, { speakers: after });
    return { writingId, before: writing.speakers, after, ...(scope.eraId ? { eraId: scope.eraId } : {}) };
  });
  if (!same(receipt.before, receipt.after)) notifyDataChanged({ source: 'other', projectId: scope.projectId, table: 'writings', entityId: writingId });
  return receipt;
}

export interface SpeakerChange {
  paragraph: number;
  /** A character, null for «nobody: it is narration», undefined to go back to what the text says. */
  speakerId: string | null | undefined;
  by?: 'author' | 'model';
  confidence?: number;
}

/**
 * Say who speaks in one or more paragraphs of a chapter. `content` is the text on
 * screen when it is newer than the saved row.
 */
export function setSpeakers(scope: WorldEraScope, writingId: string, changes: readonly SpeakerChange[], content?: string): Promise<SpeakerReceipt> {
  return changeMarks(scope, writingId, (marks, saved) => {
    const read = readManuscriptText(content ?? saved);
    // Without its marks, so a line turned into narration can be found again.
    const lines = readChapter({ writingId, chapter: null, title: '', ...read }, []).flatMap(({ index, line }) => line ? [{ paragraph: index, quote: line.quote }] : []);
    const placed = resolveMarks(lines, marks);
    let next = marks.filter((mark) => [...placed.values()].includes(mark));
    for (const change of changes) {
      const line = lines.find(({ paragraph }) => paragraph === change.paragraph);
      if (!line) throw new Error('There is no line of dialogue in that paragraph.');
      const old = placed.get(change.paragraph);
      next = next.filter((mark) => mark !== old);
      if (change.speakerId === undefined) continue;
      const quote = markQuote(line.quote);
      const occurrence = lines.filter((other) => other.paragraph < line.paragraph && markQuote(other.quote).toLowerCase() === quote.toLowerCase()).length;
      next.push({ quote, occurrence, paragraph: change.paragraph, speakerId: change.speakerId, by: change.by ?? 'author', ...(change.confidence !== undefined ? { confidence: change.confidence } : {}), at: Date.now() });
    }
    return next;
  });
}

export async function undoSpeakers(projectId: string, receipt: SpeakerReceipt): Promise<void> {
  await changeMarks({ projectId, eraId: receipt.eraId }, receipt.writingId, (marks) => {
    if (!same(marks.length ? marks : undefined, receipt.after)) throw new Error('The speakers of this chapter changed again since; undo the later change first.');
    return receipt.before ?? [];
  });
}

export function normalizeChoice(input: VoiceChoice | null | undefined): VoiceChoice | undefined {
  if (!input?.voice) return undefined;
  if (!/^[a-z0-9_-]{1,40}$/.test(input.voice)) throw new Error('voice must be an id of the reading voices.');
  const speed = input.speed === undefined ? 1 : Math.round(Math.min(2, Math.max(0.5, input.speed)) * 100) / 100;
  return speed === 1 ? { voice: input.voice } : { voice: input.voice, speed };
}

async function changeVoice(projectId: string, characterId: string, eraId: string | undefined, change: (current: VoiceChoice | undefined) => VoiceChoice | undefined): Promise<VoiceChoiceReceipt> {
  const context = await traitContext({ projectId, eraId });
  const receipt = await db.transaction('rw', eraId ? db.tables : [db.codexEntries], async () => {
    const entry = eraId ? await readEraRow<CodexEntry>({ projectId, eraId }, 'codexEntries', characterId) : await db.codexEntries.get(characterId);
    if (!entry || entry.projectId !== projectId) throw new Error(`No Codex card "${characterId}" in this project.`);
    if (entry.type !== 'character') throw new Error(`"${entry.title}" is not a character card.`);
    const after = change(entry.readingVoice);
    // The voice is chosen for how they are today: a later change of the voice, the age or the temper will tell.
    const reading = after && !same(entry.readingVoice, after) ? madeNow(entry, 'reading', context) : after ? entry.traits?.reading : undefined;
    const traits = same(reading, entry.traits?.reading) ? entry.traits : { ...entry.traits, reading };
    const changes = { readingVoice: after, ...(same(traits, entry.traits) ? {} : { traits }), updatedAt: Date.now() };
    if (eraId) await mutateEraRows({ projectId, eraId }, [{ table: 'codexEntries', id: characterId, changes }]);
    else await db.codexEntries.update(characterId, changes);
    return { characterId, before: entry.readingVoice, after, ...(eraId ? { eraId } : {}) };
  });
  notifyDataChanged({ source: 'other', projectId, table: 'codexEntries', entityId: characterId });
  return receipt;
}

/** Keep who reads a character on their card; null takes it off. */
export function setReadingVoice(projectId: string, characterId: string, choice: VoiceChoice | null, eraId?: string): Promise<VoiceChoiceReceipt> {
  const next = normalizeChoice(choice);
  return changeVoice(projectId, characterId, eraId, () => next);
}

export async function undoReadingVoice(projectId: string, receipt: VoiceChoiceReceipt): Promise<void> {
  await changeVoice(projectId, receipt.characterId, receipt.eraId, (current) => {
    if (!same(current, receipt.after)) throw new Error('This voice changed again since; undo the later change first.');
    return receipt.before;
  });
}

/** Settings of the reading for the whole project. Undefined values take a setting off. */
export async function setReadingSettings(projectId: string, changes: Partial<ReadingSettings>): Promise<{ before: ReadingSettings | undefined; after: ReadingSettings | undefined }> {
  const receipt = await db.transaction('rw', [db.projects], async () => {
    const project = await db.projects.get(projectId);
    if (!project) throw new Error('The project no longer exists.');
    const merged = { ...(project.readingCast ?? {}), ...changes };
    if ('narrator' in changes) merged.narrator = normalizeChoice(changes.narrator);
    const after = Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== undefined)) as ReadingSettings;
    const kept = Object.keys(after).length ? after : undefined;
    await db.projects.update(projectId, { readingCast: kept });
    return { before: project.readingCast, after: kept };
  });
  notifyDataChanged({ source: 'other', projectId, table: 'projects', entityId: projectId });
  return receipt;
}

export async function undoReadingSettings(projectId: string, receipt: { before?: ReadingSettings; after?: ReadingSettings }): Promise<void> {
  const project = await db.projects.get(projectId);
  if (!project || !same(project.readingCast, receipt.after)) throw new Error('The reading settings changed again since; undo the later change first.');
  await db.projects.update(projectId, { readingCast: receipt.before });
  notifyDataChanged({ source: 'other', projectId, table: 'projects', entityId: projectId });
}

/** Who tells one chapter in the first person; null goes back to the project's. */
export async function setChapterNarrator(scope: WorldEraScope, writingId: string, narratorId: string | null): Promise<void> {
  await eraWritingOperations(scope).updateWriting(writingId, { narratorId: narratorId ?? undefined });
  notifyDataChanged({ source: 'other', projectId: scope.projectId, table: 'writings', entityId: writingId });
}
