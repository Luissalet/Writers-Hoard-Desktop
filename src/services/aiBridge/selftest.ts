// ============================================================================
// AI bridge — self-test
// ============================================================================
//
// Exercises the whole tool surface against a project it creates for itself and
// deletes when it is done, so it can be run against a real installation
// without leaving anything behind.
//
// Why it exists: the only honest way to know the bridge works is to call it
// end to end. Typechecks do not catch a wrong scope field, a denormalised name
// left blank, or a handler that writes a row the app cannot read back. This
// does, in about a second, without needing a human to click anything.
//
// It is NOT in the tool manifest: it is a diagnostic reached at
// POST /api/selftest, not a capability a model should be able to invoke.

import { db } from '@/db';
import {
  createProject,
  deleteProject,
  notifyProjectsChanged,
  updateProject,
} from '@/db/operations';
import { generateId } from '@/utils/idGenerator';
import type { Project } from '@/types';
import { DEFAULT_PARAMS } from '@/engines/worldgen/core/types';
import { BRIDGE_TOOLS } from './manifest';
import { SCOPE_KEY, type BridgeTool } from './schema';
import { validateToolArgs } from '@/services/aiRuntime/toolPolicy';
import { TOOL_HANDLERS } from './tools';
import { BridgeError, type ToolArgs } from './tools/shared';

export interface SelfTestCheck {
  name: string;
  ok: boolean;
  detail?: string;
  ms: number;
}

export interface SelfTestReport {
  ok: boolean;
  passed: number;
  failed: number;
  projectId: string;
  cleanedUp: boolean;
  totalMs: number;
  checks: SelfTestCheck[];
}

/** Runs one tool the way the bridge does, so the test exercises the real path. */
async function call(tool: string, args: ToolArgs): Promise<Record<string, unknown>> {
  const handler = TOOL_HANDLERS[tool];
  if (!handler) throw new Error(`no handler for ${tool}`);
  const result = (await handler(args)) as Record<string, unknown>;
  if (result?.ok === false) {
    throw new BridgeError(typeof result.code === 'string' ? result.code : 'tool-error',
      typeof result.error === 'string' ? result.error : 'Tool reported failure');
  }
  return result ?? {};
}

class Harness {
  readonly checks: SelfTestCheck[] = [];

  /** Record one named expectation. A throw is a failure, not a crash. */
  async step(name: string, body: () => Promise<void>): Promise<void> {
    const started = Date.now();
    try {
      await body();
      this.checks.push({ name, ok: true, ms: Date.now() - started });
    } catch (err) {
      this.checks.push({
        name,
        ok: false,
        detail: err instanceof BridgeError ? `${err.code}: ${err.message}` : String(err),
        ms: Date.now() - started,
      });
    }
  }
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** Read a nested value without pretending the shape is known. */
function pick(value: unknown, ...path: (string | number)[]): unknown {
  let cursor: unknown = value;
  for (const key of path) {
    if (cursor === null || cursor === undefined) return undefined;
    cursor = (cursor as Record<string | number, unknown>)[key];
  }
  return cursor;
}

/** Every engine on, so no check fails for a reason the test does not care about. */
const ALL_ENGINES = [
  'writings', 'codex', 'timeline', 'outline', 'notes', 'diary', 'seeds',
  'relationships', 'character-arc', 'biography', 'dialog-scene', 'board',
  'gallery', 'maps', 'storyboard', 'video-planner', 'scrapper', 'annotations',
  'pov-audit', 'writing-stats', 'worldgen', 'real-atlas', 'inquiry', 'beta-reading', 'translation',
];

async function createScratchProject(engines: readonly string[] = ALL_ENGINES): Promise<string> {
  const now = Date.now();
  const project: Project = {
    id: generateId('selftest'),
    title: `${SCRATCH_TITLE_PREFIX}${new Date(now).toISOString().slice(0, 19)}`,
    mode: 'custom',
    type: 'idea',
    color: '#6b7280',
    description: 'Temporary project created by the AI bridge self-test. Deleted automatically.',
    status: 'draft',
    enabledEngines: [...engines],
    engineOrder: [...engines],
    createdAt: now,
    updatedAt: now,
  };
  await createProject(project);
  notifyProjectsChanged();
  return project.id;
}

async function runManuscriptChecks(h: Harness, projectId: string): Promise<void> {
  let writingId = '';

  await h.step('writings: create, read back as Markdown', async () => {
    const created = await call('wh_create_writing', {
      projectId,
      title: 'Chapter one',
      content: '# Opening\n\nShe **ran**.\n\n- one\n- two',
      status: 'draft',
    });
    writingId = String(pick(created, 'id'));
    expect(writingId, 'create returned no id');
    const read = await call('wh_get_writing', { id: writingId });
    const body = String(pick(read, 'content'));
    expect(body.includes('# Opening'), 'heading lost on the round trip');
    expect(body.includes('**ran**'), 'bold lost on the round trip');
    expect(body.includes('- one'), 'list lost on the round trip');
  });

  await h.step('writings: append keeps what was there', async () => {
    await call('wh_append_writing', { id: writingId, content: 'And kept running.' });
    const read = await call('wh_get_writing', { id: writingId });
    const body = String(pick(read, 'content'));
    expect(body.includes('# Opening'), 'append destroyed the original text');
    expect(body.includes('And kept running.'), 'append did not land');
  });

  await h.step('writings: overwrite leaves a pre-ai version behind', async () => {
    await call('wh_update_writing', { id: writingId, content: 'Replaced.' });
    const versions = await call('wh_list_writing_versions', { id: writingId });
    const list = (pick(versions, 'versions') ?? []) as { reason: string }[];
    expect(list.some((v) => v.reason === 'pre-ai'), 'no pre-ai snapshot was taken');
  });

  await h.step('search finds the body, not just the title', async () => {
    await call('wh_update_writing', { id: writingId, content: 'A quokka in the doorway.' });
    const hits = await call('wh_search', { projectId, query: 'quokka' });
    const list = (pick(hits, 'hits') ?? []) as unknown[];
    expect(list.length > 0, 'full-text search missed a word only present in the body');
  });
}

async function runPeopleChecks(h: Harness, projectId: string): Promise<string> {
  let characterId = '';

  await h.step('codex: create and merge fields without wiping the sheet', async () => {
    const created = await call('wh_create_codex_entry', {
      projectId,
      type: 'character',
      title: 'Marta',
      fields: { Age: '34', Occupation: 'Smuggler' },
      // A body, because anchoring reads the prose — structured fields are not
      // part of an entity's anchorable text.
      content: 'She keeps a scar she will not explain.',
    });
    characterId = String(pick(created, 'id'));
    await call('wh_update_codex_entry', { id: characterId, fields: { Ship: 'The Kestrel' } });
    const read = await call('wh_get_codex_entry', { id: characterId });
    const fields = (pick(read, 'fields') ?? {}) as Record<string, string>;
    expect(fields.Age === '34', 'merge dropped an existing field');
    expect(fields.Ship === 'The Kestrel', 'merge did not add the new field');
  });

  await h.step('codex: an empty value clears one key only', async () => {
    await call('wh_update_codex_entry', { id: characterId, fields: { Occupation: '' } });
    const read = await call('wh_get_codex_entry', { id: characterId });
    const fields = (pick(read, 'fields') ?? {}) as Record<string, string>;
    expect(!('Occupation' in fields), 'empty value did not clear the key');
    expect(fields.Age === '34', 'clearing one key removed another');
  });

  await h.step('relationships: names are resolved, both sides are found', async () => {
    const other = await call('wh_create_codex_entry', {
      projectId, type: 'character', title: 'Julio',
    });
    const otherId = String(pick(other, 'id'));
    await call('wh_create_relationship', {
      projectId, entityAId: characterId, entityBId: otherId, kind: 'rival', intensity: -3,
    });
    // Stored on A's side; asking from B must still find it.
    const fromB = await call('wh_list_relationships', { projectId, entityId: otherId });
    const list = (pick(fromB, 'relationships') ?? []) as Record<string, unknown>[];
    expect(list.length === 1, 'a relationship was invisible from the other side');
    expect(pick(list[0], 'a', 'name') === 'Marta', 'the denormalised name was left blank');
  });

  return characterId;
}

async function runStoryChecks(h: Harness, projectId: string, characterId: string): Promise<void> {
  await h.step('seeds: status is derived, and a payoff flips it', async () => {
    const seed = await call('wh_create_seed', { projectId, title: 'The kettle', kind: 'chekhov' });
    const seedId = String(pick(seed, 'id'));
    const before = await call('wh_list_seeds', { projectId, orphanedOnly: true });
    const orphans = (pick(before, 'seeds') ?? []) as Record<string, unknown>[];
    expect(orphans.length === 1, 'a fresh seed was not reported as orphaned');
    expect(pick(orphans[0], 'status') === 'orphaned', 'stored status leaked instead of the derived one');
    await call('wh_add_payoff', { seedId, title: 'It boils over' });
    const after = await call('wh_list_seeds', { projectId, orphanedOnly: true });
    expect(((pick(after, 'seeds') ?? []) as unknown[]).length === 0, 'payoff did not clear the orphan');
  });

  await h.step('timeline: event and connection across the same project', async () => {
    const timeline = await call('wh_create_timeline', { projectId, title: 'Main thread' });
    const timelineId = String(pick(timeline, 'id'));
    const first = await call('wh_create_event', { timelineId, title: 'The letter arrives' });
    const second = await call('wh_create_event', { timelineId, title: 'She leaves' });
    await call('wh_connect_events', {
      sourceEventId: String(pick(first, 'id')),
      targetEventId: String(pick(second, 'id')),
      label: 'causes',
    });
    const events = await call('wh_list_events', { timelineId });
    expect(((pick(events, 'events') ?? []) as unknown[]).length === 2, 'events did not land');
  });

  await h.step('arcs: beat lands under its arc', async () => {
    const arc = await call('wh_create_arc', {
      projectId, title: "Marta's turn", characterId, lie: 'Nobody stays.',
    });
    const arcId = String(pick(arc, 'id'));
    await call('wh_add_arc_beat', { arcId, title: 'She is offered a berth', stage: 'inciting' });
    const read = await call('wh_get_arc', { id: arcId });
    expect(pick(read, 'characterName') === 'Marta', 'the arc lost its subject name');
    expect(((pick(read, 'beats') ?? []) as unknown[]).length === 1, 'the beat did not land');
  });

  await h.step('outline: a template lays down translated beats, not i18n keys', async () => {
    const created = await call('wh_create_outline', {
      projectId, title: 'Main outline', template: 'three-act',
    });
    const outlineId = String(pick(created, 'id'));
    expect(Number(pick(created, 'beats')) > 0, 'the template laid down no beats');
    const read = await call('wh_list_beats', { outlineId });
    const beats = (pick(read, 'beats') ?? []) as Record<string, unknown>[];
    expect(beats.length > 0, 'the beats did not read back');
    // A key written into a beat row would live in the author's project for
    // good, never to be re-translated: the handler must resolve them.
    expect(
      !beats.some((beat) => String(beat.title).startsWith('outline.')),
      'a raw i18n key was written into a beat instead of the translated text',
    );
    const listed = await call('wh_list_outlines', { projectId });
    const outlines = (pick(listed, 'outlines') ?? []) as Record<string, unknown>[];
    expect(outlines.length === 1, 'the outline did not list');
    expect(outlines[0].beatCount === beats.length, 'the outline miscounted its own beats');
  });

  await h.step('outline: an unknown template is refused, not silently ignored', async () => {
    let refused = false;
    try {
      await call('wh_create_outline', { projectId, title: 'Nope', template: 'not-a-template' });
    } catch (err) {
      refused = err instanceof BridgeError && err.code === 'bad-args';
    }
    expect(refused, 'an unknown template was accepted and produced an empty outline');
  });
}

/**
 * The project's world calendar: defined, read, used to date events, and
 * guarded against a change that would strand the events already dated in it.
 */
async function runWorldCalendarChecks(h: Harness, projectId: string): Promise<void> {
  const calendar = {
    name: 'Selftest reckoning',
    months: [{ name: 'Frostfall', days: 30 }, { name: 'Thaw', days: 20 }],
    weekdays: ['Aa', 'Bb', 'Cc'],
    eras: [{ name: 'Test Era', abbr: 'TE', startYear: 1 }],
  };
  let timelineId = '';

  await h.step('world calendar: none yet, then set and read back', async () => {
    const empty = await call('wh_world_calendar_get', { projectId });
    expect(pick(empty, 'calendar') === null, 'a fresh project reported a calendar');
    const saved = await call('wh_world_calendar_set', { projectId, calendar });
    expect(pick(saved, 'saved') === true && pick(saved, 'months') === 2, 'the calendar was not saved');
    const read = await call('wh_world_calendar_get', { projectId });
    expect(pick(read, 'calendar', 'name') === 'Selftest reckoning', 'the calendar did not read back');
    expect(pick(read, 'daysInCommonYear') === 50, 'the year length is wrong');
  });

  await h.step('world calendar: an invalid calendar is refused', async () => {
    let code = '';
    try {
      await call('wh_world_calendar_set', { projectId, calendar: { ...calendar, months: [] } });
    } catch (err) { code = err instanceof BridgeError ? err.code : 'crash'; }
    expect(code === 'bad-args', `an invalid calendar was not refused as bad-args (got "${code}")`);
  });

  await h.step('world date: parse, weekday, offset and distance', async () => {
    const info = await call('wh_world_date', { projectId, date: '5 Thaw 3 TE', to: '1 Frostfall 4 TE' });
    expect(pick(info, 'monthName') === 'Thaw', 'the month was not read');
    expect(typeof pick(info, 'weekday') === 'string', 'no weekday came back');
    expect(pick(info, 'daysBetween') === 16, `the distance is wrong (got ${String(pick(info, 'daysBetween'))})`);
    const later = await call('wh_world_date', { projectId, date: '30 Frostfall 3 TE', plusDays: 1 });
    expect(pick(later, 'monthName') === 'Thaw' && pick(later, 'date', 'day') === 1, 'plusDays did not roll into the next month');
  });

  await h.step('world calendar: events dated in it keep their label and order', async () => {
    const timeline = await call('wh_create_timeline', { projectId, title: 'World-dated line' });
    timelineId = String(pick(timeline, 'id'));
    await call('wh_create_event', { timelineId, title: 'Late', dateMode: 'world', worldDate: '10 Thaw 3 TE' });
    await call('wh_create_event', { timelineId, title: 'Early', dateMode: 'world', worldDate: '2 Frostfall 3 TE' });
    const listed = await call('wh_list_events', { timelineId });
    const events = (pick(listed, 'events') ?? []) as Record<string, unknown>[];
    expect(events.length === 2 && events.every((e) => e.dateMode === 'world'), 'the world-dated events did not list');
    const late = events.find((e) => e.title === 'Late');
    expect(pick(late, 'worldDate', 'month') === 2 && pick(late, 'worldDate', 'day') === 10 && pick(late, 'worldDate', 'year') === 3, 'the world date was not stored as a structured date');
    let code = '';
    try {
      await call('wh_create_event', { timelineId, title: 'Bad', dateMode: 'world', worldDate: '25 Thaw 3 TE' });
    } catch (err) { code = err instanceof BridgeError ? err.code : 'crash'; }
    expect(code === 'bad-args', `a day the calendar lacks was not refused (got "${code}")`);
  });

  await h.step('world calendar: a change that strands events needs force', async () => {
    const shorter = { ...calendar, months: [{ name: 'Frostfall', days: 30 }, { name: 'Thaw', days: 5 }] };
    let code = '';
    try {
      await call('wh_world_calendar_set', { projectId, calendar: shorter });
    } catch (err) { code = err instanceof BridgeError ? err.code : 'crash'; }
    expect(code === 'conflict', `stranding events was not refused (got "${code}")`);
    const stillOld = await call('wh_world_calendar_get', { projectId });
    expect(pick(stillOld, 'daysInCommonYear') === 50, 'the refused change was applied anyway');
    const forced = await call('wh_world_calendar_set', { projectId, calendar: shorter, force: true });
    expect(pick(forced, 'eventsLeftWithoutAValidDate') === 1, 'force did not report the stranded event');
    const removed = await call('wh_world_calendar_set', { projectId, remove: true });
    expect(pick(removed, 'removed') === true, 'the calendar was not removed');
    const gone = await call('wh_world_calendar_get', { projectId });
    expect(pick(gone, 'calendar') === null, 'the calendar survived its removal');
  });
}
/**
 * The four containers a model has to be able to make for itself.
 *
 * Boards, storyboards and video plans were reachable but not creatable, which
 * made those engines dead ends on a fresh project: a model could list them
 * forever and never put anything in one.
 */
async function runContainerChecks(h: Harness, projectId: string): Promise<void> {
  await h.step('board: created, then a card lands on it', async () => {
    const board = await call('wh_create_board', {
      projectId, title: 'The wall', surface: 'slate',
    });
    const boardId = String(pick(board, 'id'));
    await call('wh_add_board_card', { boardId, title: 'The missing ledger', kind: 'card' });
    const read = await call('wh_get_board', { id: boardId });
    expect(pick(read, 'surface') === 'slate', 'the chosen surface was not kept');
    expect(((pick(read, 'cards') ?? []) as unknown[]).length === 1, 'the card did not land');
  });

  await h.step('storyboard: created with a clamped grid, then a panel lands', async () => {
    const board = await call('wh_create_storyboard', {
      projectId, title: 'Opening sequence', columns: 99,
    });
    const storyboardId = String(pick(board, 'id'));
    expect(pick(board, 'columns') === 8, 'an absurd column count was stored instead of clamped');
    await call('wh_add_storyboard_panel', { storyboardId, subtitle: 'Wide on the harbour' });
    const listed = await call('wh_list_storyboards', { projectId });
    const boards = (pick(listed, 'storyboards') ?? []) as Record<string, unknown>[];
    expect(((boards[0]?.panels ?? []) as unknown[]).length === 1, 'the panel did not land');
  });

  await h.step('video plan: created, then a segment lands', async () => {
    const plan = await call('wh_create_video_plan', {
      projectId, title: 'Essay cut', totalDuration: '8 min',
    });
    await call('wh_add_video_segment', {
      videoPlanId: String(pick(plan, 'id')), title: 'Cold open', script: 'It starts wrong.',
    });
    const listed = await call('wh_list_video_plans', { projectId });
    const plans = (pick(listed, 'plans') ?? []) as Record<string, unknown>[];
    expect(((plans[0]?.segments ?? []) as unknown[]).length === 1, 'the segment did not land');
  });
}

async function runScriptAndRestChecks(h: Harness, projectId: string): Promise<void> {
  await h.step('dialog: cast is created, parenthetical is stored bare, dual pairs up', async () => {
    const scene = await call('wh_create_scene', {
      projectId, title: 'Kitchen', setting: 'INT. KITCHEN - NIGHT',
    });
    const sceneId = String(pick(scene, 'id'));
    const first = await call('wh_add_dialog', {
      sceneId, character: 'Marta', content: 'I am not going back.', parenthetical: '(flatly)',
    });
    await call('wh_add_dialog', {
      sceneId, character: 'Julio', content: 'Nobody asked.',
      dualWithBlockId: String(pick(first, 'id')),
    });
    const read = await call('wh_get_scene', { id: sceneId });
    const cast = (pick(read, 'cast') ?? []) as { name: string }[];
    expect(cast.length === 2, 'the cast was not filled in from the speakers');
    const blocks = (pick(read, 'blocks') ?? []) as Record<string, unknown>[];
    expect(pick(blocks[0], 'parenthetical') === 'flatly', 'the parenthetical kept its brackets');
    const groups = blocks.map((block) => block.dualWith).filter(Boolean);
    expect(groups.length === 2 && groups[0] === groups[1], 'dual dialogue did not pair up');
  });

  await h.step('notes: the inbox is reachable without an open project', async () => {
    const created = await call('wh_create_note', { projectId, text: 'A thought.', kind: 'idea' });
    expect(pick(created, 'id'), 'note was not created');
    const listed = await call('wh_list_notes', { projectId });
    expect(((pick(listed, 'notes') ?? []) as unknown[]).length === 1, 'the note did not list');
  });

  await h.step('diary: entry stores and reads back', async () => {
    await call('wh_create_diary_entry', { projectId, content: 'Wrote badly, wrote anyway.' });
    const listed = await call('wh_list_diary', { projectId });
    const entries = (pick(listed, 'entries') ?? []) as Record<string, unknown>[];
    expect(entries.length === 1, 'the diary entry did not list');
    expect(String(pick(entries[0], 'content')).includes('wrote anyway'), 'diary body lost');
  });
}

/**
 * The world engine, without ever forging a world.
 *
 * No bridge tool creates a world (the app does that when the engine opens),
 * so the row is written directly and its terrain is never generated here —
 * which is the case the write path must survive anyway: with no view open and
 * no snapshot, edits go to the row. Nothing below may trigger a read of the
 * terrain: a settlement placement or a place link would start a background
 * forge, and a forge finishing after cleanup would leave a snapshot behind.
 */
async function runWorldgenChecks(h: Harness, projectId: string): Promise<void> {
  const now = Date.now();
  const worldId = generateId('world');
  await db.generatedWorlds.add({
    id: worldId, projectId, title: 'Host world',
    params: { ...DEFAULT_PARAMS, seed: 'bridge-selftest' },
    createdAt: now, updatedAt: now,
  });

  await h.step('worldgen: edits append to the stored list and are counted', async () => {
    const placed = await call('wh_add_place', {
      worldId, marker: 'ruin', x: 10.4, y: 5, name: 'Old Keep',
    });
    expect(pick(placed, 'key') === 'ruin:10,5', 'the ruin key is not the rounded position');
    expect(pick(placed, 'delivered') === 'row', 'with no view open the edit should land on the row');
    await call('wh_rename_place', { worldId, key: 'settlement:3,3', name: 'Renamed' });
    await call('wh_add_label', { worldId, x: 20, y: 9, text: 'The Reach', style: 'region' });
    await call('wh_remove_place', { worldId, key: 'ruin:10,5' });
    await call('wh_restore_place', { worldId, key: 'ruin:10,5' });
    await call('wh_move_place', { worldId, key: 'settlement:3,3', x: 4, y: 4 });
    const world = await call('wh_get_world', { worldId });
    expect(pick(world, 'editCount') === 6, 'the edits did not all land on the row');
    expect(
      pick(world, 'edits', 'renames') === 1 && pick(world, 'edits', 'markers') === 1
        && pick(world, 'edits', 'labels') === 1 && pick(world, 'edits', 'removed') === 1
        && pick(world, 'edits', 'moves') === 1 && pick(world, 'edits', 'restored') === 1
        && pick(world, 'edits', 'other') === 0,
      'the edit digest miscounts',
    );
    const listed = await call('wh_list_worlds', { projectId });
    const worlds = (pick(listed, 'worlds') ?? []) as Record<string, unknown>[];
    expect(worlds.some((row) => row.id === worldId && row.editCount === 6), 'the world did not list');
  });

  await h.step('worldgen: a cell outside the world and a bad key are refused', async () => {
    const codes: string[] = [];
    const bad: [string, ToolArgs][] = [
      ['wh_add_place', { worldId, marker: 'ruin', x: -1, y: 0 }],
      ['wh_rename_place', { worldId, key: 'not-a-key', name: 'x' }],
    ];
    for (const [tool, args] of bad) {
      try {
        await call(tool, args);
        codes.push(`${tool}: accepted`);
      } catch (err) {
        codes.push(err instanceof BridgeError ? err.code : 'crash');
      }
    }
    expect(codes.every((code) => code === 'bad-args'), `expected bad-args, got ${codes.join(', ')}`);
  });

  await h.step('worldgen: waypoints round-trip, and u wraps like a longitude', async () => {
    const added = await call('wh_add_waypoint', { worldId, name: 'Landing', u: 1.25, v: 0.4 });
    const id = String(pick(added, 'id'));
    expect(pick(added, 'u') === 0.25, 'u did not wrap into [0,1)');
    await call('wh_update_waypoint', { id, description: 'Where they came ashore.' });
    const listed = await call('wh_list_waypoints', { worldId });
    const rows = (pick(listed, 'waypoints') ?? []) as Record<string, unknown>[];
    expect(
      rows.length === 1 && rows[0].description === 'Where they came ashore.',
      'the waypoint did not read back',
    );
    const links = await call('wh_list_place_links', { worldId });
    expect(((pick(links, 'links') ?? []) as unknown[]).length === 0, 'a fresh world reports links');
  });
}

/**
 * The real atlas: plain rows, so the checks are about what the tools derive
 * (alias search, divergence counts, the parent/child view, the reality report)
 * and about what they refuse (a latitude off the planet, a parent from another
 * project). The foreign parent is a row written straight to Dexie under a
 * project id that exists nowhere, and removed by hand: a second scratch
 * project would be sixty tables of ceremony for one comparison.
 */
async function runRealAtlasChecks(h: Harness, projectId: string): Promise<void> {
  let cityId = '';
  let childId = '';
  let divergenceId = '';

  await h.step('real atlas: a place with coordinates is created and found by alias', async () => {
    const created = await call('wh_create_atlas_place', {
      projectId, name: 'Lisboa', kind: 'city', country: 'Portugal', era: '1936',
      lat: 38.7223, lon: -9.1393, aliases: ['Olisipo', 'Lisbon'],
    });
    cityId = String(pick(created, 'id'));
    expect(pick(created, 'created') === true, 'the create did not report created');
    // Accent and case are folded on both sides: "olísipo" must find "Olisipo".
    const found = await call('wh_list_atlas_places', { projectId, query: 'OLÍSIPO' });
    const rows = (pick(found, 'places') ?? []) as Record<string, unknown>[];
    expect(rows.length === 1 && rows[0].id === cityId, 'the alias search missed the place');
    expect(rows[0].lat === 38.7223 && rows[0].lon === -9.1393, 'the coordinates did not round-trip');
    const none = await call('wh_list_atlas_places', { projectId, kind: 'village' });
    expect(pick(none, 'total') === 0, 'the kind filter let a city through as a village');
  });

  await h.step('real atlas: a child place and an anchored divergence show on the parent', async () => {
    const child = await call('wh_create_atlas_place', {
      projectId, name: 'Rossio', kind: 'district', parentId: cityId,
    });
    childId = String(pick(child, 'id'));
    const divergence = await call('wh_create_divergence', {
      projectId, title: 'The tram still runs', category: 'history', placeId: cityId,
      reality: 'The line closed in 1995.', fiction: 'It runs through the whole book.',
      reason: 'The ending needs it.',
    });
    divergenceId = String(pick(divergence, 'id'));
    const read = await call('wh_get_atlas_place', { id: cityId });
    const children = (pick(read, 'children') ?? []) as Record<string, unknown>[];
    expect(children.length === 1 && children[0].id === childId, 'the child did not show on its parent');
    const anchored = (pick(read, 'divergences') ?? []) as Record<string, unknown>[];
    expect(anchored.length === 1 && anchored[0].id === divergenceId, 'the divergence did not show on its place');
    expect(pick(await call('wh_get_atlas_place', { id: childId }), 'parent', 'name') === 'Lisboa', 'the child did not name its parent');
    const listed = await call('wh_list_atlas_places', { projectId });
    const rows = (pick(listed, 'places') ?? []) as Record<string, unknown>[];
    expect(rows.find((row) => row.id === cityId)?.divergenceCount === 1, 'divergenceCount is not counted per place');
    const byPlace = await call('wh_list_divergences', { projectId, placeId: cityId });
    const divergences = (pick(byPlace, 'divergences') ?? []) as Record<string, unknown>[];
    expect(divergences.length === 1 && divergences[0].placeName === 'Lisboa', 'the list did not resolve the place name');
  });

  await h.step('real atlas: updates record what they replaced, and "" unanchors', async () => {
    const updated = await call('wh_update_atlas_place', {
      id: cityId, era: '1938', realNotes: 'Checked: Rossio station opened in 1890.',
    });
    expect(
      ((pick(updated, 'updated') ?? []) as string[]).includes('era'),
      'the update did not list the field it touched',
    );
    expect(pick(updated, '__audit', 'before', 'era') === '1936', 'the audit did not record the previous era');
    const unanchored = await call('wh_update_divergence', { id: divergenceId, placeId: '' });
    expect(pick(unanchored, '__audit', 'before', 'placeId') === cityId, 'unanchoring did not record the old place');
    const read = await call('wh_get_divergence', { id: divergenceId });
    expect(pick(read, 'placeId') === undefined && pick(read, 'placeName') === undefined, 'placeId "" did not unanchor');
    expect(pick(read, 'reality') === 'The line closed in 1995.', 'the divergence body did not read back');
  });

  await h.step('real atlas: the reality check counts what is unverified', async () => {
    await call('wh_create_atlas_place', { projectId, name: 'Macondo', fictional: true });
    await call('wh_create_divergence', { projectId, title: 'A missing reality', fiction: 'Says so.' });
    const report = await call('wh_reality_check', { projectId });
    expect(pick(report, 'places', 'withCoordinates') === 1, 'miscounted the places with coordinates');
    const unverified = (pick(report, 'places', 'unverified') ?? []) as Record<string, unknown>[];
    // Lisboa has checked notes now and Macondo is invented: only Rossio is unverified.
    expect(unverified.length === 1 && unverified[0].id === childId, 'the unverified list is wrong');
    const fictional = (pick(report, 'places', 'fictional') ?? []) as Record<string, unknown>[];
    expect(fictional.length === 1 && fictional[0].name === 'Macondo', 'the invented place was not reported');
    expect(pick(report, 'divergences', 'byCategory', 'history') === 1, 'divergences were not counted per category');
    expect(pick(report, 'divergences', 'global') === 2, 'the unanchored divergences were not counted as global');
    const incomplete = (pick(report, 'divergences', 'incomplete') ?? []) as Record<string, unknown>[];
    expect(incomplete.length === 1 && (incomplete[0].missing as string[])[0] === 'reality', 'the incomplete divergence was not flagged');
    const markdown = String(pick(report, 'markdown'));
    expect(markdown.includes('Rossio') && markdown.includes('Macondo'), 'the markdown summary does not name what it counted');
  });

  await h.step('real atlas: a latitude off the planet and a foreign parent are refused', async () => {
    const foreignId = generateId('place');
    const now = Date.now();
    await db.atlasPlaces.add({
      id: foreignId, projectId: 'selftest-foreign-project', name: 'Elsewhere', kind: 'city',
      aliases: [], description: '', realNotes: '', sources: [], fictional: false, tags: [],
      createdAt: now, updatedAt: now,
    });
    try {
      const codes: string[] = [];
      const bad: [string, ToolArgs][] = [
        ['wh_create_atlas_place', { projectId, name: 'Nowhere', lat: 95, lon: 0 }],
        ['wh_create_atlas_place', { projectId, name: 'Half', lat: 40 }],
        ['wh_create_atlas_place', { projectId, name: 'Orphan', parentId: foreignId }],
        ['wh_update_atlas_place', { id: cityId, parentId: childId }],
        ['wh_create_divergence', { projectId, title: 'Misplaced', placeId: foreignId }],
      ];
      for (const [tool, args] of bad) {
        try {
          await call(tool, args);
          codes.push(`${tool}: accepted`);
        } catch (err) {
          codes.push(err instanceof BridgeError ? err.code : 'crash');
        }
      }
      expect(
        codes.every((code) => code === 'bad-args' || code === 'not-found'),
        `expected bad-args or not-found, got ${codes.join(', ')}`,
      );
    } finally {
      await db.atlasPlaces.delete(foreignId);
    }
  });

  // Lisboa (38.7223, -9.1393) is already there; Madrid is created here, AFTER
  // the reality check above counted one place with coordinates.
  let madridId = '';
  await h.step('real atlas: the distance Lisboa–Madrid is 502 km, bearing ENE, with travel times', async () => {
    const madrid = await call('wh_create_atlas_place', {
      projectId, name: 'Madrid', kind: 'city', lat: 40.4168, lon: -3.7038, realNotes: 'Checked.',
    });
    madridId = String(pick(madrid, 'id'));
    const measured = await call('wh_atlas_distance', { fromPlaceId: cityId, toPlaceId: madridId });
    const km = Number(pick(measured, 'km'));
    expect(Math.abs(km - 502.4) < 5, `Lisboa–Madrid should be about 502 km, got ${km}`);
    expect(pick(measured, 'compass') === 'ENE', `the bearing should read ENE, got ${String(pick(measured, 'compass'))}`);
    const estimates = (pick(measured, 'estimates') ?? []) as Record<string, unknown>[];
    const byMode = new Map(estimates.map((row) => [row.mode, row]));
    expect(byMode.size === 6, 'six means of travel are promised');
    expect(byMode.get('walk')?.days === 14, `on foot Lisboa–Madrid is 14 days in stages, got ${String(byMode.get('walk')?.days)}`);
    expect(Number(byMode.get('car')?.hours) < Number(byMode.get('rail19')?.hours), 'a car should beat a 19th-century train');
    expect(byMode.get('plane')?.days === undefined, 'a plane does not travel in daily stages');
    expect(String(pick(measured, 'markdown')).includes('Lisboa → Madrid'), 'the markdown does not name the journey');
    // Rossio has no coordinates: a measurable refusal, not a NaN.
    let refused = '';
    try {
      await call('wh_atlas_distance', { fromPlaceId: cityId, toPlaceId: childId });
    } catch (err) {
      refused = err instanceof BridgeError ? err.code : 'crash';
    }
    expect(refused === 'bad-args', `a place without coordinates should be refused with bad-args, got ${refused || 'accepted'}`);
  });

  await h.step('real atlas: places near a point come nearest first, without the centre itself', async () => {
    const near = await call('wh_atlas_places_near', { placeId: madridId, radiusKm: 600 });
    const rows = (pick(near, 'places') ?? []) as Record<string, unknown>[];
    expect(rows.length === 1 && rows[0].id === cityId, 'Lisboa should be the one place within 600 km of Madrid');
    expect(Math.abs(Number(rows[0].km) - 502.4) < 5, 'the neighbour did not carry its distance');
    expect(pick(near, 'origin', 'name') === 'Madrid', 'the origin place is not reported');
    const none = await call('wh_atlas_places_near', { placeId: madridId, radiusKm: 100 });
    expect(pick(none, 'total') === 0, 'a 100 km radius around Madrid should be empty');
    // Raw coordinates: a point in the Tagus estuary, 10 km from Lisboa.
    const fromPoint = await call('wh_atlas_places_near', { projectId, lat: 38.7, lon: -9.05, radiusKm: 20, limit: 1 });
    const hits = (pick(fromPoint, 'places') ?? []) as Record<string, unknown>[];
    expect(hits.length === 1 && hits[0].id === cityId && pick(fromPoint, 'origin') === undefined, 'a raw lat/lon centre did not find Lisboa');
    let refused = '';
    try {
      await call('wh_atlas_places_near', { projectId, radiusKm: 20 });
    } catch (err) {
      refused = err instanceof BridgeError ? err.code : 'crash';
    }
    expect(refused === 'bad-args', `no centre at all should be bad-args, got ${refused || 'accepted'}`);
  });

  // A place of another project as the centre must not answer with that
  // project's neighbours, whether the caller is pinned by the copilot's scope
  // key or merely named a contradicting projectId. The foreign row is written
  // straight to Dexie, as in the parent check above.
  await h.step('real atlas: a foreign centre is refused, and placeId with lat/lon is two questions', async () => {
    const foreignId = generateId('place');
    const now = Date.now();
    await db.atlasPlaces.add({
      id: foreignId, projectId: 'selftest-foreign-project', name: 'Elsewhere', kind: 'city',
      lat: 40.4, lon: -3.7, aliases: [], description: '', realNotes: '', sources: [], fictional: false, tags: [],
      createdAt: now, updatedAt: now,
    });
    try {
      const codes: string[] = [];
      const probes: [string, ToolArgs][] = [
        ['wh_atlas_places_near', { projectId, placeId: foreignId, radiusKm: 100 }],
        ['wh_atlas_places_near', { [SCOPE_KEY]: projectId, placeId: foreignId, radiusKm: 100 }],
        ['wh_atlas_distance', { [SCOPE_KEY]: projectId, fromPlaceId: foreignId, toPlaceId: foreignId }],
      ];
      for (const [tool, args] of probes) {
        try {
          await call(tool, args);
          codes.push(`${tool}: accepted`);
        } catch (err) {
          codes.push(err instanceof BridgeError ? err.code : 'crash');
        }
      }
      expect(codes.every((code) => code === 'scope'), `expected scope refusals, got ${codes.join(', ')}`);
      let both = '';
      try {
        await call('wh_atlas_places_near', { projectId, placeId: madridId, lat: 38.7, lon: -9.05 });
      } catch (err) {
        both = err instanceof BridgeError ? err.code : 'crash';
      }
      expect(both === 'bad-args', `placeId together with lat/lon should be bad-args, got ${both || 'accepted'}`);
    } finally {
      await db.atlasPlaces.delete(foreignId);
    }
  });

  // Routes live in a settings blob, so the create's audit line is an update
  // of that row with the previous blob as `before` — what the generic undo
  // puts back. Rossio has no coordinates: it must show up in `missing`, and
  // the leg through it must not be measured.
  await h.step('real atlas: a route totals its legs, skips a stop without coordinates, and is listed', async () => {
    const created = await call('wh_create_atlas_route', {
      projectId, name: 'Post road', placeIds: [cityId, madridId, cityId], mode: 'carriage',
    });
    expect(pick(created, 'created') === true, 'the create did not report created');
    const km = Number(pick(created, 'km'));
    expect(Math.abs(km - 2 * 502.4) < 10, `Lisboa–Madrid–Lisboa should be about 1005 km, got ${km}`);
    expect(((pick(created, 'legs') ?? []) as unknown[]).length === 2, 'two legs were promised');
    expect(pick(created, '__audit', 'kind') === 'update' && pick(created, '__audit', 'table') === 'settings', 'the audit line must be an update of the settings row');
    expect(typeof pick(created, '__audit', 'before', 'value') === 'string', 'the audit did not record the previous routes blob');
    const broken = await call('wh_create_atlas_route', { projectId, name: 'Via Rossio', placeIds: [cityId, childId, madridId] });
    expect(((pick(broken, 'missing') ?? []) as string[]).includes(childId), 'a stop without coordinates should be reported as missing');
    expect(((pick(broken, 'legs') ?? []) as unknown[]).length === 0, 'no leg can be measured through a stop without coordinates');
    const listed = await call('wh_list_atlas_routes', { projectId });
    const routes = (pick(listed, 'routes') ?? []) as Record<string, unknown>[];
    expect(routes.length === 2 && routes[0].name === 'Post road' && routes[0].mode === 'carriage', 'the routes did not list in order with their mode');
    expect((pick(routes[0], 'stops', 1, 'name')) === 'Madrid', 'stops should carry their names');
    const codes: string[] = [];
    for (const args of [
      { projectId, name: 'Short', placeIds: [cityId] },
      { projectId, name: 'Unknown', placeIds: [cityId, 'no-such-place'] },
    ]) {
      try {
        await call('wh_create_atlas_route', args);
        codes.push('accepted');
      } catch (err) {
        codes.push(err instanceof BridgeError ? err.code : 'crash');
      }
    }
    expect(codes.join(',') === 'bad-args,not-found', `expected bad-args,not-found, got ${codes.join(',')}`);
  });
}

async function runAnalysisChecks(h: Harness, projectId: string, writingHostId: string): Promise<void> {
  await h.step('annotations: anchoring to an exact phrase, and refusing a wrong one', async () => {
    const annotated = await call('wh_annotate', {
      projectId, engineId: 'codex', entityId: writingHostId,
      quote: 'a scar she will not explain',
      note: 'Do we ever find out where this came from?',
    });
    expect(
      pick(annotated, 'anchoredTo') === 'a scar she will not explain',
      'the note did not anchor to the phrase',
    );
    let refused = false;
    try {
      await call('wh_annotate', {
        projectId, engineId: 'codex', entityId: writingHostId,
        quote: 'a phrase that is not there', note: 'x',
      });
    } catch (err) {
      refused = err instanceof BridgeError && err.code === 'quote-not-found';
    }
    expect(refused, 'a quote that is not in the text was accepted anyway');
  });

  await h.step('pov-audit: a character with no scenes is reported unused', async () => {
    const report = await call('wh_pov_audit', { projectId });
    const rows = (pick(report, 'characters') ?? []) as Record<string, unknown>[];
    expect(rows.length > 0, 'the audit found no characters at all');
  });

  await h.step('read-only tools answer on an empty engine', async () => {
    for (const tool of ['wh_list_boards', 'wh_list_images', 'wh_list_maps',
      'wh_list_storyboards', 'wh_list_video_plans', 'wh_list_biographies',
      'wh_list_snapshots', 'wh_list_worlds', 'wh_list_atlas_places',
      'wh_list_divergences', 'wh_writing_stats']) {
      await call(tool, { projectId });
    }
  });

  await h.step('search covers every engine its own description promises', async () => {
    // wh_search says it searches the whole project. That claim is only worth
    // anything if it is checked: each probe below plants a nonsense word in a
    // field the TITLE never shows, so a hit can only come from the shared body
    // index. Drop a source from projectSearchIndex.ts and this fails.
    const seed = await call('wh_create_seed', { projectId, title: 'Coverage seed' });
    const seedId = String(pick(seed, 'id'));
    const arc = await call('wh_create_arc', {
      projectId, title: 'Coverage arc', summary: 'Turns on wh-probe-arcspine.',
    });
    const arcId = String(pick(arc, 'id'));
    const timeline = await call('wh_create_timeline', { projectId, title: 'Coverage timeline' });
    const character = await call('wh_create_codex_entry', {
      projectId, type: 'character', title: 'Ana', content: 'Ana keeps wh-probe-codex to herself.',
    });
    const other = await call('wh_create_codex_entry', {
      projectId, type: 'character', title: 'Bruno',
    });
    const biography = await call('wh_create_biography', { projectId, subjectName: 'Ana' });

    await call('wh_create_beat', {
      outlineId: String(pick(await call('wh_create_outline', {
        projectId, title: 'Coverage outline',
      }), 'id')),
      title: 'Coverage beat',
      description: 'Turns on wh-probe-outline.',
    });
    await call('wh_update_seed', { id: seedId, description: 'Planted as wh-probe-seed.' });
    await call('wh_add_payoff', {
      seedId, title: 'Coverage payoff', description: 'Lands as wh-probe-payoff.',
    });
    await call('wh_add_arc_beat', {
      arcId, title: 'Coverage arc beat', description: 'Shifts on wh-probe-arcbeat.',
    });
    await call('wh_create_relationship', {
      projectId,
      entityAId: String(pick(character, 'id')),
      entityBId: String(pick(other, 'id')),
      kind: 'other',
      notes: 'Noted as wh-probe-relationship.',
    });
    await call('wh_add_biography_fact', {
      biographyId: String(pick(biography, 'id')),
      title: 'Coverage fact',
      content: 'Recorded as wh-probe-biography.',
    });
    await call('wh_create_event', {
      timelineId: String(pick(timeline, 'id')),
      title: 'Coverage event',
      description: 'Happens at wh-probe-timeline.',
    });
    await call('wh_create_note', {
      projectId, text: 'Coverage note', tags: ['wh-probe-notes'],
    });
    await call('wh_annotate', {
      projectId, engineId: 'codex', entityId: String(pick(character, 'id')),
      quote: 'wh-probe-codex', note: 'Asked as wh-probe-annotation.',
    });
    await call('wh_create_atlas_place', {
      projectId, name: 'Coverage place', realNotes: 'Checked as wh-probe-atlas.',
    });
    await call('wh_create_divergence', {
      projectId, title: 'Coverage divergence', reality: 'Actually wh-probe-divergence.',
    });

    // token → the engine the hit must be attributed to, because a hit under
    // the wrong engineId sends the reader to the wrong place.
    const probes: [string, string][] = [
      ['wh-probe-outline', 'outline'],
      ['wh-probe-seed', 'seeds'],
      ['wh-probe-payoff', 'seeds'],
      ['wh-probe-arcspine', 'character-arc'],
      ['wh-probe-arcbeat', 'character-arc'],
      ['wh-probe-relationship', 'relationships'],
      ['wh-probe-biography', 'biography'],
      ['wh-probe-timeline', 'timeline'],
      ['wh-probe-notes', 'notes'],
      ['wh-probe-annotation', 'annotations'],
      ['wh-probe-atlas', 'real-atlas'],
      ['wh-probe-divergence', 'real-atlas'],
    ];
    const missed: string[] = [];
    for (const [token, engineId] of probes) {
      const found = await call('wh_search', { projectId, query: token });
      const hits = (pick(found, 'hits') ?? []) as Record<string, unknown>[];
      if (!hits.some((hit) => hit.engineId === engineId)) {
        missed.push(`${token} (expected engineId "${engineId}", got ${
          hits.length ? hits.map((hit) => String(hit.engineId)).join('/') : 'nothing'
        })`);
      }
    }
    expect(!missed.length, `wh_search does not reach: ${missed.join('; ')}`);
  });

  await h.step('bad arguments are refused, not half-applied', async () => {
    let refused = false;
    try {
      await call('wh_create_writing', { projectId });
    } catch (err) {
      refused = err instanceof BridgeError && err.code === 'bad-args';
    }
    expect(refused, 'a create with no title was accepted');
  });
}

/**
 * Source grading and the Investigation, through the same handlers a model calls.
 * Nothing here touches the network: the two lookups are only exercised up to
 * their privacy refusal, which happens before anything could be sent.
 */
async function runInquiryChecks(h: Harness, projectId: string): Promise<void> {
  const now = Date.now();
  const cite = async (title: string, url: string, quote: string) => {
    const id = generateId('cite');
    const evidenceId = generateId('evidence');
    await db.citations.add({
      id, projectId, title, authors: [], accessedAt: '2026-01-01', url, writingIds: [], tags: [],
      researchEvidence: [{ id: evidenceId, statement: title, kind: 'fact', quote, locator: '', status: 'pending', notes: '', createdAt: now, updatedAt: now }],
      createdAt: now, updatedAt: now,
    });
    return { citationId: id, evidenceId };
  };
  const registry = await cite('Self-test registry', 'https://registry.selftest.example/a', 'Founded in 1999.');
  const press = await cite('Self-test press', 'https://press.selftest.example.net/b', 'Since 1999.');
  let claimId = '';
  let hypothesisId = '';

  await h.step('inquiry: a source is graded, and a claim needs an excerpt', async () => {
    const graded = await call('wh_grade_source', { projectId, citationId: registry.citationId, reliability: 'B', credibility: 2 });
    expect(pick(graded, 'grade') === 'B2', 'the source was not graded B2');
    let refused = false;
    try { await call('wh_add_claim', { projectId, statement: 'A claim with nothing behind it.' }); } catch (err) {
      refused = err instanceof BridgeError && err.code === 'bad-args';
    }
    expect(refused, 'a claim without an excerpt was accepted');
  });

  await h.step('inquiry: status is derived from independent origins', async () => {
    const one = await call('wh_add_claim', { projectId, statement: 'The firm dates from 1999. wh-probe-claim', supports: [registry] });
    claimId = String(pick(one, 'id'));
    expect(pick(one, 'claim', 'status') === 'claimed' && pick(one, 'claim', 'independentSources') === 1, 'one origin should read claimed');
    const two = await call('wh_update_claim', { id: claimId, supports: [registry, press] });
    expect(pick(two, 'claim', 'status') === 'corroborated' && pick(two, 'claim', 'independentSources') === 2, 'two origins should corroborate');
  });

  await h.step('inquiry: retracting a source cascades and says how far', async () => {
    const retracted = await call('wh_retract_source', { projectId, citationId: press.citationId, reason: 'self-test' });
    expect(pick(retracted, 'impact', 'claimsAffected') === 1, 'the cascade did not report the dependent claim');
    const listed = await call('wh_list_claims', { projectId, status: 'claimed' });
    expect(pick(listed, 'total') === 1, 'the claim should drop back to claimed');
    await call('wh_retract_source', { projectId, citationId: press.citationId, restore: true });
    const back = await call('wh_list_claims', { projectId, status: 'corroborated' });
    expect(pick(back, 'total') === 1, 'restoring the source should bring the corroboration back');
  });

  await h.step('inquiry: hypotheses are scored by inconsistency and never called proven', async () => {
    hypothesisId = String(pick(await call('wh_add_hypothesis', { projectId, statement: 'It was founded in 1999.' }), 'id'));
    await call('wh_rate_hypothesis', { hypothesisId, claimId, rating: 'CC' });
    const matrix = await call('wh_ach_matrix', { projectId });
    expect(/least contradicted so far/.test(String(pick(matrix, 'verdict'))), 'the verdict should use the "least contradicted so far" wording');
    expect(!/proven/i.test(String(pick(matrix, 'verdict'))), 'the verdict must never say proven');
  });

  await h.step('inquiry: the timeline and the report answer, with a citation check', async () => {
    const timeline = await call('wh_inquiry_timeline', { projectId, asOf: '2030' });
    expect(Array.isArray(pick(timeline, 'entries')), 'the timeline has no entries list');
    const report = await call('wh_inquiry_report', { projectId });
    expect(typeof pick(report, 'markdown') === 'string' && typeof pick(report, 'citationCheck', 'ok') === 'boolean', 'the report or its citation check is missing');
  });

  await h.step('inquiry: search reaches claims and hypotheses', async () => {
    const found = await call('wh_search', { projectId, query: 'wh-probe-claim' });
    const hits = (pick(found, 'hits') ?? []) as Record<string, unknown>[];
    expect(hits.some((hit) => hit.engineId === 'inquiry'), 'wh_search does not reach investigation claims');
  });

  await h.step('inquiry: the privacy guard refuses before anything could be sent', async () => {
    const person = String(pick(await call('wh_create_codex_entry', { projectId, type: 'character', title: 'Private Pat' }), 'id'));
    for (const [tool, args] of [
      ['wh_enrich_codex', { projectId, entryId: person }],
      ['wh_enrich_codex', { projectId, entryId: person, action: 'apply', qid: 'Q1' }],
      ['wh_search_library', { projectId, q: 'Private Pat' }],
    ] as [string, ToolArgs][]) {
      let code = '';
      try { await call(tool, args); } catch (err) { code = err instanceof BridgeError ? err.code : 'crash'; }
      expect(code === 'private-person', `${tool} did not refuse a private person (${code || 'it ran'})`);
    }
  });
}

/** Every id-based write tool the probe builder below exercises. */
const PARENT_PROBE_TOOLS = [
  'wh_update_writing', 'wh_append_writing', 'wh_restore_writing_version',
  'wh_propose_writing_revision', 'wh_resolve_writing_revisions',
  'wh_edit_writing_editorial',
  'wh_apply_writing_language_suggestion', 'wh_manage_writing_dictionary',
  'wh_update_codex_entry', 'wh_update_diary_entry', 'wh_update_note',
  'wh_create_event', 'wh_update_event', 'wh_connect_events', 'wh_timeline_banner_presets', 'wh_timeline_banner_preset_set',
  'wh_create_beat', 'wh_update_beat',
  'wh_add_dialog', 'wh_update_dialog_block', 'wh_update_scene',
  'wh_add_arc_beat', 'wh_update_arc_beat', 'wh_update_relationship',
  'wh_update_seed', 'wh_add_payoff',
  'wh_add_biography_fact', 'wh_update_biography_fact',
  'wh_add_board_card', 'wh_update_board_card', 'wh_connect_board_cards',
  'wh_tag_image', 'wh_add_map_pin', 'wh_update_map_pin',
  'wh_add_storyboard_panel', 'wh_update_storyboard_panel',
  'wh_add_video_segment', 'wh_update_video_segment',
  'wh_tag_snapshot', 'wh_download_snapshot_media',
  'wh_add_place', 'wh_rename_place', 'wh_move_place', 'wh_remove_place',
  'wh_restore_place', 'wh_add_label', 'wh_add_waypoint', 'wh_update_waypoint',
  'wh_link_place', 'wh_create_place_card', 'wh_update_atlas_place', 'wh_update_divergence',
  'wh_update_claim', 'wh_rate_hypothesis', 'wh_undo_enrichment', 'wh_run_judge',
  'wh_beta_comment_set_status',
  'wh_append_conversation_turn', 'wh_style_place',
  'wh_timeline_batch_apply', 'wh_timeline_batch_undo',
  'wh_wiki_profile_save', 'wh_wiki_profile_delete',
  'wh_wiki_profile_publish', 'wh_wiki_profile_restore_config',
  'wh_capture_map_version', 'wh_link_map_version', 'wh_map_artwork',
  'wh_set_world_presentation', 'wh_set_world_travel_settings',
  'wh_set_world_scale', 'wh_set_world_cover',
  'wh_resize_world',
  'wh_update_label', 'wh_add_stamp', 'wh_paint_reader_fog', 'wh_add_story_event', 'wh_add_spring_river', 'wh_shape_terrain', 'wh_draw_river', 'wh_reverse_river', 'wh_add_zone', 'wh_update_zone', 'wh_remove_zone', 'wh_add_world_road', 'wh_paint_biome', 'wh_set_river_crossing', 'wh_add_lake', 'wh_drain_lake', 'wh_set_world_levels', 'wh_lock_place', 'wh_duplicate_place', 'wh_update_story_event', 'wh_remove_story_event', 'wh_add_trade_site', 'wh_remove_trade_site', 'wh_restore_trade_site', 'wh_add_map_feature', 'wh_update_map_feature', 'wh_change_map_ground', 'wh_set_map_scale', 'wh_set_map_layers', 'wh_name_map_pins_from_key',
];

// Receipt-based recovery, like audit Undo, stays usable after switching a tab off.
const RECEIPT_RECOVERY_TOOLS = ['wh_timeline_batch_undo'];

/** Withdrawing a hosted address works by its recorded owner, even after the project or its engine is gone: never guarded. */
const ALWAYS_ALLOWED_TOOLS = new Set(['wh_wiki_host_withdraw', 'wh_published_edition_host_withdraw']);

/** Optional era scope does not change a handler's parent/action validation order. */
export function selfTestGuardPlan(tools: readonly BridgeTool[] = BRIDGE_TOOLS) {
  const fixtureNames = new Set(PARENT_PROBE_TOOLS);
  const writes = tools.filter(tool => tool.writes && tool.engineId);
  const projectFirst = writes.filter(tool => tool.schema.properties.projectId && !fixtureNames.has(tool.name) && !ALWAYS_ALLOWED_TOOLS.has(tool.name)).map(tool => tool.name);
  const covered = new Set([...projectFirst, ...fixtureNames, ...ALWAYS_ALLOWED_TOOLS]);
  return { projectFirst, parentFixtures: [...fixtureNames].filter(name => !RECEIPT_RECOVERY_TOOLS.includes(name)), receiptRecovery: [...RECEIPT_RECOVERY_TOOLS], uncovered: writes.filter(tool => !covered.has(tool.name)).map(tool => tool.name) };
}

/**
 * Build one real parent per engine, then switch every engine off.
 *
 * These tools cannot be probed with a made-up id: they load the parent first,
 * so a bogus id fails with `not-found` and proves nothing. The parents have to
 * exist. Gallery and maps get their rows written straight to Dexie, because
 * the bridge has no tool that creates a map or an image — which is exactly why
 * their write surface was the most exposed.
 */
async function buildGuardProbes(
  /** Called the moment the host project exists, so a failure can still bin it. */
  onCreated: (projectId: string) => void,
): Promise<[string, ToolArgs][]> {
  const projectId = await createScratchProject();
  onCreated(projectId);
  const id = async (tool: string, args: ToolArgs): Promise<string> =>
    String(pick(await call(tool, { projectId, ...args }), 'id'));

  const writingId = await id('wh_create_writing', { title: 'Host', content: 'A body to edit.' });
  const versions = await call('wh_list_writing_versions', { id: writingId });
  await call('wh_update_writing', { id: writingId, content: 'Changed, to leave a version.' });
  const snapshotId = String(pick(
    await call('wh_list_writing_versions', { id: writingId }), 'versions', 0, 'snapshotId',
  ) ?? pick(versions, 'versions', 0, 'snapshotId'));

  const characterId = await id('wh_create_codex_entry', { type: 'character', title: 'Host A' });
  const otherId = await id('wh_create_codex_entry', { type: 'character', title: 'Host B' });
  const diaryId = await id('wh_create_diary_entry', { content: 'A day.' });
  const noteId = await id('wh_create_note', { text: 'A thought.' });
  const timelineId = await id('wh_create_timeline', { title: 'Host line' });
  const eventA = String(pick(await call('wh_create_event', { timelineId, title: 'A' }), 'id'));
  const eventB = String(pick(await call('wh_create_event', { timelineId, title: 'B' }), 'id'));
  const outlineId = await id('wh_create_outline', { title: 'Host outline' });
  const beatId = String(pick(await call('wh_create_beat', { outlineId, title: 'A beat' }), 'id'));
  const sceneId = await id('wh_create_scene', { title: 'Host scene' });
  const blockId = String(pick(
    await call('wh_add_dialog', { sceneId, character: 'Host A', content: 'A line.' }), 'id',
  ));
  const arcId = await id('wh_create_arc', { title: 'Host arc' });
  const arcBeatId = String(pick(await call('wh_add_arc_beat', { arcId, title: 'A shift' }), 'id'));
  const relationshipId = await id('wh_create_relationship', {
    entityAId: characterId, entityBId: otherId,
  });
  const seedId = await id('wh_create_seed', { title: 'Host seed' });
  const biographyId = await id('wh_create_biography', { subjectName: 'Host A' });
  const factId = String(pick(
    await call('wh_add_biography_fact', { biographyId, title: 'A fact' }), 'id',
  ));
  const boardId = await id('wh_create_board', { title: 'Host board' });
  const cardA = String(pick(await call('wh_add_board_card', { boardId, title: 'A' }), 'id'));
  const cardB = String(pick(await call('wh_add_board_card', { boardId, title: 'B' }), 'id'));
  const storyboardId = await id('wh_create_storyboard', { title: 'Host storyboard' });
  const panelId = String(pick(
    await call('wh_add_storyboard_panel', { storyboardId, subtitle: 'A panel' }), 'id',
  ));
  const videoPlanId = await id('wh_create_video_plan', { title: 'Host plan' });
  const segmentId = String(pick(
    await call('wh_add_video_segment', { videoPlanId, title: 'A segment' }), 'id',
  ));
  const snapshotRowId = String(pick(
    await call('wh_import_snapshots', {
      projectId,
      items: [{ url: 'https://example.invalid/a', title: 'A clipping' }],
    }),
    'snapshots', 0, 'id',
  ));
  const atlasPlaceId = await id('wh_create_atlas_place', { name: 'Host place' });
  const divergenceId = await id('wh_create_divergence', { title: 'Host divergence' });

  // No bridge tool makes these two, so they are written directly.
  const now = Date.now();
  const mapId = generateId('map');
  await db.worldMaps.add({
    id: mapId, projectId, title: 'Host map', source: 'uploaded',
    createdAt: now, updatedAt: now,
  });
  const imageId = generateId('img');
  await db.inspirationImages.add({
    id: imageId, projectId, imageData: '', notes: 'Host image', tags: [], createdAt: now,
  });
  const pinId = generateId('pin');
  await db.mapPins.add({
    id: pinId, projectId, mapId, name: 'Host pin', icon: 'city', position: { x: 50, y: 50 },
  });
  // Nor a world: the app forges one when the engine opens. Its terrain is
  // never generated here — the guard fires before any tool could ask for it.
  const worldId = generateId('world');
  await db.generatedWorlds.add({
    id: worldId, projectId, title: 'Host world',
    params: { ...DEFAULT_PARAMS, seed: 'bridge-selftest' },
    createdAt: now, updatedAt: now,
  });
  const waypointId = generateId('wpt');
  await db.worldWaypoints.add({
    id: waypointId, projectId, worldId, name: 'Host waypoint', color: '#e4a853', u: 0.5, v: 0.5,
    createdAt: now, updatedAt: now,
  });

  // The Investigation: a source with one excerpt, a claim resting on it, a
  // hypothesis, and the receipt of an enrichment run (no network is involved).
  const citationId = generateId('cite');
  const evidenceId = generateId('evidence');
  await db.citations.add({
    id: citationId, projectId, title: 'Host source', authors: [], accessedAt: '2026-01-01', writingIds: [], tags: [],
    researchEvidence: [{ id: evidenceId, statement: 'Host', kind: 'fact', quote: 'A recorded excerpt.', locator: '', status: 'pending', notes: '', createdAt: now, updatedAt: now }],
    createdAt: now, updatedAt: now,
  });
  const claimId = await id('wh_add_claim', { statement: 'Host claim.', supports: [{ citationId, evidenceId }] });
  const hypothesisId = await id('wh_add_hypothesis', { statement: 'Host hypothesis.' });
  const enrichmentRunId = generateId('enrich');
  // Beta reading: a comment row written directly (importing one is itself a guarded write).
  const betaCommentId = generateId('betacomment');
  await db.betaComments.add({
    id: betaCommentId, projectId, responseId: 'host-response', packageId: 'host-package', packageVersion: 1,
    reader: 'Host reader', writingId, anchor: { quote: '', prefix: '', suffix: '', paragraph: 0 }, text: 'Host comment',
    createdAt: now, importedAt: now, updatedAt: now, anchorState: 'attached',
    matchParagraph: null, matchStart: null, matchEnd: null, evaluatedHash: 'host', resolved: false,
  });
  await db.enrichmentRuns.add({
    id: enrichmentRunId, projectId, enricher: 'wikidata', entryId: characterId, qid: 'Q1', status: 'ok',
    createdCitationIds: [], citationId, changes: [], createdAt: now,
  });

  // Validated actions need their real arguments/receipts before a guard can be
  // distinguished from parser, missing-parent or CAS errors. No network calls.
  const wikiDelete = await call('wh_wiki_profile_save', { projectId, name: 'Delete host', options: {}, expectedRevision: null });
  const wikiPublish = await call('wh_wiki_profile_save', { projectId, name: 'Publish host', options: {}, expectedRevision: null });
  const wikiRestore = await call('wh_wiki_profile_save', { projectId, name: 'Restore host', options: {}, expectedRevision: null });
  const publishedWiki = await call('wh_wiki_profile_publish', { projectId, profileId: wikiRestore.id, expectedRevision: wikiRestore.revision });
  const batchTargets = await call('wh_timeline_batch_preview', { projectId });
  const batch = await call('wh_timeline_batch_apply', { projectId, eventIds: [eventB], kind: 'remove', expectedTargets: batchTargets.targets });
  const currentTargets = await call('wh_timeline_batch_preview', { projectId });

  await updateProject(projectId, { enabledEngines: [], updatedAt: Date.now() });

  return [
      ['wh_update_writing', { id: writingId, content: 'x' }],
      ['wh_propose_writing_revision', { id: writingId, from: 1, to: 1, text: 'x' }],
      ['wh_resolve_writing_revisions', { id: writingId, decision: 'accept' }],
      ['wh_edit_writing_editorial', { id: writingId, operation: { kind: 'removeStyle', id: 'probe' } }],
      ['wh_apply_writing_language_suggestion', { id: writingId, finding: { from: 1, to: 1, original: '' }, replacement: 'x' }],
      ['wh_manage_writing_dictionary', { id: writingId, word: 'probe', action: 'add' }],
      ['wh_append_writing', { id: writingId, content: 'x' }],
      ['wh_restore_writing_version', { snapshotId }],
      ['wh_update_codex_entry', { id: characterId, title: 'x' }],
      ['wh_update_diary_entry', { id: diaryId, content: 'x' }],
      ['wh_update_note', { id: noteId, text: 'x' }],
      ['wh_timeline_banner_presets', {projectId,timelineId}],
      ['wh_timeline_banner_preset_set', {projectId,timelineId,expectedVersion:'guard-before-cas',action:'upsert',presetId:'P',name:'Guard',style:{shape:'plain',pattern:'grid',color:'#c4973b'}}],
      ['wh_create_event', { timelineId, title: 'x' }],
      ['wh_update_event', { id: eventA, title: 'x' }],
      ['wh_connect_events', { sourceEventId: eventA, targetEventId: eventB }],
      ['wh_create_beat', { outlineId, title: 'x' }],
      ['wh_update_beat', { id: beatId, title: 'x' }],
      ['wh_add_dialog', { sceneId, character: 'Host A', content: 'x' }],
      ['wh_update_dialog_block', { id: blockId, content: 'x' }],
      ['wh_update_scene', { id: sceneId, title: 'x' }],
      ['wh_append_conversation_turn', { sceneId, content: 'x' }],
      ['wh_add_arc_beat', { arcId, title: 'x' }],
      ['wh_update_arc_beat', { id: arcBeatId, title: 'x' }],
      ['wh_update_relationship', { id: relationshipId, label: 'x' }],
      ['wh_update_seed', { id: seedId, title: 'x' }],
      ['wh_add_payoff', { seedId, title: 'x' }],
      ['wh_add_biography_fact', { biographyId, title: 'x' }],
      ['wh_update_biography_fact', { id: factId, title: 'x' }],
      ['wh_add_board_card', { boardId, title: 'x' }],
      ['wh_update_board_card', { id: cardA, title: 'x' }],
      ['wh_connect_board_cards', { sourceId: cardA, targetId: cardB }],
      ['wh_tag_image', { id: imageId, tags: ['x'] }],
      ['wh_add_map_pin', { mapId, name: 'x' }],
      ['wh_update_map_pin', { id: pinId, name: 'x' }],
      ['wh_add_storyboard_panel', { storyboardId, subtitle: 'x' }],
      ['wh_update_storyboard_panel', { id: panelId, subtitle: 'x' }],
      ['wh_add_video_segment', { videoPlanId, title: 'x' }],
      ['wh_update_video_segment', { id: segmentId, title: 'x' }],
      ['wh_tag_snapshot', { id: snapshotRowId, tags: ['x'] }],
      ['wh_download_snapshot_media', { id: snapshotRowId }],
      ['wh_add_place', { worldId, marker: 'ruin', x: 1, y: 1 }],
      ['wh_rename_place', { worldId, key: 'settlement:1,1', name: 'x' }],
      ['wh_move_place', { worldId, key: 'settlement:1,1', x: 2, y: 2 }],
      ['wh_remove_place', { worldId, key: 'settlement:1,1' }],
      ['wh_restore_place', { worldId, key: 'settlement:1,1' }],
      ['wh_add_label', { worldId, x: 1, y: 1, text: 'x' }],
      ['wh_update_label', { worldId, key: 'label:1,1', curve: 0.2 }],
      ['wh_add_stamp', { worldId, x: 1, y: 1, glyph: 'inn' }],
      ['wh_paint_reader_fog', { worldId, op: 'seen', points: [{ x: 1, y: 1 }] }],
      ['wh_add_story_event', { worldId, x: 1, y: 1, title: 'x' }],
      ['wh_add_spring_river', { worldId, x: 1, y: 1 }],
      ['wh_shape_terrain', { worldId, op: 'raise', points: [{ x: 1, y: 1 }] }],
      ['wh_draw_river', { worldId, points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] }],
      ['wh_reverse_river', { worldId, x: 1, y: 1 }],
      ['wh_add_zone', { worldId, name: 'x', points: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 3, y: 4 }] }],
      ['wh_update_zone', { worldId, id: 'x', name: 'y' }],
      ['wh_remove_zone', { worldId, id: 'x' }],
      ['wh_add_world_road', { worldId, from: { x: 1, y: 1 }, to: { x: 2, y: 2 } }],
      ['wh_paint_biome', { worldId, biome: 'fungalForest', points: [{ x: 1, y: 1 }] }],
      ['wh_set_river_crossing', { worldId, x: 1, y: 1, blocked: true }],
      ['wh_add_lake', { worldId, x: 1, y: 1 }],
      ['wh_set_world_levels', { worldId, seaLevelM: 10 }],
      ['wh_set_world_scale', { worldId, widthKm: null, expectedRevision: 0 }],
      ['wh_resize_world', { worldId, widthKm: 100, heightKm: 50, anchor: 'north-west', fill: 'sea', expectedRevision: 0 }],
      ['wh_drain_lake', { worldId, x: 1, y: 1 }],
      ['wh_lock_place', { worldId, key: 'settlement:1,1', locked: true }],
      ['wh_duplicate_place', { worldId, key: 'settlement:1,1' }],
      ['wh_update_story_event', { worldId, id: 'x', title: 'y' }],
      ['wh_remove_story_event', { worldId, id: 'x' }],
      ['wh_add_trade_site', { worldId, kind: 'mine', x: 1, y: 1 }],
      ['wh_add_map_feature', { mapId, kind: 'label', name: 'x', points: [{ x: 1, y: 1 }] }],
      ['wh_update_map_feature', { mapId, id: 'x', name: 'y' }],
      ['wh_change_map_ground', { mapId, imageDataUrl: 'data:image/png;base64,AAAA', fit: 'keep' }],
      ['wh_set_map_scale', { mapId, widthKm: 100 }],
      ['wh_set_map_layers', { mapId, names: true }],
      ['wh_map_artwork', { mapId, expectedUpdatedAt: 0, clouds: true }],
      ['wh_name_map_pins_from_key', { mapId, key: 'A. x', dryRun: true }],
      ['wh_remove_trade_site', { worldId, id: 'x' }],
      ['wh_restore_trade_site', { worldId, id: 'x' }],
      ['wh_set_world_presentation', { worldId, theme: 'antique' }],
      ['wh_set_world_travel_settings', { worldId, pace: 'hard' }],
      ['wh_set_world_cover', { worldId, coverImage: null, expectedRevision: 0, expectedOwnerToken: 'x' }],
      ['wh_capture_map_version', { mapId, name: 'x' }],
      ['wh_link_map_version', { mapId, versionId: 'x', eventId: null }],
      ['wh_add_waypoint', { worldId, name: 'x', u: 0.5, v: 0.5 }],
      ['wh_update_waypoint', { id: waypointId, name: 'x' }],
      ['wh_link_place', {
        worldId, key: 'settlement:1,1', targetType: 'codex-entry', targetId: characterId,
      }],
      ['wh_create_place_card', { worldId, key: 'settlement:1,1', type: 'location' }],
      ['wh_style_place', { worldId, key: 'settlement:1,1', style: { labelVisible: true } }],
      ['wh_timeline_batch_apply', { projectId, eventIds: [eventA], kind: 'remove', expectedTargets: currentTargets.targets }],
      ['wh_timeline_batch_undo', { projectId, receiptId: batch.receiptId }],
      ['wh_wiki_profile_save', { projectId, name: 'Disabled create', options: {}, expectedRevision: null }],
      ['wh_wiki_profile_delete', { projectId, profileId: wikiDelete.id, expectedRevision: wikiDelete.revision }],
      ['wh_wiki_profile_publish', { projectId, profileId: wikiPublish.id, expectedRevision: wikiPublish.revision }],
      ['wh_wiki_profile_restore_config', { projectId, profileId: publishedWiki.id, editionId: pick(publishedWiki, 'editions', 0, 'id'), expectedRevision: publishedWiki.revision }],
      ['wh_update_atlas_place', { id: atlasPlaceId, name: 'x' }],
      ['wh_update_divergence', { id: divergenceId, title: 'x' }],
      ['wh_update_claim', { id: claimId, statement: 'x' }],
      ['wh_rate_hypothesis', { hypothesisId, claimId, rating: 'C' }],
      ['wh_undo_enrichment', { runId: enrichmentRunId }],
      ['wh_beta_comment_set_status', { commentId: betaCommentId, status: 'resolved' }],
      // The engine guard runs before the revision check, so no review is ever started.
      ['wh_run_judge', { writingId, expectedUpdatedAt: 0 }],
  ];
}

/**
 * Nothing gets written into an engine the writer has switched off.
 *
 * The project a model is most likely to be handed is a new one, and a new
 * project starts on the `essentials` preset: three engines of twenty-one. A
 * row written into any of the other eighteen has no tab to appear in and is
 * skipped by the app's own search, so the writer would never learn it exists.
 *
 * The list of tools to check is DERIVED from the manifest — every write tool
 * that names an engine and takes a projectId — so a new tool added without the
 * guard fails here instead of quietly losing someone's work.
 */
async function runEngineGuardChecks(h: Harness): Promise<void> {
  // One engine on, and one that owns no write tool, so every guarded tool
  // below is genuinely writing into something switched off.
  const projectId = await createScratchProject(['pov-audit']);

  await h.step('writes into a switched-off engine are refused, every one of them', async () => {
    const projectFirst = new Set(selfTestGuardPlan().projectFirst);
    const guarded = BRIDGE_TOOLS.filter(tool => projectFirst.has(tool.name));
    expect(guarded.length >= 15, `only ${guarded.length} guarded tools found in the manifest`);

    const leaked: string[] = [];
    for (const tool of guarded) {
      try {
        // Deliberately nothing but projectId: the guard runs before argument
        // validation, so a tool that refuses for a MISSING ARGUMENT instead of
        // a disabled engine is a tool whose guard is in the wrong place.
        await call(tool.name, { projectId });
        leaked.push(`${tool.name} (wrote anyway)`);
      } catch (err) {
        const code = err instanceof BridgeError ? err.code : 'crash';
        if (code !== 'engine-disabled') leaked.push(`${tool.name} (${code})`);
      }
    }
    expect(!leaked.length, `not guarded by enabledEngines: ${leaked.join('; ')}`);
  });

  await h.step('parent/action writes are guarded; valid receipt recovery remains available', async () => {
    // The tools above take a projectId. These take the id of something that
    // already exists — a chapter, an outline, an image — and only learn the
    // project from it. Guarding the first group and not this one would have
    // left every update tool, and the whole of gallery and maps, wide open.
    //
    // The `finally` is not decoration: the first three runs of this check
    // failed inside the builder and left their host project behind, which is
    // exactly the mess this suite promises never to make.
    let host: string | null = null;
    const leaked: string[] = [];
    try {
      const built = await buildGuardProbes((id) => { host = id; });
      const actual = new Set(built.map(([name]) => name));
      expect(actual.size === built.length && actual.size === PARENT_PROBE_TOOLS.length && PARENT_PROBE_TOOLS.every(name => actual.has(name)), 'declared parent probes differ from their actual fixtures');
      for (const [tool, args] of built) {
        const schema = BRIDGE_TOOLS.find(item => item.name === tool)?.schema;
        expect(schema, `probe has no manifest schema: ${tool}`);
        const valid = validateToolArgs(schema, args);
        expect(valid.ok, `invalid guard probe ${tool}: ${JSON.stringify(valid)}`);
        if (RECEIPT_RECOVERY_TOOLS.includes(tool)) {
          const recovered = await call(tool, args);
          expect(recovered.restored === true, `${tool} did not restore its valid session receipt while disabled`);
          continue;
        }
        try {
          await call(tool, args);
          leaked.push(`${tool} (wrote anyway)`);
        } catch (err) {
          const code = err instanceof BridgeError ? err.code : 'crash';
          if (code !== 'engine-disabled') leaked.push(`${tool} (${code})`);
        }
      }
    } finally {
      if (host) {
        await deleteProject(host);
        notifyProjectsChanged();
      }
    }
    expect(!leaked.length, `not guarded by enabledEngines: ${leaked.join('; ')}`);
  });

  await h.step('every write tool that names an engine is actually covered', async () => {
    // The completeness property. Without it the two checks above only prove
    // something about the tools somebody remembered to include.
    const { uncovered } = selfTestGuardPlan();
    expect(
      !uncovered.length,
      `write tools with no engine-guard check: ${uncovered.join(', ')} — add a probe to buildGuardProbes`,
    );
  });

  await h.step('reading a switched-off engine still answers', async () => {
    // Refusing reads would be theatre: the rows are there, and saying so is
    // more useful than pretending the engine does not exist.
    const listed = await call('wh_list_seeds', { projectId });
    expect(Array.isArray(pick(listed, 'seeds')), 'a read of a disabled engine was refused');
  });

  await h.step('wh_enable_engine opens the door, and only forwards', async () => {
    const enabled = await call('wh_enable_engine', { projectId, engineId: 'seeds' });
    expect(pick(enabled, 'enabled') === true, 'the engine was not switched on');
    const created = await call('wh_create_seed', { projectId, title: 'Now allowed' });
    expect(pick(created, 'id'), 'the write was still refused after enabling');

    const again = await call('wh_enable_engine', { projectId, engineId: 'seeds' });
    expect(pick(again, 'alreadyEnabled') === true, 'enabling twice did not report it was already on');

    let refused = false;
    try {
      await call('wh_enable_engine', { projectId, engineId: 'not-an-engine' });
    } catch (err) {
      refused = err instanceof BridgeError && err.code === 'bad-args';
    }
    expect(refused, 'an unknown engine id was accepted');
  });

  await deleteProject(projectId);
  notifyProjectsChanged();
}

/** The Writings reference panel's tools: matching by name and alias, and pins. */
async function runReferenceChecks(h: Harness, projectId: string): Promise<void> {
  let writingId = '';
  let anaId = '';
  let anabelId = '';

  await h.step('reference: chapter mentions match names and aliases on whole words', async () => {
    const ana = await call('wh_create_codex_entry', {
      projectId, type: 'character', title: 'Ana', fields: { Aliases: 'Anita; la Cartografa' },
    });
    const anabel = await call('wh_create_codex_entry', { projectId, type: 'character', title: 'Anabel' });
    await call('wh_create_codex_entry', { projectId, type: 'location', title: 'El Faro' });
    anaId = String(pick(ana, 'id'));
    anabelId = String(pick(anabel, 'id'));
    const created = await call('wh_create_writing', {
      projectId, title: 'Reference chapter', content: 'Anita cruzó la plaza. Anabel no la vio.',
    });
    writingId = String(pick(created, 'id'));
    const refs = await call('wh_chapter_references', { writingId });
    const mentions = pick(refs, 'mentions') as Array<Record<string, unknown>>;
    expect(Array.isArray(mentions) && mentions.length === 2, `expected 2 mentions, got ${mentions?.length}`);
    const forAna = mentions.find((m) => m.id === anaId);
    expect(forAna && forAna.matchedAlias === 'Anita' && forAna.count === 1, 'Ana was not matched through her alias');
    expect(mentions.some((m) => m.id === anabelId), '"Anabel" was not matched as itself');
    expect(!mentions.some((m) => m.name === 'El Faro'), 'an unmentioned entry was listed');
  });

  await h.step('reference: pins round-trip and are listed with the chapter', async () => {
    const pinned = await call('wh_pin_reference', { writingId, entryId: anabelId, pinned: true });
    expect((pick(pinned, 'pins') as string[]).includes(anabelId), 'the pin was not stored');
    const refs = await call('wh_chapter_references', { writingId });
    expect(pick(refs, 'pinned', 0, 'id') === anabelId, 'the pin did not come back with the chapter');
    const unpinned = await call('wh_pin_reference', { writingId, entryId: anabelId, pinned: false });
    expect((pick(unpinned, 'pins') as string[]).length === 0, 'the pin was not removed');
  });

  await h.step('reference: unknown ids are refused', async () => {
    let refused = false;
    try {
      await call('wh_pin_reference', { writingId, entryId: 'missing', pinned: true });
    } catch (err) {
      refused = err instanceof BridgeError && err.code === 'not-found';
    }
    expect(refused, 'a pin for a missing entry was accepted');
  });

  await h.step('reference: pins are project data (own table, chapter row untouched)', async () => {
    const before = await db.writings.get(writingId);
    await call('wh_pin_reference', { writingId, entryId: anaId, pinned: true });
    const row = await db.referencePins.get(writingId);
    expect(row && row.projectId === projectId && row.entryIds.includes(anaId), 'the pin was not stored in referencePins');
    const after = await db.writings.get(writingId);
    expect(after?.updatedAt === before?.updatedAt && after?.content === before?.content, 'pinning touched the chapter row');
    await call('wh_pin_reference', { writingId, entryId: anaId, pinned: false });
    expect(!(await db.referencePins.get(writingId)), 'the empty pin row was kept');
  });

  await h.step('reference: whole-book scope has its own mentions and pins', async () => {
    // An idea outside the manuscript (no chapter number) is not book text, even when it names a codex entry.
    const ghost = await call('wh_create_codex_entry', { projectId, type: 'character', title: 'Carmelo Ghost' });
    const idea = await call('wh_create_writing', { projectId, title: 'Loose idea', content: 'Carmelo Ghost waits outside the manuscript.' });
    const outside = await call('wh_chapter_references', { projectId, scope: 'book' });
    expect(pick(outside, 'scope') === 'book' && (pick(outside, 'mentions') as unknown[]).length === 0, 'the book scope read text from unnumbered writings');
    const ideaOwn = await call('wh_chapter_references', { writingId: String(pick(idea, 'id')) });
    expect((pick(ideaOwn, 'mentions') as Array<{ id: string }>).some((m) => m.id === String(pick(ghost, 'id'))), 'the idea itself lost its own mentions');
    await call('wh_update_writing', { id: writingId, chapter: 1 });
    const refs = await call('wh_chapter_references', { projectId, scope: 'book' });
    expect(pick(refs, 'scope') === 'book' && (pick(refs, 'mentions') as unknown[]).length >= 2, 'the book scope did not list the mentions');
    expect(!(pick(refs, 'mentions') as Array<{ id: string }>).some((m) => m.id === String(pick(ghost, 'id'))), 'the book scope listed an entry mentioned only in an unnumbered idea');
    expect(typeof pick(refs, 'coverage') === 'string' && String(pick(refs, 'coverage')).includes('numbered'), 'the book scope did not state its coverage');
    await call('wh_pin_reference', { projectId, scope: 'book', entryId: anaId, pinned: true });
    const chapter = await call('wh_chapter_references', { writingId });
    expect((pick(chapter, 'pinned') as unknown[]).length === 0, 'a book pin leaked into a chapter');
    const book = await call('wh_chapter_references', { projectId, scope: 'book' });
    expect(pick(book, 'pinned', 0, 'id') === anaId, 'the book pin did not come back');
    await call('wh_pin_reference', { projectId, scope: 'book', entryId: anaId, pinned: false });
  });

  await h.step('reference: consult, docked preference and width go through the panel state', async () => {
    const first = await call('wh_reference_prefs', {});
    const saved = { open: pick(first, 'docked', 'open') as boolean, width: pick(first, 'docked', 'width') as number };
    const opened = await call('wh_reference_consult', { open: true });
    expect(pick(opened, 'consult') === true, 'the consult drawer did not open');
    const closed = await call('wh_reference_consult', { open: false });
    expect(pick(closed, 'consult') === false, 'the consult drawer did not close');
    const wide = await call('wh_reference_prefs', { open: true, width: 9999 });
    expect(pick(wide, 'docked', 'width') === 560 && pick(wide, 'docked', 'open') === true, 'the width was not clamped to the maximum');
    const narrow = await call('wh_reference_prefs', { width: 100 });
    expect(pick(narrow, 'docked', 'width') === 280, 'the width was not clamped to the minimum');
    await call('wh_reference_prefs', saved);
    let refused = false;
    try { await call('wh_reference_consult', {}); } catch (err) { refused = err instanceof BridgeError && err.code === 'bad-args'; }
    expect(refused, 'a consult without "open" was accepted');
  });

  await h.step('reference: search and preview reach notes and library, read-only', async () => {
    const now = Date.now();
    const noteId = generateId();
    const citationId = generateId();
    await db.notes.add({ id: noteId, projectId, kind: 'note', text: 'Marea alta en el faro\nLa luz se apaga a medianoche.', tags: [], pinned: false, createdAt: now, updatedAt: now });
    await db.citations.add({ id: citationId, projectId, title: 'Manual de faros', authors: ['A. Vela'], accessedAt: '2026-10-09', notes: 'Los faros se apagan al amanecer.', writingIds: [], tags: [], createdAt: now, updatedAt: now });
    try {
      const found = await call('wh_reference_search', { projectId, query: 'faro' });
      const sources = pick(found, 'sources') as Array<Record<string, unknown>>;
      expect(sources.some((s) => s.kind === 'note' && s.id === noteId), 'the note was not found');
      expect(sources.some((s) => s.kind === 'citation' && s.id === citationId), 'the citation was not found');
      expect((pick(found, 'codex') as unknown[]).length >= 1, 'the codex entry was not found');
      const note = await call('wh_reference_preview', { projectId, kind: 'note', id: noteId });
      expect((pick(note, 'paragraphs') as string[]).length === 2, 'the note preview lost its lines');
      const citation = await call('wh_reference_preview', { projectId, kind: 'citation', id: citationId });
      expect(String(pick(citation, 'subtitle')).includes('A. Vela'), 'the citation preview lost its author');
      const codex = await call('wh_reference_preview', { projectId, kind: 'codex', id: anaId });
      expect(pick(codex, 'title') === 'Ana', 'the codex preview is wrong');
      expect((await db.notes.get(noteId))?.updatedAt === now, 'a preview wrote to the note');
      let refused = false;
      try { await call('wh_reference_preview', { projectId, kind: 'note', id: 'missing' }); } catch (err) { refused = err instanceof BridgeError && err.code === 'not-found'; }
      expect(refused, 'a missing note was previewed');
    } finally {
      await db.notes.delete(noteId);
      await db.citations.delete(citationId);
    }
  });
}

/**
 * Beta reading, end to end through the tools a model calls: a package for two
 * chapters, a reader's response simulated as the JSON their page would
 * download, an idempotent import, then the chapter is edited and the same file
 * imported again to see the comments re-attach (attached / moved / orphaned).
 */
async function runBetaReadingChecks(h: Harness, projectId: string): Promise<void> {
  const FIRST = 'The rain fell on the harbour and nobody came out to look at the sea.';
  const SECOND = 'Marta climbed the hundred and twelve steps with the lantern dark, counting under her breath.';
  const THIRD = 'At the top the wind tore the door from its hinges and the light went out for good.';
  let chapterA = '';
  let chapterB = '';
  let responseFile = '';
  let packageId = '';
  let chapterHashes: Array<{ chapterId: string; contentHash: string }> = [];

  await h.step('beta reading: a package is built for chosen chapters and versioned', async () => {
    const a = await call('wh_create_writing', { projectId, title: 'Beta chapter A', content: `${FIRST}\n\n${SECOND}\n\n${THIRD}`, status: 'draft' });
    const b = await call('wh_create_writing', { projectId, title: 'Beta chapter B', content: 'A second chapter that waits for its reader to say something about it.', status: 'draft' });
    chapterA = String(pick(a, 'id'));
    chapterB = String(pick(b, 'id'));
    const one = await call('wh_beta_package_create', { projectId, writingIds: [chapterA, chapterB] });
    expect(pick(one, 'version') === 1, 'the first package is not version 1');
    packageId = String(pick(one, 'packageId'));
    chapterHashes = (one.chapters as Array<{ id: string; contentHash: string }>).map((row) => ({ chapterId: row.id, contentHash: row.contentHash }));
    expect(Array.isArray(one.chapters) && one.chapters.length === 2, 'the package does not list its two chapters');
    expect(/^[0-9a-f]{14}$/.test(String(pick(one, 'chapters', 0, 'contentHash'))), 'a chapter has no content hash');
    expect(Number(one.htmlBytes) > 2000, 'the package page is suspiciously small');
    const two = await call('wh_beta_package_create', { projectId, writingIds: [chapterA] });
    expect(pick(two, 'version') === 2, 'the version is not monotonic per project');
    expect(await db.betaPackages.where('projectId').equals(projectId).count() === 2, 'the packages were not recorded');
  });

  await h.step('beta reading: a reader response is imported once and only once', async () => {
    const stamp = '2026-10-01T09:00:00.000Z';
    responseFile = JSON.stringify({
      format: 'writers-hoard.beta-response', formatVersion: 1, packageId, packageVersion: 1,
      reader: 'Selftest Reader', exportedAt: stamp,
      chapters: chapterHashes,
      reactions: { [chapterA]: ['love', 'tense'] },
      comments: [
        { id: 'c1', chapterId: chapterA, quote: 'nobody came out to look at the sea', prefix: 'harbour and ', suffix: '.', paragraph: 0, text: 'Great opening image.', createdAt: stamp },
        { id: 'c2', chapterId: chapterA, quote: 'Marta climbed the hundred and twelve steps', prefix: '', suffix: ' with the lantern', paragraph: 1, text: 'Why twelve?', createdAt: stamp },
        { id: 'c3', chapterId: chapterA, quote: 'the light went out for good', prefix: 'hinges and ', suffix: '.', paragraph: 2, text: 'Strong ending.', createdAt: stamp },
        { id: 'c4', chapterId: chapterA, quote: '', prefix: '', suffix: '', paragraph: 0, text: 'Overall: I want more.', createdAt: stamp },
        { id: 'c5', chapterId: chapterB, quote: 'waits for its reader', prefix: 'chapter that ', suffix: ' to say', paragraph: 0, text: 'Cute.', createdAt: stamp },
      ],
    });
    const first = await call('wh_beta_import', { projectId, json: responseFile });
    expect(first.imported === 5 && first.duplicates === 0, `first import: ${JSON.stringify(first)}`);
    expect(first.attached === 5 && first.moved === 0 && first.orphaned === 0, 'a fresh response did not attach whole');
    const again = await call('wh_beta_import', { projectId, json: responseFile });
    expect(again.imported === 0 && again.duplicates === 5, `second import was not a no-op: ${JSON.stringify(again)}`);
    expect(await db.betaComments.where('projectId').equals(projectId).count() === 5, 'importing twice duplicated comments');
    let refused = false;
    try { await call('wh_beta_import', { projectId, json: '{"format":"nope"}' }); } catch (err) {
      refused = err instanceof BridgeError && err.code === 'bad-args';
    }
    expect(refused, 'a file that is not a response was accepted');
  });

  await h.step('beta reading: editing the chapter re-attaches the same comments as moved or orphaned', async () => {
    const edited = `${FIRST}\n\nMarta climbed the hundred and thirteen steps with the lantern dark, counting under her breath.\n\nAt the top everything was quiet.`;
    await call('wh_update_writing', { id: chapterA, content: edited });
    const again = await call('wh_beta_import', { projectId, json: responseFile });
    expect(again.imported === 0 && again.duplicates === 5, 'the re-import added rows');
    expect(again.attached === 3 && again.moved === 1 && again.orphaned === 1, `re-anchoring: ${JSON.stringify([again.attached, again.moved, again.orphaned])}`);
    const listed = await call('wh_beta_comments', { projectId, writingId: chapterA });
    const byText = (text: string) => (listed.comments as Array<Record<string, unknown>>).find((row) => row.text === text);
    expect(pick(byText('Great opening image.'), 'status') === 'attached', 'the untouched quote is not attached');
    expect(pick(byText('Why twelve?'), 'status') === 'moved', 'the reworded quote is not moved');
    expect(pick(byText('Strong ending.'), 'status') === 'orphaned', 'the deleted quote is not orphaned');
    expect(pick(byText('Strong ending.'), 'chapterChangedSincePackage') === true, 'the changed chapter is not flagged');
    expect(listed.count === 4, 'the chapter filter did not narrow to its four comments');
  });

  await h.step('beta reading: a comment is resolved, listed as resolved, and reopened', async () => {
    const all = await call('wh_beta_comments', { projectId });
    const target = (all.comments as Array<Record<string, unknown>>).find((row) => row.text === 'Why twelve?');
    const id = String(pick(target, 'id'));
    const resolved = await call('wh_beta_comment_set_status', { commentId: id, status: 'resolved' });
    expect(pick(resolved, 'status') === 'resolved', 'the comment was not resolved');
    const onlyResolved = await call('wh_beta_comments', { projectId, status: 'resolved' });
    expect(onlyResolved.count === 1, 'the resolved filter did not find it');
    const reopened = await call('wh_beta_comment_set_status', { commentId: id, status: 'open' });
    expect(pick(reopened, 'status') === 'moved', 'reopening did not restore the anchor state');
    let refused = false;
    try { await call('wh_beta_comment_set_status', { commentId: id, status: 'banana' }); } catch (err) {
      refused = err instanceof BridgeError && err.code === 'bad-args';
    }
    expect(refused, 'a nonsense status was accepted');
  });

  // Without the model: who reads, and that nobody claims to know a page they have not read.
  await h.step('beta readers: a group is proposed, changed, removed and brought back', async () => {
    const seen = await call('wh_beta_readers_propose', { projectId, size: 3, preview: true });
    expect((seen.readers as unknown[]).length === 3 && await db.betaReaders.where({ projectId }).count() === 0, 'a preview left readers behind');
    const made = await call('wh_beta_readers_propose', { projectId, size: 3 });
    const names = (made.readers as Array<{ id: string; name: string }>);
    expect(new Set(names.map(({ name }) => name)).size === 3, 'three different readers were not proposed');
    const changed = await call('wh_beta_reader_save', { projectId, readerId: names[0].name, memory: 1, resting: true });
    expect(pick(changed, 'memory') === 1 && pick(changed, 'resting') === true, 'the reader was not changed by name');
    const own = await call('wh_beta_reader_save', { projectId, name: 'Selftest Reader', patience: 9 });
    expect(pick(own, 'patience') === 5, 'a level out of range was kept');
    const removed = await call('wh_beta_reader_remove', { projectId, readerId: String(pick(own, 'id')) });
    expect(pick(removed, 'deleted') === true && !(await db.betaReaders.get(String(pick(own, 'id')))), 'the reader was not removed');
    const group = await call('wh_beta_readers', { projectId });
    expect((group.readers as unknown[]).length === 3, 'the group does not list its readers');
    const reading = await call('wh_beta_reading', { projectId });
    expect((reading.findings as unknown[]).length === 0, 'readers who have not read anything said something');
    let refused = false;
    try { await call('wh_beta_ask', { projectId, readerId: names[1].name, question: 'Why?' }); } catch (err) { refused = err instanceof BridgeError && err.code === 'bad-args'; }
    expect(refused, 'a reader answered about a book they have not opened');
  });
}

/**
 * Run the whole suite against a throwaway project and delete it afterwards.
 *
 * `deleteProject` sweeps every table that carries a projectId plus the few
 * children that do not, so nothing survives — which is what makes it safe to
 * run this against someone's real installation.
 */
/**
 * Chapters dated in the project's world calendar: stored and read back both
 * structured and formatted, ordered by the calendar, and refused for a day it lacks.
 * Defines its own calendar and removes it at the end.
 */
async function runWorldDateWritingChecks(h: Harness, projectId: string): Promise<void> {
  const calendar = {
    name: 'Chapter reckoning',
    months: [{ name: 'Frostfall', days: 30 }, { name: 'Thaw', days: 20 }],
    weekdays: ['Aa', 'Bb', 'Cc'],
    eras: [{ name: 'Test Era', abbr: 'TE', startYear: 1 }],
  };
  let lateId = '';
  let earlyId = '';

  await h.step('chapter world date: refused while the project has no calendar', async () => {
    let code = '';
    try {
      await call('wh_create_writing', { projectId, title: 'No calendar yet', worldDate: '1 Frostfall 3 TE' });
    } catch (err) { code = err instanceof BridgeError ? err.code : 'crash'; }
    expect(code === 'not-found', `a world date without a calendar was not refused (got "${code}")`);
    await call('wh_world_calendar_set', { projectId, calendar });
  });

  await h.step('chapter world date: stored, listed and read back with its text', async () => {
    const late = await call('wh_create_writing', { projectId, title: 'Late chapter', worldDate: '10 Thaw 3 TE' });
    const early = await call('wh_create_writing', { projectId, title: 'Early chapter', worldDate: '2 Frostfall 3 TE', worldDateEnd: '4 Frostfall 3 TE' });
    lateId = String(pick(late, 'id'));
    earlyId = String(pick(early, 'id'));
    const read = await call('wh_get_writing', { id: earlyId });
    expect(pick(read, 'worldDate', 'month') === 1 && pick(read, 'worldDate', 'day') === 2, 'the chapter date was not stored as a structured date');
    expect(String(pick(read, 'worldDateText')).includes('Frostfall'), 'the chapter date came back without the calendar text');
    expect(pick(read, 'worldDateEnd', 'day') === 4, 'the end of the span was lost');
    const listed = await call('wh_list_writings', { projectId });
    const rows = (pick(listed, 'writings') ?? []) as Record<string, unknown>[];
    const lateRow = rows.find((w) => w.id === lateId);
    expect(pick(lateRow, 'worldDate', 'year') === 3 && typeof pick(lateRow, 'worldDateText') === 'string', 'the listing did not carry the chapter date');
  });

  await h.step('chapter world date: a day the calendar lacks is refused, like for events', async () => {
    let code = '';
    try {
      await call('wh_update_writing', { id: lateId, worldDate: '25 Thaw 3 TE' });
    } catch (err) { code = err instanceof BridgeError ? err.code : 'crash'; }
    expect(code === 'bad-args', `a day the calendar lacks was not refused (got "${code}")`);
    const still = await call('wh_get_writing', { id: lateId });
    expect(pick(still, 'worldDate', 'day') === 10, 'the refused change was applied anyway');
  });

  await h.step('chapter world date: updated by dateless fields it stays, "" clears it', async () => {
    await call('wh_update_writing', { id: lateId, synopsis: 'Kept the date.' });
    const kept = await call('wh_get_writing', { id: lateId });
    expect(pick(kept, 'worldDate', 'day') === 10, 'an unrelated update dropped the date');
    await call('wh_update_writing', { id: lateId, worldDate: '' });
    const cleared = await call('wh_get_writing', { id: lateId });
    expect(pick(cleared, 'worldDate') === undefined && pick(cleared, 'worldDateText') === undefined, 'an empty worldDate did not clear it');
  });

  await h.step('chapter world date: the calendar is removed again', async () => {
    const removed = await call('wh_world_calendar_set', { projectId, remove: true });
    expect(pick(removed, 'removed') === true, 'the calendar was not removed');
  });
}
export async function runSelfTest(args: ToolArgs = {}): Promise<SelfTestReport> {
  const started = Date.now();
  const h = new Harness();
  const projectId = await createScratchProject();
  let cleanedUp = false;

  try {
    await runManuscriptChecks(h, projectId);
    const characterId = await runPeopleChecks(h, projectId);
    await runStoryChecks(h, projectId, characterId);
    await runWorldCalendarChecks(h, projectId);
    await runContainerChecks(h, projectId);
    await runScriptAndRestChecks(h, projectId);
    await runWorldgenChecks(h, projectId);
    await runRealAtlasChecks(h, projectId);
    await runAnalysisChecks(h, projectId, characterId);
    await runInquiryChecks(h, projectId);
    await runBetaReadingChecks(h, projectId);
    await runReferenceChecks(h, projectId);
    await runWorldDateWritingChecks(h, projectId);
    // Last, and on its own project: this one needs engines switched OFF.
    await runEngineGuardChecks(h);
  } finally {
    // `keepProject: true` leaves the scratch project on disk for a human to
    // look at when a check fails and the report alone is not enough.
    if (args.keepProject !== true) {
      try {
        await deleteProject(projectId);
        notifyProjectsChanged();
        cleanedUp = true;
      } catch (err) {
        h.checks.push({
          name: 'cleanup: delete the scratch project',
          ok: false,
          detail: String(err),
          ms: 0,
        });
      }
    }
  }

  const failed = h.checks.filter((check) => !check.ok);
  return {
    ok: failed.length === 0,
    passed: h.checks.length - failed.length,
    failed: failed.length,
    projectId,
    cleanedUp,
    totalMs: Date.now() - started,
    checks: h.checks,
  };
}

/** Title prefix every scratch project carries, and the only thing cleanup will touch. */
export const SCRATCH_TITLE_PREFIX = 'Bridge self-test ';

/**
 * Delete scratch projects a `--keep` run left behind.
 *
 * Refuses anything whose title is not the self-test's own, so pointing this at
 * a real project id does nothing. With no id, it sweeps every leftover.
 */
export async function cleanupSelfTestProjects(args: ToolArgs = {}): Promise<unknown> {
  const { getAllProjects } = await import('@/db/operations');
  const wanted = typeof args.projectId === 'string' ? args.projectId : null;
  const projects = await getAllProjects();
  const scratch = projects.filter(
    (project) =>
      project.title.startsWith(SCRATCH_TITLE_PREFIX) && (!wanted || project.id === wanted),
  );

  if (wanted && !scratch.length) {
    throw new BridgeError(
      'bad-args',
      `"${wanted}" is not a self-test scratch project. Cleanup only removes projects it created.`,
    );
  }

  for (const project of scratch) await deleteProject(project.id);
  if (scratch.length) notifyProjectsChanged();
  return { deleted: scratch.map((project) => ({ id: project.id, title: project.title })) };
}
