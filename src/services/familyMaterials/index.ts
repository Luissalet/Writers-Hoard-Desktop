// ============================================================================
// What this app holds, for the rest of the family (renderer side)
// ============================================================================
//
// The Hub asks three questions of every app: what things it has, what one of
// them looks like, and to hand one over in a format. The routes live in the
// main process (electron/aibridge/familyMaterials.ts, with the shared helper);
// the answers come from here, because the library is in this window.
//
// Things are listed from the `updatedAt` index and a small card kept per row,
// so asking for the most recent hundred does not read a hundred portraits.

import { db } from '@/db';
import type { CodexEntry, Project, WorldMap, Writing } from '@/types';
import { GLOBAL_NOTES_SCOPE, type Note } from '@/engines/notes/types';
import { gameLine, headOf } from '@/engines/play/family';
import type { PlayGame } from '@/engines/play/types';
import { readAliases } from '@/services/codexReference/aliases';
import { stripHtml } from '@/utils/text';
import { familyStages, type TraitCard } from '@/services/cardTraits/family';
import { sharedTraitContext } from '@/services/cardTraits/store';
import { languageName } from '@/services/translation/languages';
import type { Translation } from '@/services/translation/types';
import { rehearsalCard } from '@/services/rehearsal/family';
import type { Rehearsal } from '@/engines/writings/rehearsal/types';
import { getCodexTypeLabel, STATUS_LABEL } from './labels';

export type ThingKind = 'writing' | 'project' | 'character' | 'place' | 'codex' | 'note' | 'map' | 'world' | 'relief' | 'reading' | 'translation' | 'play' | 'rehearsal';
export interface ThingRow {
  kind: ThingKind; id: string; title: string; updated: number; created: number; revision: string; summary: string;
  project: { uri: string; title: string } | null; formats?: string[]; matched?: boolean;
  /** How a character, a place or an object changes along the story (the Hub's docs/commons/world.md). */
  traits?: ReturnType<typeof familyStages>;
}
export interface ThingQuery { text?: string; since?: number | null; limit?: number; kinds?: string[] | null; id?: string | null }

export const KINDS: readonly ThingKind[] = ['writing', 'character', 'place', 'codex', 'note', 'map', 'world', 'relief', 'reading', 'project', 'translation', 'play', 'rehearsal'];

/** 64 bits of a text, as hex. Not for secrets: it only says whether two contents are the same. */
export function contentStamp(...parts: unknown[]): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (const part of parts) {
    const text = typeof part === 'string' ? part : JSON.stringify(part ?? null);
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ code, 2654435761); h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ 31, 2654435761); h2 = Math.imul(h2 ^ 31, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `r-${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

const clip = (text: string, max = 160) => { const one = text.replace(/\s+/g, ' ').trim(); return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one; };
export const projectUri = (id: string) => `hoard://writer/project/${encodeURIComponent(id)}`;
export const codexKind = (entry: Pick<CodexEntry, 'type'>): 'character' | 'place' | 'codex' => entry.type === 'character' ? 'character' : entry.type === 'location' ? 'place' : 'codex';

/** One line that says who or what this is: a summary the author wrote, or the first facts of the card. */
export function codexGist(entry: Pick<CodexEntry, 'fields' | 'content'>): string {
  const fields = entry.fields ?? {};
  const own = fields.summary || fields.role || fields.occupation || fields.Oficio || fields['Ocupación'] || fields.Resumen || fields.Tipo;
  return clip(own?.trim() ? own : stripHtml(entry.content) || Object.values(fields).find(value => typeof value === 'string' && value.trim()) || '');
}
/** What makes a card another card. The portrait counts; tags and folders do not. */
export function codexRevision(entry: CodexEntry): string {
  return contentStamp(entry.title, entry.type, Object.entries(entry.fields ?? {}).sort(([a], [b]) => a.localeCompare(b)), entry.content, entry.voice?.description ?? '', entry.avatar ? `${entry.avatar.length}:${entry.avatar.slice(-64)}` : '',
    ...(entry.traits?.changes?.length ? [entry.traits.changes.map(({ part, trait, value, writingId, paragraph }) => [part, trait, value, writingId, paragraph ?? null])] : []));
}
export const writingRevision = (row: Pick<Writing, 'title' | 'content'>): string => contentStamp(row.title, row.content);

export type Card = Omit<ThingRow, 'project' | 'traits'> & { projectId: string; /** What its traits are read from, for the kinds that have them. */ card?: TraitCard };
const cards = new Map<string, Card>();
const cached = (kind: ThingKind, id: string, updated: number, make: () => Card): Card => {
  const key = `${kind}:${id}`, known = cards.get(key);
  if (known && known.updated === updated) return known;
  const card = make();
  cards.set(key, card);
  return card;
};

function writingCard(row: Writing): Card {
  return {
    kind: 'writing', id: row.id, title: row.title, updated: row.updatedAt, created: row.createdAt, projectId: row.projectId, revision: writingRevision(row),
    summary: clip([row.kicker || (row.chapter ? `Capítulo ${row.chapter}` : ''), `${row.wordCount.toLocaleString('es-ES')} palabras`, STATUS_LABEL[row.status] ?? '', row.synopsis ?? ''].filter(Boolean).join(' · ')),
  };
}
function codexCard(row: CodexEntry): Card {
  const kind = codexKind(row);
  return {
    kind, id: row.id, title: row.title, updated: row.updatedAt, created: row.createdAt, projectId: row.projectId, revision: codexRevision(row),
    summary: clip([kind === 'codex' ? getCodexTypeLabel(row.type) : '', codexGist(row)].filter(Boolean).join(' · ')),
    ...(['character', 'location', 'item'].includes(row.type) ? { card: { type: row.type, fields: row.fields, content: row.content, voice: row.voice, traits: row.traits } } : {}),
    formats: [...(kind === 'character' ? ['character/json'] : kind === 'place' ? ['place/json'] : ['data/json']), 'text/markdown', ...(row.avatar || row.avatarOriginal ? ['image/png'] : [])],
  };
}
function noteCard(row: Note): Card {
  const title = row.title?.trim() || row.text.split('\n').find(line => line.trim())?.trim() || 'Nota';
  return { kind: 'note', id: row.id, title: clip(title, 120), updated: row.updatedAt, created: row.createdAt, projectId: row.projectId === GLOBAL_NOTES_SCOPE ? '' : row.projectId, revision: contentStamp(row.title ?? '', row.text, row.richHtml ?? ''), summary: clip(row.title ? row.text : row.text.split('\n').slice(1).join(' ')) };
}
function mapCard(row: WorldMap): Card {
  return {
    kind: 'map', id: row.id, title: row.title, updated: row.updatedAt, created: row.createdAt, projectId: row.projectId,
    revision: contentStamp(row.title, row.features ?? [], row.backgroundImage ? `${row.backgroundImage.length}:${row.backgroundImage.slice(-64)}` : ''),
    summary: row.widthKm ? `${row.widthKm.toLocaleString('es-ES')} km de ancho` : '', formats: row.backgroundImage ? ['image/png', 'place/relief'] : [],
  };
}

/** The book in another language, once it has a chapter. Its chapters are told from the index: no text is read. */
async function translationCards(rows: readonly Translation[]): Promise<Card[]> {
  const books = new Map((await db.projects.bulkGet([...new Set(rows.map(row => row.projectId))])).flatMap(row => row ? [[row.id, row.title] as const] : []));
  return (await Promise.all(rows.map(async (row): Promise<Card[]> => {
    const dates = (await db.translatedChapters.where('[translationId+updatedAt]').between([row.id, 0], [row.id, Infinity]).keys() as unknown as Array<[string, number]>).map(key => key[1]);
    if (!dates.length || !books.has(row.projectId)) return [];
    const language = languageName(row.target, 'es');
    return [{
      kind: 'translation', id: row.id, title: row.title || `${books.get(row.projectId)!} (${row.target})`, updated: Math.max(row.updatedAt, ...dates), created: row.createdAt, projectId: row.projectId, revision: contentStamp(row.title, row.updatedAt, dates),
      summary: `Traducción al ${language}, ${dates.length} ${dates.length === 1 ? 'capítulo' : 'capítulos'}`,
    }];
  }))).flat();
}

/** A game is played inside this app: it is as recent as its last page. */
async function gameCard(row: PlayGame): Promise<Card> {
  return { kind: 'play', id: row.id, title: row.title, updated: row.updatedAt, created: row.createdAt, projectId: row.projectId, revision: contentStamp(row.title, row.head ?? ''), summary: gameLine(row, await headOf(row)) };
}

/** A scene being improvised: as recent as its last turn. */
async function rehearsedCard(row: Rehearsal): Promise<Card> {
  const { line } = await rehearsalCard(row);
  return { kind: 'rehearsal', id: row.id, title: row.title, updated: row.updatedAt, created: row.createdAt, projectId: row.projectId, revision: contentStamp(row.title, row.takes, row.active), summary: line };
}

/** What a group of beta readers has read of a book, as one thing: `<project>:<manuscript>`. */
export async function readingCards(only?: string): Promise<Card[]> {
  const rows = (await db.betaReadingStates.toArray()).filter(row => row.read && (!only || `${row.projectId}:${row.manuscriptId}` === only));
  const books = new Map((await db.projects.bulkGet(rows.map(row => row.projectId))).filter((row): row is Project => !!row).map(row => [row.id, row]));
  return rows.flatMap(row => {
    const project = books.get(row.projectId), read = row.read!;
    if (!project) return [];
    const book = project.manuscriptCatalog?.entries?.find(entry => entry.id === row.manuscriptId)?.title || project.title;
    return [{ kind: 'reading' as const, id: `${row.projectId}:${row.manuscriptId}`, title: `Lectura beta de «${book}»`, updated: read.at, created: read.at, projectId: row.projectId, revision: contentStamp(read.at, read.readers, read.scenes, row.dismissed), summary: `${read.readers === 1 ? '1 lector' : `${read.readers} lectores`} · ${read.scenes === 1 ? '1 escena' : `${read.scenes} escenas`}` }];
  });
}
/** Worlds and their printed models bring the map engine's own types with them: loaded when asked for. */
const reliefs = async () => ({ ...await import('./reliefs'), allReliefs: (await import('@/engines/worldgen/relief/store')).allReliefs });

interface Source { table: 'writings' | 'codexEntries' | 'notes'; kind: ThingKind; card: (row: never) => Card }
const INDEXED: Source[] = [
  { table: 'writings', kind: 'writing', card: writingCard as Source['card'] },
  { table: 'codexEntries', kind: 'codex', card: codexCard as Source['card'] },
  { table: 'notes', kind: 'note', card: noteCard as Source['card'] },
];
const CODEX_KINDS = new Set(['character', 'place', 'codex']);

/** The newest rows of a table: ids and dates from the index, the body only of what changed since the last question. */
async function recent(source: Source, since: number | null, limit: number, wants: (kind: string) => boolean): Promise<Card[]> {
  const table = db.table(source.table);
  const indexed = table.schema.idxByName.updatedAt !== undefined;
  if (!indexed) {
    const rows = await table.toArray() as Array<{ updatedAt: number }>;
    return rows.map(row => source.card(row as never)).filter(card => wants(card.kind) && (!since || card.updated >= since));
  }
  const newest = since ? table.where('updatedAt').aboveOrEqual(since).reverse() : table.orderBy('updatedAt').reverse();
  const most = source.table === 'codexEntries' ? Math.max(limit * 4, 400) : limit;
  const [dates, ids] = await Promise.all([newest.clone().limit(most).keys(), newest.clone().limit(most).primaryKeys()]) as [number[], string[]];
  const lookup = (id: string) => (CODEX_KINDS.has(source.kind) ? [...CODEX_KINDS] : [source.kind]).map(kind => cards.get(`${kind}:${id}`)).find(Boolean);
  const stale = ids.filter((id, index) => lookup(id)?.updated !== dates[index]);
  for (let at = 0; at < stale.length; at += 60) {
    for (const row of await table.bulkGet(stale.slice(at, at + 60)) as Array<{ id: string; updatedAt: number } | undefined>) {
      if (!row) continue;
      for (const kind of CODEX_KINDS) if (source.kind === 'codex') cards.delete(`${kind}:${row.id}`);
      const card = source.card(row as never);
      cards.set(`${card.kind}:${card.id}`, card);
    }
  }
  return ids.map(lookup).filter((card): card is Card => !!card && wants(card.kind)).slice(0, limit);
}

/** Words a list row does not show: what the person calls the character, the note's text. */
async function matches(text: string, wants: (kind: string) => boolean): Promise<Set<string>> {
  const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = fold(text).split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  if (!words.length) return out;
  const hit = (value: string) => { const folded = fold(value); return words.every(word => folded.includes(word)); };
  if (wants('character') || wants('place') || wants('codex')) {
    await db.codexEntries.each(entry => { if (hit(`${entry.title} ${readAliases(entry.fields).join(' ')} ${codexGist(entry)}`)) out.add(entry.id); });
  }
  if (wants('note')) await db.notes.each(note => { if (hit(`${note.title ?? ''} ${note.text}`)) out.add(note.id); });
  return out;
}

export async function familyThings(query: ThingQuery): Promise<ThingRow[]> {
  const limit = Math.max(1, Math.min(501, query.limit ?? 100)), since = query.since ?? null;
  const wants = (kind: string) => !query.kinds || query.kinds.includes(kind);
  let found: Card[] = [];
  if (query.id) {
    const id = query.id;
    const [writing, entry, note, map, project, translation, game, world, models] = await Promise.all([db.writings.get(id), db.codexEntries.get(id), db.notes.get(id), db.worldMaps.get(id), db.projects.get(id), db.translations.get(id), db.playGames.get(id), db.generatedWorlds.get(id), wants('relief') ? reliefs().then(each => each.allReliefs(id).then(found => Promise.all(found.map(each.reliefCard)))) : []]);
    if (translation) found.push(...await translationCards([translation]));
    if (game) found.push(await gameCard(game));
    const rehearsed = await db.rehearsals.get(id);
    if (rehearsed) found.push(await rehearsedCard(rehearsed));
    if (writing) found.push(writingCard(writing));
    if (entry) found.push(codexCard(entry));
    if (note) found.push(noteCard(note));
    if (map) found.push(mapCard(map));
    if (id.includes(':')) found.push(...await readingCards(id));
    if (world) found.push((await reliefs()).worldCard(world));
    found.push(...models);
    if (project) { await refreshWritings(); found.push(await projectCard(project)); }
    found = found.filter(card => wants(card.kind));
  } else {
    const hits = query.text ? await matches(query.text, wants) : null;
    // A search has to look past the newest rows.
    const each = query.text ? 5000 : limit;
    const parts = await Promise.all([
      ...INDEXED.filter(source => source.kind === 'codex' ? ['character', 'place', 'codex'].some(wants) : wants(source.kind)).map(source => recent(source, since, each, wants)),
      wants('map') ? db.worldMaps.toCollection().primaryKeys().then(async ids => (await db.worldMaps.bulkGet(ids as string[])).filter((row): row is WorldMap => !!row).map(row => cached('map', row.id, row.updatedAt, () => mapCard(row)))) : [],
      wants('reading') ? readingCards() : [],
      wants('world') ? Promise.all([reliefs(), db.generatedWorlds.toCollection().primaryKeys()]).then(async ([own, ids]) => (await db.generatedWorlds.bulkGet(ids as string[])).flatMap(row => row ? [cached('world', row.id, row.updatedAt, () => own.worldCard(row))] : [])) : [],
      wants('relief') ? reliefs().then(own => own.reliefCards()) : [],
      wants('project') ? refreshWritings().then(() => db.projects.toArray()).then(rows => Promise.all(rows.map(projectCard))) : [],
      wants('translation') ? db.translations.toArray().then(translationCards) : [],
      wants('play') ? db.playGames.toArray().then(rows => Promise.all(rows.map(gameCard))) : [],
      wants('rehearsal') ? db.rehearsals.toArray().then(rows => Promise.all(rows.map(rehearsedCard))) : [],
    ]);
    found = parts.flat();
    if (since) found = found.filter(card => card.updated >= since);
    if (hits) found = found.map(card => hits.has(card.id) ? { ...card, matched: true } : card);
    if (!query.text) { found.sort((a, b) => b.updated - a.updated); found = found.slice(0, limit); }
  }
  const owners = new Map((await db.projects.bulkGet([...new Set(found.map(card => card.projectId).filter(Boolean))])).filter((row): row is Project => !!row).map(row => [row.id, row.title]));
  const stories = new Map(await Promise.all([...new Set(found.filter(row => row.card).map(row => row.projectId))].map(async id => [id, await sharedTraitContext(id)] as const)));
  return found.map(({ projectId, card, ...row }) => {
    const traits = card ? familyStages(card, stories.get(projectId)!) : undefined;
    return { ...row, ...(traits ? { traits } : {}), project: row.kind !== 'project' && owners.has(projectId) ? { uri: projectUri(projectId), title: owners.get(projectId)! } : null };
  });
}

/** Brings every chapter's card up to date; only the ones that changed are read. */
const refreshWritings = () => recent(INDEXED[0], null, 2 ** 31 - 1, () => true);

/** A book is as recent as its last chapter, and changes when its text does. */
async function projectCard(project: Project): Promise<Card> {
  const ids = await db.writings.where('projectId').equals(project.id).primaryKeys() as string[];
  const rows: Card[] = [];
  const unknown = ids.filter(id => !cards.has(`writing:${id}`));
  for (const row of await db.writings.bulkGet(unknown)) if (row) cards.set(`writing:${row.id}`, writingCard(row));
  for (const id of ids) { const card = cards.get(`writing:${id}`); if (card) rows.push(card); }
  const updated = Math.max(project.updatedAt, ...rows.map(row => row.updated));
  const words = rows.reduce((sum, row) => sum + Number((/([\d.]+) palabras/.exec(row.summary)?.[1] ?? '0').replace(/\./g, '')), 0);
  return {
    kind: 'project', id: project.id, title: project.title, updated, created: project.createdAt, projectId: '', revision: contentStamp(project.title, project.author ?? '', rows.map(row => [row.id, row.revision]).sort()),
    summary: clip([`${rows.length} ${rows.length === 1 ? 'capítulo' : 'capítulos'}`, `${words.toLocaleString('es-ES')} palabras`, project.author ?? ''].filter(Boolean).join(' · ')),
  };
}
