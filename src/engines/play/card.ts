// What a Codex card says, sorted by what a game needs from it. Cards come from
// the app's own forms, from imports and from whatever fields their author made
// up, so a field goes by its name in either language, and one that fits nowhere
// is still told, with its name in front.
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import { isAliasField } from '@/services/codexReference/aliases';
import { codexGist } from '@/services/familyMaterials';
import { fieldLabel } from '@/services/familyMaterials/labels';
import type { CodexEntry } from '@/types';
import { clip, fold, joined } from './core/text';
import type { Lang } from './core/types';

const FIRST = /^(summary|resumen|role|occupation|oficio|ocupacion|tipo)$/;
const LOOK = /^(physical|appearance|look|aspect|fisic|descripcion fisica|hair|eyes?|height|build|skin|clothing|outfit|cabello|pelo|ojos|altura|complexi|ropa|vestuario)/;
const NATURE = /^(personality|personalidad|caracter|temper)/;
const DRIVES = /^(flaws?|defecto|virtu|motiv|goals?|objetivo|fears?|miedo|teme|wants?|quiere|desea|deseo|busca|needs?|necesita)/;
const SPEECH = /^(voice|voz|speech|habla|como habla)/;
const SECRET = /^(secret|oculta|calla|esconde|hides?|hidden)/;
const STATE = /^(status|estado|condition|condicion|situacion|fate|destino)/;
const GONE = /\b(muert[oa]|fallecid[oa]|difunt[oa]|asesinad[oa]|dead|deceased|killed)\b/;

type Field = [key: string, value: string];
function fieldsOf(entry: CodexEntry): Field[] {
  return Object.entries(entry.fields ?? {}).flatMap(([key, value]): Field[] => {
    const text = typeof value === 'string' ? htmlToText(value).replace(/\s+/g, ' ').trim() : '';
    return text && !isAliasField(key) && !/^(https?:|data:|[[{])/.test(text) ? [[key, text]] : [];
  });
}

/** Who or what it is, in a line or two. */
export function cardGist(entry: CodexEntry, max: number): string {
  const body = clip(htmlToText(entry.content), max), own = fieldsOf(entry).some(([key]) => FIRST.test(fold(key))) ? codexGist(entry) : '';
  return joined([own && !fold(body).startsWith(fold(own).slice(0, 60)) ? own : '', body]);
}

/** The fields that have nowhere else to go, each with its name. */
export function cardRest(entry: CodexEntry, lang: Lang, taken: readonly RegExp[] = []): string {
  const own = codexGist(entry);
  return joined(fieldsOf(entry).filter(([key, value]) => !(FIRST.test(fold(key)) && fold(own).startsWith(fold(value).slice(0, 60))) && !taken.some((test) => test.test(fold(key))))
    .slice(0, 10).map(([key, value]) => `${fieldLabel(key)[lang]}: ${clip(value, 200)}`));
}

export interface PersonCard { gist: string; more: string; look: string; nature: string; drives: string; speech: string; secret: string; state: string; gone: boolean }
export function readPersonCard(entry: CodexEntry, lang: Lang): PersonCard {
  const fields = fieldsOf(entry);
  const pick = (test: RegExp, named = false) => joined(fields.filter(([key]) => test.test(fold(key))).map(([key, value]) => (named ? `${fieldLabel(key)[lang]}: ${value}` : value)));
  const state = pick(STATE);
  return {
    gist: cardGist(entry, 500), more: cardRest(entry, lang, [LOOK, NATURE, DRIVES, SPEECH, SECRET, STATE]),
    look: pick(LOOK), nature: pick(NATURE), drives: pick(DRIVES, true), speech: pick(SPEECH), secret: pick(SECRET), state, gone: GONE.test(fold(state)),
  };
}
