// One chapter ready to be read: its script, who is in it and who reads each one.
// The panel, the player and the AI bridge all build it here.
import { foldText, readChapter, type DialogueLine, type ReadParagraph, type VoiceCharacter } from '@/engines/writings/voice/dialogue';
import { readManuscriptText } from '@/engines/writings/voice/manuscriptText';
import { buildScript, type ReadingSegment } from '@/engines/writings/voice/script';
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import { cardGender, voiceCharacters } from '@/services/voice/report';
import type { CodexEntry, Project, Writing } from '@/types';
import { fetchVoices, suggestCast, type SpokenLine } from './boltagon';
import { FALLBACK_NARRATOR, STRANGER_VOICE, type CastSuggestion, type ReadingCast, type ReadingSettings, type VoiceChoice } from './types';

export interface ChapterReading {
  writingId: string;
  title: string;
  lang: 'es-ES' | 'en-GB';
  characters: VoiceCharacter[];
  names: Record<string, string>;
  paragraphs: ReadParagraph[];
  lines: DialogueLine[];
  script: ReadingSegment[];
  /** Paragraphs written as dialogue, whatever the author says of them: these can be corrected. */
  dialogue: ReadonlySet<number>;
  /** Paragraphs somebody says now. */
  lineParagraphs: ReadonlySet<number>;
  speakerOf: (paragraph: number) => string | null;
  narratorId?: string;
}

const ENGLISH = new Set('the and was she his her with that they were have this from not you had for but what said'.split(' '));
const SPANISH = new Set('que los las una por con para del como pero más sus era había dijo está cuando muy sin'.split(' '));
/** The language the chapter is written in, by its commonest words. */
export function languageOf(text: string, fallback: 'es' | 'en'): 'es' | 'en' {
  let es = 0, en = 0;
  for (const word of text.slice(0, 6000).toLowerCase().match(/\p{L}+/gu) ?? []) { if (SPANISH.has(word)) es++; if (ENGLISH.has(word)) en++; }
  return es === en ? fallback : es > en ? 'es' : 'en';
}

export function readForVoices(writing: Pick<Writing, 'id' | 'title' | 'content' | 'chapter' | 'speakers' | 'narratorId'>, codex: readonly CodexEntry[], settings: ReadingSettings = {}, fallback: 'es' | 'en' = 'es'): ChapterReading {
  const characters = voiceCharacters(codex);
  const read = readManuscriptText(writing.content);
  const narratorId = [writing.narratorId, settings.narratorId].find((id) => id && characters.some((c) => c.id === id));
  const paragraphs = readChapter({ writingId: writing.id, chapter: writing.chapter ?? null, title: writing.title, ...read, marks: writing.speakers, ...(narratorId ? { narratorId } : {}) }, characters);
  const locale = languageOf(read.text, fallback);
  const speakers = new Map(paragraphs.flatMap(({ index, line }) => line ? [[index, line.speakerId] as const] : []));
  return {
    dialogue: new Set([...speakers.keys(), ...(writing.speakers?.some((mark) => mark.speakerId === null)
      ? readChapter({ writingId: writing.id, chapter: null, title: '', ...read }, []).flatMap(({ index, line }) => line ? [index] : []) : [])]),
    lineParagraphs: new Set(speakers.keys()), speakerOf: (paragraph) => speakers.get(paragraph) ?? null,
    writingId: writing.id, title: writing.title, lang: locale === 'en' ? 'en-GB' : 'es-ES', characters, names: Object.fromEntries(characters.map((c) => [c.id, c.name])), paragraphs,
    lines: paragraphs.flatMap(({ line }) => line ? [line] : []),
    script: buildScript(writing.id, paragraphs, { locale, breaks: read.breaks, skipTags: settings.skipTags }),
    ...(narratorId ? { narratorId } : {}),
  };
}

const AGE_FIELD = /^(age|edad|anos|years)$/, GENDER_FIELD = /^(gender|genero|sex|sexo)$/, SPOKEN_FIELD = /^(pronunciation|pronunciacion|se pronuncia)$/;

/** What Boltagon needs to propose a voice: the card in the author's words, nothing else of the project. */
export function castRow(entry: CodexEntry, lines: number, voice?: string) {
  const field = (pattern: RegExp) => Object.entries(entry.fields ?? {}).find(([key, value]) => pattern.test(foldText(key.trim())) && value.trim())?.[1].trim().slice(0, 200);
  const about = [...Object.entries(entry.fields ?? {}).filter(([key, value]) => !AGE_FIELD.test(foldText(key)) && !GENDER_FIELD.test(foldText(key)) && !/alias/i.test(key) && value.trim()).map(([, value]) => value.trim()),
    entry.voice?.description ?? '', htmlToText(entry.content)].join(' ').replace(/\s+/g, ' ').trim().slice(0, 4000);
  const age = field(AGE_FIELD), gender = field(GENDER_FIELD) ?? { feminine: 'mujer', masculine: 'hombre', neutral: undefined }[cardGender(entry) ?? 'neutral'];
  return { id: entry.id, name: entry.title.slice(0, 200) || entry.id, lines, ...(age ? { age } : {}), ...(gender ? { gender } : {}), ...(about ? { about } : {}), ...(voice ? { voice } : {}) };
}

/** How invented names are said, from a «Pronunciación» field on any card. */
export function pronunciations(codex: readonly CodexEntry[]): Record<string, string> | undefined {
  const rows = codex.flatMap((entry) => Object.entries(entry.fields ?? {}).filter(([key, value]) => SPOKEN_FIELD.test(foldText(key.trim())) && value.trim() && entry.title.trim())
    .map(([, value]) => [entry.title.trim(), value.trim().slice(0, 200)] as const)).slice(0, 500);
  return rows.length ? Object.fromEntries(rows) : undefined;
}

/** How many sentences each character says in a chapter. */
export function sentencesBySpeaker(script: readonly ReadingSegment[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const { speakerId } of script) if (speakerId) out.set(speakerId, (out.get(speakerId) ?? 0) + 1);
  return out;
}

/** The voices kept on the cards, and a proposal for whoever speaks here and has none. */
export async function castFor(reading: ChapterReading, codex: readonly CodexEntry[], settings: ReadingSettings = {}): Promise<ReadingCast> {
  const speaking = sentencesBySpeaker(reading.script);
  if (reading.narratorId && !speaking.has(reading.narratorId)) speaking.set(reading.narratorId, 1);
  const cards = codex.filter((entry) => speaking.has(entry.id)).sort((a, b) => a.title.localeCompare(b.title));
  // A card may keep a voice that is no longer there: it is proposed again.
  const there = new Set((await fetchVoices()).voices.map(({ id }) => id));
  const own = (choice?: VoiceChoice) => (choice && there.has(choice.voice) ? choice : undefined);
  const byId: ReadingCast['byId'] = Object.fromEntries(cards.flatMap((entry) => own(entry.readingVoice) ? [[entry.id, entry.readingVoice!]] : []));
  let narrator = own(settings.narrator), narratorProposed = false;
  if (cards.some((entry) => !byId[entry.id]) || (!narrator && !reading.narratorId)) {
    const answer = await suggestCast(cards.map((entry) => castRow(entry, speaking.get(entry.id) ?? 0, byId[entry.id]?.voice)), narrator?.voice);
    for (const row of answer.cast) if (!byId[row.id]) byId[row.id] = { voice: row.voice, proposed: true, reasons: row.reasons as CastSuggestion['reasons'] };
    if (!narrator) { narrator = { voice: answer.narrator }; narratorProposed = true; }
  }
  if (reading.narratorId && byId[reading.narratorId]) return { narrator: byId[reading.narratorId], narratorProposed: false, byId };
  return { narrator: narrator ?? { voice: FALLBACK_NARRATOR }, narratorProposed, byId };
}

/** The voice of one sentence. */
export function choiceFor(segment: Pick<ReadingSegment, 'kind' | 'speakerId'>, cast: ReadingCast): VoiceChoice {
  if (segment.kind === 'narration') return cast.narrator;
  return (segment.speakerId ? cast.byId[segment.speakerId] : undefined) ?? { voice: STRANGER_VOICE };
}

export function spokenLine(segment: ReadingSegment, reading: Pick<ChapterReading, 'lang' | 'names'>, cast: ReadingCast): SpokenLine {
  const choice = choiceFor(segment, cast);
  return {
    text: segment.text, voice: choice.voice, lang: reading.lang, ...(choice.speed ? { speed: choice.speed } : {}), ...(segment.delivery !== 'neutral' ? { delivery: segment.delivery } : {}),
    key: segment.id,
  };
}

/** The whole chapter for an export: its title, every sentence with its pause, and a mark per scene. */
export function exportLines(reading: ChapterReading, cast: ReadingCast, sceneName: (n: number) => string): SpokenLine[] {
  let scene = 0;
  const title = /[\p{L}\p{N}]/u.test(reading.title) ? [{ text: reading.title, voice: cast.narrator.voice, lang: reading.lang, key: 'title', pause_ms: 900, mark: reading.title } satisfies SpokenLine] : [];
  return [...title, ...reading.script.map((segment) => {
    if (segment.scene) scene++;
    const speaker = segment.speakerId ? reading.names[segment.speakerId] : segment.unknownName;
    return { ...spokenLine(segment, reading, cast), pause_ms: segment.pauseMs, ...(speaker ? { speaker } : {}), ...(segment.scene && (scene > 1 || !title.length) ? { mark: sceneName(scene) } : {}) };
  })];
}

export type { Project };
