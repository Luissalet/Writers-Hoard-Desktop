// What each character brings to the rehearsal: their card as they know it
// themselves, how they have spoken so far and what they have lived up to the
// page. What comes later in the book, and what goes on inside the others, stays
// with the author.
import { db } from '@/db';
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import { baseTraits, cardLanguage, traitsAt, type TraitContext, type TraitRow } from '@/engines/codex/traits/model';
import type { StoryPoint } from '@/engines/codex/traits/types';
import type { Relationship } from '@/engines/relationships/types';
import { mindsOf, withoutMinds } from '@/engines/writings/rehearsal/engine';
import { styleOf, tellerOf } from '@/engines/writings/rehearsal/style';
import { fold, jaccard, meaning, namedAt, sentences, shortName, wordsIn } from '@/engines/writings/rehearsal/text';
import type { Lang, Memory, Role, Setup, Speech, Spot, Teller } from '@/engines/writings/rehearsal/types';
import { splitParagraph, type DialogueLine } from '@/engines/writings/voice/dialogue';
import { readManuscriptText } from '@/engines/writings/voice/manuscriptText';
import type { VoiceProfile } from '@/engines/writings/voice/profile';
import { readPersonCard } from '@/engines/play/card';
import { traitContextFrom } from '@/services/cardTraits/store';
import { isAliasField, readAliases } from '@/services/codexReference/aliases';
import { buildKnowledgeReport, characterKnowledge, type KnowledgeReport } from '@/services/continuity/knowledgeReport';
import { languageOf } from '@/services/reading/chapter';
import { bookChapters, leakGuard, readBook, type LeakGuard } from '@/services/upTo';
import { readVoiceInputs, readVoices, type VoiceReport } from '@/services/voice/report';
import { listEraRows } from '@/services/worldEras/store';
import type { CodexEntry, Writing } from '@/types';

const AUTHOR_FIELD = /(?:^|\s)(?:arcos?|arc|funcion|papel en|rol en|temas?|theme|finale?s?|ending|destino|fate|spoilers?|giros?|twist|notas?|notes?|inspiracion|inspiration|actor|actriz|actress|referencias?|references?|pronunciacion|pronunciation|muerte|death|simbolo|symbol|pendiente|to ?do)(?:\s|$)/;
const SECRET_FIELD = /secret|ocult|escond|hidden|hides/;
const SPEECH_FIELD = /^(?:voz|voice|habla|speech|diccion|diction|(?:la )?(?:forma|manera) de hablar|como habla|how (?:he|she|they) (?:speaks?|talks?)|muletillas?|catchphrases?)$/;
/** The card talking to the author about what the character has not lived or does not know. */
const NOT_THEIRS = /(?:no|nunca|aun no|todavia no) (?:lo |la |se )?(?:sabe|sabra|sospecha|imagina|recuerda|entera)|sin saberlo|ignora (?:que|su|quien|lo)|desconoce|(?:does(?:n.t| not)|never) (?:yet )?(?:knows?|suspects?|remembers?)|unaware|without knowing|(?:el|al) lector|the reader|mas adelante|later (?:in|on)|al final (?:de|del)|(?:acabara|terminara|morira|descubrira|sabra|perdera|matara|traicionara|volvera)(?!\p{L})|(?:will|is going to) (?:die|end up|learn|discover|find out|betray|lose|kill)|en el capitulo \d|in chapter \d/u;
/** Told by the narrator behind somebody's back. */
const BEHIND = /no (?:lo |la |le |se )?(?:vio|vieron|oyo|oyeron|noto|notaron|dio cuenta|dieron cuenta|reparo)|sin que (?:nadie|\p{L}+) (?:lo |la |le |se )?(?:viera|viese|notara|notase|oyera|supiera|diera cuenta)|a espaldas de|a escondidas|(?:did(?:n.t| not)|never) (?:see|hear|notice)|without (?:\p{L}+ )?(?:noticing|seeing|knowing)|behind (?:his|her|their|\p{L}+) back/u;

export interface BriefSource {
  projectId: string;
  eraId?: string;
  writings: Writing[];
  codex: CodexEntry[];
  relationships: Relationship[];
  voice: Pick<VoiceReport, 'lines' | 'profiles'>;
  knowledge: KnowledgeReport;
  guard: LeakGuard | null;
  /** The story's chapters, for what a card says at each one. */
  traits?: TraitContext;
  /** Reading order of the chapters. */
  order: Map<string, number>;
  /** Who says “I” in each chapter told in the first person, by chapter. */
  tellers: Readonly<Record<string, string>>;
  /** Lines the author put right in other rehearsals, with the page they were for. */
  corrected: Array<{ characterId: string; writingId: string; paragraph: number; lines: NonNullable<Speech['corrected']> }>;
  narratorId?: string;
}

/** Everything a rehearsal starts from. `live` is the chapter as it is in the editor, still unsaved. */
export async function readBrief(projectId: string, eraId?: string, options: { live?: { writingId: string; content: string }; /** Who says “I” in a chapter, when the author has just said it. */ narrator?: { writingId: string; id: string } } = {}): Promise<BriefSource> {
  const scope = { projectId, eraId }, { live } = options;
  const [project, rows, codex, relationships, inputs, rehearsals] = await Promise.all([
    db.projects.get(projectId),
    eraId ? listEraRows<Writing>(scope, 'writings') : db.writings.where('projectId').equals(projectId).toArray(),
    eraId ? listEraRows<CodexEntry>(scope, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(),
    // An era has no relationships of its own: those of the project hold in all of them.
    db.relationships.where('projectId').equals(projectId).toArray(),
    readVoiceInputs(projectId, eraId), db.rehearsals.where('projectId').equals(projectId).toArray(),
  ]);
  const chaptersAsTheyAre = live ? rows.map((row) => row.id === live.writingId ? { ...row, content: live.content } : row) : rows;
  // In a book told in the first person, whoever tells it has been in every page of it and nobody names them.
  const declared = project?.readingCast?.narratorId, tellers = tellersOf(chaptersAsTheyAre, castOf({ codex }), options.narrator, declared), told = <T extends Pick<Writing, 'id' | 'narratorId'>>(row: T): T => tellers[row.id] ? { ...row, narratorId: tellers[row.id] } : row;
  const writings = chaptersAsTheyAre.map(told), voice = readVoices({ ...inputs, writings: inputs.writings.map(told) }), knowledge = await buildKnowledgeReport(projectId, eraId, live, tellers);
  const chapters = bookChapters(writings), book = readBook(chapters), traits = await traitContextFrom(writings, scope);
  return {
    projectId, ...(eraId ? { eraId } : {}), writings, codex, relationships, voice, knowledge, guard: book.scenes.length ? leakGuard(book) : null, traits,
    order: new Map(chapters.map(({ writingId }, index) => [writingId, index])), tellers, narratorId: declared,
    corrected: rehearsals.sort((a, b) => a.updatedAt - b.updatedAt).flatMap(({ setup, corrections, writingId, spot }) => setup.roles.flatMap(({ id, characterId }) => characterId && corrections?.[id]?.length ? [{ characterId, writingId, paragraph: spot.paragraph, lines: corrections[id] }] : [])),
  };
}

/** Who says “I” in each chapter told in the first person: as the chapter or the book has it, or whoever the others call by a name the narration never uses. */
export function tellersOf(writings: readonly Writing[], cast: readonly CodexEntry[], chosen?: { writingId: string; id: string }, declared?: string): Record<string, string> {
  const first = writings.filter(({ content }) => { const text = htmlToText(content); return tellerOf(text, languageOf(text, 'es')).person === 'first'; });
  if (!first.length) return {};
  const known = declared ?? chosen?.id, votes = new Map<string, number>();
  if (!known) for (const { content } of first) {
    const { narration, called } = heardIn(htmlToText(content)), told = fold(narration);
    for (const entry of cast) if (!namesOf(entry).some((name) => namedAt(told, name).length)) votes.set(entry.id, (votes.get(entry.id) ?? 0) + called.filter((call) => isCalled(call, entry)).length);
    else votes.set(entry.id, -Infinity);
  }
  const [best, second] = [...votes].filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]), guess = known ?? (best && (!second || best[1] > second[1]) ? best[0] : undefined);
  return Object.fromEntries(first.flatMap(({ id, narratorId }) => { const who = chosen?.writingId === id ? chosen.id : narratorId ?? guess; return who ? [[id, who]] : []; }));
}

export const castOf = (source: Pick<BriefSource, 'codex'>): CodexEntry[] => source.codex.filter(({ type }) => type === 'character').sort((a, b) => a.title.localeCompare(b.title));

/** The card as it stands at a page: what the story has changed by then is in it, what it changes later is not. */
export function cardAt(entry: CodexEntry, point: StoryPoint, context: TraitContext | undefined): CodexEntry {
  if (!context || !context.moments.some(({ writingId }) => writingId === point.writingId)) return entry;
  const lang = cardLanguage(entry), key = ({ part, trait }: Pick<TraitRow, 'part' | 'trait'>) => `${part}:${fold(trait)}`;
  const base = baseTraits(entry, lang), now = traitsAt(entry, point, { ...context, lang }), values = new Map(now.map((row) => [key(row), row.value]));
  const moved = base.filter((row) => values.get(key(row)) !== row.value), known = new Set(base.map(key)), fresh = now.filter((row) => !known.has(key(row)));
  if (!moved.length && !fresh.length) return entry;
  // A field that tells several things at once («Aspecto») is told again piece by piece.
  const retold = new Set(moved.flatMap(({ field }) => field ? [field] : [])), fields = Object.fromEntries(Object.entries(entry.fields ?? {}).filter(([name]) => !retold.has(name)));
  for (const row of [...now.filter((row) => known.has(key(row)) && (row.change || (row.field && retold.has(row.field)))), ...fresh]) fields[row.trait] = row.value;
  const spoken = moved.some(({ part, field }) => part === 'voice' && !field);
  return { ...entry, fields, ...(spoken && entry.voice ? { voice: { ...entry.voice, description: '' } } : {}) };
}

export interface OwnView { self: string; speech: string; secrets: string[]; /** Sentences of the card the character is not told. */ kept: string[] }

/** The card as its character could tell it. */
export function ownView(entry: Pick<CodexEntry, 'title' | 'fields' | 'content'>, later: (sentence: string) => boolean = () => false): OwnView {
  const rows: string[] = [], secrets: string[] = [], kept: string[] = [];
  let speech = '';
  const mine = (text: string) => { const no = NOT_THEIRS.test(fold(text)) || later(text); if (no) kept.push(text); return !no; };
  for (const [key, raw] of Object.entries(entry.fields ?? {})) {
    const value = raw.replace(/\s+/g, ' ').trim(), name = fold(key).trim();
    if (!value || isAliasField(key)) continue;
    if (AUTHOR_FIELD.test(name)) { kept.push(`${key}: ${value}`); continue; }
    if (SPEECH_FIELD.test(name)) { speech = [speech, value].filter(Boolean).join(' '); continue; }
    if (!mine(value)) continue;
    if (SECRET_FIELD.test(name)) secrets.push(value); else rows.push(`${key}: ${value}`);
  }
  const story = htmlToText(entry.content).split(/\n+/).map((paragraph) => sentences(paragraph).filter(mine).join(' ')).filter(Boolean);
  return { self: [rows.map((row) => /[.!?…]$/.test(row) ? row : `${row}.`).join(' '), ...story].filter(Boolean).join('\n').slice(0, 1800), speech, secrets, kept };
}

/** A dozen lines that show how somebody talks: from all along the book, none like another, the telling ones first. */
export function speechSamples(lines: readonly DialogueLine[], profile: Pick<VoiceProfile, 'catchphrases' | 'distinctive'> | undefined, count = 12): string[] {
  const telling = [...(profile?.catchphrases ?? []).map(({ phrase }) => fold(phrase)), ...(profile?.distinctive ?? []).slice(0, 12).map(({ word }) => fold(word))];
  const rows = lines.map((line, index) => {
    const words = wordsIn(line.text).length, folded = fold(line.text);
    return { text: line.text.trim(), index, words, score: (words >= 3 && words <= 22 ? 1 : 0) + Math.min(2, telling.filter((term) => folded.includes(term)).length) * 0.6 + 0.5 * index / Math.max(1, lines.length) };
  }).filter(({ words }) => words >= 1 && words <= 45).sort((a, b) => b.score - a.score);
  const out: typeof rows = [];
  for (const row of rows) {
    if (out.length >= count) break;
    const stems = meaning(row.text);
    if (out.some((other) => other.text === row.text || (stems.length && jaccard(stems, meaning(other.text)) > 0.5))) continue;
    // Short answers say a lot about a voice, but a handful is enough.
    if (row.words < 3 && out.filter(({ words }) => words < 3).length >= 3) continue;
    out.push(row);
  }
  return out.sort((a, b) => a.index - b.index).map(({ text }) => text);
}

const TALK = { lines: 10, words: 170 };
/** The stretch of the book that best shows how somebody answers: enough lines of theirs, with whoever is in this scene if there is one, the latest first. */
export function talkOf(lines: readonly DialogueLine[], own: string, present: ReadonlySet<string>, nameOf: (id: string) => string | undefined): NonNullable<Speech['exchange']> {
  const runs: DialogueLine[][] = [];
  for (const line of lines) { const run = runs.at(-1), last = run?.at(-1); if (run && last && last.writingId === line.writingId && line.paragraph - last.paragraph <= 2) run.push(line); else runs.push([line]); }
  let best: DialogueLine[] = [], most = 0;
  runs.forEach((run, at) => run.forEach((_, from) => {
    const cut: DialogueLine[] = [];
    let words = 0;
    for (const line of run.slice(from, from + TALK.lines)) { words += wordsIn(line.text).length; if (words > TALK.words) break; cut.push(line); }
    const theirs = cut.filter(({ speakerId }) => speakerId === own).length;
    if (theirs < 2 || cut.length < 4 || theirs === cut.length || cut.filter(({ speakerId }) => speakerId).length < cut.length * 0.7) return;
    const score = theirs + cut.length / 2 + (cut.some(({ speakerId }) => speakerId && speakerId !== own && present.has(speakerId)) ? 2 : 0) + at / runs.length;
    if (score > most) { most = score; best = cut; }
  }));
  return best.map(({ speakerId, text }) => speakerId === own ? { text: text.trim() } : { by: (speakerId && nameOf(speakerId)) || '', text: text.trim() });
}

const before = (source: BriefSource, at: Spot & { writingId: string }, row: { writingId?: string; paragraph: number }): boolean => {
  if (!row.writingId) return false;
  if (row.writingId === at.writingId) return row.paragraph <= at.paragraph;
  const here = source.order.get(at.writingId), there = source.order.get(row.writingId);
  // A chapter still without a number comes after the whole book.
  return there !== undefined && (here === undefined || there < here);
};

export interface Dossier { role: Role; kept: string[]; secrets: string[]; lines: number }

/** One character's file at a page of the book. */
export function dossierOf(source: BriefSource, card: CodexEntry, cast: readonly CodexEntry[], at: Spot & { writingId: string }, opening: string, lang: Lang): Dossier {
  const later = (sentence: string) => { if (!source.guard || !source.order.has(at.writingId)) return false; try { return source.guard.leaks(sentence, { writingId: at.writingId, paragraph: at.paragraph }).some(({ kind, certain }) => kind === 'phrase' && certain); } catch { return false; } };
  const entry = cardAt(card, { writingId: at.writingId, paragraph: at.paragraph }, source.traits), view = ownView(entry, later), profile = source.voice.profiles.find(({ characterId }) => characterId === entry.id);
  const lines = source.voice.lines.filter((line) => line.speakerId === entry.id && !line.thought && line.confidence >= 0.6 && before(source, at, line));
  const heard = source.voice.lines.filter((line) => !line.thought && before(source, at, line) && !opening.includes(line.quote.slice(0, 60)))
    .sort((a, b) => (source.order.get(a.writingId!) ?? 0) - (source.order.get(b.writingId!) ?? 0) || a.paragraph - b.paragraph);
  const exchange = talkOf(heard, entry.id, new Set(cast.map(({ id }) => id)), (id) => source.codex.find((row) => row.id === id)?.title);
  const speech: Speech = {
    description: entry.voice?.description || view.speech, samples: speechSamples(lines, profile), ...(exchange.length ? { exchange } : {}),
    ...(profile && lines.length >= 3 ? { mean: profile.sentenceMean, spread: profile.sentenceSd } : {}),
    ...(lines.length >= 8 ? { replies: Array.from({ length: Math.min(40, lines.length) }, (_, k, step = Math.max(1, lines.length / 40)) => wordsIn(lines[Math.floor(k * step)].text).length).filter(Boolean) } : {}),
    ...(lang === 'es' && profile && ['tu', 'usted', 'vos'].includes(String(profile.addressForm)) ? { address: String(profile.addressForm) === 'tu' ? 'tú' as const : String(profile.addressForm) as 'usted' | 'vos' } : {}),
    habits: (profile?.catchphrases ?? []).filter(({ count, phrase }) => count >= 3 && phrase.split(' ').length <= 5 && !source.codex.some((row) => row.type === 'character' && isCalled(wordsIn(phrase), row))).slice(0, 4).map(({ phrase }) => phrase),
  };
  // What the author has taught them in other scenes, none of a later page.
  const corrected = source.corrected.filter((row) => row.characterId === entry.id && before(source, at, row)).flatMap(({ lines }) => lines).slice(-6);
  if (corrected.length) speech.corrected = corrected;
  const others = cast.filter(({ id }) => id !== entry.id);
  return {
    kept: view.kept, secrets: view.secrets, lines: lines.length,
    role: {
      id: entry.id, characterId: entry.id, name: entry.title, self: view.self, speech, memory: memoriesOf(source, entry, others, at, opening, lang),
      regards: Object.fromEntries(others.flatMap((other) => { const text = regardOf(source, entry, other); return text ? [[other.id, text]] : []; })),
      wants: '', hides: '', saw: '',
    },
  };
}

/** What one thinks of another, from the card and from the table of relationships. */
export function regardOf({ relationships }: Pick<BriefSource, 'relationships'>, entry: Pick<CodexEntry, 'id' | 'relations'>, other: Pick<CodexEntry, 'id'>): string {
  const rows = (entry.relations ?? []).filter(({ targetId }) => targetId === other.id).map(({ type, description }) => description?.trim() || type.replace(/[_-]+/g, ' '));
  for (const row of relationships) {
    const mine = row.entityAId === entry.id && row.entityBId === other.id, theirs = row.entityBId === entry.id && row.entityAId === other.id;
    if (mine || (theirs && !row.directional)) rows.push([row.label.trim(), ...sentences(row.notes ?? '').slice(0, 2)].filter(Boolean).join('. '));
  }
  return [...new Set(rows)].filter((row) => row && !NOT_THEIRS.test(fold(row))).join('. ').slice(0, 360);
}

const MEMORIES = 20;
/** What they have seen, heard and said up to the page: what touches this scene first, then the latest. */
function memoriesOf(source: BriefSource, entry: CodexEntry, others: readonly CodexEntry[], at: Spot & { writingId: string }, opening: string, lang: Lang): Memory[] {
  const known = source.order.has(at.writingId) || source.knowledge.chapters[at.writingId];
  if (!known) return [];
  const view = characterKnowledge(source.knowledge, entry.id, { writingId: at.writingId, paragraph: Math.max(0, at.paragraph) }, 90);
  const names = others.map(({ title }) => title), about = new Set([...meaning(opening), ...names.flatMap(meaning)]), inside = meaning(opening);
  const rows = view.knows.flatMap((passage, index) => {
    const self = source.codex.find(({ id }) => id === source.tellers[passage.writingId])?.title;
    // The opening of the scene is told apart, as they saw it.
    if (passage.writingId === at.writingId && opening.includes(passage.quote.slice(0, 60))) return [];
    const plain = passage.how === 'said' || passage.how === 'told' ? passage.quote : unseen(withoutMinds(passage.quote, passage.quote, entry.title, names, lang, self), entry.title);
    const stems = meaning(plain);
    if (stems.length < 2 || jaccard(stems, inside) > 0.8) return [];
    const by = passage.by ? source.knowledge.characters.find(({ id }) => id === passage.by)?.name ?? passage.by : undefined;
    return [{ index, weight: stems.filter((stem) => about.has(stem)).length * 2 + index / view.knows.length, memory: { text: plain.slice(0, 260), how: passage.how, ...(by && by !== entry.title ? { by } : {}), where: source.knowledge.chapters[passage.writingId] ?? '', ...(self && self !== entry.title && passage.how === 'witnessed' ? { teller: self } : {}) } satisfies Memory }];
  });
  const recent = new Set(rows.slice(-6).map(({ index }) => index));
  return [...rows].sort((a, b) => Number(recent.has(b.index)) - Number(recent.has(a.index)) || b.weight - a.weight).slice(0, MEMORIES).sort((a, b) => a.index - b.index).map(({ memory }) => memory);
}

/** Drop what the narrator says happened behind this one's back. */
export function unseen(text: string, own: string): string {
  const mine = fold(shortName(own));
  return sentences(text).filter((sentence) => { const folded = fold(sentence); return !BEHIND.test(folded) || folded.trimStart().replace(/^\P{L}+/u, '').startsWith(mine); }).join(' ');
}

const LONGEST_OPENING = 900;
export interface Opening { text: string; from: number; spot: Spot; before: string; after: string; lang: Lang }

/** The author's words from where the scene opens to the paragraph the improvisation goes on from. */
export function openingAt(html: string, paragraph?: number, fallback: Lang = 'es'): Opening {
  const { text, breaks } = readManuscriptText(html), paragraphs = text.split(/\n+/);
  let at = Math.max(0, Math.min(paragraph ?? paragraphs.length - 1, paragraphs.length - 1));
  while (at > 0 && !paragraphs[at].trim()) at--;
  let from = Math.max(0, ...breaks.filter((index) => index <= at));
  for (let index = at; index > from; index--) if (/^\s*(?:[*·•~#⁂✦]\s*){1,7}$/u.test(paragraphs[index])) { from = index + 1; break; }
  for (let words = 0, index = at; index >= from; index--) { words += wordsIn(paragraphs[index]).length; if (words > LONGEST_OPENING && index < at) { from = index + 1; break; } }
  return {
    text: paragraphs.slice(from, at + 1).join('\n').trim(), from, spot: { paragraph: at, quote: paragraphs[at]?.trim().slice(0, 160) ?? '' },
    before: paragraphs.slice(0, from).join('\n'), after: paragraphs.slice(at + 1, at + 4).join('\n').trim(), lang: languageOf(text, fallback),
  };
}

/** Where the scene goes now that the chapter may have changed: the same words, or the nearest paragraph that is still there. */
export function findSpot(paragraphs: readonly string[], spot: Spot): number {
  const quote = spot.quote.trim(), starts = (index: number) => Boolean(quote) && (paragraphs[index] ?? '').trim().startsWith(quote);
  if (starts(spot.paragraph)) return spot.paragraph;
  const found = paragraphs.map((_, index) => index).filter(starts).sort((a, b) => Math.abs(a - spot.paragraph) - Math.abs(b - spot.paragraph))[0];
  if (found !== undefined) return found;
  const stems = meaning(quote);
  const near = paragraphs.map((text, index) => ({ index, close: stems.length > 2 ? jaccard(stems, meaning(text.slice(0, 220))) : 0 })).sort((a, b) => b.close - a.close)[0];
  return near && near.close >= 0.5 ? near.index : Math.min(spot.paragraph, Math.max(0, paragraphs.length - 1));
}

/** Who is named in the opening, the most named first. */
export function namedIn(text: string, cast: readonly CodexEntry[]): CodexEntry[] {
  const folded = fold(text);
  return cast.map((entry) => ({ entry, times: Math.max(...[entry.title, ...readAliases(entry.fields ?? {})].map((name) => namedAt(folded, name).length)) }))
    .filter(({ times }) => times > 0).sort((a, b) => b.times - a.times).map(({ entry }) => entry);
}

/** Who is in the room in the opening: whoever the narration names or somebody calls. Those only talked about are not, unless there would be nobody to talk to: then they have yet to come. */
export function presentIn(text: string, cast: readonly CodexEntry[], tellerId?: string): Array<{ entry: CodexEntry; away: boolean }> {
  const { narration, called } = heardIn(text), told = fold(narration), named = namedIn(text, cast), teller = cast.find(({ id }) => id === tellerId);
  const here = named.filter((entry) => entry === teller || namesOf(entry).some((name) => namedAt(told, name).length) || called.some((call) => isCalled(call, entry)));
  if (teller && !here.includes(teller)) here.unshift(teller);
  return [...here.map((entry) => ({ entry, away: false })), ...(here.length < 2 ? named.filter((entry) => !here.includes(entry)).slice(0, 2 - here.length).map((entry) => ({ entry, away: here.length > 0 })) : [])];
}

const namesOf = ({ title, fields }: Pick<CodexEntry, 'title' | 'fields'>): string[] => [title, ...readAliases(fields ?? {})];
const isCalled = (call: readonly string[], entry: Pick<CodexEntry, 'title' | 'fields'>): boolean => call.length > 0 && namesOf(entry).some((name) => { const words = wordsIn(name); return call.every((word) => words.includes(word)); });
/** What the narrator tells, apart from what is said, and the names people call each other by in it. */
function heardIn(text: string): { narration: string; called: string[][] } {
  const told: string[] = [], called: string[][] = [];
  for (const paragraph of text.split(/\n+/)) {
    const split = splitParagraph(paragraph.trim());
    told.push(split ? split.narration : paragraph);
    // A name set off by its commas is somebody being spoken to.
    for (const line of split?.speech ?? []) for (const [, name] of line.matchAll(/(?:^|[,.!?¿¡…]\s*)(\p{Lu}[\p{L}' -]{1,40}?)(?=\s*(?:[,.!?…]|$))/gu)) called.push(wordsIn(name));
  }
  return { narration: told.join('\n'), called };
}

/** Who tells it: the chapter's narrator when there is one, or whoever the narration stays closest to. */
export function tellerFor(source: Pick<BriefSource, 'narratorId'>, writing: Pick<Writing, 'narratorId' | 'content'>, opening: string, roles: ReadonlyArray<Pick<Role, 'id' | 'name' | 'characterId'>>, lang: Lang): Teller {
  const chapter = htmlToText(writing.content), how = tellerOf(chapter.length > opening.length ? chapter : opening, lang), id = writing.narratorId ?? source.narratorId;
  const teller = roles.find((role) => role.characterId && role.characterId === id);
  if (teller) return { ...how, roleId: teller.id };
  if (how.person === 'first') return how;
  // Close third: the one whose thoughts the opening tells.
  const inner = roles.map((role) => ({ role, minds: mindsOf(opening, role.name, roles.map(({ name }) => name), lang).length })).sort((a, b) => b.minds - a.minds);
  return { ...how, ...(inner[0]?.minds ? { roleId: inner[0].role.id } : {}) };
}

/** What each one has taken in of the opening when no model is there to say it: the narration, without anybody else's thoughts. */
export function sawWithoutModel(opening: string, role: Pick<Role, 'name'>, others: readonly string[], lang: Lang, self?: string): string {
  const saw = opening.split(/\n+/).map((paragraph) => {
    const split = splitParagraph(paragraph.trim()), own = unseen(withoutMinds(paragraph, opening, role.name, others, lang, self), role.name);
    // What is said is heard whole, whatever the narrator adds beside it.
    return split && own.length < paragraph.trim().length * 0.9 ? `—${split.speech.join(' ').replace(/^[—–-]\s*/, '')}` : own;
  }).filter((text) => text.trim()).join('\n').slice(0, 2400);
  return self && self !== role.name && saw ? `${lang === 'es' ? `(Lo cuenta ${self}: quien dice «yo» es ${self}.)` : `(${self} tells it: “I” is ${self}.)`}\n${saw}` : saw;
}

export interface NarrationPages { pages: string[]; style: ReturnType<typeof styleOf>; before: string; after: string }

/** Pages of the author to narrate like, and what the scene has around it. The scene itself is not among them. */
export function pagesFor(writings: readonly Writing[], writingId: string, opening: Opening): NarrationPages {
  const chapter = writings.find(({ id }) => id === writingId), own = chapter ? htmlToText(chapter.content) : '';
  const others = writings.filter(({ id, content }) => id !== writingId && content).map(({ content }) => htmlToText(content));
  const everything = [own, ...others].join('\n'), pieces: string[] = [];
  const take = (text: string, words: number, from: number) => {
    const paragraphs = text.split(/\n+/).filter((p) => p.trim()), out: string[] = [];
    for (let index = from, count = 0; index < paragraphs.length && count < words; index++) { out.push(paragraphs[index]); count += wordsIn(paragraphs[index]).length; }
    if (out.length) pieces.push(out.join('\n'));
  };
  const earlier = opening.before.split(/\n+/).filter((p) => p.trim());
  if (earlier.length > 6) take(earlier.join('\n'), 420, Math.max(0, Math.round(earlier.length * 0.35)));
  for (const text of others.slice(0, 2)) { const count = text.split(/\n+/).filter((p) => p.trim()).length; if (count > 6) take(text, 320, Math.round(count * 0.4)); }
  if (!pieces.length && opening.text) pieces.push(opening.text);
  return { pages: pieces, style: styleOf(everything.slice(0, 60_000)), before: opening.text.slice(-1800), after: opening.after };
}

/** Somebody who has no card: a waiter, a neighbour. They know what is said of them here and what they have seen of the opening. */
export function strangerOf({ id, name, self }: Pick<Role, 'id' | 'name' | 'self'>, opening: string, others: readonly string[], lang: Lang, teller?: string): Role {
  return { id, name, self, speech: { description: '', samples: [], habits: [] }, memory: [], regards: {}, wants: '', hides: '', saw: sawWithoutModel(opening, { name }, others, lang, teller) };
}

export interface SetupDraft { setup: Setup; opening: Opening; dossiers: Dossier[] }

/** A rehearsal ready to be looked over by its author: who is there, what they know, and nothing decided for them. */
export function draftSetup(source: BriefSource, writingId: string, options: { paragraph?: number; characterIds?: readonly string[]; seed?: number; length?: number; fallback?: Lang }): SetupDraft {
  const writing = source.writings.find(({ id }) => id === writingId);
  if (!writing) throw new Error('writing-missing');
  const opening = openingAt(writing.content, options.paragraph, options.fallback), cast = castOf(source), { lang } = opening;
  // Whoever has died by this page is not in it unless the author says so.
  const alive = (entry: CodexEntry) => !readPersonCard(cardAt(entry, { writingId, paragraph: opening.spot.paragraph }, source.traits), lang).gone;
  const found = options.characterIds ? [] : presentIn(opening.text, cast.filter(alive), source.tellers[writingId]).slice(0, 4), away = new Set(found.filter((row) => row.away).map(({ entry }) => entry.id));
  const chosen = options.characterIds ? options.characterIds.flatMap((id) => cast.find((entry) => entry.id === id) ?? []) : found.map(({ entry }) => entry);
  const dossiers = chosen.map((entry) => dossierOf(source, entry, chosen, { ...opening.spot, writingId }, opening.text, lang));
  const self = cast.find(({ id }) => id === source.tellers[writingId])?.title;
  const roles = dossiers.map(({ role, secrets }) => ({ ...role, ...(away.has(role.id) ? { away: true } : {}), hides: secrets[0]?.slice(0, 200) ?? '', saw: sawWithoutModel(opening.text, role, chosen.filter(({ id }) => id !== role.id).map(({ title }) => title), lang, self) }));
  return {
    opening, dossiers,
    setup: { lang, opening: opening.text, place: '', things: [], roles, teller: tellerFor(source, writing, opening.text, roles, lang), seed: options.seed ?? Math.floor(Math.random() * 1e9), length: options.length ?? 14 },
  };
}
