// What each language prints: quotes, decimals, spacing. A pair with no entry
// here still works; only its typographic checks are lighter.
import type { DialogueStyle } from './types';

export interface LanguageProfile {
  tag: string;
  dialogue: DialogueStyle;
  /** Decimal mark; the other one groups thousands. */
  decimal: '.' | ',';
  /** Joined without spaces between sentences. */
  tight?: boolean;
}

const PROFILES: LanguageProfile[] = [
  { tag: 'es', dialogue: 'dash', decimal: ',' }, { tag: 'es-419', dialogue: 'dash', decimal: '.' },
  { tag: 'en-GB', dialogue: 'single', decimal: '.' }, { tag: 'en-US', dialogue: 'double', decimal: '.' }, { tag: 'en', dialogue: 'double', decimal: '.' },
  { tag: 'fr', dialogue: 'dash', decimal: ',' }, { tag: 'de', dialogue: 'low', decimal: ',' }, { tag: 'it', dialogue: 'guillemets', decimal: ',' },
  { tag: 'pt-PT', dialogue: 'dash', decimal: ',' }, { tag: 'pt-BR', dialogue: 'dash', decimal: ',' }, { tag: 'pt', dialogue: 'dash', decimal: ',' },
  { tag: 'ca', dialogue: 'dash', decimal: ',' }, { tag: 'gl', dialogue: 'dash', decimal: ',' }, { tag: 'eu', dialogue: 'dash', decimal: ',' },
  { tag: 'nl', dialogue: 'single', decimal: ',' }, { tag: 'pl', dialogue: 'dash', decimal: ',' }, { tag: 'ro', dialogue: 'dash', decimal: ',' },
  { tag: 'sv', dialogue: 'dash', decimal: ',' }, { tag: 'da', dialogue: 'guillemets', decimal: ',' }, { tag: 'nb', dialogue: 'guillemets', decimal: ',' },
  { tag: 'fi', dialogue: 'dash', decimal: ',' }, { tag: 'cs', dialogue: 'low', decimal: ',' }, { tag: 'hu', dialogue: 'dash', decimal: ',' },
  { tag: 'el', dialogue: 'dash', decimal: ',' }, { tag: 'tr', dialogue: 'dash', decimal: ',' }, { tag: 'ru', dialogue: 'dash', decimal: ',' },
  { tag: 'uk', dialogue: 'dash', decimal: ',' }, { tag: 'ja', dialogue: 'corner', decimal: '.', tight: true }, { tag: 'zh', dialogue: 'double', decimal: '.', tight: true },
  { tag: 'ko', dialogue: 'double', decimal: '.' },
];
export const LANGUAGES = PROFILES.map(({ tag }) => tag).filter((tag) => tag !== 'en' && tag !== 'pt');

export const baseOf = (tag: string): string => tag.toLowerCase().split('-')[0];
export function profileOf(tag: string): LanguageProfile {
  return PROFILES.find((p) => p.tag.toLowerCase() === tag.toLowerCase()) ?? PROFILES.find((p) => p.tag === baseOf(tag)) ?? { tag, dialogue: 'double', decimal: '.' };
}

/** A tag any reader of these files accepts, or null. */
export function normalizeTag(value: string): string | null {
  try { return Intl.getCanonicalLocales(value.trim())[0] ?? null; } catch { return null; }
}

export function languageName(tag: string, inLocale: string): string {
  try { return new Intl.DisplayNames([inLocale], { type: 'language', languageDisplay: 'standard' }).of(tag) ?? tag; } catch { return tag; }
}

/** Outer and inner quotation marks. */
export const QUOTES: Record<DialogueStyle, { open: string; close: string; innerOpen: string; innerClose: string }> = {
  double: { open: '“', close: '”', innerOpen: '‘', innerClose: '’' }, single: { open: '‘', close: '’', innerOpen: '“', innerClose: '”' },
  dash: { open: '«', close: '»', innerOpen: '“', innerClose: '”' }, guillemets: { open: '«', close: '»', innerOpen: '“', innerClose: '”' },
  low: { open: '„', close: '“', innerOpen: '‚', innerClose: '‘' }, corner: { open: '「', close: '」', innerOpen: '『', innerClose: '』' },
};
/** Languages that keep two forms of address, and what each Spanish one becomes. */
export const TWO_FORMS: Record<string, { tu: string; usted: string }> = {
  es: { tu: 'tú', usted: 'usted' }, fr: { tu: 'tu', usted: 'vous' }, de: { tu: 'du', usted: 'Sie' }, it: { tu: 'tu', usted: 'Lei' }, pt: { tu: 'tu', usted: 'o senhor / a senhora' },
  ca: { tu: 'tu', usted: 'vostè' }, gl: { tu: 'ti', usted: 'vostede' }, eu: { tu: 'zu', usted: 'zu' }, ro: { tu: 'tu', usted: 'dumneavoastră' }, pl: { tu: 'ty', usted: 'pan / pani' }, ru: { tu: 'ты', usted: 'вы' }, uk: { tu: 'ти', usted: 'ви' },
  cs: { tu: 'ty', usted: 'vy' }, el: { tu: 'εσύ', usted: 'εσείς' }, tr: { tu: 'sen', usted: 'siz' }, hu: { tu: 'te', usted: 'maga / ön' }, nl: { tu: 'jij', usted: 'u' }, fi: { tu: 'sinä', usted: 'te' },
};

const words = (list: string) => new Set(list.split(' '));
/** The commonest words of a language, to tell which one a sentence is in. */
const COMMON: Record<string, ReadonlySet<string>> = {
  es: words('que los las una por con para del como pero más sus era había dijo está cuando muy sin el la de y en no se lo su al le ya si porque qué este esta eso yo tú él ella'),
  en: words('the and was she his her with that they were have this from not you had for but what said of to in is it he at as on be are an been would could their there when who which'),
  fr: words('le la les des une est pas que qui dans pour sur avec elle il au ce mais était avait plus vous nous je tu son ses cette du et en se ne à'),
  de: words('der die das und ist nicht ein eine sie er es den dem mit war auf von zu sich im hatte ich du wir aber als wie auch noch nur'),
  it: words('il la che di non una per con era sono del della gli le si ma come più lei lui aveva mi ti questo quella nel alla ha è anche'),
  pt: words('que não uma os as com para era ele ela do da em no na se por mais mas seu sua foi tinha você eu isso como quando ao já'),
  ca: words('que els les una amb per del com però més era havia va quan molt sense el la de i en no es ho seu al ja si perquè aquest aquesta això jo tu ell ella'),
};
export function commonHits(text: string, tag: string): number {
  const list = COMMON[baseOf(tag)];
  return list ? (text.toLowerCase().match(/\p{L}+/gu) ?? []).filter((word) => list.has(word)).length : 0;
}
/** The language a text is written in, among those known here. */
export function guessLanguage(text: string, fallback: string): string {
  const sample = text.slice(0, 8000);
  const best = Object.keys(COMMON).map((tag) => ({ tag, hits: commonHits(sample, tag) })).sort((a, b) => b.hits - a.hits)[0];
  return best && best.hits >= 5 ? best.tag : fallback;
}
