// Writes to the traits of a card. Each returns what it replaced, so the caller can
// offer Undo, and refuses to put back something the author changed afterwards.
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { fold } from '@/engines/codex/traits/lexicon';
import { TRAIT_CHANGES_MAX, TRAIT_MAX, TRAIT_PARTS, TRAIT_VALUE_MAX, type CardTraits, type OwnResult, type TraitChange, type TraitPart } from '@/engines/codex/traits/types';
import { madeNow, type TraitContext } from '@/engines/codex/traits/model';
import { mutateEraRows, readEraRow } from '@/services/worldEras/store';
import type { CodexEntry } from '@/types';
import { generateId } from '@/utils/idGenerator';
import { forgetTraitContexts, traitContext, type TraitScope } from './store';

type Kept = Pick<CodexEntry, 'traits' | 'fields'>;
export interface TraitReceipt { entryId: string; before: Kept; after: Kept; eraId?: string }
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function tidy(traits: CardTraits | undefined): CardTraits | undefined {
  const next: CardTraits = {};
  if (traits?.changes?.length) next.changes = traits.changes;
  if (traits?.dismissed && Object.keys(traits.dismissed).length) next.dismissed = traits.dismissed;
  if (traits?.portrait) next.portrait = traits.portrait;
  if (traits?.reading) next.reading = traits.reading;
  return Object.keys(next).length ? next : undefined;
}

/**
 * The portrait and the voice a card already has were made for how it was until
 * now: the first change of its traits writes down what they showed.
 */
export function withOwnResults(entry: CodexEntry, context: TraitContext): CardTraits | undefined {
  const portrait = entry.avatar && !entry.traits?.portrait ? madeNow(entry, 'portrait', context) : undefined;
  const reading = entry.readingVoice && !entry.traits?.reading ? madeNow(entry, 'reading', context) : undefined;
  return portrait || reading ? { ...entry.traits, ...(portrait ? { portrait } : {}), ...(reading ? { reading } : {}) } : entry.traits;
}

async function change({ projectId, eraId }: TraitScope, entryId: string, make: (entry: CodexEntry) => Partial<Kept>, remember = false): Promise<TraitReceipt> {
  const context = remember ? await traitContext({ projectId, eraId }) : null;
  const receipt = await db.transaction('rw', eraId ? db.tables : [db.codexEntries], async () => {
    const entry = eraId ? await readEraRow<CodexEntry>({ projectId, eraId }, 'codexEntries', entryId) : await db.codexEntries.get(entryId);
    if (!entry || entry.projectId !== projectId) throw new Error(`No Codex card "${entryId}" in this project.`);
    const before: Kept = { traits: entry.traits, fields: entry.fields }, known = context ? { ...entry, traits: withOwnResults(entry, context) } : entry, wanted = make(structuredClone(known));
    const after: Kept = { traits: tidy('traits' in wanted ? wanted.traits : known.traits), fields: wanted.fields ?? entry.fields };
    if (!same(before, after)) {
      const changes = { ...after, updatedAt: Date.now() };
      if (eraId) await mutateEraRows({ projectId, eraId }, [{ table: 'codexEntries', id: entryId, changes }]);
      else await db.codexEntries.update(entryId, changes);
    }
    return { entryId, before, after, ...(eraId ? { eraId } : {}) };
  });
  forgetTraitContexts();
  if (!same(receipt.before, receipt.after)) notifyDataChanged({ source: 'other', projectId, table: 'codexEntries', entityId: entryId });
  return receipt;
}

export type TraitInput = Omit<TraitChange, 'id' | 'createdAt'> & Partial<Pick<TraitChange, 'id' | 'createdAt'>>;
export function normalizeTraitChange(input: TraitInput): TraitChange {
  const trait = String(input.trait ?? '').replace(/\s+/g, ' ').trim().slice(0, TRAIT_MAX), value = String(input.value ?? '').replace(/\s+/g, ' ').trim().slice(0, TRAIT_VALUE_MAX);
  if (!trait) throw new Error('The trait needs a name.');
  if (!TRAIT_PARTS.includes(input.part)) throw new Error(`part must be one of ${TRAIT_PARTS.join(', ')}.`);
  if (!input.writingId?.trim()) throw new Error('A change needs the chapter from which it holds.');
  const paragraph = Number.isInteger(input.paragraph) && input.paragraph! >= 0 ? input.paragraph : undefined;
  return {
    id: input.id ?? generateId('trait'), part: input.part, trait, value, writingId: input.writingId, ...(paragraph !== undefined ? { paragraph } : {}),
    ...(input.quote?.trim() ? { quote: input.quote.trim().slice(0, 600) } : {}), ...(input.note?.trim() ? { note: input.note.trim().slice(0, 500) } : {}), createdAt: input.createdAt ?? Date.now(),
  };
}
async function assertChapter({ projectId, eraId }: TraitScope, writingId: string): Promise<void> {
  const writing = eraId ? await readEraRow<{ projectId: string }>({ projectId, eraId }, 'writings', writingId) : await db.writings.get(writingId);
  if (!writing || writing.projectId !== projectId) throw new Error(`No manuscript chapter "${writingId}" in this project.`);
}

/** From a chapter on, a trait is another one. The same trait in the same place is replaced. */
export async function setTraitChange(scope: TraitScope, entryId: string, input: TraitInput): Promise<TraitReceipt & { change: TraitChange }> {
  const next = normalizeTraitChange(input);
  await assertChapter(scope, next.writingId);
  const receipt = await change(scope, entryId, entry => {
    const rows = (entry.traits?.changes ?? []).filter(row => row.id !== next.id && !(row.part === next.part && fold(row.trait) === fold(next.trait) && row.writingId === next.writingId && (row.paragraph ?? null) === (next.paragraph ?? null)));
    if (rows.length >= TRAIT_CHANGES_MAX) throw new Error(`A card keeps at most ${TRAIT_CHANGES_MAX} changes.`);
    return { traits: { ...entry.traits, changes: [...rows, next] } };
  }, true);
  return { ...receipt, change: next };
}
export function removeTraitChange(scope: TraitScope, entryId: string, changeId: string): Promise<TraitReceipt> {
  return change(scope, entryId, entry => {
    const rows = entry.traits?.changes ?? [];
    if (!rows.some(row => row.id === changeId)) throw new Error(`No trait change "${changeId}" on this card.`);
    return { traits: { ...entry.traits, changes: rows.filter(row => row.id !== changeId) } };
  });
}
/** How the story starts: a field of the card, where the author has always written it. */
export function setBaseTrait(scope: TraitScope, entryId: string, trait: string, value: string, field?: string): Promise<TraitReceipt> {
  return change(scope, entryId, entry => {
    const name = trait.replace(/\s+/g, ' ').trim().slice(0, TRAIT_MAX), fields = { ...entry.fields };
    if (!name) throw new Error('The trait needs a name.');
    const key = field && field in fields ? field : Object.keys(fields).find(item => fold(item) === fold(name)) ?? name;
    if (value.trim()) fields[key] = value.trim().slice(0, 4000); else delete fields[key];
    return { fields };
  }, true);
}
/** The author said no to a finding of the text (or takes that back). */
export function dismissFinding(scope: TraitScope, entryId: string, key: string, dismissed = true): Promise<TraitReceipt> {
  return change(scope, entryId, entry => {
    const rows = { ...entry.traits?.dismissed };
    if (dismissed) rows[key.slice(0, 300)] = Date.now(); else delete rows[key];
    return { traits: { ...entry.traits, dismissed: rows } };
  });
}
/** After the card is edited anywhere else (its form, a tool): a new portrait is of today, and the one there was keeps what it showed. */
export async function rememberOwnResults(scope: TraitScope, before: CodexEntry, after: CodexEntry | undefined): Promise<void> {
  if (!after) return;
  const redrawn = (after.avatar ?? '') !== (before.avatar ?? ''), rewritten = !same(before.fields, after.fields) || before.content !== after.content || !same(before.voice, after.voice);
  if (!redrawn && !(rewritten && ((after.avatar && !after.traits?.portrait) || (after.readingVoice && !after.traits?.reading)))) return;
  const context = await traitContext(scope);
  await change(scope, after.id, entry => {
    const traits: CardTraits = { ...(rewritten ? withOwnResults({ ...entry, fields: before.fields, content: before.content, voice: before.voice, avatar: redrawn ? undefined : entry.avatar }, context) : entry.traits) };
    if (redrawn) { if (entry.avatar) traits.portrait = madeNow(entry, 'portrait', context); else delete traits.portrait; }
    return { traits };
  });
}
/** The portrait or the reading voice stands for this moment (absent, the latest) and is right as it is. */
export async function settleOwnResult(scope: TraitScope, entryId: string, result: OwnResult, writingId?: string): Promise<TraitReceipt> {
  const context = await traitContext(scope);
  return change(scope, entryId, entry => ({ traits: { ...entry.traits, [result]: madeNow(entry, result, context, writingId) } }));
}
/** Which chapter the portrait is of, without saying that it is right. */
export function setOwnMoment(scope: TraitScope, entryId: string, result: OwnResult, writingId?: string): Promise<TraitReceipt> {
  return change(scope, entryId, entry => {
    const made = entry.traits?.[result];
    if (!made) throw new Error('Nothing is known of when it was made.');
    return { traits: { ...entry.traits, [result]: { used: made.used, at: made.at, ...(writingId ? { writingId } : {}) } } };
  }, true);
}

export async function undoTraits(projectId: string, receipt: TraitReceipt): Promise<void> {
  await change({ projectId, eraId: receipt.eraId }, receipt.entryId, entry => {
    if (!same({ traits: entry.traits, fields: entry.fields }, receipt.after)) throw new Error('This card changed again since; undo the later change first.');
    return { traits: receipt.before.traits, fields: receipt.before.fields };
  });
}
export const isTraitPart = (value: unknown): value is TraitPart => TRAIT_PARTS.includes(value as TraitPart);
