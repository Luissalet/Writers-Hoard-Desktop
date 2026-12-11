import { callFamily } from './familyBridge/client';
import { EvidencePackError, normalizePack, type EvidencePack } from './evidencePack';

export interface ReadingListSummary { id: string; name: string; count: number }
export interface Omission { id: string; title: string; reason: string }
export interface ReadingPreview { pack: EvidencePack; skipped: Omission[] }

const prefix = 'hoard://mopple/reading-list/';
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);

async function readLists(args: Record<string, string>) {
  const answer = await callFamily('mopple', 'mopple_reading_lists', args);
  if (!answer.ok) throw new Error(answer.error);
  return answer.result as { lists?: ReadingListSummary[]; pack?: unknown; skipped?: Omission[] } | null;
}

export async function readingLists(): Promise<ReadingListSummary[]> {
  const result = await readLists({ action: 'list' });
  if (!Array.isArray(result?.lists) || !result.lists.every(row => validId(row?.id) && typeof row.name === 'string' && Number.isInteger(row.count))) {
    throw new EvidencePackError('Invalid reading list catalogue.');
  }
  return result.lists;
}

/** Never silently file a different list, a partial response or a source with no origin. */
export function readingPreview(raw: unknown, id?: string): ReadingPreview {
  const result = raw as { pack?: unknown; skipped?: Omission[] } | null;
  const pack = (result?.pack ?? raw) as EvidencePack | null;
  const skipped = result?.skipped ?? [];
  if (typeof pack?.ref !== 'string' || !pack.ref.startsWith(prefix) || !validId(pack.ref.slice(prefix.length))
    || (id && pack.ref !== prefix + id) || !Array.isArray(pack.sources) || !Array.isArray(pack.claims)
    || !Array.isArray(skipped) || !skipped.every(row => typeof row?.title === 'string' && typeof row.reason === 'string')) {
    throw new EvidencePackError('Expected a reading list evidence pack from Mopple.');
  }
  if (!pack.claims.length && !pack.sources.length) return { pack: { ref: pack.ref, sources: [], claims: [] }, skipped };
  const clean = normalizePack(pack);
  if (clean.sources.length !== pack.sources.length || clean.claims.length !== pack.claims.length
    || clean.sources.some(source => !source.familySource)
    || new Set(clean.sources.map(source => source.id)).size !== clean.sources.length) {
    throw new EvidencePackError('Incomplete reading list evidence. Check each source and quote.');
  }
  return { pack: clean, skipped };
}

export async function loadReadingList(id: string): Promise<ReadingPreview> {
  const key = id.trim().replace(/^hoard:\/\/mopple\/reading-list\//, '');
  if (!validId(key)) throw new EvidencePackError('Use the id or URI returned by mopple_reading_lists.');
  return readingPreview(await readLists({ action: 'evidence', id: key }), key);
}
