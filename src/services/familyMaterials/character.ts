// ============================================================================
// A character or a place as other apps read it
// ============================================================================
//
// One shape for everybody (character/json, place/json): who they are, how they
// look, how they speak, lines of their own from the manuscript, who they know
// and where they appear. A game builds a trainer from it, a video studio a cast
// member, a sculptor a figure; none of them has to know this app's card forms.

import { db } from '@/db';
import { htmlToMarkdown } from '@/engines/writings/manuscriptExport';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { isAliasField, readAliases } from '@/services/codexReference/aliases';
import { stripHtml } from '@/utils/text';
import type { CodexEntry, Writing } from '@/types';
import { ageOf, readNumber } from '@/engines/codex/traits/model';
import { phrase, traitsAnswer } from '@/services/cardTraits/family';
import { traitContext } from '@/services/cardTraits/store';
import { readVoiceGender } from '@/engines/writings/voice/dialogue';
import { codexGist, codexKind, codexRevision, contentStamp, projectUri } from './index';
import { fieldLabel } from './labels';

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const LOOK = /^(physical|appearance|look|aspect|fisic|descripcion fisica|hair|eyes?|height|build|skin|clothing|outfit|cabello|pelo|ojos|altura|complexi|ropa|vestuario)/;
const NATURE = /^(personality|personalidad|caracter|temperament|flaws?|defecto|virtu)/;
const ROLE = /^(role|rol|papel|occupation|ocupacion|oficio|profesion|job)/;
const SPEECH = /^(voice|voz|speech|habla|como habla)/;

export interface CharacterRelation { name: string; uri: string; label: string }
export async function characterRelations(entry: Pick<CodexEntry, 'id' | 'projectId'>): Promise<CharacterRelation[]> {
  const rows = (await db.relationships.where('projectId').equals(entry.projectId).toArray()).filter(row => row.entityAId === entry.id || row.entityBId === entry.id);
  const others = new Map((await db.codexEntries.bulkGet([...new Set(rows.map(row => row.entityAId === entry.id ? row.entityBId : row.entityAId))])).filter((row): row is CodexEntry => !!row).map(row => [row.id, row]));
  return rows.flatMap(row => {
    const other = others.get(row.entityAId === entry.id ? row.entityBId : row.entityAId);
    return other ? [{ name: other.title, uri: `hoard://writer/${codexKind(other)}/${encodeURIComponent(other.id)}`, label: row.label ?? '' }] : [];
  });
}

/** The chapters whose text names the entry, in the book's order. */
export async function appearances(entry: CodexEntry, writings?: Writing[]): Promise<Array<{ uri: string; title: string; chapter?: number; times: number }>> {
  const names = [entry.title, ...readAliases(entry.fields)].map(name => fold(name).trim()).filter(name => name.length > 2);
  if (!names.length) return [];
  const escaped = names.sort((a, b) => b.length - a.length).map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped})(?![\\p{L}\\p{N}])`, 'gu');
  const rows = (writings ?? await db.writings.where('projectId').equals(entry.projectId).toArray()).filter(row => row.status !== 'idea').sort(compareManuscriptOrder);
  return rows.flatMap(row => {
    const times = fold(stripHtml(row.content)).match(pattern)?.length ?? 0;
    return times ? [{ uri: `hoard://writer/writing/${encodeURIComponent(row.id)}`, title: row.title, ...(row.chapter ? { chapter: row.chapter } : {}), times }] : [];
  });
}

/** The card at a moment of the story (`at:<chapter>`; absent, the latest). Null when there is no such chapter. */
export async function codexDocument(entry: CodexEntry, maxQuotes = 12, locator?: string | null): Promise<Record<string, unknown> | null> {
  const kind = codexKind(entry), context = await traitContext({ projectId: entry.projectId });
  const now = traitsAnswer(entry, locator, context, value => contentStamp(value));
  if (!now) return null;
  const reached = now.at ? new Set(context.moments.filter(row => row.order <= now.at!.order).map(row => row.writingId)) : null;
  const project = await db.projects.get(entry.projectId);
  const pick = (test: RegExp) => Object.entries(entry.fields ?? {}).filter(([key, value]) => typeof value === 'string' && value.trim() && test.test(fold(key)));
  const joined = (rows: Array<[string, string]>) => rows.length === 1 ? rows[0][1].trim() : rows.map(([key, value]) => `${fieldLabel(key).es}: ${value.trim()}`).join('\n');
  const used = new Set<string>();
  const take = (test: RegExp) => { const rows = pick(test); rows.forEach(([key]) => used.add(key)); return joined(rows) || undefined; };
  const role = kind === 'character' ? take(ROLE) : undefined, appearance = take(LOOK), personality = kind === 'character' ? take(NATURE) : undefined, spoken = kind === 'character' ? take(SPEECH) : undefined;
  const fields = Object.fromEntries(Object.entries(entry.fields ?? {}).filter(([key, value]) => !used.has(key) && !isAliasField(key) && key !== 'summary' && key !== 'name' && typeof value === 'string' && value.trim()).map(([key, value]) => [fieldLabel(key).es, value]));
  let quotes: Array<{ text: string; chapter: string }> = [];
  if (kind === 'character') {
    const { buildVoiceReport } = await import('@/services/voice/report');
    const report = await buildVoiceReport(entry.projectId);
    quotes = report.lines.filter(line => line.speakerId === entry.id && line.text.length > 8 && (!reached || !line.writingId || reached.has(line.writingId))).slice(0, maxQuotes).map(line => ({ text: line.text, chapter: report.sources[line.writingId ?? line.sceneId ?? ''] ?? '' }));
  }
  const drop = <T extends Record<string, unknown>>(value: T) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== '' && !(Array.isArray(item) && !item.length) && !(item && typeof item === 'object' && !Array.isArray(item) && !Object.keys(item).length)));
  // What the story has changed is said as it is at that moment; what it has not, in the author's own words.
  const said = (part: 'look' | 'temper' | 'voice' | 'role', own: string | undefined) => now.changed.has(part) ? phrase(now.rows, [part]) || undefined : own;
  const gender = kind === 'character' ? readVoiceGender(entry.fields ?? {}) : undefined;
  const age = now.values.age ? readNumber(Object.values(now.values.age)[0]) : ageOf(entry);
  return drop({
    v: 1, kind: kind === 'codex' ? entry.type : kind, name: entry.title, aliases: readAliases(entry.fields), role: said('role', role), summary: codexGist(entry),
    description: entry.content ? htmlToMarkdown(entry.content).trim() : undefined, appearance: said('look', appearance), clothes: phrase(now.rows, ['clothes']) || undefined,
    personality: said('temper', personality), speech: said('voice', entry.voice?.description || spoken), age: age ?? undefined,
    sex: gender === 'feminine' ? 'f' : gender === 'masculine' ? 'm' : undefined, at: now.at, traits: now.traits, quotes, fields, tags: entry.tags,
    relations: kind === 'character' ? await characterRelations(entry) : undefined, appears_in: await appearances(entry),
    project: project ? { uri: projectUri(project.id), title: project.title } : undefined,
    uri: `hoard://writer/${kind}/${encodeURIComponent(entry.id)}`, revision: codexRevision(entry),
  });
}
