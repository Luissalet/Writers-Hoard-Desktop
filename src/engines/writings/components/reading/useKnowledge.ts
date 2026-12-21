import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { buildKnowledgeReport, type KnowledgeReport } from '@/services/continuity/knowledgeReport';
import { useWorldEraScope } from '@/services/worldEras/hooks';

const SETTLE_MS = 1800;

/** Who knows what, rebuilt when the manuscript, the cards or the ledger change. `live` is the chapter as it is on screen. */
export function useKnowledge(projectId: string, live?: { writingId: string; content: string }, disabled = false): { report: KnowledgeReport | null; loading: boolean; error: string | null } {
  const { eraId } = useWorldEraScope(projectId);
  const signature = useLiveQuery(async () => {
    if (disabled) return '';
    const [project, writings, codex, variants] = await Promise.all([
      db.projects.get(projectId),
      db.writings.where('projectId').equals(projectId).toArray(),
      db.codexEntries.where('projectId').equals(projectId).toArray(),
      eraId ? db.worldEraVariants.where('projectId').equals(projectId).toArray() : [],
    ]);
    return JSON.stringify([project?.readingCast?.narratorId, writings.map((w) => [w.id, w.updatedAt, w.chapter]), codex.map((c) => [c.id, c.updatedAt]), variants.map((v) => [v.id, v.revision])]);
  }, [projectId, eraId, disabled]);
  const scope = JSON.stringify([projectId, eraId]);
  const [result, setResult] = useState<{ scope: string; key: string; report: KnowledgeReport | null; error: string | null }>({ scope: '', key: '', report: null, error: null });
  const key = `${scope}|${signature ?? ''}|${live?.content ?? ''}`;
  const mine = result.scope === scope;
  useEffect(() => {
    if (disabled || signature === undefined) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      buildKnowledgeReport(projectId, eraId, live).then(
        (report) => { if (alive) setResult({ scope, key, report, error: null }); },
        (error: unknown) => { if (alive) setResult((prior) => ({ scope, key, report: prior.scope === scope ? prior.report : null, error: error instanceof Error ? error.message : String(error) })); },
      );
    }, mine ? SETTLE_MS : 0);
    return () => { alive = false; window.clearTimeout(timer); };
    // `key` holds the text; the first report is not delayed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, disabled]);
  return { report: mine ? result.report : null, loading: !disabled && result.key !== key, error: mine ? result.error : null };
}
