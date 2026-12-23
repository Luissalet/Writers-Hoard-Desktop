// AI bridge handlers for the traits of a card and for what the other apps have made of it.
import { momentLabel, stagesOf, traitsAt } from '@/engines/codex/traits/model';
import { START, type StoryPoint } from '@/engines/codex/traits/types';
import { partOfField } from '@/engines/codex/traits/lexicon';
import { assertEngineEnabled, BridgeError, optBoolean, optNumber, optString, requireString, resolveProjectId, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { codexKind } from '@/services/familyMaterials/index';
import { askBook, askTraits, discardFinding, keepFinding, traitFindings } from './findings';
import { isTraitPart, removeTraitChange, setBaseTrait, setTraitChange, type TraitReceipt } from './ops';
import { readCard, traitContext } from './store';
import { worldCall } from './world';

const asBridge = async <T>(work: Promise<T>): Promise<T> => {
  try { return await work; } catch (error) { throw error instanceof BridgeError ? error : new BridgeError('bad-args', error instanceof Error ? error.message : String(error)); }
};
async function cardOf(args: ToolArgs) {
  const projectId = resolveProjectId(args), eraId = optString(args, 'eraId'), entryId = requireString(args, 'entryId');
  await assertEngineEnabled(projectId, 'codex');
  const scope = { projectId, eraId }, entry = await readCard(scope, entryId);
  if (!entry || entry.projectId !== projectId) throw new BridgeError('not-found', `No Codex card "${entryId}" in this project.`);
  return { scope, entry };
}
const audited = <T extends object>(projectId: string, receipt: TraitReceipt, summary: string, result: T): T =>
  withAudit(result, { projectId, entityId: receipt.entryId, kind: 'update', table: 'codexEntries', summary, before: { __traits: receipt } });
const uriOf = (entry: { id: string; type: string }) => `hoard://writer/${codexKind(entry as Parameters<typeof codexKind>[0])}/${encodeURIComponent(entry.id)}`;
async function world(path: string, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const answer = await worldCall(path, body);
  if (answer.ok === false) throw new BridgeError(answer.reason === 'hub_unavailable' ? 'unavailable' : 'bad-args', String(answer.error ?? 'The Hub does not answer.'));
  return answer;
}

/** How long the model reads for one call: an agent does not wait much more for an answer. */
const MODEL_TURN_MS = 45_000;
export const TRAIT_HANDLERS = {
  async wh_traits(args: ToolArgs) {
    const { scope, entry } = await cardOf(args), context = await traitContext(scope), writingId = optString(args, 'writingId'), paragraph = optNumber(args, 'paragraph');
    if (writingId && writingId !== START && !context.moments.some(row => row.writingId === writingId)) throw new BridgeError('not-found', `No manuscript chapter "${writingId}" in this project.`);
    const point: StoryPoint | null = writingId ? { writingId, ...(paragraph !== undefined ? { paragraph } : {}) } : null;
    return {
      entryId: entry.id, title: entry.title, at: writingId ? momentLabel(context.moments.find(row => row.writingId === writingId) ?? null, 'es') : null,
      traits: traitsAt(entry, point, context).map(({ part, trait, value, change }) => ({ part, trait, value, ...(change ? { since: change.writingId, changeId: change.id, ...(change.quote ? { quote: change.quote } : {}) } : {}) })),
      stages: stagesOf(entry, context).map(stage => ({ at: stage.at, label: momentLabel(stage.moment, 'es'), changes: stage.set })),
    };
  },
  async wh_trait_set(args: ToolArgs) {
    const { scope, entry } = await cardOf(args), trait = requireString(args, 'trait'), value = typeof args.value === 'string' ? args.value : '', writingId = optString(args, 'writingId');
    if (!writingId || writingId === START) {
      const receipt = await asBridge(setBaseTrait(scope, entry.id, trait, value));
      return audited(scope.projectId, receipt, `Set "${trait}" of "${entry.title}"`, { entryId: entry.id, trait, value, at: START });
    }
    const part = args.part ?? partOfField(trait, entry.type);
    if (!isTraitPart(part)) throw new BridgeError('bad-args', 'part is not one of the parts.');
    const receipt = await asBridge(setTraitChange(scope, entry.id, { part, trait, value, writingId, paragraph: optNumber(args, 'paragraph'), quote: optString(args, 'quote') }));
    return audited(scope.projectId, receipt, `Changed "${trait}" of "${entry.title}"`, { entryId: entry.id, change: receipt.change });
  },
  async wh_trait_remove(args: ToolArgs) {
    const { scope, entry } = await cardOf(args), changeId = requireString(args, 'changeId');
    return audited(scope.projectId, await asBridge(removeTraitChange(scope, entry.id, changeId)), `Took off a change of "${entry.title}"`, { entryId: entry.id, changeId, removed: true });
  },
  async wh_trait_findings(args: ToolArgs) {
    const projectId = resolveProjectId(args);
    const scope = { projectId, eraId: optString(args, 'eraId') }, chapter = optString(args, 'writingId');
    if (optBoolean(args, 'model')) await asBridge<unknown>(chapter ? askTraits(scope, chapter) : askBook(scope, { signal: AbortSignal.timeout(MODEL_TURN_MS) }));
    const report = await traitFindings({ projectId, eraId: optString(args, 'eraId') }, { entryId: optString(args, 'entryId'), writingId: optString(args, 'writingId') });
    const row = (item: (typeof report.findings)[number]) => ({ id: item.id, character: report.names[item.characterId], entryId: item.characterId, kind: item.kind, part: item.part, trait: item.trait, value: item.value, known: item.known, writingId: item.writingId, chapter: report.chapters[item.writingId], paragraph: item.paragraph, quote: item.quote, confidence: item.confidence, ...(item.before ? { before: true } : {}), ...(item.by ? { by: item.by } : {}) });
    return { projectId, findings: report.findings.map(row), unread: report.unread.length, ...(optBoolean(args, 'dismissed') ? { dismissed: report.dismissed.map(row) } : {}) };
  },
  async wh_trait_finding_decide(args: ToolArgs) {
    const scope = { projectId: resolveProjectId(args), eraId: optString(args, 'eraId') }, id = requireString(args, 'findingId'), keep = optBoolean(args, 'keep') === true;
    await assertEngineEnabled(scope.projectId, 'codex');
    const report = await traitFindings(scope), finding = [...report.findings, ...report.dismissed].find(row => row.id === id);
    if (!finding) throw new BridgeError('not-found', 'The text no longer says that, or the card already has it.');
    const receipt = await asBridge(keep ? keepFinding(scope, finding, optString(args, 'value')) : discardFinding(scope, finding));
    return audited(scope.projectId, receipt, `${keep ? 'Put on the card of' : 'Left out for'} "${report.names[finding.characterId]}": ${finding.trait}`, { findingId: id, kept: keep, entryId: finding.characterId });
  },
  async wh_world_links(args: ToolArgs) {
    const { entry } = await cardOf(args);
    return world(`/api/world?uri=${encodeURIComponent(uriOf(entry))}`);
  },
  async wh_world_redo(args: ToolArgs) {
    const { scope, entry } = await cardOf(args), id = optNumber(args, 'id'), at = optString(args, 'at');
    const answer = await world('/api/world/redo', id === undefined ? { source: uriOf(entry) } : { id, ...(at ? { at } : {}) });
    return withAudit(answer, { projectId: scope.projectId, entityId: entry.id, summary: `Made again what "${entry.title}" had left behind`, reversible: false });
  },
  async wh_world_decide(args: ToolArgs) {
    const { scope, entry } = await cardOf(args), id = optNumber(args, 'id'), action = optString(args, 'action') ?? 'decide';
    const answer = await world(`/api/world/${['accept', 'undo'].includes(action) ? action : 'decide'}`, { id, ...(action === 'decide' ? { keep: optBoolean(args, 'keep') === true } : {}) });
    return withAudit(answer, { projectId: scope.projectId, entityId: entry.id, summary: `Decided on a version of "${entry.title}"`, reversible: false });
  },
};
