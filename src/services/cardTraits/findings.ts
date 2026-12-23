// What the manuscript says of the characters, the places and the objects that their cards do not, over the whole book.
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { covered, findTraitChanges, type TraitFinding } from '@/engines/codex/traits/detect';
import { fold } from '@/engines/codex/traits/lexicon';
import { cardLanguage, traitsAt } from '@/engines/codex/traits/model';
import { findThingChanges, type StoryThing } from '@/engines/codex/traits/things';
import { nameIndex, readChapter, type ReadParagraph } from '@/engines/writings/voice/dialogue';
import { contentStamp } from '@/services/aiBridge/undoStamp';
import { readAliases } from '@/services/codexReference/aliases';
import { voiceCharacters, voiceSource } from '@/services/voice/report';
import { listEraRows } from '@/services/worldEras/store';
import type { CodexEntry, Writing } from '@/types';
import { dismissFinding, setBaseTrait, setTraitChange, type TraitReceipt } from './ops';
import { traitContextFrom, type TraitScope } from './store';

export interface FindingsReport { findings: TraitFinding[]; dismissed: TraitFinding[]; /** The chapters the model has not read as they are now. */ unread: string[]; chapters: Record<string, { chapter: number | null; title: string }>; names: Record<string, string> }

// A chapter that has not changed, with the same cast, is not read again.
const read = new Map<string, ReadParagraph[]>();
const MAX_READ = 400;
/** What the rules see in a chapter, while its text and the cards stay the same: writing in one does not read the book again. */
const seenByRule = new Map<string, TraitFinding[]>();

/** What the model found in each chapter, while its text stays the same. A book takes a while to read, so it stays on this computer. */
interface Told { key: string; rows: TraitFinding[] }
const toldKey = ({ projectId, eraId }: TraitScope) => `wh:traits-told:${projectId}${eraId ? `:${eraId}` : ''}`;
function toldOf(scope: TraitScope): Record<string, Told> {
  try { return JSON.parse(window.localStorage.getItem(toldKey(scope)) ?? '{}') as Record<string, Told>; } catch { return {}; }
}
function keepTold(scope: TraitScope, writingId: string, row: Told): void {
  try { window.localStorage.setItem(toldKey(scope), JSON.stringify({ ...toldOf(scope), [writingId]: row })); } catch { /* full or closed: it is asked again another day */ }
}

async function readBook(scope: TraitScope, options: { writingId?: string }) {
  const { projectId, eraId } = scope;
  const [project, writings, codex] = await Promise.all([
    db.projects.get(projectId),
    eraId ? listEraRows<Writing>(scope, 'writings') : db.writings.where('projectId').equals(projectId).toArray(),
    eraId ? listEraRows<CodexEntry>(scope, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(),
  ]);
  const context = await traitContextFrom(writings, scope);
  const characters = voiceCharacters(codex), cards = new Map(codex.map(entry => [entry.id, entry]));
  const things = codex.filter(entry => entry.type === 'location' || entry.type === 'item').map((entry): StoryThing => ({ id: entry.id, kind: entry.type === 'location' ? 'place' : 'object', name: entry.title, aliases: readAliases(entry.fields ?? {}) }));
  const cast = contentStamp([characters, things]);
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
    return { key, text: contentStamp(source.text), writingId: source.writingId, paragraphs, narratorId: source.narratorId };
  });
  const known = new Map<string, ReturnType<typeof traitsAt>>();
  const cardAt = (id: string, point: { writingId: string }) => {
    const key = `${id}@${point.writingId}`;
    let rows = known.get(key);
    if (!rows) { const entry = cards.get(id); rows = entry ? traitsAt(entry, point, context) : []; known.set(key, rows); }
    return rows;
  };
  const cardsStamp = contentStamp([codex.map(entry => [entry.id, entry.updatedAt]), context.moments, context.yearDays]);
  return { chapters, characters, things, cards, context, cardAt, order, cardsStamp };
}

export async function traitFindings(scope: TraitScope, options: { entryId?: string; writingId?: string } = {}): Promise<FindingsReport> {
  const { chapters, characters, things, cards, context, cardAt, order, cardsStamp } = await readBook(scope, options);
  const languageOf = (id: string) => cards.has(id) ? cardLanguage(cards.get(id)!) : 'es', wanted = options.entryId ? cards.get(options.entryId)?.type ?? null : undefined;
  const byRule = new Map<string, TraitFinding>();
  for (const chapter of wanted === null ? [] : chapters) {
    const key = `${chapter.key}:${cardsStamp}`;
    let rows = seenByRule.get(key);
    if (!rows) {
      rows = [...findTraitChanges({ chapters: [chapter], characters, languageOf, cardAt }), ...findThingChanges({ chapters: [chapter], things, languageOf, cardAt })];
      if (seenByRule.size >= MAX_READ) seenByRule.delete(seenByRule.keys().next().value as string);
      seenByRule.set(key, rows);
    }
    for (const row of rows) if (!byRule.has(row.id)) byRule.set(row.id, row);        // said again later: the first time counts
  }
  const said = new Set([...byRule.values()].map(row => `${row.characterId}:${row.writingId}:${row.paragraph}:${row.trait}`));
  const told = toldOf(scope);
  const byModel = chapters.flatMap(chapter => told[chapter.writingId]?.key === chapter.text ? told[chapter.writingId].rows : [])
    .filter(row => !byRule.has(row.id) && cards.has(row.characterId) && !said.has(`${row.characterId}:${row.writingId}:${row.paragraph}:${row.trait}`) && !covered(cardAt(row.characterId, row), { part: row.part, es: row.trait, en: row.trait, value: row.value }).covered);
  // «Había ardido», told again chapters after the card took it: a memory, not news.
  const recalled = (row: TraitFinding) => /\b(?:habia|habian|had)\b/.test(fold(row.quote)) && (cards.get(row.characterId)?.traits?.changes ?? []).some(change => change.part === row.part && fold(change.trait) === fold(row.trait) && (order.get(change.writingId) ?? 1e9) <= (order.get(row.writingId) ?? 0)
    && (change.value && row.value ? covered([change], { part: row.part, es: row.trait, en: row.trait, value: row.value }).covered : !change.value && !row.value));
  const all = [...byRule.values(), ...byModel].filter(row => (!options.entryId || row.characterId === options.entryId) && !recalled(row))
    .sort((a, b) => (order.get(a.writingId) ?? 1e9) - (order.get(b.writingId) ?? 1e9) || a.paragraph - b.paragraph || a.column - b.column);
  const no = (row: TraitFinding) => row.key in (cards.get(row.characterId)?.traits?.dismissed ?? {});
  return {
    findings: all.filter(row => !no(row)), dismissed: all.filter(no), unread: chapters.filter(chapter => told[chapter.writingId]?.key !== chapter.text).map(chapter => chapter.writingId),
    chapters: Object.fromEntries(context.moments.map(row => [row.writingId, { chapter: row.chapter, title: row.title }])), names: Object.fromEntries([...characters, ...things].map(row => [row.id, row.name])),
  };
}

/** The model reads one chapter for what the rules miss. What it proposes joins the rest until the text or the cast change. */
export async function askTraits(scope: TraitScope, writingId: string): Promise<number> {
  const { chapters, characters, things, cardAt } = await readBook(scope, { writingId }), chapter = chapters[0];
  if (!chapter) return 0;
  const { askChapter } = await import('./modelPass');
  const rows = await askChapter({ writingId, paragraphs: chapter.paragraphs, characters, things, cardAt: id => cardAt(id, { writingId }) });
  keepTold(scope, writingId, { key: chapter.text, rows });
  notifyDataChanged({ source: 'other', projectId: scope.projectId, table: 'codexEntries' });
  return (await traitFindings(scope, { writingId })).findings.filter(row => row.by === 'model').length;
}

/** The model reads, one after another, the chapters it has not read as they are now. Stops when told to, and goes on where it was. */
export async function askBook(scope: TraitScope, { onRead, signal }: { onRead?: (done: number, total: number) => void; signal?: AbortSignal } = {}): Promise<{ read: number; unread: number }> {
  const { unread } = await traitFindings(scope);
  let read = 0;
  for (const writingId of unread) {
    if (signal?.aborted) break;
    onRead?.(read, unread.length);
    await askTraits(scope, writingId);
    read += 1;
  }
  return { read, unread: unread.length - read };
}

/** The finding goes to the card: from its paragraph on, or to how the story starts when it says it was so before. */
export function keepFinding(scope: TraitScope, finding: TraitFinding, value = finding.value): Promise<TraitReceipt> {
  if (finding.before && value.trim()) return setBaseTrait(scope, finding.characterId, finding.trait, value);
  return setTraitChange(scope, finding.characterId, { part: finding.part, trait: finding.trait, value, writingId: finding.writingId, paragraph: finding.paragraph, quote: finding.quote });
}
export const discardFinding = (scope: TraitScope, finding: Pick<TraitFinding, 'key' | 'characterId'>): Promise<TraitReceipt> => dismissFinding(scope, finding.characterId, finding.key);
