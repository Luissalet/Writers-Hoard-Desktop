// A card by its traits, as the rest of the family reads it (docs/commons/world.md of the Hub).
import { baseTraits, momentLabel, stagesOf, traitsAt, valuesOf, type TraitContext, type TraitRow } from '@/engines/codex/traits/model';
import { START, TRAIT_PARTS, type StoryMoment, type TraitPart, type TraitValues } from '@/engines/codex/traits/types';
import { fold } from '@/engines/codex/traits/lexicon';
import type { CodexEntry } from '@/types';

export type TraitCard = Pick<CodexEntry, 'type' | 'fields' | 'content' | 'voice' | 'traits'>;
const both = (moment: StoryMoment | null) => ({ es: momentLabel(moment, 'es'), en: momentLabel(moment, 'en') });

/** `traits` of a row of things: each stage with only what changes. */
export function familyStages(entry: TraitCard, context: TraitContext): { stages: Array<Record<string, unknown>> } | undefined {
  const stages = stagesOf(entry, context);
  if (stages.length === 1 && !Object.keys(stages[0].set).length) return undefined;
  return { stages: stages.map(stage => ({ at: stage.at, label: both(stage.moment), order: stage.order, set: stage.set })) };
}

/** `#at:<chapter>` of an address: the chapter, `start`, or null for the latest. Undefined when there is no such chapter. */
export function momentAt(locator: string | null | undefined, context: TraitContext): { id: string; label: { es: string; en: string }; order: number } | null | undefined {
  const id = /^at:(.+)$/.exec(locator ?? '')?.[1];
  if (!id) return null;
  if (id === START) return { id, label: both(null), order: 0 };
  const moment = context.moments.find(row => row.writingId === id);
  return moment && { id, label: both(moment), order: moment.order };
}

const BARE = /^(?:aspecto|look|constitucion|build|como habla|how they speak|caracter|temper)$/;
/** The rows of some parts as a phrase: «alta y delgada; ojos verdes; cicatriz en la ceja izquierda». */
export function phrase(rows: readonly TraitRow[], parts: readonly TraitPart[]): string {
  return rows.filter(row => parts.includes(row.part)).map(row => {
    const value = row.value.trim();
    if (/^(?:sí|yes)$/i.test(value)) return row.trait.toLowerCase();
    if (BARE.test(fold(row.trait)) || /^(?:le falta|ha |se ha|ya no|missing|sin )/i.test(value)) return value;
    return `${row.trait.toLowerCase()} ${value}`;
  }).join('; ');
}

export interface TraitsAnswer { at: ReturnType<typeof momentAt>; traits: Partial<Record<TraitPart, { revision: string; values: Record<string, string> }>>; values: TraitValues; rows: TraitRow[]; /** Parts that are no longer as the card opens. */ changed: ReadonlySet<TraitPart> }
export function traitsAnswer(entry: TraitCard, locator: string | null | undefined, context: TraitContext, stamp: (value: unknown) => string): TraitsAnswer | null {
  const at = momentAt(locator, context);
  if (at === undefined) return null;
  const rows = traitsAt(entry, at ? { writingId: at.id } : null, context), values = valuesOf(rows), base = valuesOf(baseTraits(entry));
  return {
    at, rows, values, changed: new Set(TRAIT_PARTS.filter(part => JSON.stringify(values[part] ?? {}) !== JSON.stringify(base[part] ?? {}))),
    traits: Object.fromEntries(TRAIT_PARTS.filter(part => values[part]).map(part => [part, { revision: stamp(Object.entries(values[part]!).sort(([a], [b]) => a.localeCompare(b))), values: values[part]! }])),
  };
}
