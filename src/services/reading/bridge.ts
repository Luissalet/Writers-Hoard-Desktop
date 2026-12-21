// AI bridge handlers for the reading with a cast and for who knows what.
import { db } from '@/db';
import { assertEngineEnabled, BridgeError, optBoolean, optNumber, optString, requireString, resolveProjectId, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { buildKnowledgeReport, characterKnowledge, clearFinding, type ClearAs } from '@/services/continuity/knowledgeReport';
import { contentStamp } from '@/services/aiBridge/undoStamp';
import { buildVoiceReport, lineSource } from '@/services/voice/report';
import { listEraRows, readEraRow } from '@/services/worldEras/store';
import { useLocaleStore } from '@/stores/localeStore';
import type { CodexEntry, Writing } from '@/types';
import { fetchVoices, readExport, startExport } from './boltagon';
import { castFor, exportLines, pronunciations, readForVoices } from './chapter';
import { setReadingSettings, setReadingVoice, setSpeakers, type SpeakerChange } from './ops';

const asBridge = async <T>(work: Promise<T>): Promise<T> => {
  try { return await work; } catch (error) { throw error instanceof BridgeError ? error : new BridgeError('bad-args', error instanceof Error ? error.message : String(error)); }
};

async function chapterOf(args: ToolArgs) {
  const projectId = resolveProjectId(args), eraId = optString(args, 'eraId'), writingId = requireString(args, 'writingId');
  const scope = { projectId, eraId };
  const [project, writing, codex] = await Promise.all([
    db.projects.get(projectId), eraId ? readEraRow<Writing>(scope, 'writings', writingId) : db.writings.get(writingId),
    eraId ? listEraRows<CodexEntry>(scope, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(),
  ]);
  if (!writing || writing.projectId !== projectId) throw new BridgeError('not-found', `No manuscript chapter "${writingId}" in this project.`);
  const settings = project?.readingCast ?? {};
  return { projectId, eraId, writing, codex, settings, reading: readForVoices(writing, codex, settings, useLocaleStore.getState().locale === 'en' ? 'en' : 'es') };
}

async function knowledgeOf(args: ToolArgs) {
  const projectId = resolveProjectId(args);
  const report = await buildKnowledgeReport(projectId, optString(args, 'eraId'));
  const name = (id: string) => report.titles[id] ?? id;
  const place = (row: { writingId: string; paragraph: number; quote: string }) => ({ writingId: row.writingId, chapter: report.chapters[row.writingId], ...(row.paragraph >= 0 ? { paragraph: row.paragraph } : {}), quote: row.quote });
  return { projectId, report, name, place };
}

export const READING_HANDLERS = {
  async wh_reading_script(args: ToolArgs) {
    const { projectId, writing, reading } = await chapterOf(args);
    const only = optBoolean(args, 'onlyDoubtful');
    return {
      projectId, writingId: writing.id, title: writing.title, language: reading.lang, lines: reading.lines.length, doubtful: reading.lines.filter((line) => !line.speakerId && !line.unknownName).length,
      ...(reading.narratorId ? { narrator: reading.names[reading.narratorId] } : {}),
      sentences: reading.script.filter((segment) => !only || segment.doubtful).map((segment) => ({
        paragraph: segment.paragraph, column: segment.column, kind: segment.kind, text: segment.text,
        ...(segment.kind === 'narration' ? {} : {
          speaker: segment.speakerId ? reading.names[segment.speakerId] : segment.unknownName ?? null, speakerId: segment.speakerId, confidence: segment.confidence,
          ...(segment.attribution ? { attribution: segment.attribution } : {}), ...(segment.doubtful ? { doubtful: true } : {}),
        }),
        ...(segment.delivery !== 'neutral' ? { delivery: segment.delivery } : {}), ...(segment.scene ? { scene: true } : {}),
      })),
    };
  },

  async wh_reading_set_speaker(args: ToolArgs) {
    await assertEngineEnabled(resolveProjectId(args), 'writings');
    const { projectId, eraId, writing, reading } = await chapterOf(args);
    if (!Array.isArray(args.lines) || !args.lines.length) throw new BridgeError('bad-args', 'Pass lines: [{ paragraph, characterId }].');
    const changes = (args.lines as Array<Record<string, unknown>>).map((row): SpeakerChange => {
      const id = row.characterId;
      if (typeof row.paragraph !== 'number' || typeof id !== 'string') throw new BridgeError('bad-args', 'Each line needs paragraph and characterId.');
      if (id !== 'narration' && id !== 'text' && !(id in reading.names)) throw new BridgeError('not-found', `No character card "${id}" in this project.`);
      return { paragraph: row.paragraph, speakerId: id === 'narration' ? null : id === 'text' ? undefined : id };
    });
    const receipt = await asBridge(setSpeakers({ projectId, eraId }, writing.id, changes));
    return withAudit({ writingId: writing.id, changed: changes.length }, { projectId, entityId: writing.id, kind: 'update', summary: `Set who speaks in "${writing.title}"`, before: { __speakers: receipt } });
  },

  async wh_reading_cast(args: ToolArgs) {
    const { projectId, codex, settings, reading, writing } = await chapterOf(args);
    const [catalogue, cast] = await asBridge(Promise.all([fetchVoices(), castFor(reading, codex, settings)]));
    return {
      projectId, writingId: writing.id, engine: settings.engine ?? 'cpu',
      narrator: { ...cast.narrator, ...(cast.narratorProposed ? { proposed: true } : {}), ...(reading.narratorId ? { characterId: reading.narratorId } : {}) },
      cast: Object.entries(cast.byId).map(([id, choice]) => ({ characterId: id, character: reading.names[id], ...choice })),
      voices: catalogue.voices.map(({ id, name, gender, age, traits }) => ({ id, name, gender, age, traits })), engines: catalogue.engines, formats: catalogue.formats,
    };
  },

  async wh_reading_set_voice(args: ToolArgs) {
    const projectId = resolveProjectId(args), eraId = optString(args, 'eraId'), characterId = optString(args, 'characterId');
    await assertEngineEnabled(projectId, 'codex');
    const voice = optString(args, 'voice')?.trim(), speed = optNumber(args, 'speed');
    const choice = voice ? { voice, ...(speed !== undefined ? { speed } : {}) } : null;
    if (voice) {
      const { voices } = await asBridge(fetchVoices());
      if (!voices.some(({ id }) => id === voice)) throw new BridgeError('not-found', `No voice "${voice}". There are: ${voices.map(({ id }) => id).join(', ')}.`);
    }
    if (optBoolean(args, 'narrator')) {
      const receipt = await asBridge(setReadingSettings(projectId, { narrator: choice ?? undefined }));
      return withAudit({ narrator: receipt.after?.narrator ?? null }, { projectId, entityId: projectId, kind: 'update', summary: 'Set the narrator of the reading', before: { __readingSettings: receipt } });
    }
    if (!characterId) throw new BridgeError('bad-args', 'Pass characterId, or narrator: true.');
    const receipt = await asBridge(setReadingVoice(projectId, characterId, choice, eraId));
    return withAudit({ characterId, voice: receipt.after ?? null }, { projectId, entityId: characterId, kind: 'update', summary: 'Set reading voice', table: 'codexEntries', before: { __readingVoice: receipt } });
  },

  async wh_reading_export(args: ToolArgs) {
    const exportId = optString(args, 'exportId');
    const view = (job: Awaited<ReturnType<typeof readExport>>) => ({
      exportId: job.export_id, title: job.title, format: job.format, state: job.state, done: job.done, total: job.total,
      ...(job.error ? { error: job.error.message } : {}), ...(job.duration_ms ? { durationMs: job.duration_ms } : {}), ...(job.files ? { files: job.files } : {}),
    });
    if (exportId) return view(await asBridge(readExport(exportId)));
    const { codex, settings, reading, writing } = await chapterOf(args);
    const cast = await asBridge(castFor(reading, codex, settings));
    const spanish = reading.lang === 'es-ES';
    return view(await asBridge(startExport({
      title: writing.title.trim() || writing.id, format: optString(args, 'format') ?? 'mp3', engine: settings.engine ?? 'cpu', dictionary: pronunciations(codex),
      lines: exportLines(reading, cast, (scene) => `${spanish ? 'Escena' : 'Scene'} ${scene}`),
    })));
  },

  async wh_knowledge(args: ToolArgs) {
    const { projectId, report, name, place } = await knowledgeOf(args);
    const characterId = requireString(args, 'characterId'), writingId = optString(args, 'writingId');
    if (!report.characters.some(({ id }) => id === characterId)) throw new BridgeError('not-found', `No character card "${characterId}" in this project.`);
    if (writingId && !report.chapters[writingId]) throw new BridgeError('not-found', `No manuscript chapter "${writingId}" in this project.`);
    const view = characterKnowledge(report, characterId, writingId ? { writingId, paragraph: optNumber(args, 'paragraph') } : null, optNumber(args, 'limit'));
    return {
      projectId, characterId, character: name(characterId), total: view.total,
      knows: view.knows.map((row) => ({ how: row.how, ...(row.by ? { by: name(row.by) } : {}), ...(row.ledgerId ? { ledgerLine: row.ledgerId } : {}), ...place(row) })),
      cannotKnow: view.cannotKnow.map((row) => ({ ...place(row), present: row.present.map(name), ...(row.by ? { saidBy: name(row.by) } : {}) })),
    };
  },

  async wh_knowledge_check(args: ToolArgs) {
    const { projectId, report, name, place } = await knowledgeOf(args);
    const writingId = optString(args, 'writingId'), characterId = optString(args, 'characterId');
    const findings = report.findings.filter((f) => (!writingId || f.writingId === writingId) && (!characterId || f.characterId === characterId));
    return {
      projectId, total: findings.length,
      findings: findings.map((f) => ({
        id: f.id, character: name(f.characterId), characterId: f.characterId, certain: f.certain, line: { ...place({ writingId: f.writingId, paragraph: f.anchor.paragraph, quote: f.quote }) }, givesAway: f.words,
        shownIn: { ...place(f.source), present: f.source.present.map(name), ...(f.source.by ? { saidBy: name(f.source.by) } : {}) },
        ...(f.learnsIn ? { learnsLaterIn: report.chapters[f.learnsIn] } : {}), ...(f.intentional !== undefined ? { cleared: f.intentional } : {}),
      })),
    };
  },

  async wh_knowledge_clear(args: ToolArgs) {
    await assertEngineEnabled(resolveProjectId(args), 'codex');
    const { projectId, report } = await knowledgeOf(args);
    const findingId = requireString(args, 'findingId'), as = requireString(args, 'as') as ClearAs;
    const finding = report.findings.find(({ id }) => id === findingId);
    if (!finding) throw new BridgeError('not-found', `No finding "${findingId}"; read them again with wh_knowledge_check.`);
    if (!['offpage', 'witnessed', 'deduced', 'intended'].includes(as)) throw new BridgeError('bad-args', 'as must be offpage, witnessed, deduced or intended.');
    const { characterId, before, after, eraId } = await asBridge(clearFinding(projectId, finding, as, optString(args, 'note') ?? '', optString(args, 'eraId')));
    return withAudit({ findingId, characterId, as }, { projectId, entityId: characterId, kind: 'update', summary: `Cleared what ${report.titles[characterId]} knows`, table: 'codexEntries', before: { __continuity: { characterId, eraId, before, afterStamp: contentStamp(after) } } });
  },

  async wh_voice_similarity(args: ToolArgs) {
    const projectId = resolveProjectId(args), characterId = optString(args, 'characterId');
    const report = await buildVoiceReport(projectId, optString(args, 'eraId'));
    const name = (id: string) => report.titles[id] ?? id;
    const pairs = report.similarity.pairs.filter((pair) => (!characterId || pair.aId === characterId || pair.bId === characterId) && (!optBoolean(args, 'onlyAlike') || pair.alike));
    return {
      projectId, total: pairs.length, tooFewLines: report.similarity.tooFew.map((row) => ({ character: name(row.characterId), lines: row.lines })),
      pairs: pairs.slice(0, 60).map((pair) => ({
        a: name(pair.aId), b: name(pair.bId), alike: pair.alike, accuracy: pair.accuracy, lines: pair.judged, traits: pair.traits,
        ...(pair.alike ? { swaps: pair.swaps.flatMap((swap) => { const line = report.lines.find(({ id }) => id === swap.lineId); return line ? [{ saidBy: name(swap.speakerId), text: line.text, source: lineSource(report, line) }] : []; }) } : {}),
      })),
    };
  },
};
