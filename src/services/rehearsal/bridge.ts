// AI bridge handlers for rehearsing a scene. They drive the same session the
// screen does, so whoever has the scene open sees it go on.
import { db } from '@/db';
import { cardOf } from '@/engines/writings/rehearsal/cards';
import { figuresOf } from '@/engines/writings/rehearsal/measure';
import { faultName, proseGroup } from '@/engines/writings/rehearsal/narrate';
import { actorFile } from '@/engines/writings/rehearsal/prompts';
import { fold, isNamed } from '@/engines/writings/rehearsal/text';
import { childrenOf, pathTo, selfOf, stageAt, tipFrom, turnsOf } from '@/engines/writings/rehearsal/tree';
import { MANNERS, type Beat, type Manner, type Rehearsal, type Role, type Take } from '@/engines/writings/rehearsal/types';
import { deed } from '@/engines/writings/rehearsal/wall';
import { assertEngineEnabled, assertRowInScope, BridgeError, optBoolean, optEnum, optNumber, optString, optStringArray, requireString, resolveProjectId, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { listEraRows } from '@/services/worldEras/store';
import type { Writing } from '@/types';
import { generateId } from '@/utils/idGenerator';
import { castOf, draftSetup, openingAt, pagesFor, readBrief, strangerOf } from './brief';
import { sendToChapter } from './chapter';
import { sessionFor, setupOf, type Interjection } from './session';
import { bringTurns, chooseTake, createRehearsal, findRehearsal, getRehearsal, leaveOut, listRehearsals, moveTo, readTake, removeRehearsal, type RehearsalUndo } from './store';

type Open = Awaited<ReturnType<typeof readTake>>;
const bad = (message: string): never => { throw new BridgeError('bad-args', message); };
const asBridge = async <T>(work: Promise<T>): Promise<T> => {
  try { return await work; } catch (error) { throw error instanceof BridgeError ? error : new BridgeError('tool-error', error instanceof Error ? error.message : String(error)); }
};

function takeNamed(rehearsal: Rehearsal, wanted: string | undefined): Take | undefined {
  if (!wanted) return undefined;
  return rehearsal.takes.find(({ id, name }) => id === wanted || fold(name) === fold(wanted)) ?? bad(`There is no take "${wanted}". Takes: ${rehearsal.takes.map(({ name }) => name).join(', ')}.`);
}
function roleNamed(rehearsal: Rehearsal, wanted: string): Role {
  const { roles } = rehearsal.setup;
  return roles.find(({ id, name }) => id === wanted || fold(name) === fold(wanted)) ?? roles.find(({ name }) => isNamed(wanted, name)) ?? bad(`"${wanted}" is not in this rehearsal. In it: ${roles.map(({ name }) => name).join(', ')}.`);
}

async function opened(args: ToolArgs, writes: boolean): Promise<Open> {
  const id = requireString(args, 'id'), row = await findRehearsal(id);
  if (!row) throw new BridgeError('not-found', `No rehearsal "${id}". wh_rehearsal_list gives the ones there are.`);
  assertRowInScope(args, row.projectId);
  if (writes) await assertEngineEnabled(row.projectId, 'writings');
  return readTake(id, takeNamed(row, optString(args, 'take'))?.id);
}

/** What the row and the touched turns were, so that the whole step goes back at once. What was played stays as another way. */
async function audited<T extends object>(before: Open, touched: readonly Beat[], result: T, summary: string): Promise<T> {
  const { rehearsal } = before, after = await getRehearsal(rehearsal.id);
  const undo: RehearsalUndo = { kind: 'row', row: rehearsal, beats: touched.map((beat) => ({ ...beat, rehearsalId: rehearsal.id, projectId: rehearsal.projectId })), after: after.updatedAt };
  return withAudit(result, { projectId: rehearsal.projectId, entityId: rehearsal.id, table: 'rehearsals', kind: 'update', before: { __rehearsal: undo }, summary: `${summary} in rehearsal "${rehearsal.title}"` });
}

function turnRow({ rehearsal, beats, path }: Open, beat: Beat, inner: boolean) {
  const names = Object.fromEntries(rehearsal.setup.roles.map((role) => [role.id, role.name])), order = turnsOf(path).findIndex(({ id }) => id === beat.id) + 1;
  if (beat.kind !== 'turn') return { id: beat.id, kind: beat.kind, ...(beat.role ? { who: names[beat.role] } : {}), ...(beat.text ? { text: beat.text } : {}), ...(beat.wants !== undefined ? { wants: beat.wants } : {}), ...(beat.hides !== undefined ? { hides: beat.hides } : {}), ...(beat.kind === 'cut' ? { why: beat.why, lastTurn: beat.keep } : {}) };
  const ways = childrenOf(beats, beat.parent).filter(({ kind, role }) => kind === 'turn' && role === beat.role);
  return {
    id: beat.id, ...(order ? { n: order } : {}), who: names[beat.role!], ...(beat.does ? { does: beat.does } : {}), ...(beat.says ? { says: beat.says + (beat.unsaid !== undefined ? '—' : '') } : {}), ...(beat.to?.length ? { toOnly: beat.to.map((id) => names[id]) } : {}),
    ...(Object.values(beat.others ?? {}).some(({ does }) => does) ? { meanwhile: Object.entries(beat.others!).flatMap(([id, row]) => row.does ? [deed(names[id], row.does)] : []) } : {}),
    ...(ways.length > 1 ? { otherWays: ways.filter(({ id }) => id !== beat.id).map(({ id }) => id) } : {}), ...(beat.mended ? { mended: true } : {}), ...(beat.lie ? { lie: beat.lie } : {}), ...(beat.remark ? { doesNotStand: beat.remark } : {}),
    ...(inner ? {
      noticed: beat.inner?.noticed, kept: beat.inner?.kept, aim: beat.inner?.move, ...(beat.unsaid !== undefined ? { wasGoingToSay: beat.unsaid } : {}), ...(beat.card ? { nudge: cardOf(beat.card)?.name.en } : {}),
      ...(beat.others ? { others: Object.fromEntries(Object.entries(beat.others).map(([id, row]) => [names[id], { noticed: row.noticed, kept: row.kept }])) } : {}),
      ...(beat.returned?.length ? { sentBack: beat.returned.map(({ says, does, faults }) => ({ line: says || does, why: faults.map(({ id, quote }) => `${proseGroup(id).name.en}: ${quote}`) })) } : {}),
    } : {}),
  };
}

const playedSince = async (id: string, before: Open) => { const now = await readTake(id), known = new Set(before.path.map((beat) => beat.id)); return { now, fresh: now.path.filter((beat) => !known.has(beat.id)) }; };

export const REHEARSAL_HANDLERS = {
  async wh_rehearsal_list(args: ToolArgs) {
    const projectId = resolveProjectId(args);
    return { projectId, rehearsals: await listRehearsals(projectId, optString(args, 'writingId')) };
  },

  async wh_rehearsal_create(args: ToolArgs) {
    const projectId = resolveProjectId(args), writingId = requireString(args, 'writingId'), eraId = optString(args, 'eraId');
    await assertEngineEnabled(projectId, 'writings');
    const source = await asBridge(readBrief(projectId, eraId)), cards = castOf(source);
    if (!source.writings.some(({ id }) => id === writingId)) throw new BridgeError('not-found', `No manuscript chapter "${writingId}" in this project.`);
    const wanted = Array.isArray(args.characters) ? (args.characters as Array<Record<string, unknown>>).map((row) => {
      const name = String(row.character ?? ''), card = cards.find(({ id, title }) => id === name || fold(title) === fold(name)) ?? cards.find(({ title }) => isNamed(name, title));
      if (!card && typeof row.who !== 'string') bad(`There is no character card "${name}". Pass who to bring in somebody without one. Cards: ${cards.map(({ title }) => title).join(', ')}.`);
      return { card, row };
    }) : undefined;
    const draft = (from: typeof source) => draftSetup(from, writingId, { paragraph: optNumber(args, 'paragraph'), characterIds: wanted?.flatMap(({ card }) => card?.id ?? []), length: optNumber(args, 'length') });
    const teller = optString(args, 'teller'), narrator = teller && cards.find(({ id, title }) => id === teller || fold(title) === fold(teller));
    let made = draft(source);
    // Whoever says “I” has lived every page told that way, so everybody's file is read again with that in mind.
    if (narrator && made.setup.teller.person === 'first' && source.tellers[writingId] !== narrator.id) made = draft(await asBridge(readBrief(projectId, eraId, { narrator: { writingId, id: narrator.id } })));
    const { setup, opening, dossiers } = made;
    if (!opening.text) bad('The chapter is empty: the scene needs an opening written by the author.');
    for (const { card, row } of wanted ?? []) if (!card) setup.roles.push(strangerOf({ id: generateId('stranger'), name: String(row.character).trim(), self: String(row.who).trim() }, opening.text, setup.roles.map(({ name }) => name), setup.lang, selfOf(setup)));
    if (!setup.roles.length) bad(`Nobody with a card is named in the opening. Pass characters. Cards: ${cards.map(({ title }) => title).join(', ')}.`);
    for (const { card, row } of wanted ?? []) { const role = setup.roles.find(({ id, name }) => card ? id === card.id : name === String(row.character).trim())!; if (typeof row.wants === 'string') role.wants = row.wants; if (typeof row.hides === 'string') role.hides = row.hides; if (row.away === true) role.away = true; }
    setup.place = optString(args, 'place') ?? '';
    setup.things = optStringArray(args, 'things') ?? [];
    if (teller) { const { roleId: _drop, ...how } = setup.teller; void _drop; setup.teller = fold(teller) === 'nobody' ? how : { ...how, roleId: (setup.roles.find(({ id, name }) => id === teller || fold(name) === fold(teller)) ?? bad(`"${teller}" is not in the scene.`)).id }; }
    const row = await createRehearsal({ projectId, writingId, eraId, title: optString(args, 'title') ?? setup.roles.map(({ name }) => name).join(', ').replace(/, (?=[^,]*$)/, setup.lang === 'es' ? ' y ' : ' and '), setup, spot: opening.spot });
    const undo: RehearsalUndo = { kind: 'created', id: row.id };
    return withAudit({
      id: row.id, title: row.title, created: true, opening: setup.opening.slice(0, 400), goesOnAfter: opening.spot, language: setup.lang, teller: { ...setup.teller, name: setup.roles.find(({ id }) => id === setup.teller.roleId)?.name ?? null },
      cast: setup.roles.map((role) => ({ id: role.id, name: role.name, wants: role.wants, hides: role.hides, linesFromTheBook: role.speech.samples.length, memories: role.memory.length, heldBackFromCard: dossiers.find(({ role: { id } }) => id === role.id)?.kept.length ?? 0 })),
    }, { projectId, entityId: row.id, table: 'rehearsals', kind: 'create', before: { __rehearsal: undo }, summary: `set up the rehearsal "${row.title}"` });
  },

  async wh_rehearsal_suggest(args: ToolArgs) {
    const { rehearsal } = await opened(args, false), found = await asBridge(sessionFor(rehearsal.id).wants());
    return { id: rehearsal.id, suggestions: Object.fromEntries(rehearsal.setup.roles.map((role) => [role.name, found[role.id] ?? []])) };
  },

  async wh_rehearsal_get(args: ToolArgs) {
    const open = await opened(args, false), { rehearsal, path, take } = open, setup = setupOf(rehearsal), stage = stageAt(setup, path);
    if (optString(args, 'what') === 'file') { const role = roleNamed(rehearsal, requireString(args, 'role')); return { id: rehearsal.id, role: role.name, file: actorFile(setup, role.id), sawOfTheOpening: role.saw }; }
    const figures = figuresOf(setup, path), inner = optBoolean(args, 'inner') ?? false;
    return {
      id: rehearsal.id, title: rehearsal.title, writingId: rehearsal.writingId, take: { id: take.id, name: take.name }, takes: rehearsal.takes.map(({ id, name, head }) => ({ id, name, turns: turnsOf(pathTo(open.beats, head)).length, active: id === rehearsal.active })),
      place: setup.place, things: setup.things, tension: stage.tension, running: sessionFor(rehearsal.id).get().phase !== 'idle',
      cast: setup.roles.map((role) => ({ id: role.id, name: role.name, here: stage.present.has(role.id), wants: stage.wants[role.id], hides: stage.hides[role.id], ...(stage.room[role.id] ? { where: stage.room[role.id] } : {}) })),
      turns: path.map((beat) => turnRow(open, beat, inner)),
      figures: { ...figures, lengths: Object.fromEntries(setup.roles.map((role) => [role.name, figures.lengths[role.id]])), blind: figures.blind && { accuracy: figures.blind.accuracy, chance: figures.blind.chance, judged: figures.blind.judged } },
      ...(rehearsal.draft ? { pages: { manner: rehearsal.draft.manner, paragraphs: rehearsal.draft.paragraphs.length } } : {}),
    };
  },

  async wh_rehearsal_play(args: ToolArgs) {
    const before = await opened(args, true), { rehearsal } = before, session = sessionFor(rehearsal.id), wanted = optString(args, 'role'), role = wanted ? roleNamed(rehearsal, wanted) : undefined, note = optString(args, 'note');
    if (note && !role) bad('A note for one turn needs role: whose ear it is for.');
    if (optBoolean(args, 'reread')) {
      await asBridge(session.reread());
      const now = await readTake(rehearsal.id);
      return audited(before, before.path, { id: rehearsal.id, played: 0, doNotStand: turnsOf(now.path).filter(({ remark }) => remark).map((beat) => turnRow(now, beat, false)) }, 'read the scene whole');
    }
    await asBridge(session.play({ turns: optNumber(args, 'turns') ?? (role ? 1 : undefined), ...(role || note ? { order: { ...(role ? { roleId: role.id } : {}), ...(note ? { note } : {}) } } : {}) }));
    const { now, fresh } = await playedSince(rehearsal.id, before), cut = now.path.at(-1)?.kind === 'cut';
    return audited(before, [], { id: rehearsal.id, played: turnsOf(fresh).length, turns: fresh.map((beat) => turnRow(now, beat, false)), cut }, `played ${turnsOf(fresh).length} turns`);
  },

  async wh_rehearsal_direct(args: ToolArgs) {
    const before = await opened(args, true), { rehearsal } = before, kind = optEnum(args, 'kind', ['event', 'turn', 'note', 'goal', 'enter', 'exit'] as const) ?? bad('kind is event, turn, note, goal, enter or exit.');
    const text = optString(args, 'text')?.trim(), says = optString(args, 'says')?.trim() ?? '', does = optString(args, 'does')?.trim() ?? '', wants = optString(args, 'wants'), hides = optString(args, 'hides'), heard = optStringArray(args, 'heard')?.map((name) => roleNamed(rehearsal, name).id);
    if (kind !== 'event' && kind !== 'note' && !optString(args, 'role')) bad(`${kind} needs role.`);
    if ((kind === 'event' || kind === 'note') && !text) bad(`${kind} needs text.`);
    if (kind === 'turn' && !says && !does) bad('turn needs says, does or both.');
    if (kind === 'goal' && wants === undefined && hides === undefined) bad('goal needs wants, hides or both.');
    const what: Interjection = { kind, ...(kind === 'event' || (kind === 'note' && !optString(args, 'role')) ? {} : { role: roleNamed(rehearsal, requireString(args, 'role')).id }), ...(text ? { text } : {}), ...(kind === 'turn' ? { says, does } : {}), ...(heard?.length ? { heard } : {}), ...(kind === 'goal' ? { ...(wants !== undefined ? { wants } : {}), ...(hides !== undefined ? { hides } : {}) } : {}) };
    await sessionFor(rehearsal.id).interject(what);
    return audited(before, [], { id: rehearsal.id, done: kind, waiting: sessionFor(rehearsal.id).get().waiting }, `directed (${kind})`);
  },

  async wh_rehearsal_retry(args: ToolArgs) {
    const before = await opened(args, true), { rehearsal } = before, turn = requireString(args, 'turn'), beat = before.beats.find(({ id }) => id === turn), note = optString(args, 'note')?.trim(), session = sessionFor(rehearsal.id);
    if (!beat || beat.kind !== 'turn') throw new BridgeError('not-found', `No turn "${turn}" in this rehearsal.`);
    if (note) await asBridge(session.again(turn, { note }));
    const ids = note ? [] : await asBridge(session.ways(turn, optNumber(args, 'count') ?? 3)), now = await readTake(rehearsal.id);
    const made = note ? [now.path.at(-1)!] : now.beats.filter(({ id }) => ids.includes(id));
    return audited(before, [], { id: rehearsal.id, take: now.take.name, ways: made.map((way) => turnRow(now, way, true)) }, note ? 'played a turn again' : `played ${made.length} other ways`);
  },

  async wh_rehearsal_go(args: ToolArgs) {
    const id = requireString(args, 'id'), before = await opened({ ...args, take: undefined }, true), { rehearsal, beats } = before, turn = optString(args, 'turn'), take = takeNamed(rehearsal, optString(args, 'take'));
    if (!turn && !take) bad('Pass turn or take.');
    if (turn && !beats.some((beat) => beat.id === turn)) throw new BridgeError('not-found', `No turn "${turn}" in this rehearsal.`);
    if (take) await chooseTake(id, take.id); else await moveTo(id, before.path.some((beat) => beat.id === turn) ? turn! : tipFrom(beats, turn!), beats);
    const now = await readTake(id);
    return audited(before, [], { id, take: now.take.name, turns: turnsOf(now.path).length }, 'went to another branch');
  },

  async wh_rehearsal_mend(args: ToolArgs) {
    const before = await opened(args, true), { rehearsal, take } = before, turn = requireString(args, 'turn'), beat = before.beats.find(({ id }) => id === turn), session = sessionFor(rehearsal.id);
    if (!beat || beat.kind !== 'turn') throw new BridgeError('not-found', `No turn "${turn}" in this rehearsal.`);
    const says = optString(args, 'says'), does = optString(args, 'does'), lie = optString(args, 'lie'), out = optBoolean(args, 'out'), bring = optStringArray(args, 'bring') ?? [];
    if (says === undefined && does === undefined && lie === undefined && out === undefined && !bring.length) bad('Pass says, does, lie, out or bring.');
    const lost = bring.filter((id) => !before.beats.some((row) => row.id === id && row.kind === 'turn'));
    if (lost.length) throw new BridgeError('not-found', `No turn "${lost[0]}" in this rehearsal.`);
    if (bring.length && !before.path.some(({ id }) => id === turn)) bad(`Turn "${turn}" is not in ${take.name}: bring puts turns after one of the active take.`);
    if (says !== undefined || does !== undefined) await session.mend(turn, { says, does });
    if (lie !== undefined) await session.lie(turn, lie === '' ? undefined : lie === 'true' ? true : lie);
    if (out !== undefined) await leaveOut(rehearsal.id, take.id, turn, out);
    if (bring.length) { await session.stop(); await bringTurns(rehearsal.id, turn, bring); }
    const now = await readTake(rehearsal.id, take.id);
    return audited(before, [beat], { id: rehearsal.id, turn: turnRow(now, now.beats.find(({ id }) => id === turn)!, true) }, 'mended a turn');
  },

  async wh_rehearsal_tell(args: ToolArgs) {
    const before = await opened(args, true), { rehearsal, take } = before, manners = (optStringArray(args, 'manners') ?? []).filter((manner): manner is Manner => (MANNERS as readonly string[]).includes(manner)), scope = { projectId: rehearsal.projectId, eraId: rehearsal.eraId };
    const rows = scope.eraId ? await listEraRows<Writing>(scope, 'writings') : await db.writings.where('projectId').equals(rehearsal.projectId).toArray(), chapter = rows.find(({ id }) => id === rehearsal.writingId);
    const draft = await asBridge(sessionFor(rehearsal.id).tell(pagesFor(rows, rehearsal.writingId, openingAt(chapter?.content ?? '', rehearsal.spot.paragraph, rehearsal.setup.lang)), { takeId: take.id, ...(manners.length ? { manners } : {}) }));
    const paragraphs = (list: NonNullable<Rehearsal['draft']>['paragraphs']) => list.map(({ text, faults }, n) => ({ n, text, ...(faults?.length ? { toLookAt: faults.map((fault) => `${faultName(fault, 'en')}: ${fault.quote}`) } : {}) }));
    return audited(before, [], { id: rehearsal.id, take: take.name, shown: draft?.manner, versions: (draft?.versions ?? []).map((version) => ({ manner: version.manner, nearTheAuthor: version.distance === undefined ? null : Math.round((1 - version.distance) * 100) / 100, paragraphs: paragraphs(version.paragraphs) })) }, `told ${take.name}`);
  },

  async wh_rehearsal_to_chapter(args: ToolArgs) {
    const { rehearsal } = await opened(args, true), { draft } = rehearsal, manner = optString(args, 'manner');
    if (!draft) return bad('There are no pages yet: call wh_rehearsal_tell first.');
    const version = manner && manner !== draft.manner ? draft.versions?.find((row) => row.manner === manner) ?? bad(`It has not been told that way. Told: ${draft.versions?.map((row) => row.manner).join(', ')}.`) : draft;
    const wanted = Array.isArray(args.paragraphs) ? new Set((args.paragraphs as unknown[]).map(Number)) : null, text = version.paragraphs.filter((_, index) => !wanted || wanted.has(index)).map((paragraph) => paragraph.text);
    if (!text.length) bad('None of those paragraphs exist.');
    const sent = await asBridge(sendToChapter(rehearsal, text));
    if (sent.kind === 'proposal') return withAudit({ id: rehearsal.id, writingId: sent.writingId, proposal: sent.id, paragraphs: text.length, waitingForTheAuthor: true }, { projectId: sent.projectId, entityId: sent.writingId, table: 'writings', kind: 'update', reversible: false, summary: `proposed ${text.length} paragraphs for "${sent.title}"` });
    return withAudit({ id: rehearsal.id, writingId: sent.writingId, revisionIds: sent.revisionIds, paragraphs: text.length, waitingForTheAuthor: true }, { ...(sent.eraId ? { eraId: sent.eraId } : {}), projectId: sent.projectId, entityId: sent.writingId, table: 'writings', kind: 'update', before: sent.before, summary: `proposed ${text.length} paragraphs for "${sent.title}"` });
  },

  async wh_rehearsal_remove(args: ToolArgs) {
    const { rehearsal } = await opened(args, true);
    await sessionFor(rehearsal.id).stop();
    const undo: RehearsalUndo = { kind: 'removed', bundle: await removeRehearsal(rehearsal.id) };
    return withAudit({ id: rehearsal.id, removed: true }, { projectId: rehearsal.projectId, entityId: rehearsal.id, table: 'rehearsals', kind: 'delete', before: { __rehearsal: undo }, summary: `discarded the rehearsal "${rehearsal.title}"` });
  },
};
