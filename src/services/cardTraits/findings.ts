// What the manuscript says of the characters that their cards do not, over the whole book.
import { db } from '@/db';
import { findTraitChanges, type TraitFinding } from '@/engines/codex/traits/detect';
import { cardLanguage, traitsAt } from '@/engines/codex/traits/model';
import { nameIndex, readChapter, type ReadParagraph } from '@/engines/writings/voice/dialogue';
import { contentStamp } from '@/services/aiBridge/undoStamp';
import { voiceCharacters, voiceSource } from '@/services/voice/report';
import { listEraRows } from '@/services/worldEras/store';
import type { CodexEntry, Writing } from '@/types';
import { dismissFinding, setBaseTrait, setTraitChange, type TraitReceipt } from './ops';
import { traitContextFrom, type TraitScope } from './store';

export interface FindingsReport { findings: TraitFinding[]; dismissed: TraitFinding[]; chapters: Record<string, { chapter: number | null; title: string }>; names: Record<string, string> }

// A chapter that has not changed, with the same cast, is not read again.
const read = new Map<string, ReadParagraph[]>();
const MAX_READ = 400;

export async function traitFindings(scope: TraitScope, options: { entryId?: string; writingId?: string } = {}): Promise<FindingsReport> {
  const { projectId, eraId } = scope;
  const [project, writings, codex] = await Promise.all([
    db.projects.get(projectId),
    eraId ? listEraRows<Writing>(scope, 'writings') : db.writings.where('projectId').equals(projectId).toArray(),
    eraId ? listEraRows<CodexEntry>(scope, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(),
  ]);
  const context = await traitContextFrom(writings, scope);
  const characters = voiceCharacters(codex), cards = new Map(codex.map(entry => [entry.id, entry]));
  const cast = contentStamp(characters);
  const sources = writings.filter(row => row.status !== 'idea').map(row => voiceSource(row, project?.readingCast?.narratorId));
  const order = new Map(context.moments.map(row => [row.writingId, row.order]));
  sources.sort((a, b) => (order.get(a.writingId) ?? 1e9) - (order.get(b.writingId) ?? 1e9));
  const names = nameIndex(characters);
  const chapters = sources.filter(source => !options.writingId || source.writingId === options.writingId).map(source => {
    const key = `${source.writingId}:${cast}:${contentStamp([source.text, source.marks ?? null, source.narratorId ?? null])}`;
    let paragraphs = read.get(key);
    if (!paragraphs) {
      paragraphs = readChapter(source, characters, names);
      if (read.size >= MAX_READ) read.delete(read.keys().next().value as string);
      read.set(key, paragraphs);
    }
    return { writingId: source.writingId, paragraphs, narratorId: source.narratorId };
  });
  const known = new Map<string, ReturnType<typeof traitsAt>>();
  const all = findTraitChanges({
    chapters, characters, languageOf: id => cards.has(id) ? cardLanguage(cards.get(id)!) : 'es',
    cardAt: (id, point) => {
      const key = `${id}@${point.writingId}`;
      let rows = known.get(key);
      if (!rows) { const entry = cards.get(id); rows = entry ? traitsAt(entry, point, context) : []; known.set(key, rows); }
      return rows;
    },
  }).filter(row => !options.entryId || row.characterId === options.entryId);
  const no = (row: TraitFinding) => row.key in (cards.get(row.characterId)?.traits?.dismissed ?? {});
  return {
    findings: all.filter(row => !no(row)), dismissed: all.filter(no),
    chapters: Object.fromEntries(context.moments.map(row => [row.writingId, { chapter: row.chapter, title: row.title }])), names: Object.fromEntries(characters.map(row => [row.id, row.name])),
  };
}

/** The finding goes to the card: from its paragraph on, or to how the story starts when it says it was so before. */
export function keepFinding(scope: TraitScope, finding: TraitFinding, value = finding.value): Promise<TraitReceipt> {
  if (finding.before && value.trim()) return setBaseTrait(scope, finding.characterId, finding.trait, value);
  return setTraitChange(scope, finding.characterId, { part: finding.part, trait: finding.trait, value, writingId: finding.writingId, paragraph: finding.paragraph, quote: finding.quote });
}
export const discardFinding = (scope: TraitScope, finding: Pick<TraitFinding, 'key' | 'characterId'>): Promise<TraitReceipt> => dismissFinding(scope, finding.characterId, finding.key);
