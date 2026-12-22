// The traits of a card at a moment of the story, and the stages it goes through.
// Pure: the card and the chapters in, values out.
import { isAliasField } from '@/services/codexReference/aliases';
import { fieldLabel } from '@/services/familyMaterials/labels';
import type { CodexEntry } from '@/types';
import { stripHtml } from '@/utils/text';
import { fold, isAppearanceField, isGenderField, partOfField, splitAppearance, traitWordIn } from './lexicon';
import { START, TRAIT_MAX, TRAIT_PARTS, TRAIT_VALUE_MAX, type MadeMoment, type OwnResult, type StoryMoment, type StoryPoint, type TraitChange, type TraitPart, type TraitValues } from './types';

type Lang = 'es' | 'en';
type Card = Pick<CodexEntry, 'type' | 'fields' | 'content' | 'voice' | 'traits'>;
export interface TraitRow { part: TraitPart; trait: string; value: string; /** The field of the card it comes from; absent, a change of the story. */ field?: string; change?: TraitChange }

const SKIP = /^(name|nombre|summary|resumen|notes?|notas?|backstory|pasado|historia|history)$/;
const put = (values: TraitValues, part: TraitPart, trait: string, value: string) => { (values[part] ??= {})[trait] = value.slice(0, TRAIT_VALUE_MAX); };

/** «34», «34 años», «unos treinta» → 34, 34, 30. */
const NUMBER_WORDS: Record<string, number> = Object.fromEntries([
  ...'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve treinta'.split(' ').map((word, n) => [word, n]),
  ['veintiun', 21], ['cuarenta', 40], ['cincuenta', 50], ['sesenta', 60], ['setenta', 70], ['ochenta', 80], ['noventa', 90],
  ...'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').map((word, n) => [word, n]),
  ['thirty', 30], ['forty', 40], ['fifty', 50], ['sixty', 60], ['seventy', 70], ['eighty', 80], ['ninety', 90],
] as Array<[string, number]>);
export function readNumber(text: string): number | null {
  const clean = fold(text), digits = /\d{1,4}/.exec(clean);
  if (digits) return Number(digits[0]);
  const words = clean.match(/\p{L}+/gu) ?? [];
  for (let i = 0; i < words.length; i += 1) {
    const n = NUMBER_WORDS[words[i]];
    if (n === undefined) continue;
    const next = words[i + 1] === 'y' ? NUMBER_WORDS[words[i + 2] ?? ''] : NUMBER_WORDS[words[i + 1] ?? ''];
    return n >= 20 && n % 10 === 0 && next !== undefined && next > 0 && next < 10 ? n + next : n;
  }
  return null;
}
export function ageOf(entry: Pick<CodexEntry, 'fields'>): number | null {
  const row = Object.entries(entry.fields ?? {}).find(([key, value]) => /^(age|edad)$/.test(fold(key)) && value?.trim());
  const age = row ? readNumber(row[1]) : null;
  return age !== null && age > 0 && age < 2000 ? age : null;
}
export const ageText = (age: number, lang: Lang) => lang === 'es' ? `${age} ${age === 1 ? 'año' : 'años'}` : `${age} ${age === 1 ? 'year' : 'years'} old`;

/** The language a card is written in: its traits are named in it, whatever language the app is shown in. */
export function cardLanguage(entry: Pick<CodexEntry, 'fields' | 'content'>): Lang {
  const text = ` ${fold(`${Object.values(entry.fields ?? {}).join(' ')} ${stripHtml(entry.content ?? '').slice(0, 2000)}`)} `;
  const count = (test: RegExp) => text.match(test)?.length ?? 0;
  return count(/\b(?:the|and|with|of|his|her|eyes?|hair|tall|short|long|is|on|she|he|old)\b/g) > count(/\b(?:el|la|los|las|de|del|con|y|ojos|pelo|un|una|es|en|su|al)\b/g) ? 'en' : 'es';
}

/** What the card says, before the story changes anything. */
export function baseTraits(entry: Card, lang: Lang = cardLanguage(entry)): TraitRow[] {
  const rows: TraitRow[] = [];
  const add = (part: TraitPart, trait: string, value: string, field?: string) => {
    const clean = value.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    // A field of its own («Ojos») says more than the phrase of a description.
    const known = rows.find(row => row.part === part && fold(row.trait) === fold(trait));
    if (known) { if (fold(known.value) !== fold(clean) && !fold(known.value).includes(fold(clean))) known.value = `${known.value}; ${clean}`; return; }
    rows.push({ part, trait, value: clean.slice(0, TRAIT_VALUE_MAX), ...(field ? { field } : {}) });
  };
  const fields = Object.entries(entry.fields ?? {}).filter(([key, value]) => typeof value === 'string' && value.trim() && !isAliasField(key) && !SKIP.test(fold(key)));
  const split = (key: string) => entry.type === 'character' && isAppearanceField(key);
  for (const [key, value] of fields.filter(([key]) => !split(key))) {
    const label = fieldLabel(key)[lang], part = partOfField(key, entry.type);
    if (part === 'age') { const age = readNumber(value); add('age', label, age !== null && /^\W*\d+\W*$/.test(value) ? ageText(age, lang) : value, key); continue; }
    add(part, label, value, key);
    if (isGenderField(key)) add('voice', label, value, key);
  }
  for (const [key, value] of fields.filter(([key]) => split(key))) for (const row of splitAppearance(stripHtml(value), lang)) add(row.part, row.trait, row.value, key);
  if (entry.type === 'character') {
    if (entry.voice?.description) add('voice', lang === 'es' ? 'Cómo habla' : 'How they speak', entry.voice.description);
    // A card with its description only in the text: the phrases that name a feature.
    if (!rows.some(row => row.part === 'look') && entry.content) {
      for (const phrase of stripHtml(entry.content).split(/[.;\n]+/).slice(0, 40)) {
        if (phrase.length < 160 && traitWordIn(phrase)) for (const row of splitAppearance(phrase, lang)) if (row.trait !== 'Aspecto' && row.trait !== 'Look') add(row.part, row.trait, row.value);
      }
    }
  }
  return rows;
}

/** The manuscript's chapters in story order, from 1. */
export function momentsOf(chapters: ReadonlyArray<{ id: string; title: string; chapter?: number | null; day?: number | null }>): StoryMoment[] {
  return chapters.map((row, index) => ({ writingId: row.id, order: index + 1, chapter: typeof row.chapter === 'number' ? row.chapter : null, title: row.title, day: row.day ?? null }));
}
export function momentLabel(moment: Pick<StoryMoment, 'chapter' | 'title'> | null, lang: Lang): string {
  if (!moment) return lang === 'es' ? 'Al principio' : 'At the start';
  return moment.chapter !== null ? `${lang === 'es' ? 'Capítulo' : 'Chapter'} ${moment.chapter}` : moment.title;
}

/** The changes in story order; those of a chapter that is gone are left out. */
export function orderedChanges(entry: Pick<CodexEntry, 'traits'>, moments: readonly StoryMoment[]): Array<TraitChange & { order: number }> {
  const at = new Map(moments.map(row => [row.writingId, row.order]));
  return (entry.traits?.changes ?? []).flatMap(change => at.has(change.writingId) ? [{ ...change, order: at.get(change.writingId)! }] : [])
    .sort((a, b) => a.order - b.order || (a.paragraph ?? -1) - (b.paragraph ?? -1) || a.createdAt - b.createdAt);
}

const reached = (change: { order: number; paragraph?: number }, order: number, paragraph: number | undefined) =>
  change.order < order || (change.order === order && (paragraph === undefined || (change.paragraph ?? -1) <= paragraph));

/** Age moves with the calendar: the card says how old they are when the story opens. */
function agesByChapter(entry: Card, moments: readonly StoryMoment[], yearDays: number): Array<{ order: number; age: number }> {
  const base = ageOf(entry), dated = moments.filter(row => typeof row.day === 'number');
  if (entry.type !== 'character' || base === null || !dated.length || !(yearDays > 0)) return [];
  const origin = dated[0].day!;
  const own = orderedChanges(entry, moments).filter(change => change.part === 'age');
  let shown = base;
  const out: Array<{ order: number; age: number }> = [];
  for (const row of dated.slice(1)) {
    if (own.some(change => change.order <= row.order)) break;                 // the author took it from here
    const age = base + Math.floor((row.day! - origin) / yearDays);
    // A year more does not make a portrait old; six do, and a child grows faster.
    if (Math.abs(age - shown) >= Math.max(2, Math.round(shown * 0.15))) { shown = age; out.push({ order: row.order, age }); }
  }
  return out;
}

export interface TraitContext { moments: readonly StoryMoment[]; /** Days of a year of the story's calendar. */ yearDays?: number; /** To name the traits in another language than the card's. */ lang?: Lang }

/** Every trait of a card at a point of the story (absent: the latest), with where each comes from. */
export function traitsAt(entry: Card, point: StoryPoint | null, { moments, yearDays = 365, lang = cardLanguage(entry) }: TraitContext): TraitRow[] {
  const here = point ? moments.find(row => row.writingId === point.writingId) : null;
  const order = !point ? Infinity : point.writingId === START ? 0 : here?.order ?? Infinity;
  const rows = baseTraits(entry, lang);
  const age = agesByChapter(entry, moments, yearDays).filter(row => row.order <= order).pop();
  if (age) { const row = rows.find(item => item.part === 'age'); if (row) row.value = ageText(age.age, lang); }
  for (const change of orderedChanges(entry, moments)) {
    if (!reached(change, order, point?.paragraph)) continue;
    const at = rows.findIndex(row => row.part === change.part && fold(row.trait) === fold(change.trait));
    const next: TraitRow = { part: change.part, trait: at >= 0 ? rows[at].trait : change.trait, value: change.value, change };
    if (!change.value.trim()) { if (at >= 0) rows.splice(at, 1); } else if (at >= 0) rows[at] = next; else rows.push(next);
  }
  return rows.sort((a, b) => TRAIT_PARTS.indexOf(a.part) - TRAIT_PARTS.indexOf(b.part));
}

export function valuesOf(rows: readonly TraitRow[]): TraitValues {
  const out: TraitValues = {};
  for (const row of rows) put(out, row.part, row.trait.slice(0, TRAIT_MAX), row.value);
  return out;
}

export interface TraitStage { at: string; order: number; moment: StoryMoment | null; /** Only what is other than in the stage before; null, it is gone. */ set: Partial<Record<TraitPart, Record<string, string | null>>>; values: TraitValues }

/** The story of a card: how it starts, and each chapter that changes it. */
export function stagesOf(entry: Card, context: TraitContext): TraitStage[] {
  const { moments, yearDays = 365 } = context;
  const orders = new Set([...orderedChanges(entry, moments).map(change => change.order), ...agesByChapter(entry, moments, yearDays).map(row => row.order)]);
  let before = valuesOf(traitsAt(entry, { writingId: START }, context));
  const out: TraitStage[] = [{ at: START, order: 0, moment: null, set: before, values: before }];
  for (const moment of moments.filter(row => orders.has(row.order))) {
    const values = valuesOf(traitsAt(entry, { writingId: moment.writingId }, context)), set: TraitStage['set'] = {};
    for (const part of TRAIT_PARTS) {
      const old = before[part] ?? {}, now = values[part] ?? {};
      for (const trait of new Set([...Object.keys(old), ...Object.keys(now)])) if (old[trait] !== now[trait]) (set[part] ??= {})[trait] = now[trait] ?? null;
    }
    if (!Object.keys(set).length) continue;
    out.push({ at: moment.writingId, order: moment.order, moment, set, values });
    before = values;
  }
  return out;
}

/** The parts a portrait shows, and the ones a voice does. */
export const SEEN: readonly TraitPart[] = ['look', 'clothes', 'age', 'mood', 'layout'];
export const HEARD: readonly TraitPart[] = ['voice', 'age', 'temper'];
export const partsOf = (result: OwnResult): readonly TraitPart[] => result === 'portrait' ? SEEN : HEARD;
/** Only some parts of the values. */
export const pick = (values: TraitValues, parts: readonly TraitPart[]): TraitValues => Object.fromEntries(parts.filter(part => values[part]).map(part => [part, values[part]]));
/** What a card shows today of the parts a result uses: kept beside the result, to tell later whether it has been left behind. */
export const madeNow = (entry: Card, result: OwnResult, context: TraitContext, writingId?: string): MadeMoment =>
  ({ ...(writingId ? { writingId } : {}), used: pick(valuesOf(traitsAt(entry, writingId ? { writingId } : null, context)), partsOf(result)), at: Date.now() });

export interface Judged { state: 'ok' | 'old' | 'until'; why: TraitDifference[]; /** The chapter from which it no longer stands. */ until?: StoryMoment | null; at: StoryMoment | null }
/** Whether something made with some traits, for a moment, still stands. The Hub reckons the same for what other apps made. */
export function judgeMade(entry: Card, result: OwnResult, made: MadeMoment, context: TraitContext): Judged {
  const at = made.writingId ? context.moments.find(row => row.writingId === made.writingId) ?? null : null, parts = partsOf(result);
  const now = valuesOf(traitsAt(entry, made.writingId ? { writingId: made.writingId } : null, context));
  const why = differences(made.used, now, parts);
  if (why.length) return { state: 'old', why, at };
  if (made.writingId) {
    for (const stage of stagesOf(entry, context)) {
      if (stage.order <= (at?.order ?? 0)) continue;
      const later = differences(now, stage.values, parts);
      if (later.length) return { state: 'until', why: later, until: stage.moment, at };
    }
  }
  return { state: 'ok', why: [], at };
}

export interface TraitDifference { part: TraitPart; trait: string; before: string | null; now: string | null }
const plain = (text: string) => (fold(text).match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');
export function differences(before: TraitValues, now: TraitValues, parts: readonly TraitPart[] = TRAIT_PARTS): TraitDifference[] {
  return parts.flatMap(part => {
    const old = before[part] ?? {}, fresh = now[part] ?? {};
    return [...new Set([...Object.keys(old), ...Object.keys(fresh)])].filter(trait => plain(old[trait] ?? '') !== plain(fresh[trait] ?? '') || (trait in old) !== (trait in fresh))
      .map(trait => ({ part, trait, before: old[trait] ?? null, now: fresh[trait] ?? null }));
  });
}
