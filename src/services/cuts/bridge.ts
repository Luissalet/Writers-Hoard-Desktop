import { BridgeError, clampLimit, optBoolean, optNumber, optString, optStringArray, requireString, resolveProjectForEngine, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { eraWritingOperations } from '@/services/worldEras/writings';
import { plain, sentencesOf } from './text';
import { TONES } from './colour';
import { collectPast, pastOfBook } from './collect';
import { beginWith, bringBack, dropCut, fits, noteCut, offerMix, readDrawer, readVersions, restoreCut, searchDrawer, starCut, versionNow, type CutFilter, type Leaf } from './ops';
import { cutsDb, type Cut } from './store';
import { changesFrom, compareTexts, mergeTexts } from './compare';
import { lifeOf, pastOf, textOfScene, type Scene, type Version } from './versions';
import { lookNow } from './watch';

const iso = (at: number) => new Date(at).toISOString();
const dateArg = (args: ToolArgs, key: string): number | undefined => { const raw = optString(args, key); if (!raw) return undefined; const at = Date.parse(raw); if (Number.isNaN(at)) throw new BridgeError('bad-args', `${key} is not a date.`); return at; };
const failure = (error: unknown): never => {
  const code = error instanceof Error ? error.message : String(error);
  if (code === 'cut_missing') throw new BridgeError('not-found', 'There is no cut passage with that id in this project.');
  if (code === 'writing_missing') throw new BridgeError('not-found', 'That chapter is not in this project.');
  if (code === 'scene_missing') throw new BridgeError('conflict', 'The scene could not be found in the chapter as it is now.');
  throw error;
};
const describe = (leaf: Leaf, names: Map<string, { name: string }>, whole = false) => ({
  id: leaf.id, kind: leaf.kind, text: whole || leaf.text.length <= 600 ? leaf.text : `${leaf.text.slice(0, 600)}…`, words: leaf.words, chapter: { id: leaf.writingId, title: leaf.chapter }, cutAt: iso(leaf.at), writtenAt: iso(leaf.born), by: leaf.by, ...(leaf.tool ? { tool: leaf.tool } : {}),
  people: leaf.people.map(id => names.get(id)?.name ?? id), places: leaf.places.map(id => names.get(id)?.name ?? id), tone: leaf.tone, manner: leaf.manner, starred: !!leaf.star, ...(leaf.note ? { note: leaf.note } : {}),
  ...(leaf.returned ? { returned: { writingId: leaf.returned.writingId, at: iso(leaf.returned.at) } } : {}), ...(leaf.dropped ? { dropped: true } : {}), ...(leaf.times > 1 ? { times: leaf.times } : {}),
  ...(whole ? { before: leaf.before, after: leaf.after, ...(leaf.instead ? { inItsPlace: leaf.instead } : {}) } : {}),
});

async function list(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'writings'), { leaves, names } = await readDrawer(projectId), limit = clampLimit(optNumber(args, 'limit'), 30, 100);
  const named = (key: 'person' | 'place'): string | undefined => {
    const raw = optString(args, key);
    if (!raw) return undefined;
    if (names.names.has(raw)) return raw;
    const kind = key === 'person' ? 'character' : 'place', wanted = plain(raw), found = [...names.names.values()].filter(item => item.kind === kind && [item.name, ...item.aliases].some(name => plain(name) === wanted || plain(name).split(' ').includes(wanted)));
    if (found.length !== 1) throw new BridgeError(found.length ? 'bad-args' : 'not-found', found.length ? `«${raw}» could be ${found.map(item => item.name).join(', ')}: pass the id.` : `No ${kind} called «${raw}» in the Codex.`);
    return found[0].id;
  };
  const tone = optString(args, 'tone') as CutFilter['tone'], kind = optString(args, 'kind') as Cut['kind'] | undefined;
  if (tone && !(TONES as readonly string[]).includes(tone)) throw new BridgeError('bad-args', `tone must be one of ${TONES.join(', ')}.`);
  const filter: CutFilter = { writingId: optString(args, 'writingId'), person: named('person'), place: named('place'), tone, manner: optString(args, 'manner') as CutFilter['manner'], starred: optBoolean(args, 'starred'), returned: optBoolean(args, 'returned'), since: dateArg(args, 'since'), until: dateArg(args, 'until'), by: optString(args, 'by') as CutFilter['by'], ...(kind ? { kinds: [kind] } : {}) };
  let found = leaves.filter(leaf => fits(leaf, filter)), sense: boolean | undefined;
  const q = optString(args, 'q')?.trim();
  if (q) { const answer = await searchDrawer(projectId, q), rank = new Map(answer.ids.map((id, index) => [id, index])); sense = answer.sense; found = found.filter(leaf => rank.has(leaf.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!); }
  return { projectId, total: found.length, ...(q ? { bySense: sense } : {}), cuts: found.slice(0, limit).map(leaf => describe(leaf, names.names)) };
}
async function get(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'writings'), id = requireString(args, 'id'), { leaves, names } = await readDrawer(projectId), leaf = leaves.find(row => row.id === id);
  return leaf ? { projectId, ...describe(leaf, names.names, true) } : failure(new Error('cut_missing'));
}
async function update(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'writings'), id = requireString(args, 'id'), star = optBoolean(args, 'star'), note = typeof args.note === 'string' ? args.note : undefined, drop = optBoolean(args, 'drop');
  if (star === undefined && note === undefined && drop === undefined) throw new BridgeError('bad-args', 'Pass star, note or drop.');
  const before = await cutsDb().cuts.get([projectId, id]);
  if (!before) return failure(new Error('cut_missing'));
  if (star !== undefined) await starCut(projectId, id, star);
  if (note !== undefined) await noteCut(projectId, id, note);
  if (drop !== undefined) await dropCut(projectId, id, drop);
  const now = (await cutsDb().cuts.get([projectId, id]))!;
  return withAudit({ id, starred: !!now.star, note: now.note ?? '', dropped: !!now.dropped }, { projectId, entityId: id, summary: 'changed a passage of the drawer', before: { __cut: before } });
}
async function back(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'writings'), id = requireString(args, 'id'), writingId = optString(args, 'writingId');
  const near = optString(args, 'near'), done = await bringBack(projectId, id, writingId || near ? { writingId: writingId ?? (await cutsDb().cuts.get([projectId, id]))?.writingId ?? '', near } : undefined).catch(failure);
  return withAudit({ ...done }, { projectId, entityId: done.writingId, summary: 'proposed bringing back a cut passage', reversible: false });
}
async function begin(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'writings'), ids = optStringArray(args, 'ids') ?? [];
  if (!ids.length) throw new BridgeError('bad-args', 'Pass at least one id.');
  const writing = await beginWith(projectId, ids, optString(args, 'title')).catch(failure) as { id: string; title: string; wordCount: number };
  return withAudit({ id: writing.id, title: writing.title, words: writing.wordCount }, { projectId, entityId: writing.id, summary: `started «${writing.title}» from the drawer` });
}
async function collect(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'writings'), writingId = optString(args, 'writingId'), past = await pastOfBook(projectId, writingId);
  const about = { projectId, chapters: past.chapters.length, versions: past.versions, since: past.since ? iso(past.since) : null, alreadyRead: past.done };
  if (!optBoolean(args, 'confirm')) return { ...about, collected: false, next: 'Call again with confirm: true to gather them.' };
  return { ...about, collected: true, ...await collectPast(projectId, { writingId }) };
}

async function versionsOf(args: ToolArgs): Promise<{ projectId: string; writingId: string; eraId?: string; now: Version; drafts: Version[]; n: number; scene: Scene; html: string }> {
  const projectId = await resolveProjectForEngine(args, 'writings'), writingId = requireString(args, 'writingId'), eraId = optString(args, 'eraId');
  const row = await eraWritingOperations({ projectId, eraId }).getWriting(writingId);
  if (!row || row.projectId !== projectId) return failure(new Error('writing_missing'));
  await lookNow(projectId, writingId, eraId).catch(() => undefined);
  const now = versionNow(row.content, row.title, row.updatedAt), n = optNumber(args, 'scene') ?? 0, scene = now.scenes[n];
  if (!scene) throw new BridgeError('bad-args', now.scenes.length ? `The chapter has ${now.scenes.length} scenes: scene goes from 0 to ${now.scenes.length - 1}.` : 'The chapter is empty.');
  return { projectId, writingId, eraId, now, drafts: await readVersions(projectId, writingId, eraId), n, scene, html: row.content };
}
async function drafts(args: ToolArgs): Promise<unknown> {
  const { projectId, writingId, now, drafts: all, n, scene } = await versionsOf(args), life = lifeOf(scene, now, all);
  return { projectId, writingId, scene: n, scenes: now.scenes.length, drafts: life.map(({ scene: then, version }, index) => ({ draft: version.key, at: iso(version.at), ...(version.name ? { name: version.name } : {}), words: then.words, opening: then.paragraphs[0].t.slice(0, 160), ...(life[index + 1] ? { changedFromTheOneBefore: compareTexts(textOfScene(life[index + 1].scene), textOfScene(then)).summary } : {}) })) };
}
const chosen = (key: string, now: Version, all: readonly Version[]): Version => { const found = key === 'now' ? now : all.find(version => version.key === key); if (!found) throw new BridgeError('not-found', `No draft «${key}». Read them with wh_scene_drafts.`); return found; };
function sceneIn(version: Version, now: Version, all: readonly Version[], scene: Scene): Scene {
  if (version.now) return scene;
  const found = lifeOf(scene, now, all.map(each => each.key === version.key ? { ...each, name: each.name ?? ' ' } : each)).find(step => step.version.key === version.key);
  if (!found) throw new BridgeError('not-found', 'That scene is not in that draft: it had not been written yet.');
  return found.scene;
}
async function draft(args: ToolArgs): Promise<unknown> {
  const { projectId, writingId, now, drafts: all, n, scene } = await versionsOf(args), version = chosen(requireString(args, 'draft'), now, all), whole = optBoolean(args, 'whole') === true;
  const about = { projectId, writingId, scene: whole ? null : n, draft: version.key, at: iso(version.at), title: version.title };
  if (whole) return { ...about, words: version.words, text: version.scenes.map(textOfScene).join('\n\n* * *\n\n') };
  const mine = sceneIn(version, now, all, scene), other = optString(args, 'against');
  if (!other) return { ...about, words: mine.words, text: textOfScene(mine) };
  const second = chosen(other, now, all), { summary, changes } = compareTexts(textOfScene(mine), textOfScene(sceneIn(second, now, all, scene)));
  return { ...about, against: second.key, summary, changes: changes.map(({ id, op, how, label, before, after }) => ({ id, op, how, where: label.es, before, after })) };
}
async function sentence(args: ToolArgs): Promise<unknown> {
  const { projectId, writingId, now, drafts: all } = await versionsOf({ ...args, scene: undefined }), wanted = plain(requireString(args, 'sentence'));
  const every = now.scenes.flatMap(scene => scene.paragraphs).flatMap(paragraph => sentencesOf(paragraph.t).map(item => item.t)), found = every.find(text => plain(text) === wanted) ?? every.find(text => plain(text).startsWith(wanted)) ?? every.find(text => plain(text).includes(wanted));
  if (!found) throw new BridgeError('not-found', 'That sentence is not in the chapter as it is now.');
  const turns = await cutsDb().turns.where('[projectId+writingId]').equals([projectId, writingId]).toArray();
  return { projectId, writingId, readings: pastOf(found, turns, all).map(reading => ({ text: reading.text, ...(reading.at ? { since: iso(reading.at) } : {}), ...(reading.until ? { until: iso(reading.until) } : {}), ...(reading.by ? { by: reading.by } : {}) })) };
}
async function mix(args: ToolArgs): Promise<unknown> {
  const { projectId, writingId, eraId, now, drafts: all, n, scene } = await versionsOf(args), a = chosen(requireString(args, 'first'), now, all), b = chosen(requireString(args, 'second'), now, all);
  const first = textOfScene(sceneIn(a, now, all, scene)), second = textOfScene(sceneIn(b, now, all, scene)), comparison = compareTexts(first, second), known = new Set(comparison.changes.map(change => change.id));
  if (comparison.same) throw new BridgeError('bad-args', 'The scene reads the same in both.');
  const from = optString(args, 'from'), keep = from ? changesFrom(comparison, from) : optStringArray(args, 'keep');
  if (!keep?.length || keep.some(id => !known.has(id))) throw new BridgeError('bad-args', `Pass from or keep with change ids of wh_scene_draft_get (${[...known].slice(0, 12).join(', ')}).`);
  const label = (version: Version) => version.now ? 'ahora' : version.name ?? new Date(version.at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const done = await offerMix({ projectId, writingId, eraId }, n, mergeTexts(first, second, keep), label(a), label(b)).catch(failure) as Awaited<ReturnType<typeof offerMix>>;
  return withAudit({ ...done, writingId }, { projectId, entityId: writingId, summary: 'proposed a mix of two drafts of a scene', reversible: false });
}
export const CUTS_HANDLERS: Record<string, (args: ToolArgs) => Promise<unknown>> = {
  wh_cuts_list: list, wh_cuts_get: get, wh_cuts_update: update, wh_cuts_bring_back: back, wh_cuts_begin: begin, wh_cuts_collect: collect,
  wh_scene_drafts: drafts, wh_scene_draft_get: draft, wh_sentence_history: sentence, wh_scene_mix: mix,
};
/** Undo of `wh_cuts_update`: the passage as it was. */
export async function undoCutChange(before: Record<string, unknown>): Promise<boolean> {
  const cut = before.__cut as Cut | undefined;
  if (!cut?.id) return false;
  await restoreCut(cut);
  return true;
}
