// The model reads a chapter for what the rules miss: a change told in a way no
// rule foresees. It only proposes, and only what it can point at: a sentence
// that is not in the paragraph it names is thrown away.
import { covered, findingKey, type TraitFinding } from '@/engines/codex/traits/detect';
import { fold } from '@/engines/codex/traits/lexicon';
import type { TraitRow } from '@/engines/codex/traits/model';
import type { TraitPart } from '@/engines/codex/traits/types';
import { bareName, type StoryThing } from '@/engines/codex/traits/things';
import type { ReadParagraph, VoiceCharacter } from '@/engines/writings/voice/dialogue';

const PARTS: readonly TraitPart[] = ['look', 'clothes', 'age', 'voice', 'temper'], THING_PARTS: readonly TraitPart[] = ['look', 'mood', 'layout'];
const SIZE = 9000, CAST = 24;

const SYSTEM = `You read a chapter of a novel for its editor. You get the characters, places and objects, with what their cards say of them at this point, and the numbered paragraphs.
List what the chapter says of how a character IS from here on that their card does not say, or says otherwise: looks, hair, wounds, scars, a missing limb, glasses, clothes they take to wearing, age, how they sound, a lasting change of temper. And the same of a place or an object: burned, rebuilt, abandoned, sunk, broken, painted, a missing piece.
Leave out what passes (tired, blushing, wet, dirty, angry, hoarse for a morning), what is imagined, denied, feared, joked or compared, what somebody wears for one scene, and anything the card already says in other words.
Answer only with a JSON array, empty when there is nothing: [{"id": "id from the list", "part": "look" | "clothes" | "age" | "voice" | "temper" for a character, "look" | "mood" | "layout" for a place or an object, "trait": "one or two words, as a field of the card, in its language", "value": "at most ten words, in the language of the card", "gone": true only if they no longer have it, "p": paragraph number, "quote": "the exact words of the paragraph that say it"}].`;

const plain = (text: string) => fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface ModelInput { writingId: string; paragraphs: readonly ReadParagraph[]; characters: readonly VoiceCharacter[]; things?: readonly StoryThing[]; cardAt: (id: string, paragraph: number) => readonly TraitRow[] }

/** Who and what the chapter names or gives a line to: nothing else can have changed in it. */
function present({ paragraphs, characters, things = [] }: ModelInput): { characters: VoiceCharacter[]; things: StoryThing[] } {
  const text = ` ${plain(paragraphs.map(row => row.text).join(' '))} `, speakers = new Set(paragraphs.map(row => row.line?.speakerId).filter(Boolean));
  const named = (names: readonly string[]) => names.some(name => name.length > 1 && text.includes(` ${plain(name)} `));
  return {
    characters: characters.filter(row => speakers.has(row.id) || named([row.name, row.name.split(' ')[0], ...row.aliases])).slice(0, CAST),
    things: things.filter(row => named([bareName(row.name), bareName(row.name).split(' ')[0], ...row.aliases])).slice(0, CAST),
  };
}

/** The rows the model gives, kept only when the text says them and the card does not. */
export function checkRows(rows: unknown, { writingId, paragraphs, characters, things = [], cardAt }: ModelInput): TraitFinding[] {
  const parts = new Map([...characters.map(row => [row.id, PARTS] as const), ...things.map(row => [row.id, THING_PARTS] as const)]), out = new Map<string, TraitFinding>();
  for (const row of Array.isArray(rows) ? rows as Array<Record<string, unknown>> : []) {
    const at = paragraphs.findIndex(item => item.index === row.p), quote = typeof row.quote === 'string' ? row.quote.trim() : '', trait = typeof row.trait === 'string' ? row.trait.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    const value = row.gone === true ? '' : typeof row.value === 'string' ? row.value.replace(/\s+/g, ' ').trim().replace(/\.$/, '').slice(0, 160) : '', part = row.part as TraitPart;
    if (at < 0 || typeof row.id !== 'string' || !trait || (!value && row.gone !== true) || !parts.get(row.id)?.includes(part)) continue;
    const wanted = plain(quote), text = paragraphs[at].text;
    if (wanted.length < 6 || !plain(text).includes(wanted)) continue;
    const label = trait[0].toUpperCase() + trait.slice(1), card = covered(cardAt(row.id, paragraphs[at].index), { part, es: label, en: label, value });
    if (card.covered) continue;
    const key = findingKey(part, label, value), id = `${row.id}:${key}`, column = Math.max(0, text.indexOf(quote));
    if (!out.has(id)) out.set(id, { id, key, characterId: row.id, writingId, paragraph: paragraphs[at].index, column, quote: text.includes(quote) ? quote : text.slice(0, 280), kind: card.known ? 'differs' : 'missing', part, trait: label, value, known: card.known, confidence: 0.6, by: 'model' });
  }
  return [...out.values()];
}

/** Asks the model the app has set for one chapter, in as many turns as it needs. */
export async function askChapter(input: ModelInput): Promise<TraitFinding[]> {
  const { callAi } = await import('@/services/aiService');
  const { useAiStore } = await import('@/stores/aiStore');
  const cast = present(input);
  if (!cast.characters.length && !cast.things.length) return [];
  const last = input.paragraphs.at(-1)?.index ?? 0;
  const cards = [...cast.characters.map(row => ({ ...row, kind: 'character', parts: PARTS })), ...cast.things.map(row => ({ ...row, parts: THING_PARTS }))].map(row => `${row.id}: ${row.kind}, ${row.name}${row.aliases.length ? ` (${row.aliases.join(', ')})` : ''}. ${input.cardAt(row.id, last).filter(item => row.parts.includes(item.part)).map(item => `${item.trait}: ${item.value}`).join('; ') || 'nothing yet'}`).join('\n');
  const turns: string[] = [''];
  for (const row of input.paragraphs) {
    const line = `[${row.index}] ${row.text}\n`;
    if (turns[turns.length - 1].length + line.length > SIZE && turns[turns.length - 1]) turns.push('');
    turns[turns.length - 1] += line;
  }
  const found = new Map<string, TraitFinding>();
  for (const text of turns) {
    const answer = await callAi(SYSTEM, `Cards:\n${cards}\n\nChapter:\n${text}`, useAiStore.getState().config);
    const body = /\[[\s\S]*\]/.exec(answer.replace(/```(?:json)?/g, ''))?.[0];
    if (!body) throw new Error('The model did not answer with a list.');
    for (const row of checkRows(JSON.parse(body), { ...input, ...cast })) if (!found.has(row.id)) found.set(row.id, row);
  }
  return [...found.values()];
}
