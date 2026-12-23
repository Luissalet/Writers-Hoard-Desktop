// ============================================================================
// AI bridge tools — the outline: acts, chapters, scenes, beats
// ============================================================================

import { db } from '@/db';
import type { BeatStatus, Outline, OutlineBeat } from '@/engines/outline/types';
import { BEAT_SHEET_TEMPLATES, SESSION_STATUSES } from '@/engines/outline/types';
import { validDay } from '@/engines/outline/session';
import { childrenOf, stepUnder } from '@/engines/outline/tree';
import {
  createBeat,
  createOutline,
  getAllProjectBeats,
  getBeats,
  getOutlines,
  placeBeats,
  updateBeat,
} from '@/engines/outline/operations';
import { generateId } from '@/utils/idGenerator';
import { t } from '@/i18n/useTranslation';
// The list a model is offered and the list this file accepts are the same
// array, so the schema can never promise a template the handler rejects.
import { TEMPLATE_IDS } from '../manifest';
import {
  assertEngineEnabled,
  assertRowInScope,
  checkLinkedRow,
  BridgeError,
  optEnum,
  optNumber,
  optPercent,
  optString,
  requireString,
  resolveProjectForEngine,
  resolveProjectId,
  withAudit,
  nextSlot,
  type ToolArgs,
} from './shared';

const LEVELS = ['act', 'chapter', 'scene', 'beat'] as const satisfies readonly OutlineBeat['level'][];
const STATUSES = ['empty', 'outlined', 'drafted', 'done'] as const satisfies readonly BeatStatus[];

function serializeBeat(beat: OutlineBeat): Record<string, unknown> {
  return {
    id: beat.id,
    outlineId: beat.outlineId,
    order: beat.order,
    level: beat.level,
    parentId: beat.parentId,
    title: beat.title,
    description: beat.description,
    status: beat.status,
    storyPosition: beat.storyPosition,
    wordTarget: beat.wordTarget,
    linkedWritingId: beat.linkedWritingId,
  };
}

export async function whListOutlines(args: ToolArgs): Promise<unknown> {
  const projectId = resolveProjectId(args);
  const outlines = await getOutlines(projectId);
  const beats = await getAllProjectBeats(projectId);
  return {
    projectId,
    outlines: outlines.map((outline) => {
      const own = beats.filter((beat) => beat.outlineId === outline.id);
      return {
        id: outline.id,
        title: outline.title,
        templateId: outline.templateId,
        beatCount: own.length,
        done: own.filter((beat) => beat.status === 'done').length,
        updatedAt: outline.updatedAt,
        ...(outline.kind === 'session'
          ? { session: { status: outline.sessionStatus ?? 'prep', date: outline.sessionDate, linkedWritingId: outline.linkedWritingId, revision: outline.sessionRevision ?? 0 } }
          : {}),
      };
    }),
  };
}

export async function whListBeats(args: ToolArgs): Promise<unknown> {
  const outlineId = optString(args, 'outlineId');
  if (outlineId) {
    const outline = await db.outlines.get(outlineId);
    if (!outline) throw new BridgeError('not-found', `No outline with id "${outlineId}".`);
    assertRowInScope(args, outline.projectId);
    const beats = await getBeats(outlineId);
    return { outlineId, beats: beats.map(serializeBeat) };
  }
  const projectId = resolveProjectId(args);
  const beats = await getAllProjectBeats(projectId);
  return { projectId, beats: beats.map(serializeBeat) };
}

/**
 * Start an outline, optionally laid out from a beat-sheet template.
 *
 * The templates hold i18n keys, never prose: they must be resolved here, at
 * creation, because the resulting strings are copied into the author's rows
 * and live there for good — the same reason `OutlineEngine.tsx` resolves them
 * on its own path. A key written now would never be re-translated.
 */
export async function whCreateOutline(args: ToolArgs): Promise<unknown> {
  const projectId = await resolveProjectForEngine(args, 'outline');
  const templateId = optString(args, 'template');
  const template = templateId
    ? BEAT_SHEET_TEMPLATES.find((candidate) => candidate.id === templateId)
    : undefined;
  if (templateId && !template) {
    throw new BridgeError(
      'bad-args',
      `No beat sheet template "${templateId}". Known templates: ${TEMPLATE_IDS.join(', ')}.`,
    );
  }

  // Session fields are additive: any of them, or `session: true`, makes this a table session.
  if (args.sessionStatus !== undefined && !optEnum(args, 'sessionStatus', SESSION_STATUSES)) {
    throw new BridgeError('bad-args', `sessionStatus is one of ${SESSION_STATUSES.join(', ')}.`);
  }
  const sessionStatus = optEnum(args, 'sessionStatus', SESSION_STATUSES);
  const sessionDate = optString(args, 'sessionDate');
  if (sessionDate !== undefined && !validDay(sessionDate)) {
    throw new BridgeError('bad-args', 'sessionDate is a real day, YYYY-MM-DD.');
  }
  const linkedWritingId = optString(args, 'linkedWritingId') || undefined;
  await checkLinkedRow(db.writings, linkedWritingId, projectId, 'writing');
  const isSessionOutline = args.session === true || sessionStatus !== undefined
    || sessionDate !== undefined || linkedWritingId !== undefined;

  const now = Date.now();
  const outline: Outline = {
    id: generateId('outline'),
    projectId,
    title: requireString(args, 'title'),
    templateId: template?.id,
    createdAt: now,
    updatedAt: now,
    ...(isSessionOutline ? {
      kind: 'session' as const,
      sessionStatus: sessionStatus ?? 'prep',
      sessionRevision: 1,
      ...(sessionDate ? { sessionDate } : {}),
      ...(linkedWritingId ? { linkedWritingId } : {}),
    } : {}),
  };
  await createOutline(outline);

  let beats = 0;
  if (template) {
    for (const [index, templateBeat] of template.beats.entries()) {
      await createBeat({
        id: generateId('beat'),
        outlineId: outline.id,
        projectId,
        order: index,
        level: templateBeat.level,
        title: t(templateBeat.titleKey),
        description: t(templateBeat.descriptionKey),
        storyPosition: templateBeat.storyPosition,
        color: templateBeat.color,
        status: 'empty',
        createdAt: now,
        updatedAt: now,
      });
      beats += 1;
    }
  }

  return withAudit(
    { id: outline.id, title: outline.title, template: template?.id ?? null, beats, ...(isSessionOutline ? { session: { status: outline.sessionStatus, date: sessionDate ?? null, linkedWritingId: linkedWritingId ?? null, revision: 1 } } : {}), created: true },
    {
      projectId,
      entityId: outline.id,
      summary: template
        ? `created outline "${outline.title}" from ${template.id} (${beats} beats)`
        : `created outline "${outline.title}"`,
    },
  );
}

export async function whCreateBeat(args: ToolArgs): Promise<unknown> {
  const outlineId = requireString(args, 'outlineId');
  const outline = await db.outlines.get(outlineId);
  if (!outline) {
    throw new BridgeError('not-found', `No outline with id "${outlineId}". Call wh_list_outlines first.`);
  }
  await assertEngineEnabled(outline.projectId, 'outline');
  assertRowInScope(args, outline.projectId);
  const parentId = optString(args, 'parentId') || undefined;
  const linkedWritingId = optString(args, 'linkedWritingId') || undefined;
  const [parent] = await Promise.all([
    checkLinkedRow(db.outlineBeats, parentId, outline.projectId, 'outline beat'),
    checkLinkedRow(db.writings, linkedWritingId, outline.projectId, 'writing'),
  ]);
  if (parent && parent.outlineId !== outlineId) {
    throw new BridgeError('bad-args', `The parent beat "${parentId}" belongs to another outline.`);
  }
  const siblings = await getBeats(outlineId);
  const now = Date.now();
  const beat: OutlineBeat = {
    id: generateId('beat'),
    outlineId,
    projectId: outline.projectId,
    order: optNumber(args, 'order') ?? nextSlot(siblings, 'order'),
    level: optEnum(args, 'level', LEVELS) ?? 'beat',
    parentId,
    title: requireString(args, 'title'),
    description: optString(args, 'description') ?? '',
    storyPosition: optPercent(args, 'storyPosition'),
    status: optEnum(args, 'status', STATUSES) ?? 'empty',
    linkedWritingId,
    color: optString(args, 'color'),
    wordTarget: optNumber(args, 'wordTarget'),
    createdAt: now,
    updatedAt: now,
  };
  await createBeat(beat);
  return withAudit(
    { id: beat.id, title: beat.title, outlineId, created: true },
    {
      projectId: outline.projectId,
      entityId: beat.id,
      summary: `added ${beat.level} "${beat.title}" to "${outline.title}"`,
    },
  );
}

/** A line of the outline goes under another, or to another place among its own, with all that hangs from it. */
export async function whMoveBeat(args: ToolArgs): Promise<unknown> {
  const id = requireString(args, 'id');
  const existing = await db.outlineBeats.get(id);
  if (!existing) throw new BridgeError('not-found', `No beat with id "${id}".`);
  await assertEngineEnabled(existing.projectId, 'outline');
  assertRowInScope(args, existing.projectId);
  const position = optNumber(args, 'position');
  if (args.position !== undefined && (position === undefined || !Number.isInteger(position) || position < 1)) throw new BridgeError('bad-args', 'position is a whole number from 1 (first).');
  if (args.parentId === undefined && position === undefined) throw new BridgeError('bad-args', 'Say where it goes: parentId, position or both.');
  const beats = await getBeats(existing.outlineId);
  const asked = args.parentId === undefined ? beats.find((beat) => beat.id === existing.parentId)?.id : optString(args, 'parentId') || undefined;
  if (asked && !beats.some((beat) => beat.id === asked)) throw new BridgeError('not-found', `No beat "${asked}" in this outline.`);
  const step = stepUnder(beats, id, asked, position === undefined ? undefined : position - 1);
  if (step === 'loop') throw new BridgeError('bad-args', 'A beat cannot hang from itself or from what hangs from it.');
  if (!step) throw new BridgeError('not-found', `No beat with id "${id}".`);
  const after = beats.map((beat) => ({ ...beat, ...step.moves.find((move) => move.id === beat.id)?.changes, order: step.order.indexOf(beat.id) }));
  const changed = after.filter((beat) => { const was = beats.find((row) => row.id === beat.id)!; return was.parentId !== beat.parentId || was.level !== beat.level || was.order !== beat.order; });
  await placeBeats(changed);
  const group = childrenOf(after, asked);
  return withAudit(
    { id, title: existing.title, parentId: asked ?? null, level: after.find((beat) => beat.id === id)!.level, position: group.findIndex((beat) => beat.id === id) + 1, of: group.length },
    {
      projectId: existing.projectId,
      entityId: id,
      summary: `moved "${existing.title}" in the outline`,
      kind: 'update',
      before: { __beats: beats.filter((beat) => changed.some((row) => row.id === beat.id)).map((beat) => ({ id: beat.id, parentId: beat.parentId, level: beat.level, order: beat.order })) },
    },
  );
}

export async function whUpdateBeat(args: ToolArgs): Promise<unknown> {
  const id = requireString(args, 'id');
  const existing = await db.outlineBeats.get(id);
  if (!existing) throw new BridgeError('not-found', `No beat with id "${id}".`);
  await assertEngineEnabled(existing.projectId, 'outline');
  assertRowInScope(args, existing.projectId);

  const changes: Partial<OutlineBeat> = {};
  (['title', 'description', 'color', 'linkedWritingId'] as const).forEach((key) => {
    const value = optString(args, key);
    if (value !== undefined) changes[key] = value;
  });
  await checkLinkedRow(db.writings, changes.linkedWritingId, existing.projectId, 'writing');
  const level = optEnum(args, 'level', LEVELS);
  if (level !== undefined) changes.level = level;
  const status = optEnum(args, 'status', STATUSES);
  if (status !== undefined) changes.status = status;
  const storyPosition = optPercent(args, 'storyPosition');
  if (storyPosition !== undefined) changes.storyPosition = storyPosition;
  const order = optNumber(args, 'order');
  if (order !== undefined) changes.order = order;
  const wordTarget = optNumber(args, 'wordTarget');
  if (wordTarget !== undefined) changes.wordTarget = wordTarget;

  if (!Object.keys(changes).length) {
    throw new BridgeError('bad-args', 'Nothing to change: pass at least one field besides id.');
  }
  await updateBeat(id, changes);
  return withAudit(
    { id, updated: Object.keys(changes) },
    {
      projectId: existing.projectId,
      entityId: id,
      summary: `updated beat "${existing.title}"`,
      before: serializeBeat(existing),
    },
  );
}
