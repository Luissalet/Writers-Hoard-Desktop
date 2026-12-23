import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { useTranslation } from '@/i18n/useTranslation';
import { fetchVoices, ReadingError } from '@/services/reading/boltagon';
import { castFor, readForVoices, sentencesBySpeaker, type ChapterReading } from '@/services/reading/chapter';
import type { ReadingCast, ReadingSettings, VoiceCatalogue } from '@/services/reading/types';
import { useWorldEraScope } from '@/services/worldEras/hooks';
import { listEraRows, readEraRow } from '@/services/worldEras/store';
import type { CodexEntry, Writing } from '@/types';

export interface ChapterCast {
  reading: ChapterReading | null;
  cast: ReadingCast | null;
  codex: CodexEntry[];
  settings: ReadingSettings;
  voices: VoiceCatalogue | null;
  /** Boltagon could not be asked; `closed` when it only has to be opened. */
  problem: { closed: boolean; message: string } | null;
  retry: () => void;
  eraId?: string;
}

const EMPTY: ReadingSettings = {};
const NO_CARDS: CodexEntry[] = [];
/** The voices of an open Boltagon do not change while the window is open. */
let knownVoices: VoiceCatalogue | null = null;

/** The chapter as a script and who reads it, following the text, the cards and the settings. */
export function useChapterCast(projectId: string, writingId: string, live?: { content: string; title: string }, disabled = false): ChapterCast {
  const { locale } = useTranslation();
  const { eraId } = useWorldEraScope(projectId);
  const rows = useLiveQuery(async () => {
    if (disabled) return null;
    const scope = { projectId, eraId };
    const [project, writing, codex] = await Promise.all([
      db.projects.get(projectId),
      eraId ? readEraRow<Writing>(scope, 'writings', writingId) : db.writings.get(writingId),
      eraId ? listEraRows<CodexEntry>(scope, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(),
    ]);
    return { writing: writing ?? null, codex, settings: project?.readingCast ?? EMPTY };
  }, [projectId, writingId, eraId, disabled]);
  const writing = rows?.writing ?? null, codex = rows?.codex ?? NO_CARDS, settings = rows?.settings ?? EMPTY;
  const content = live?.content ?? writing?.content, title = live?.title ?? writing?.title;
  const reading = useMemo(
    () => (writing && content !== undefined && title !== undefined ? readForVoices({ ...writing, content, title }, codex, settings, locale === 'en' ? 'en' : 'es') : null),
    [writing, content, title, codex, settings, locale],
  );

  const [voices, setVoices] = useState<VoiceCatalogue | null>(knownVoices);
  const [answer, setAnswer] = useState<{ key: string; cast: ReadingCast } | null>(null);
  const [problem, setProblem] = useState<ChapterCast['problem']>(null);
  const [attempt, setAttempt] = useState(0);
  // Only what changes the proposal asks again: typing a sentence does not.
  const speakers = reading ? [...sentencesBySpeaker(reading.script).keys()].sort() : [];
  const cards = codex.filter((entry) => speakers.includes(entry.id) || entry.id === reading?.narratorId);
  const key = reading ? JSON.stringify([writingId, eraId, reading.narratorId, settings.narrator, cards.map((entry) => [entry.id, entry.readingVoice, entry.readingVoice ? 0 : entry.updatedAt]), attempt]) : '';

  useEffect(() => {
    if (disabled || !reading || !key) return;
    let alive = true;
    const fail = (error: unknown) => {
      if (alive) setProblem({ closed: error instanceof ReadingError && error.closed, message: error instanceof Error ? error.message : String(error) });
    };
    if (!knownVoices) fetchVoices(attempt > 0).then((found) => { knownVoices = found; if (alive) setVoices(found); }, fail);
    castFor(reading, codex, settings).then((cast) => { if (alive) { setAnswer({ key, cast }); setProblem(null); } }, fail);
    return () => { alive = false; };
    // `key` holds everything the proposal depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, disabled]);

  return {
    reading, cast: answer && reading ? answer.cast : null, codex, settings, voices, problem, eraId,
    retry: () => { knownVoices = null; setProblem(null); setAttempt((n) => n + 1); },
  };
}
