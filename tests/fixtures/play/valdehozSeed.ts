// The invented novel of the fixtures as a project in the database.
import { db } from '@/db';
import { VALDEHOZ as W } from './valdehozWorld';

export const PLAY_PROJECT = 'P-valdehoz';
export async function seedValdehoz(projectId = PLAY_PROJECT): Promise<Record<string, string>> {
  const now = Date.now(), ids: Record<string, string> = {}, stamp = { projectId, createdAt: now, updatedAt: now };
  const engines = ['writings', 'codex', 'timeline', 'relationships', 'seeds', 'notes', 'play'];
  await db.projects.add({ id: projectId, title: W.title, mode: 'novelist', type: 'standalone', color: '#c4973b', description: W.about, genres: W.genres, status: 'in-progress', enabledEngines: engines, engineOrder: engines, createdAt: now, updatedAt: now } as never);
  const card = async (type: string, title: string, fields: Record<string, string>) => { const id = `card-${Object.keys(ids).length + 1}`; ids[title] = id; await db.codexEntries.add({ id, ...stamp, type, title, fields, content: '', tags: [], relations: [] } as never); };
  for (const row of W.people) await card('character', row.name, { role: row.role, summary: row.summary, appearance: row.look, personality: row.temper, voice: row.voice, ...(row.secret ? { secret: row.secret } : {}) });
  for (const row of W.places) await card('location', row.name, { summary: row.summary });
  for (const row of W.things) await card('item', row.name, { summary: row.summary });
  for (const [index, row] of W.chapters.entries()) { ids[row.title] = `chapter-${index + 1}`; await db.writings.add({ id: ids[row.title], ...stamp, title: row.title, status: 'draft', content: row.text.split(/\n+/).map((text) => `<p>${text}</p>`).join(''), wordCount: row.text.split(/\s+/).length, chapter: index + 1, tags: [] } as never); }
  for (const [index, row] of W.relations.entries()) await db.relationships.add({ id: `rel-${index}`, ...stamp, entityAId: ids[row.a], entityAType: 'codex-entry', entityAName: row.a, entityBId: ids[row.b], entityBType: 'codex-entry', entityBName: row.b, kind: row.kind, intensity: 2, label: row.label, notes: row.notes, state: row.state, directional: false } as never);
  await db.timelines.add({ id: 'line', ...stamp, title: 'Valdehoz', color: '#c4973b' } as never);
  for (const [index, row] of W.events.entries()) await db.timelineEvents.add({ id: `event-${index}`, ...stamp, timelineId: 'line', title: row.title, description: row.description, date: row.date, dateMode: 'text', eventType: 'point', order: index, lane: '', color: '#c4973b' } as never);
  for (const [index, row] of W.rules.entries()) await db.storyClaims.add({ id: `claim-${index}`, ...stamp, kind: 'world-rule', status: 'canonical', title: row.title, condition: row.condition, effect: row.effect, cost: row.cost, limit: row.limit, exceptions: row.exceptions, evidence: [] } as never);
  return ids;
}
