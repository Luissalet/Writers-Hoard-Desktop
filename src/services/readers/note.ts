// From what the model answers to a reader's note. Every quote has to be in the
// scene, and what is not a reaction (advice, marks, praise, somebody a reader
// could not know) stays out.
import { parseJsonFromModel } from '@/services/aiText';
import type { SeenParagraph } from './eye';
import { foldName, mentions, sameName } from './names';
import { overlap, topicOf } from './topic';
import { PULLS, TONES, type Pull, type ReadingLocale, type Recall, type SceneNote, type Skipped, type Spot, type Tone } from './types';

export interface NoteContext {
  seen: readonly SeenParagraph[];
  recall: Recall;
  /** What their eyes slid over. */
  slid: readonly Skipped[];
  nextId: (kind: 'g' | 'q') => string;
  /** What a text gives away of later pages, if anything. */
  leaks: (text: string) => string[];
  /** Whether a line reads as written by a machine. */
  machine?: (text: string) => boolean;
  locale: ReadingLocale;
}
export interface ParsedNote { note: SceneNote | null; problems: string[]; /** Marks left out. */ dropped: number; leaked: string[] }

const ABOUT_TEXT = /(?<!\p{L})(escenas?|cap[ií]tulos?|p[aá]rrafos?|textos?|descripci[oó]n(?:es)?|di[aá]logos?|novela|libro|historia|frases?|autora?|escritora?|narradora?|scenes?|chapters?|paragraphs?|text|descriptions?|dialogue|novel|book|story|sentences?|author|writer|narrator)(?!\p{L})/iu;
const OUGHT = /(?<!\p{L})(deber[ií]an?|habr[ií]a que|convendr[ií]a|har[ií]a falta|(?:ser|estar|quedar|funcionar)[ií]a mejor|mejorar[ií]a|ganar[ií]a (?:con|si)|podr[ií]a (?:ser m[aá]s|mejorar|estar m[aá]s)|should|ought to|needs? to|would (?:be better|benefit|work better)|could (?:be|use))(?!\p{L})/iu;
const EDIT = /(?<!\p{L})((?:yo|l[aeo]s?) (?:quitar|cortar|recortar|cambiar|a[ñn]adir|reescribir|acortar|alargar|adelantar|aclarar)[ií]a(?! de)|sugiero|recomiendo|aconsejo|propongo|l[ae]s? (?:falta|sobra)n? (?:algo|un poco|ritmo|contexto|texto|m[aá]s)|I(?:'d|’d| would) (?:cut|change|trim|add|rewrite|suggest|recommend|move|shorten)|I (?:suggest|recommend)|consider (?:cutting|adding|making|moving))(?!\p{L})/iu;
const PRAISE = /(?<!\p{L})(muy bien (?:escrit|contad|llevad|constru|narrad|resuelt)|(?:excelente|magn[ií]fic[oa]|brillante|maravillos[oa]|impecable|estupend[oa]|gran) (?:escena|cap[ií]tulo|descripci[oó]n|di[aá]logo|trabajo|prosa|manejo|forma|uso)|la prosa|el ritmo (?:es|narrativo|funciona)|la ambientaci[oó]n|(?:el autor|la autora|el texto|la escena|el cap[ií]tulo) (?:logra|consigue|maneja|transmite|construye|funciona)|(?:genera|crea|transmite) (?:tensi[oó]n|intriga|inter[eé]s|atm[oó]sfera)|beautifully (?:written|described)|well[- ]written|(?:great|excellent|brilliant|masterful|wonderful) (?:scene|chapter|description|dialogue|writing|job|pacing|use)|the (?:prose|pacing|writing) (?:is|works|flows)|the (?:author|text|scene|chapter) (?:manages|conveys|builds|works|succeeds)|(?:creates|builds) (?:tension|intrigue|atmosphere))/iu;
const MARKS = /(?<!\p{L})\d{1,2}(?:[.,]\d)?\s*(?:\/|sobre|de|out of)\s*(?:10|diez|ten)(?!\p{L}|\d)/iu;

export type NotAReaction = 'advice' | 'praise' | 'mark';
/** Why a text is not what happened to somebody reading. */
export function notAReaction(text: string): NotAReaction | null {
  if (MARKS.test(text)) return 'mark';
  if (EDIT.test(text) || (OUGHT.test(text) && ABOUT_TEXT.test(text))) return 'advice';
  return PRAISE.test(text) ? 'praise' : null;
}

interface Word { word: string; start: number; end: number }
const wordsOf = (text: string): Word[] => Array.from(text.matchAll(/[\p{L}\p{N}]+/gu), (match) => ({ word: foldName(match[0]), start: match.index, end: match.index + match[0].length }));

/** Words copied from a paragraph, as they are in it: whatever the copy did to dashes, quotes or capitals. */
export function findWords(paragraph: string, quote: string): string | null {
  const text = paragraph.normalize('NFC'), here = wordsOf(text), wanted = wordsOf(quote.split(/\[?(?:…|\.\.\.)\]?/).sort((a, b) => b.length - a.length)[0] ?? '').map(({ word }) => word);
  if (!wanted.length) return null;
  let best = 0, at = 0;
  for (let i = 0; i < here.length; i++) for (let j = 0; j < wanted.length; j++) {
    let run = 0;
    while (i + run < here.length && j + run < wanted.length && here[i + run].word === wanted[j + run]) run++;
    if (run > best) { best = run; at = i; }
  }
  if (best < wanted.length && (best < 3 || best < wanted.length * 0.6)) return null;
  return text.slice(here[at].start, here[Math.min(at + best, at + 24) - 1].end);
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const rows = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(record) : []);
const clean = (value: unknown, limit = 240): string => {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().replace(/^["“«](.*)["”»]$/u, '$1').trim() : '';
  return text.length <= limit ? text : `${text.slice(0, limit).replace(/\s+\S*$/, '')}…`;
};
const level = (value: unknown): 1 | 2 | 3 => (value === 3 || value === '3' ? 3 : value === 2 || value === '2' ? 2 : 1);

const SAY = {
  es: {
    json: 'No es un objeto JSON válido.', happened: 'Falta "happened": cuenta en una frase qué ha pasado.', quote: (text: string) => `«${text}» no está en ese párrafo: copia las palabras tal cual.`,
    advice: (text: string) => `«${text}» es un consejo. Di qué te ha pasado a ti.`, praise: (text: string) => `«${text}» es un elogio de crítico. Di qué te ha hecho sentir, o quítalo.`, mark: (text: string) => `«${text}»: aquí no se ponen notas.`, machine: (text: string) => `«${text}» suena a máquina. Dilo como se lo dirías a un amigo.`,
  },
  en: {
    json: 'It is not a valid JSON object.', happened: '"happened" is missing: say in one sentence what happened.', quote: (text: string) => `"${text}" is not in that paragraph: copy the words exactly.`,
    advice: (text: string) => `"${text}" is advice. Say what happened to you.`, praise: (text: string) => `"${text}" is a critic's praise. Say what it made you feel, or leave it out.`, mark: (text: string) => `"${text}": no marks here.`, machine: (text: string) => `"${text}" sounds like a machine. Say it as you would to a friend.`,
  },
} as const;

export function parseNote(raw: string, context: NoteContext): ParsedNote {
  const { seen, recall, slid, leaks, locale } = context, say = SAY[locale];
  let value: unknown;
  try { value = parseJsonFromModel<unknown>(raw); } catch { return { note: null, problems: [say.json], dropped: 0, leaked: [] }; }
  if (!record(value)) return { note: null, problems: [say.json], dropped: 0, leaked: [] };
  const problems: string[] = [], leaked: string[] = [];
  let dropped = 0, marks = 0;

  const fits = (text: string): boolean => {
    if (!text) return false;
    const why = notAReaction(text) ?? (context.machine?.(text) ? 'machine' : null), given = why ? [] : leaks(text);
    if (!why && !given.length) return true;
    dropped++;
    if (why) problems.push(say[why](clean(text, 60))); else leaked.push(...given);
    return false;
  };
  const spot = (row: Record<string, unknown>): Spot | null => {
    const p = Number(row.p), quote = clean(row.quote, 300), named = seen.find(({ index }) => index === p);
    if (!quote) return named ? { paragraph: p, quote: '' } : null;
    for (const paragraph of [...(named ? [named] : []), ...seen.filter((other) => other !== named).sort((a, b) => Math.abs(a.index - p) - Math.abs(b.index - p))]) {
      const words = findWords(paragraph.text, quote);
      if (words) return { paragraph: paragraph.index, quote: words };
    }
    dropped++;
    problems.push(say.quote(clean(quote, 60)));
    return null;
  };
  function mark<T extends Spot & { text: string }>(list: unknown, limit: number, build: (row: Record<string, unknown>, at: Spot, text: string) => T | null): T[] {
    const out: T[] = [];
    for (const row of rows(list)) {
      if (out.length >= limit) break;
      marks++;
      const text = clean(row.text), at = fits(text) ? spot(row) : null, made = at && build(row, at, text);
      if (made && !out.some((other) => other.paragraph === made.paragraph && overlap(topicOf(other.text), topicOf(made.text)) > 0.7)) out.push(made);
    }
    return out;
  }

  const here = seen.map(({ text }) => text).join('\n');
  const known = [...recall.people.map(({ name }) => name), ...recall.mixed.flatMap(({ names }) => names), ...recall.forgotten];
  const people: SceneNote['people'] = [];
  for (const row of rows(value.people).slice(0, 10)) {
    const name = clean(row.name, 60), does = clean(row.does, 160);
    if (!name || people.some((other) => sameName(other.name, name)) || leaks(`${name}. ${does}`).length) continue;
    // Somebody the text does not name and they had never met is not in the scene.
    if (/\p{Lu}/u.test(name) && !mentions(here, name) && !known.some((other) => sameName(other, name))) continue;
    people.push({ name, does });
  }
  let n = 0;
  const own = (kind: string) => `${kind}${n++}`;
  const felt = mark(value.felt, 6, (row, at, text) => ({ ...at, id: own('f'), tone: TONES.includes(row.tone as Tone) ? row.tone as Tone : 'liked', text }));
  const lost = mark(value.lost, 4, (_row, at, text) => ({ ...at, id: own('l'), text }));
  const doubts = mark(value.doubts, 3, (row, at, text) => { const who = clean(row.who, 60); return who ? { ...at, id: own('d'), who, text } : null; });
  const pending = [...recall.questions, ...recall.guesses];
  const settled: SceneNote['settled'] = [];
  for (const row of rows(value.settled)) {
    const ref = clean(row.id, 12).toLowerCase(), had = pending.find(({ id }) => id === ref), at = had && spot({ ...row, quote: row.quote ?? '' });
    if (!had || !at || settled.some((other) => other.ref === ref)) continue;
    settled.push({ ...at, ref, how: ref.startsWith('q') ? 'answered' : row.how === 'wrong' ? 'wrong' : 'right' });
  }
  const open = pending.filter(({ id }) => !settled.some(({ ref }) => ref === id)).map(({ text }) => ({ text: foldName(text), topic: topicOf(text) }));
  // What they were already wondering is not wondered twice.
  const fresh = (text: string) => !open.some((row) => row.text === foldName(text) || (row.topic.size > 1 && overlap(row.topic, topicOf(text)) > 0.75));
  const guesses = mark(value.guesses, 3, (row, at, text) => fresh(text) ? { ...at, id: context.nextId('g'), text, sure: level(row.sure) } : null);
  const questions = mark(value.questions, 4, (_row, at, text) => fresh(text) ? { ...at, id: context.nextId('q'), text } : null);

  const first = seen[0]?.index ?? 0, last = seen.at(-1)?.index ?? 0;
  const skipped: Skipped[] = slid.map((row) => ({ ...row }));
  for (const row of rows(value.skipped).slice(0, 4)) {
    const from = Math.max(first, Math.round(Number(row.from))), to = Math.min(last, Math.round(Number(row.to ?? row.from))), text = clean(row.text, 160);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 12 || (text && !fits(text))) continue;
    const same = skipped.find((other) => other.from <= to && from <= other.to);
    if (same) { if (!same.text) same.text = text; } else skipped.push({ from, to, text, by: 'taste' });
  }
  const kept: SceneNote['kept'] = [];
  for (const row of rows(value.kept).slice(0, 6)) {
    const text = clean(row.text, 200), about = clean(row.about, 60);
    if (text && !notAReaction(text) && !leaks(`${about}. ${text}`).length) kept.push({ text, ...(about ? { about } : {}), weight: level(row.weight) });
  }
  const happened = clean(value.happened, 300), why = clean(value.why, 200);
  if (!happened) problems.unshift(say.happened);
  const told = happened && !leaks(happened).length ? happened : '';
  return {
    note: told ? {
      happened: told, people, felt, lost, doubts, guesses, questions, settled, skipped: skipped.sort((a, b) => a.from - b.from), kept,
      pull: PULLS.includes(value.pull as Pull) ? value.pull as Pull : 'goes', why: why && !notAReaction(why) && !leaks(why).length ? why : '',
    } : null,
    // Worth asking again only when little of it stands.
    problems: !told || (dropped >= 2 && dropped * 2 > marks) ? [...new Set(problems)].slice(0, 6) : [], dropped, leaked,
  };
}

/** The shape for servers that can hold the model to it. */
export const NOTE_SCHEMA: Record<string, unknown> = (() => {
  const text = { type: 'string' }, number = { type: 'integer' };
  const list = (properties: Record<string, unknown>) => ({ type: 'array', items: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } });
  const at = { p: number, quote: text };
  const properties = {
    happened: text, people: list({ name: text, does: text }), felt: list({ ...at, tone: { type: 'string', enum: TONES }, text }), lost: list({ ...at, text }), doubts: list({ who: text, ...at, text }),
    guesses: list({ ...at, text, sure: number }), questions: list({ ...at, text }), settled: list({ id: text, how: { type: 'string', enum: ['right', 'wrong', 'answered'] }, ...at }),
    skipped: list({ from: number, to: number, text }), kept: list({ text, about: text, weight: number }), pull: { type: 'string', enum: PULLS }, why: text,
  };
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
})();
