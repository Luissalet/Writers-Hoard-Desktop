// The story a card lives in, read from the project: its chapters in order and
// the days its calendar gives them.
import { db } from '@/db';
import { stagesOf, traitsAt, momentsOf, type TraitContext, type TraitRow, type TraitStage } from '@/engines/codex/traits/model';
import type { StoryPoint } from '@/engines/codex/traits/types';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { daysInYear } from '@/engines/timeline/worldCalendar';
import { resolveWorldCalendar } from '@/engines/timeline/worldCalendarStore';
import { chapterRefs } from '@/services/continuity/report';
import { listEraRows, readEraRow } from '@/services/worldEras/store';
import type { CodexEntry, Writing } from '@/types';

export interface TraitScope { projectId: string; eraId?: string }

export async function traitContextFrom(writings: readonly Writing[], { projectId, eraId }: TraitScope): Promise<TraitContext> {
  const calendar = (await resolveWorldCalendar(projectId, undefined, eraId).catch(() => null))?.calendar ?? null;
  const rows = writings.filter(row => row.status !== 'idea').sort(compareManuscriptOrder);
  const days = new Map(chapterRefs(rows, calendar).map(row => [row.writingId, row.start]));
  return { moments: momentsOf(rows.map(row => ({ id: row.id, title: row.title, chapter: row.chapter, day: days.get(row.id) ?? null }))), yearDays: calendar ? daysInYear(calendar, 1) : 365 };
}
export async function traitContext(scope: TraitScope): Promise<TraitContext> {
  return traitContextFrom(scope.eraId ? await listEraRows<Writing>(scope, 'writings') : await db.writings.where('projectId').equals(scope.projectId).toArray(), scope);
}
const kept = new Map<string, { until: number; value: Promise<TraitContext> }>();
/** The same, kept a few seconds: a list of a hundred characters asks once. */
export function sharedTraitContext(projectId: string): Promise<TraitContext> {
  const known = kept.get(projectId);
  if (known && known.until > Date.now()) return known.value;
  const value = traitContext({ projectId });
  kept.set(projectId, { until: Date.now() + 3_000, value });
  value.catch(() => kept.delete(projectId));
  return value;
}
export const forgetTraitContexts = () => kept.clear();

export function readCard({ projectId, eraId }: TraitScope, entryId: string): Promise<CodexEntry | undefined> {
  return (eraId ? readEraRow<CodexEntry>({ projectId, eraId }, 'codexEntries', entryId) : db.codexEntries.get(entryId)) as Promise<CodexEntry | undefined>;
}

/**
 * How a character is at a point of the manuscript, for whoever writes them there:
 * each trait with its value. Absent `point`, the latest there is.
 */
export async function characterTraitsAt(scope: TraitScope, entryId: string, point: StoryPoint | null): Promise<TraitRow[]> {
  const entry = await readCard(scope, entryId);
  return entry && entry.projectId === scope.projectId ? traitsAt(entry, point, await traitContext(scope)) : [];
}
export async function cardStages(scope: TraitScope, entry: CodexEntry): Promise<TraitStage[]> {
  return stagesOf(entry, await traitContext(scope));
}
