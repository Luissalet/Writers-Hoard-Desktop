// ============================================================================
// Critical test — AI bridge
// ============================================================================
//
// Two contracts that break silently in front of a model if they rot:
//   1. every manifest tool has a handler, and no handler is unreachable;
//   2. Markdown survives the round trip through TipTap HTML, because that is
//      the only shape prose takes on its way in and out of the bridge.

import {
  BRIDGE_ENGINE_IDS,
  BRIDGE_TOOLS,
  BRIDGE_INSTRUCTIONS,
  getBridgeTool,
  selectTools,
} from '@/services/aiBridge/manifest';
import { getAllEngines } from '@/engines';
import { TOOL_HANDLERS } from '@/services/aiBridge/tools';
import { markdownToTiptapHtml } from '@/services/aiBridge/markdown';
import { htmlToMarkdown } from '@/engines/writings/manuscriptExport';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import { DELETABLE, DELETABLE_TYPES } from '@/services/aiBridge/tools/deletion';
import { undoAuditEntry } from '@/services/aiBridge/undo';
import { BridgeError } from '@/services/aiBridge/tools/shared';
import { applyProjectScope, validateToolArgs } from '@/services/aiRuntime/toolPolicy';
import { deleteSeed } from '@/engines/seeds/operations';
import { db } from '@/db';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { mutateEraRows, saveWorldEra } from '@/services/worldEras/store';
import type { CodexEntry, Project } from '@/types';
import {
  pendingConfirmations,
  requestBridgeConfirmation,
  subscribeBridgeConfirm,
} from '@/services/aiBridge/confirmation';
import es from '@/locales/es';
import en from '@/locales/en';
import { PUBLISHING_TOOLS, PUBLISHING_ANNOTATIONS } from '@/services/aiBridge/manifestPublishing';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function testManifestHandlerParity(): void {
  for (const tool of BRIDGE_TOOLS) {
    assert(typeof TOOL_HANDLERS[tool.name] === 'function', `no handler for tool ${tool.name}`);
    assert(tool.description.length > 40, `tool ${tool.name} needs a usable description`);
    assert(tool.schema.type === 'object', `tool ${tool.name} has a non-object schema`);
    // The tool index shows only the first line, cut at 110 characters — a
    // description whose first line runs longer than that is truncated mid-word
    // in front of the model that has to pick a tool from it.
    const firstLine = tool.description.split('\n')[0];
    assert(
      firstLine.length <= 110,
      `tool ${tool.name} has a ${firstLine.length}-char first line (max 110): "${firstLine}"`,
    );
  }
  for (const name of Object.keys(TOOL_HANDLERS)) {
    assert(getBridgeTool(name), `handler ${name} is not in the manifest, so no model can call it`);
  }
  assert(BRIDGE_INSTRUCTIONS.includes('wh_get_context'), 'instructions never mention the entry point');
  // Read-only clients must still get the whole reading surface.
  assert(BRIDGE_TOOLS.some((t) => t.writes), 'no write tools at all');
  assert(BRIDGE_TOOLS.some((t) => !t.writes), 'no read tools at all');
  // Core entity cascades retain wh_delete. Scoped document archival,
  // configuration and subdocument edits have explicit domain operations.
  // Each must remain a write, and a new removal API requires updating this
  // contract rather than silently entering a reading catalogue.
  const scopedRemovals = new Set([
    // One change of a trait in a card, and a rehearsal with its takes; wh_undo puts either back.
    'wh_trait_remove', 'wh_rehearsal_remove',
    'wh_model_remove', 'wh_sheet_delete', 'wh_delete_codex_template', 'wh_local_tool_block_remove',
    'wh_annotation_remove_reply', 'wh_annotation_delete',
    'wh_table_remove_column', 'wh_codex_option_list_delete', 'wh_wiki_profile_delete', 'wh_workspace_theme_delete',
    // A line of a character's state ledger, inside their Codex card; undone like any other card edit.
    'wh_state_ledger_remove',
    // An invented reader with their notes, and a relief model kept on its world row. Each leaves its receipt: wh_undo puts them back whole.
    'wh_beta_reader_remove', 'wh_remove_relief_model',
    // A cartographer plate kept on its world row; wh_undo puts it back.
    'wh_remove_in_world_map',
  ]);
  for (const name of scopedRemovals) assert(getBridgeTool(name)?.writes, `${name} must remain a registered write operation`);
  // wh_remove_place is not one: it appends a `remove` edit to a world's list,
  // which wh_restore_place and the undo reverse, and no row goes anywhere.
  // wh_remove_story_event is the same: a `storyRemove` edit, undone like any other.
  const worldEditRemovals = new Set(['wh_remove_place', 'wh_remove_story_event', 'wh_remove_trade_site', 'wh_remove_zone']);
  for (const name of worldEditRemovals) assert(getBridgeTool(name)?.description.includes('Not a deletion'), `${name} must say it is an undoable edit, not a deletion`);
  const deleters = BRIDGE_TOOLS.filter(
    (t) => /delete|remove|destroy/i.test(t.name) && !worldEditRemovals.has(t.name) && !scopedRemovals.has(t.name) && !PUBLISHING_TOOLS.some(native => native.name === t.name),
  );
  // The incorporated publishing applications retain their native deletion
  // vocabulary. Their destructive contract is explicit metadata, rather than
  // the single confirmation endpoint used by Writer-owned project entities.
  for (const tool of PUBLISHING_TOOLS) if (PUBLISHING_ANNOTATIONS[tool.name]?.destructiveHint) assert(tool.writes, `native destructive tool ${tool.name} must be write-gated`);
  assert(deleters.length === 1, 'there should be exactly one deletion tool, wh_delete');
  assert(
    getBridgeTool('wh_remove_place')?.description.includes('Not a deletion'),
    'wh_remove_place must tell the model it is an undoable edit, not a deletion',
  );
  assert(deleters[0].name === 'wh_delete', 'the deletion tool is not wh_delete');
  assert(deleters[0].writes, 'wh_delete is not marked as a write tool');
  // The types it accepts must all have a registered delete op behind them.
  const declared = (deleters[0].schema.properties.type as { enum?: string[] })?.enum ?? [];
  assert(declared.length > 0, 'wh_delete declares no entity types');
  for (const type of declared) {
    assert(DELETABLE[type], `wh_delete offers "${type}" with no delete operation behind it`);
  }
  for (const type of DELETABLE_TYPES) {
    assert(declared.includes(type), `"${type}" can be deleted but is not offered in the schema`);
    // The confirmation is composed from template keys, which the conformance
    // gate cannot see — so a missing one would show the user a raw key in the
    // one dialog that must be readable.
    for (const locale of [es, en]) {
      assert(locale[`bridge.delete.type.${type}`], `no name for "${type}" in one locale`);
      if (DELETABLE[type].cascade) {
        assert(locale[`bridge.delete.cascade.${type}`], `no cascade text for "${type}" in one locale`);
      }
    }
  }
  // Every tool must land in a group, or a client that filters silently loses it.
  for (const tool of BRIDGE_TOOLS) {
    assert(tool.group, `tool ${tool.name} has no group`);
  }

  // The engine list is a hand-kept copy, because the real registry imports
  // React icons and the manifest is loaded by the main process. So compare it
  // to the registry here, where both are reachable.
  const registered = new Set(getAllEngines().map((engine) => engine.id));
  assert(registered.size > 0, 'no engines registered — the import for their side effects is gone');
  for (const engineId of BRIDGE_ENGINE_IDS) {
    assert(registered.has(engineId), `BRIDGE_ENGINE_IDS names "${engineId}", which no engine registers`);
  }
  for (const engineId of registered) {
    assert(
      BRIDGE_ENGINE_IDS.includes(engineId),
      `engine "${engineId}" exists but BRIDGE_ENGINE_IDS does not list it, so wh_enable_engine cannot turn it on`,
    );
  }
  for (const tool of BRIDGE_TOOLS) {
    if (!tool.engineId) continue;
    assert(
      BRIDGE_ENGINE_IDS.includes(tool.engineId),
      `tool ${tool.name} claims engine "${tool.engineId}", which is not a known engine`,
    );
  }
  // Source extensions are registered at build time, so a static enum would
  // exclude them. The handler validates the live registry; the wire schema must
  // accept every builtin and a compiled extension ID, while rejecting objects.
  const enable = getBridgeTool('wh_enable_engine');
  assert(enable, 'wh_enable_engine is missing');
  for (const engineId of [...BRIDGE_ENGINE_IDS, 'local-tool-contract-fixture']) {
    assert(validateToolArgs(enable.schema, { engineId }).ok,
      `wh_enable_engine schema excludes ${engineId}`);
  }
  assert(!validateToolArgs(enable.schema, { engineId: {} }).ok,
    'wh_enable_engine schema accepts an object as an engine ID');
  // Every write tool that names an engine and takes a projectId is guarded at
  // runtime; the self-test proves the guard, this proves the list is complete.
  const guardable = BRIDGE_TOOLS.filter(
    (tool) => tool.writes && tool.engineId && tool.schema.properties.projectId,
  );
  assert(guardable.length >= 15, 'the engine guard covers suspiciously few write tools');
  const names = BRIDGE_TOOLS.map((tool) => tool.name);
  assert(new Set(names).size === names.length, 'duplicate tool name in the manifest');
}

function testToolGroupSelection(): void {
  const everything = selectTools({});
  assert(everything.length === BRIDGE_TOOLS.length, 'no filter should return the whole catalogue');

  const narrowed = selectTools({ groups: ['writing'] });
  assert(narrowed.length < BRIDGE_TOOLS.length, 'group filter returned everything');
  // Core has to survive any filter: without context and search nothing else works.
  assert(narrowed.some((tool) => tool.name === 'wh_get_context'), 'core tool dropped by the filter');
  assert(narrowed.some((tool) => tool.name === 'wh_search'), 'search dropped by the filter');
  assert(
    narrowed.every((tool) => tool.group === 'core' || tool.group === 'writing'),
    'group filter let a foreign group through',
  );
  assert(
    selectTools({ groups: ['nonsense'] }).every((tool) => tool.group === 'core'),
    'an unknown group should leave only core, not everything',
  );

  const readOnly = selectTools({ writesEnabled: false });
  assert(readOnly.every((tool) => !tool.writes), 'a write tool survived writesEnabled:false');
  assert(readOnly.length > 10, 'read-only clients lost almost the whole surface');
}

function testMarkdownConversion(): void {
  const html = markdownToTiptapHtml(
    [
      '# Chapter One',
      '',
      'She **ran**, and the door was *open*.',
      'A second line of the same paragraph.',
      '',
      '## The list',
      '',
      '- first',
      '- second',
      '',
      '1. one',
      '2. two',
      '',
      '> He never came back.',
      '',
      'A [link](https://example.com) and `code`.',
    ].join('\n'),
  );

  assert(html.includes('<h1>Chapter One</h1>'), 'heading lost');
  assert(html.includes('<strong>ran</strong>'), 'bold lost');
  assert(html.includes('<em>open</em>'), 'italic lost');
  assert(html.includes('<br>'), 'soft line break lost');
  assert(html.includes('<ul>') && html.includes('<ol>'), 'lists lost');
  assert(html.includes('<blockquote>'), 'blockquote lost');
  assert(html.includes('<a href="https://example.com">link</a>'), 'link lost');
  assert(html.includes('<code>code</code>'), 'code span lost');

  // Round trip: the shape a model sends must come back recognisably.
  const back = htmlToMarkdown(html);
  assert(back.includes('# Chapter One'), 'heading did not survive the round trip');
  assert(back.includes('**ran**'), 'bold did not survive the round trip');
  assert(back.includes('[link](https://example.com)'), 'link did not survive the round trip');
  assert(back.includes('- first'), 'bullet did not survive the round trip');

  // Foreign HTML must not ride in through the Markdown door.
  const hostile = markdownToTiptapHtml('<script>alert(1)</script>\n\n[x](javascript:alert(1))');
  assert(!hostile.includes('<script'), 'script tag survived conversion');
  assert(!/href="javascript:/i.test(hostile), 'javascript: URL survived conversion');
  assert(!/<script/i.test(sanitizeRichHtml(hostile)), 'sanitizer let a script through');

  // Empty input still produces a valid TipTap document.
  assert(markdownToTiptapHtml('') === '<p></p>', 'empty markdown produced an invalid document');

  // Nested lists nest INSIDE the parent item, and a flush-left bullet under a
  // numbered item is read as its sub-list — the shape every chat model writes.
  const nested = markdownToTiptapHtml('1. Marta\n- Edad: 34\n- Nave: Kestrel\n2. Julio\n   - Sin datos\n3. Ana');
  assert(
    nested === '<ol><li><p>Marta</p><ul><li><p>Edad: 34</p></li><li><p>Nave: Kestrel</p></li></ul></li><li><p>Julio</p><ul><li><p>Sin datos</p></li></ul></li><li><p>Ana</p></li></ol>',
    `nested list shape drifted: ${nested}`,
  );
  assert(markdownToTiptapHtml('3. three\n4. four').startsWith('<ol start="3">'), 'ordered list start lost');
  assert(markdownToTiptapHtml('- a\n- b\n\n1. c') === '<ul><li><p>a</p></li><li><p>b</p></li></ul><ol><li><p>c</p></li></ol>', 'flat lists drifted');
}

/**
 * The property that matters most in the whole bridge: an unanswered deletion
 * denies. Nobody at the keyboard must never mean "go ahead".
 */
async function testDeletionConfirmation(): Promise<void> {
  const unanswered = await requestBridgeConfirmation({
    title: 'x', message: 'nobody is listening', timeoutMs: 20,
  });
  assert(unanswered === false, 'an unanswered confirmation defaulted to YES');
  assert(pendingConfirmations() === 0, 'a settled request stayed in the queue');

  // With a listener that says yes, it resolves true — and only once.
  let seen = 0;
  const stop = subscribeBridgeConfirm((pending) => {
    if (pending) {
      seen += 1;
      pending.settle(true);
    }
  });
  const answered = await requestBridgeConfirmation({ title: 'x', message: 'y', timeoutMs: 5_000 });
  stop();
  assert(answered === true, 'an explicit confirmation did not resolve true');
  assert(seen === 1, 'the host was asked more than once for one request');
  assert(pendingConfirmations() === 0, 'the queue did not drain');
}

/**
 * The three shapes of undo, against the real database.
 *
 * The create and update cases were checked by hand through the settings panel;
 * the delete case could not be, because reaching a logged deletion means a
 * human confirming a dialog. So it is checked here instead: the confirmation
 * is a separate contract (testDeletionConfirmation above), and what remains —
 * that a recorded row goes back where it came from — is exactly this.
 */
async function testUndoRoundTrip(): Promise<void> {
  const projectId = 'undo-test-project';
  const call = (tool: string, args: Record<string, unknown>): Promise<unknown> =>
    TOOL_HANDLERS[tool](args);
  const idOf = (result: unknown): string => String((result as { id: string }).id);

  // A real project row, because the write tools now check that the engine
  // they are about to write into is switched on in it.
  await db.projects.put({
    id: projectId,
    title: 'Undo round trip',
    mode: 'custom',
    type: 'idea',
    color: '#6b7280',
    description: '',
    status: 'draft',
    enabledEngines: ['seeds'],
    engineOrder: ['seeds'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  // --- create: the row goes, and its children go with it -------------------
  const seedId = idOf(await call('wh_create_seed', { projectId, title: 'Undo seed' }));
  await call('wh_add_payoff', { seedId, title: 'Undo payoff' });
  assert((await db.payoffs.where('seedId').equals(seedId).count()) === 1, 'the payoff never landed');

  await undoAuditEntry({ entry: { kind: 'create', entityId: seedId, summary: 'created a seed' } });
  assert(!(await db.seeds.get(seedId)), 'undoing a create left the row behind');
  // The point of routing through the engine op instead of a bare table delete:
  // a bare delete would leave this payoff orphaned and invisible forever.
  assert(
    (await db.payoffs.where('seedId').equals(seedId).count()) === 0,
    'undoing a create left an orphaned child row',
  );

  let refusedTwice = false;
  try {
    await undoAuditEntry({ entry: { kind: 'create', entityId: seedId, summary: 'x' } });
  } catch (err) {
    refusedTwice = err instanceof BridgeError && err.code === 'not-found';
  }
  assert(refusedTwice, 'undoing the same creation twice was allowed');

  // --- update: the recorded fields go back, and it says which --------------
  const secondId = idOf(await call('wh_create_seed', { projectId, title: 'Before' }));
  await call('wh_update_seed', { id: secondId, title: 'After' });
  const updated = await undoAuditEntry({
    entry: {
      kind: 'update', entityId: secondId, summary: 'renamed a seed', before: { title: 'Before' },
    },
  });
  assert((await db.seeds.get(secondId))?.title === 'Before', 'undoing an update did not restore');
  assert(updated.caveat?.includes('title'), 'the undo did not say which fields it restored');

  // --- delete: the row comes back, and it is honest about the children -----
  const row = await db.seeds.get(secondId);
  assert(row, 'the row vanished before the delete case');
  await deleteSeed(secondId);
  assert(!(await db.seeds.get(secondId)), 'the delete did not happen');

  const restored = await undoAuditEntry({
    entry: {
      kind: 'delete', entityId: secondId, summary: 'deleted a seed', table: 'seeds', before: row,
    },
  });
  assert((await db.seeds.get(secondId))?.title === 'Before', 'undoing a delete did not put the row back');
  assert(restored.caveat, 'a restored deletion claimed to be complete');

  let refusedBack = false;
  try {
    await undoAuditEntry({
      entry: { kind: 'delete', entityId: secondId, table: 'seeds', before: row },
    });
  } catch (err) {
    refusedBack = err instanceof BridgeError && err.code === 'bad-args';
  }
  assert(refusedBack, 'a row that is already back was restored again');

  // A deletion that never recorded its table cannot be guessed at.
  let refusedBlind = false;
  try {
    await undoAuditEntry({ entry: { kind: 'delete', entityId: secondId, before: row } });
  } catch (err) {
    refusedBlind = err instanceof BridgeError && err.code === 'cannot-undo';
  }
  assert(refusedBlind, 'a deletion with no recorded table was undone by guesswork');

  await db.seeds.delete(secondId);
  await db.projects.delete(projectId);
}

/**
 * What a write records about the row it is replacing, and whether undo can put
 * it back byte for byte.
 *
 * Three regressions live here, all of them silent in front of a model:
 *
 *  • an empty `content` on a codex entry used to be accepted and written, so a
 *    small model that sent a blank string beside the field it actually meant
 *    to change erased the whole body — and the codex has no snapshot table
 *    behind it, so there was nothing to restore from;
 *  • `wh_update_dialog_block` recorded `content.slice(0, 400)` under the key
 *    `character`, so undoing a type-only edit replaced a long speech with its
 *    first 400 characters and left a junk `character` column on the row;
 *  • `wh_append_writing` recorded only the word count, so undoing an append
 *    left the appended prose in the manuscript beside a count that no longer
 *    described it.
 */
async function testWriteBodyGuardsAndUndoFidelity(): Promise<void> {
  const projectId = 'bridge-write-project';
  const call = (tool: string, args: Record<string, unknown>): Promise<unknown> =>
    TOOL_HANDLERS[tool](args);
  const idOf = (result: unknown): string => String((result as { id: string }).id);
  const auditBefore = (result: unknown): Record<string, unknown> =>
    (result as { __audit: { before: Record<string, unknown> } }).__audit.before;
  const codeOf = async (run: Promise<unknown>): Promise<string> => {
    try {
      await run;
      return '';
    } catch (err) {
      return err instanceof BridgeError ? err.code : 'other';
    }
  };

  await db.projects.put({
    id: projectId,
    title: 'Bridge writes',
    mode: 'custom',
    type: 'idea',
    color: '#6b7280',
    description: '',
    status: 'draft',
    enabledEngines: ['codex', 'dialog-scene', 'writings'],
    engineOrder: ['codex', 'dialog-scene', 'writings'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  // --- a blank body is an erasure, not an edit ----------------------------
  const codexId = idOf(await call('wh_create_codex_entry', {
    projectId, title: 'Marta', type: 'character', content: 'Nació en el puerto.',
  }));
  const originalBody = (await db.codexEntries.get(codexId))?.content;
  assert(originalBody && originalBody.length > 0, 'the codex entry was created without a body');

  assert(
    await codeOf(call('wh_update_codex_entry', { id: codexId, content: '' })) === 'bad-args',
    'an empty content was accepted on a codex entry',
  );
  assert(
    await codeOf(call('wh_update_codex_entry', { id: codexId, content: '   \n\t ' })) === 'bad-args',
    'a whitespace-only content was accepted on a codex entry',
  );
  assert(
    (await db.codexEntries.get(codexId))?.content === originalBody,
    'a refused content change still touched the body',
  );

  // A real change goes through — and records the body it replaced, because
  // there is no snapshot table behind the codex to recover it from.
  const changed = await call('wh_update_codex_entry', { id: codexId, content: 'Nació tierra adentro.' });
  const codexAudit = auditBefore(changed);
  assert(codexAudit.content === originalBody, 'the audit did not record the codex body it replaced');
  const rewritten = (await db.codexEntries.get(codexId))?.content;
  assert(rewritten && rewritten !== originalBody, 'the accepted content change did not land');
  await undoAuditEntry({
    entry: { kind: 'update', entityId: codexId, summary: 'rewrote a body', before: codexAudit },
  });
  assert(
    (await db.codexEntries.get(codexId))?.content === originalBody,
    'undoing a codex body change did not restore the original body',
  );

  // --- a type-only edit must not truncate the line it did not touch -------
  const sceneId = idOf(await call('wh_create_scene', { projectId, title: 'La azotea' }));
  const longLine = `Monólogo: ${'palabra '.repeat(90)}fin.`;
  assert(longLine.length > 400, 'the fixture line is not long enough to catch a 400-char truncation');
  const blockId = idOf(await call('wh_add_dialog', {
    sceneId, type: 'dialog', character: 'Alicia', content: longLine,
  }));

  const retyped = await call('wh_update_dialog_block', { id: blockId, type: 'note' });
  const blockAudit = auditBefore(retyped);
  assert(blockAudit.content === longLine, 'the audit truncated the line it recorded');
  assert(blockAudit.characterName === 'Alicia', 'the audit lost the speaker under its real column name');
  assert(!('character' in blockAudit), 'the audit recorded a `character` key that matches no column');
  assert((await db.dialogBlocks.get(blockId))?.type === 'note', 'the type change did not land');

  await undoAuditEntry({
    entry: { kind: 'update', entityId: blockId, summary: 'retyped a block', before: blockAudit },
  });
  const restoredBlock = await db.dialogBlocks.get(blockId);
  assert(restoredBlock?.content === longLine, 'undoing a type-only edit truncated the line');
  assert(restoredBlock?.type === 'dialog', 'undoing a type-only edit did not restore the type');
  assert(restoredBlock?.characterName === 'Alicia', 'undoing a type-only edit lost the speaker');
  assert(
    !('character' in (restoredBlock as unknown as Record<string, unknown>)),
    'undo wrote a stray `character` column onto the block',
  );

  // --- an append comes back whole: the prose AND the count ----------------
  const writingId = idOf(await call('wh_create_writing', {
    projectId, title: 'Capítulo uno', content: 'La primera línea del capítulo.',
  }));
  const original = await db.writings.get(writingId);
  assert(original, 'the writing was not created');

  const appended = await call('wh_append_writing', { id: writingId, content: 'Y una línea añadida después.' });
  const appendAudit = auditBefore(appended);
  const grown = await db.writings.get(writingId);
  assert(
    grown && grown.content.length > original.content.length && grown.wordCount > original.wordCount,
    'the append never landed',
  );
  assert(appendAudit.content === original.content, 'the audit did not record the body before the append');
  assert(appendAudit.wordCount === original.wordCount, 'the audit did not record the word count before the append');

  await undoAuditEntry({
    entry: { kind: 'update', entityId: writingId, summary: 'appended to a writing', before: appendAudit },
  });
  const undone = await db.writings.get(writingId);
  assert(undone?.content === original.content, 'undoing an append left the added prose in the manuscript');
  assert(
    undone?.wordCount === original.wordCount,
    'undoing an append left a word count that no longer matches the body',
  );

  // --- clean up so later suites see an untouched project set --------------
  await db.writingSnapshots.where('writingId').equals(writingId).delete();
  await db.writings.delete(writingId);
  await db.dialogBlocks.where('sceneId').equals(sceneId).delete();
  await db.sceneCasts.where('sceneId').equals(sceneId).delete();
  await db.scenes.delete(sceneId);
  await db.codexEntries.delete(codexId);
  await db.projects.delete(projectId);
}

// ---------------------------------------------------------------------------
// Cross-project scope: a copilot conversation opened in project A must not
// reach a row of project B by id, whether to read it or to write it.
// ---------------------------------------------------------------------------

/**
 * One handler addressed by an id of project B. `args` is what the model
 * would send (no projectId: the scope travels in SCOPE_KEY). `heavy` marks
 * the calls that would build a generated world on the happy path; those are
 * only checked for the refusal, which fires before the world is opened.
 */
interface ScopeCase {
  tool: string;
  args: Record<string, unknown>;
  heavy?: boolean;
}

/** A 1x1 PNG, enough for the vision path to decode and resize. */
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/**
 * Every bridge tool that loads a row by id refuses a copilot call scoped to
 * another project, and answers the same call scoped to the row's own project.
 *
 * The call goes through `applyProjectScope` exactly as the copilot runtime
 * does, so the test breaks if either the pin or the handler's check goes.
 * Adding a handler is one line in CASES.
 */
export async function testCopilotScopeLeak(): Promise<void> {
  const A = 'bridge-scope-a';
  const B = 'bridge-scope-b';
  const engines = [
    'codex', 'dialog-scene', 'writings', 'character-arc', 'biography', 'board',
    'real-atlas', 'worldgen', 'gallery', 'scrapper', 'outline', 'timeline', 'annotations',
  ];
  const now = Date.now();
  for (const [id, title] of [[A, 'Scope A'], [B, 'Scope B']]) {
    await db.projects.put({
      id, title, mode: 'custom', type: 'idea', color: '#6b7280', description: '', status: 'draft',
      enabledEngines: engines, engineOrder: engines, createdAt: now, updatedAt: now,
    });
  }

  // Raw calls, as the bridge (no scope) would make them: the fixtures.
  const raw = (tool: string, args: Record<string, unknown>): Promise<unknown> =>
    TOOL_HANDLERS[tool](args);
  const idOf = (result: unknown): string => String((result as { id: string }).id);
  // The copilot path: pinned to `scope` the way the runtime pins a conversation.
  const scoped = async (
    tool: string,
    args: Record<string, unknown>,
    scope: string,
  ): Promise<{ code: string; message: string; result?: unknown }> => {
    const spec = getBridgeTool(tool);
    assert(spec, `no manifest entry for ${tool}`);
    const verdict = applyProjectScope(spec, args, { origin: 'copilot', projectId: scope });
    if (!verdict.ok) return { code: verdict.code, message: verdict.error };
    try {
      const result = await TOOL_HANDLERS[tool](verdict.args);
      return { code: '', message: '', result };
    } catch (err) {
      if (err instanceof BridgeError) return { code: err.code, message: err.message };
      return { code: 'other', message: err instanceof Error ? err.message : String(err) };
    }
  };

  // --- fixtures, all in B --------------------------------------------------
  const placeId = idOf(await raw('wh_create_atlas_place', { projectId: B, name: 'Cádiz', lat: 36.53, lon: -6.29 }));
  const placeId2 = idOf(await raw('wh_create_atlas_place', { projectId: B, name: 'Sevilla', lat: 37.39, lon: -5.99 }));
  const divergenceId = idOf(await raw('wh_create_divergence', { projectId: B, title: 'El puente nunca cayó', placeId }));
  const worldId = 'bridge-scope-world';
  await db.generatedWorlds.put({
    id: worldId, projectId: B, title: 'Mundo B', params: { seed: 7, width: 64 }, createdAt: now, updatedAt: now,
  });
  const waypointId = idOf(await raw('wh_add_waypoint', { worldId, name: 'Faro', u: 0.2, v: 0.4 }));
  const codexId = idOf(await raw('wh_create_codex_entry', { projectId: B, title: 'Marta', type: 'character', content: 'Nació en el puerto.' }));
  const writingId = idOf(await raw('wh_create_writing', { projectId: B, title: 'Capítulo 1', content: 'Llovía.' }));
  const sceneId = idOf(await raw('wh_create_scene', { projectId: B, title: 'La azotea' }));
  const arcId = idOf(await raw('wh_create_arc', { projectId: B, title: 'Caída de Marta' }));
  const bioId = idOf(await raw('wh_create_biography', { projectId: B, subjectName: 'Marta' }));
  const boardId = idOf(await raw('wh_create_board', { projectId: B, title: 'Tablero' }));
  const cardId = idOf(await raw('wh_add_board_card', { boardId, title: 'Pista' }));
  await db.boardNodes.update(cardId, { image: TINY_PNG });
  const imageId = 'bridge-scope-image';
  await db.inspirationImages.put({ id: imageId, projectId: B, imageData: TINY_PNG, tags: [], notes: '', createdAt: now });
  const snapshotId = 'bridge-scope-snapshot';
  await db.snapshots.put({
    id: snapshotId, projectId: B, url: 'https://example.invalid/x', title: 'Recorte', source: 'url',
    status: 'success', thumbnail: TINY_PNG, notes: '', tags: [], preservedAt: now, createdAt: now,
  });
  const outlineId = idOf(await raw('wh_create_outline', { projectId: B, title: 'Esquema' }));
  const timelineId = idOf(await raw('wh_create_timeline', { projectId: B, title: 'Cronología' }));
  await raw('wh_annotate', { projectId: B, engineId: 'writings', entityId: writingId, note: 'Revisar el tiempo verbal.' });

  const CASES: ScopeCase[] = [
    // real-atlas
    { tool: 'wh_get_atlas_place', args: { id: placeId } },
    { tool: 'wh_get_divergence', args: { id: divergenceId } },
    { tool: 'wh_update_atlas_place', args: { id: placeId, description: 'Puerto' } },
    { tool: 'wh_update_divergence', args: { id: divergenceId, reason: 'Porque sí' } },
    { tool: 'wh_atlas_distance', args: { fromPlaceId: placeId, toPlaceId: placeId2 } },
    { tool: 'wh_atlas_places_near', args: { placeId, radiusKm: 500 } },
    // worldgen — everything goes through loadWorld, plus the waypoint update
    { tool: 'wh_get_world', args: { worldId } },
    { tool: 'wh_list_waypoints', args: { worldId } },
    { tool: 'wh_list_place_links', args: { worldId } },
    { tool: 'wh_add_waypoint', args: { worldId, name: 'Cala', u: 0.5, v: 0.5 } },
    { tool: 'wh_update_waypoint', args: { id: waypointId, name: 'Faro viejo' } },
    { tool: 'wh_add_place', args: { worldId, marker: 'landmark', landmark: 'volcano', x: 3, y: 3 } },
    { tool: 'wh_rename_place', args: { worldId, key: 'settlement:1,1', name: 'Villa' } },
    { tool: 'wh_move_place', args: { worldId, key: 'settlement:1,1', x: 2, y: 2 } },
    { tool: 'wh_remove_place', args: { worldId, key: 'settlement:1,1' } },
    { tool: 'wh_restore_place', args: { worldId, key: 'settlement:1,1' } },
    { tool: 'wh_add_label', args: { worldId, x: 1, y: 1, text: 'Mar' } },
    { tool: 'wh_update_label', args: { worldId, key: 'label:1,1', curve: 0.5 }, heavy: true },
    { tool: 'wh_list_labels', args: { worldId }, heavy: true },
    { tool: 'wh_list_places', args: { worldId }, heavy: true },
    { tool: 'wh_find_place', args: { worldId, query: 'Villa' }, heavy: true },
    { tool: 'wh_place_at', args: { worldId, x: 1, y: 1 }, heavy: true },
    { tool: 'wh_world_summary', args: { worldId }, heavy: true },
    { tool: 'wh_link_place', args: { worldId, key: 'settlement:1,1', targetType: 'codex-entry', targetId: codexId }, heavy: true },
    // the rest of the by-id readers
    { tool: 'wh_get_arc', args: { id: arcId } },
    { tool: 'wh_get_biography', args: { id: bioId } },
    { tool: 'wh_get_board', args: { id: boardId } },
    { tool: 'wh_view_board_image', args: { id: cardId } },
    { tool: 'wh_get_codex_entry', args: { id: codexId } },
    { tool: 'wh_get_scene', args: { id: sceneId } },
    { tool: 'wh_view_image', args: { id: imageId } },
    { tool: 'wh_get_snapshot', args: { id: snapshotId } },
    { tool: 'wh_view_snapshot_image', args: { id: snapshotId } },
    { tool: 'wh_get_writing', args: { id: writingId } },
    { tool: 'wh_list_writing_versions', args: { id: writingId } },
    { tool: 'wh_list_beats', args: { outlineId } },
    { tool: 'wh_list_events', args: { timelineId } },
  ];

  try {
    // Annotation queries now filter project AND era before reading any body.
    // A foreign entity yields an empty list, rather than reaching the old
    // post-query scope check. Prove both absence and the own-project result.
    const annotationArgs = { engineId: 'writings', entityId: writingId };
    const foreignNotes = await scoped('wh_list_annotations', annotationArgs, A);
    const foreignRows = foreignNotes.result as { count: number; annotations: unknown[] };
    assert(foreignNotes.code === '' && foreignRows?.count === 0
      && foreignRows.annotations.length === 0,
    'annotation query exposed another project\'s notes');
    const ownNotes = await scoped('wh_list_annotations', annotationArgs, B);
    const ownRows = ownNotes.result as { count: number; annotations: { entityId: string; note: string }[] };
    assert(ownNotes.code === '' && ownRows?.count === 1
      && ownRows.annotations[0]?.entityId === writingId
      && ownRows.annotations[0]?.note === 'Revisar el tiempo verbal.',
    'annotation query did not return the own-project fixture');
    for (const { tool, args, heavy } of CASES) {
      const fromA = await scoped(tool, args, A);
      assert(
        fromA.code === 'scope',
        `${tool} scoped to A reached a row of B (got ${fromA.code || 'success'}${fromA.message ? `: ${fromA.message}` : ''})`,
      );
      if (heavy) continue;
      const fromB = await scoped(tool, args, B);
      assert(
        fromB.code === '',
        `${tool} scoped to B, the row's own project, failed with ${fromB.code}: ${fromB.message}`,
      );
    }
  } finally {
    for (const projectId of [A, B]) {
      await Promise.all([
        db.atlasPlaces, db.atlasDivergences, db.generatedWorlds, db.worldWaypoints, db.codexEntries,
        db.writings, db.writingSnapshots, db.scenes, db.characterArcs, db.biographies,
        db.boards, db.boardNodes, db.inspirationImages, db.snapshots, db.outlines, db.timelines,
        db.annotations, db.entityLinks,
      ].map((table) => table.where('projectId').equals(projectId).delete()));
      await db.projects.delete(projectId);
    }
    await db.sceneCasts.where('sceneId').equals(sceneId).delete();
  }
}

async function testStorySessionImport(): Promise<void> {
  const projectId = 'bridge-story-session-import';
  const call = (args: Record<string, unknown>) => TOOL_HANDLERS.wh_import_story_session(args) as Promise<{
    id: string; state: string;
  }>;
  const args = {
    projectId, worldId: 'world-demo', sessionId: 'session-demo',
    title: 'La llegada', content: '# La llegada\n\nLa viajera encontró el faro.',
  };
  const now = Date.now();
  await db.projects.put({
    id: projectId, title: 'Story import', mode: 'custom', type: 'idea', color: '#6b7280',
    description: '', status: 'draft', enabledEngines: ['writings'], engineOrder: ['writings'],
    createdAt: now, updatedAt: now,
  });
  try {
    const first = await call(args);
    assert(first.state === 'created', 'first session import did not create a chapter');
    const saved = await db.writings.get(first.id);
    assert(saved?.storySessionSource?.worldId === args.worldId, 'origin receipt was not saved');
    assert(saved.content.includes('faro'), 'session Markdown did not reach the manuscript');

    const retry = await call(args);
    assert(retry.id === first.id && retry.state === 'unchanged', 'retry duplicated the chapter');
    assert((await db.writings.where('projectId').equals(projectId).count()) === 1, 'duplicate chapter');

    const changed = { ...args, content: '# La llegada\n\nLa viajera encontró el puente.' };
    const proposed = await call(changed);
    assert(proposed.state === 'source_changed', 'source change was not reported');
    assert((await db.writings.get(first.id))?.content === saved.content, 'source change silently replaced text');

    const refreshed = await call({ ...changed, refresh: true });
    assert(refreshed.state === 'refreshed', 'untouched chapter did not refresh');
    assert((await db.writings.get(first.id))?.content.includes('puente'), 'refresh did not apply new text');

    const local = await db.writings.get(first.id);
    assert(local, 'refreshed chapter disappeared');
    await db.writings.update(first.id, { content: `${local.content}<p>Nota de la autora.</p>` });
    const newer = await call({ ...args, content: '# La llegada\n\nOtro final.', refresh: true });
    assert(newer.state === 'local_modified', 'local edit was not protected');
    assert((await db.writings.get(first.id))?.content.includes('Nota de la autora'), 'local edit was lost');
  } finally {
    await db.writingSnapshots.where('projectId').equals(projectId).delete();
    await db.writings.where('projectId').equals(projectId).delete();
    await db.projects.delete(projectId);
  }
}

export async function testContinuityEraBridge(): Promise<string[]> {
  const projectId = `continuity-era-${crypto.randomUUID()}`;
  const eraId = 'named-era';
  const scope = { projectId, eraId };
  const now = Date.now();
  const project: Project = {
    id: projectId, title: 'Continuity demo', description: '', mode: 'custom', type: 'standalone',
    color: '#777777', status: 'draft', enabledEngines: ['codex', 'writings', 'outline'], engineOrder: ['codex', 'writings', 'outline'],
    createdAt: now, updatedAt: now,
  };
  const root = (id: string, title: string) => ({ id: `${projectId}-${id}`, projectId, title, createdAt: now, updatedAt: now });
  const shared: CodexEntry = { ...root('person', 'Shared character'), type: 'character', fields: {}, content: '', tags: [], relations: [] };
  const exclusive = { ...shared, ...root('traveller', 'Era traveller') };
  const gate: CodexEntry = { ...shared, ...root('gate', 'North gate'), type: 'location' };
  const first = { ...root('one', 'Departure'), chapter: 1, status: 'draft' as const, content: '<p>—Vuelve pronto —dijo Shared character.</p><p>North gate stood open.</p>', wordCount: 0, tags: [] };
  const eraContent = '<p>—Ya he vuelto —dijo Era traveller.</p><hr><p>Cruzó el patio.</p>';
  const second = { ...first, ...root('two', 'Arrival'), chapter: 2 };
  const call = async <T>(tool: string, args: Record<string, unknown>): Promise<T> => {
    const spec = getBridgeTool(tool);
    assert(spec && validateToolArgs(spec.schema, args).ok, `${tool} did not accept its scope or input`);
    const reply = await runBridgeTool(tool, args);
    assert(reply.ok, `${tool}: ${reply.error}`);
    return reply.result as T;
  };
  type AddResult = { line: { id: string } };
  type TravelResult = { legs: Array<{ id: string; characterId: string }> };
  type StateResult = { character: string; chapter: number; knows: Array<{ fact: string }> };
  type LedgerResult = { characters: Array<{ characterId: string; lines: Array<{ id: string; fact?: string }> }> };
  const add = (args: Record<string, unknown>) => call<AddResult>('wh_state_ledger_add', args);
  const auditEntry = (tool: string, audit: Record<string, unknown>) => JSON.parse(JSON.stringify({ tool, eraId, ...audit }));

  try {
    await db.projects.add(project);
    await db.codexEntries.bulkAdd([shared, gate]);
    await db.writings.bulkAdd([first, second]);
    await saveWorldEra(projectId, { id: eraId, name: 'Named era', description: '', revision: 0, createdAt: now, updatedAt: now }, null);
    await mutateEraRows(scope, [
      { table: 'codexEntries', id: exclusive.id, row: { ...exclusive } },
      { table: 'writings', id: first.id, changes: { content: eraContent } },
      { table: 'writings', id: second.id, changes: { chapter: 4 } },
    ]);

    const traveller = { ...scope, characterId: exclusive.id };
    await add({ ...traveller, kind: 'location', writingId: first.id, place: { label: 'Gate', worldId: 'one', x: 1, y: 1 } });
    await add({ ...traveller, kind: 'location', writingId: second.id, place: { label: 'Port', worldId: 'two', x: 2, y: 2 } });
    const all = await call<TravelResult>('wh_travel_check', scope);
    const filtered = await call<TravelResult>('wh_travel_check', traveller);
    assert(filtered.legs.length === 1 && filtered.legs[0].characterId === exclusive.id && filtered.legs[0].id === all.legs[0]?.id,
      'Travel lost the character who exists only in the named era when filtering');
    assert((await runBridgeTool('wh_travel_check', { projectId, characterId: exclusive.id })).code === 'not-found',
      'The era-only traveller leaked into Base');

    const base = { projectId, characterId: shared.id };
    const named = { ...base, eraId };
    await add({ ...base, writingId: second.id, kind: 'learns', fact: 'Base fact' });
    const eraLine = await add({ ...named, writingId: second.id, kind: 'learns', fact: 'Era fact' });
    const baseState = await call<StateResult>('wh_character_state', { ...base, writingId: second.id });
    const eraState = await call<StateResult>('wh_character_state', { ...named, writingId: second.id });
    assert(baseState.chapter === 2 && baseState.knows.map(({ fact }) => fact).join() === 'Base fact', 'Base state was changed');
    assert(eraState.chapter === 4 && eraState.knows.map(({ fact }) => fact).join() === 'Base fact,Era fact',
      'The named-era state did not resolve its knowledge or chapter');
    const ledger = (args: typeof base) => call<LedgerResult>('wh_state_ledger', args);
    assert((await ledger(named)).characters[0]?.lines.length === 2 && (await ledger(base)).characters[0]?.lines.length === 1,
      'The named-era ledger did not resolve its own lines');
    assert((await ledger(traveller)).characters[0]?.lines.length === 2, 'The era-only character is missing from the filtered ledger');

    const removal = await call<{ __audit: Record<string, unknown> }>('wh_state_ledger_remove', { ...named, lineId: eraLine.line.id });
    assert((await ledger(named)).characters[0]?.lines.length === 1, 'Removal did not affect the named-era ledger');
    const removeEntry = auditEntry('wh_state_ledger_remove', removal.__audit);
    const later = await call<AddResult & { __audit: Record<string, unknown> }>('wh_state_ledger_add', {
      ...named, writingId: second.id, kind: 'learns', fact: 'Later edit',
    });
    assert((await runBridgeTool('__undo', { entry: removeEntry })).code === 'cannot-undo', 'Undo would overwrite a later ledger edit');
    assert((await runBridgeTool('__undo', { entry: auditEntry('wh_state_ledger_add', later.__audit) })).ok, 'Undo could not roll back the later ledger addition');
    await mutateEraRows(scope, [{ table: 'codexEntries', id: shared.id, changes: { title: 'A later title' } }]);
    assert((await runBridgeTool('__undo', { entry: removeEntry })).ok, 'Undo could not restore a ledger line removed in its era');
    const restored = (await ledger(named)).characters[0];
    assert(restored?.lines[1]?.id === eraLine.line.id && restored.lines[1].fact === 'Era fact', 'The exact era line did not return');
    assert((await call<StateResult>('wh_character_state', { ...named, writingId: second.id })).character === 'A later title',
      'The continuity undo also restored unrelated Codex properties');
    assert((await ledger(base)).characters[0]?.lines.map(({ fact }) => fact).join() === 'Base fact', 'Continuity undo leaked into Base');
    type VoiceResult = { dialogue: Array<{ speakerId: string }> };
    const voice = (args: { projectId: string; eraId?: string }) => call<VoiceResult>('wh_voice_profile', { ...args, includeLines: true });
    assert((await voice({ projectId })).dialogue[0]?.speakerId === shared.id, 'Base voice did not read Base');
    assert((await voice(scope)).dialogue[0]?.speakerId === exclusive.id, 'Voice did not use the era prose and its exclusive Codex card');

    type PacingResult = { scenes: Array<{ tension: number | null }> };
    const pacing = (args: { projectId: string; eraId?: string }) => call<PacingResult>('wh_pacing', { ...args, writingId: first.id });
    assert((await pacing({ projectId })).scenes.length === 1 && (await pacing(scope)).scenes.length === 2, 'Pacing did not split the era prose');
    const tensionWrite = await call<{ __audit: Record<string, unknown> }>('wh_pacing_set_tension', {
      ...scope, writingId: first.id, sceneIndex: 0, tension: 0,
    });
    assert((await pacing(scope)).scenes[0]?.tension === 0, 'Pacing lost an explicit zero tension');
    assert((await pacing({ projectId })).scenes[0]?.tension == null, 'Setting era tension changed Base');
    assert((await runBridgeTool('__undo', { entry: auditEntry('wh_pacing_set_tension', tensionWrite.__audit) })).ok, 'Undo did not restore era scene tension');
    assert((await pacing(scope)).scenes[0]?.tension == null, 'Undo left manual tension on the era scene');

    const outline = root('outline', 'Story outline');
    const beat = { ...root('beat', 'North gate'), description: 'Arrive at North gate.', outlineId: outline.id,
      level: 'beat' as const, status: 'outlined' as const, linkedWritingId: first.id, order: 0 };
    await db.outlines.add(outline);
    await db.outlineBeats.add(beat);
    type DriftResult = { beats: Array<{ status: string; proposal?: { title: string } }> };
    assert((await call<DriftResult>('wh_plan_drift', { projectId })).beats[0]?.status === 'kept', 'Drift could not read the Base prose');
    const eraDrift = (await call<DriftResult>('wh_plan_drift', scope)).beats[0];
    assert(eraDrift?.status === 'drifted' && eraDrift.proposal?.title === first.title, 'Drift did not use the era prose');
    const applied = await call<{ __audit: Record<string, unknown> }>('wh_plan_drift_apply', { ...scope, beatId: beat.id });
    assert((await db.outlineBeats.get(beat.id))?.title === first.title, 'Scoped proposal did not update the shared outline beat');
    assert((await runBridgeTool('__undo', { entry: auditEntry('wh_plan_drift_apply', applied.__audit) })).ok, 'Undo did not restore the shared outline beat');
    assert((await db.outlineBeats.get(beat.id))?.title === beat.title, 'Scoped proposal left a change to the shared outline');
    return ['Novelist tools use era-only cards, prose and ledgers, with undo for continuity, pacing and drift'];
  } finally {
    for (const table of [db.worldEraVariants, db.writings, db.codexEntries, db.outlineBeats, db.outlines]) await table.where('projectId').equals(projectId).delete();
    await db.projects.delete(projectId);
  }
}

export async function testAiBridgeContracts(): Promise<string> {
  testManifestHandlerParity();
  testToolGroupSelection();
  testMarkdownConversion();
  await testDeletionConfirmation();
  await testUndoRoundTrip();
  await testWriteBodyGuardsAndUndoFidelity();
  await testStorySessionImport();
  await testCopilotScopeLeak();
  await testContinuityEraBridge();
  return `AI bridge: ${BRIDGE_TOOLS.length} tools, group filter, Markdown, story session import, deny-by-default deletes, undo, blank-body refusal, lossless update undo, cross-project scope, named-era novelist tools and guarded undo`;
}
