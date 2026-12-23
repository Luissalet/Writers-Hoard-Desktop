// ============================================================================
// From the game back to the novel
// ============================================================================
//
// What was played, told as the author would tell it; what the world has gained
// on the way; and the one idea worth keeping. Nothing is decided here: it all
// comes back as something to be proposed (../take.ts).
import { TAKE } from './schemas';
import { allPeople, placeById } from './state';
import { clip, clock, fold, overlap, pick, words } from './text';
import { ask, PlayError, tidy } from './turn';
import type { Adventure, Llm, Page, Style } from './types';
import { sceneSystem, takeSystem } from './voices';

/** A card of the novel something can be said of. */
export interface TakeCard { id: string; name: string; kind: string; gist: string }
export type FactKind = 'trait' | 'relation' | 'event' | 'card';
export interface TakenFact {
  kind: FactKind;
  text: string;
  /** Where it comes from, in a few words. */
  why: string;
  /** The card it is about. */
  card?: string;
  /** The other end of a relation. */
  other?: string;
  /** For a card that does not exist yet. */
  name?: string;
  type?: 'character' | 'location' | 'item';
}
export interface TakenNews { title: string; facts: TakenFact[]; idea: { title: string; text: string } | null }

const asText = (value: unknown, max: number): string => (typeof value === 'string' && !/^(null|none)$/i.test(value.trim()) ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const TYPES: Record<string, TakenFact['type']> = { character: 'character', person: 'character', personaje: 'character', persona: 'character', location: 'location', place: 'location', lugar: 'location', item: 'item', thing: 'item', objeto: 'item' };
/** A fact of the book does not know it was played. */
const PLAYED = /\b(?:partida|quien juega|jugador|tirada|the game|the player|dice roll)\b/iu;

/** Where a fact comes from, unless it names a page that is not among the ones read. */
const cited = (why: string, pages: ReadonlySet<number>): string => ([...why.matchAll(/\b(?:p[áa]g(?:ina)?s?|pages?|pp?)\.?\s*(\d+)/giu)].some((found) => !pages.has(Number(found[1]))) ? '' : why);

/** The pages as they are told to whoever turns them into something else. */
export function pagesText(a: Adventure, pages: readonly Page[]): string {
  const lang = a.style.lang, name = a.hero.name;
  return pages.map((page) => {
    const place = placeById(a, page.state, page.state.place)?.name ?? '';
    const tried = page.input ? (lang === 'en' ? ` ${name} tries: «${clip(page.input, 200)}»` : ` ${name} intenta: «${clip(page.input, 200)}»`) : '';
    return `[${lang === 'en' ? 'page' : 'página'} ${page.n}. ${clock(page.state.at, lang)}, ${place}]${tried}\n${page.text}`;
  }).join('\n\n');
}

/** How long the scene should run: what was played, without the coming and going. */
export function sceneLength(pages: readonly Page[]): [number, number] {
  const played = pages.reduce((sum, page) => sum + page.text.split(/\s+/).length, 0), wanted = Math.max(140, Math.min(1500, played * 0.75));
  return [Math.round((wanted * 0.8) / 10) * 10, Math.round((wanted * 1.2) / 10) * 10];
}

/** The pages as one scene, in the voice of the novel. */
export async function writeScene(a: Adventure, style: Style, pages: readonly Page[], cards: readonly TakeCard[], llm: Llm, onText?: (soFar: string) => void, signal?: AbortSignal): Promise<string> {
  if (!pages.length) throw new PlayError('empty', 'No pages.');
  const en = style.lang === 'en', [from, to] = sceneLength(pages);
  const user = [
    cards.length ? `${en ? 'WHO AND WHAT APPEARS' : 'QUIÉN Y QUÉ SALE'}\n${cards.map((card) => `- ${card.name}: ${clip(card.gist, 180)}`).join('\n')}` : '',
    `${en ? 'WHAT WAS PLAYED' : 'LO QUE SE JUGÓ'}\n${pagesText(a, pages)}`,
    en ? `Between ${from} and ${to} words.` : `Entre ${from} y ${to} palabras.`,
  ].filter(Boolean).join('\n\n');
  let soFar = '';
  const full = await llm.prose({ name: 'play_scene', system: sceneSystem(a, style), user, maxTokens: Math.min(4000, Math.round(to * 2.2) + 200), temperature: 0.7 }, (piece) => { soFar += piece; onText?.(soFar); }, signal);
  const text = tidy(full || soFar);
  if (!text) throw new PlayError('empty', 'The model wrote nothing.');
  return text;
}

/** What the world has gained, and the idea that came up. */
export async function readNews(a: Adventure, pages: readonly Page[], cards: readonly TakeCard[], llm: Llm, signal?: AbortSignal): Promise<TakenNews> {
  const en = a.style.lang === 'en', last = pages[pages.length - 1];
  if (!last) throw new PlayError('empty', 'No pages.');
  const from = new Set(pages.map((page) => page.n));
  const lies = last.state.said.filter((row) => row.lie && from.has(row.page));
  const fresh = [...last.state.added.people.map((row) => `${row.name}: ${row.look}`), ...last.state.added.things.map((row) => row.name), ...Object.values(last.state.added.details).flat()];
  const user = [
    `${en ? 'CARDS OF THE NOVEL' : 'FICHAS DE LA NOVELA'}\n${cards.map((card) => `- ${card.name} (${card.kind}): ${clip(card.gist, 240)}`).join('\n')}`,
    fresh.length ? `${en ? 'APPEARED WHILE PLAYING' : 'HA SALIDO JUGANDO'}\n${fresh.slice(-16).map((row) => `- ${row}`).join('\n')}` : '',
    lies.length ? `${en ? 'SAID, AND FALSE' : 'DICHO, Y ES MENTIRA'}\n${lies.map((row) => `- ${row.text}`).join('\n')}` : '',
    `${en ? 'PAGES' : 'PÁGINAS'}\n${pagesText(a, pages)}`,
  ].filter(Boolean).join('\n\n');
  const raw = await ask(llm, { name: 'play_take', system: takeSystem(a), user, schema: TAKE, maxTokens: 1200, temperature: 0.4 }, signal);
  const facts: TakenFact[] = [];
  for (const value of Array.isArray(raw.facts) ? raw.facts : []) {
    const row = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    const text = asText(row.text, 320), why = cited(asText(row.why, 160), from), about = pick(cards, asText(row.about, 80)), name = asText(row.name, 80);
    if (!text || PLAYED.test(text) || facts.some((other) => overlap(text, other.text) > 0.75) || lies.some((lie) => overlap(lie.text, text) > 0.7)) continue;
    if (about && overlap(text, about.gist) > 0.8) continue;
    const said = String(row.kind);
    if (said === 'card' || (!about && name)) {
      if (!name || cards.some((card) => fold(card.name) === fold(name))) { if (about) facts.push({ kind: 'trait', text, why, card: about.id }); continue; }
      facts.push({ kind: 'card', text, why, name, type: TYPES[fold(asText(row.type, 20))] ?? 'character' });
    } else if (said === 'relation' && about) {
      const other = pick(cards.filter((card) => card.id !== about.id), asText(row.other, 80));
      facts.push(other ? { kind: 'relation', text, why, card: about.id, other: other.id } : { kind: 'trait', text, why, card: about.id });
    } else if (said === 'event') facts.push({ kind: 'event', text, why, ...(about ? { card: about.id } : {}) });
    else if (about) facts.push({ kind: 'trait', text, why, card: about.id });
    if (facts.length >= 6) break;
  }
  const thought = (raw.idea && typeof raw.idea === 'object' ? raw.idea : {}) as Record<string, unknown>, idea = asText(thought.text, 600);
  return { title: asText(raw.title, 80).replace(/^[«"“]|[»"”.]$/g, '') || clip(words(pages[0].text).slice(0, 4).join(' '), 40), facts, idea: idea ? { title: asText(thought.title, 80), text: idea } : null };
}

/** Whoever and whatever these pages name, of the cards there are. */
export function cardsIn(a: Adventure, pages: readonly Page[], cards: readonly TakeCard[]): TakeCard[] {
  const last = pages[pages.length - 1];
  if (!last) return [];
  const text = ` ${fold(pages.map((page) => `${page.input ?? ''} ${page.text}`).join(' '))} `;
  const played = new Set([
    a.hero.card,
    ...a.places.filter((row) => pages.some((page) => page.state.place === row.id)).map((row) => row.card),
    ...allPeople(a, last.state).filter((row) => pages.some((page) => page.state.people[row.id]?.place === page.state.place)).map((row) => row.card),
  ]);
  const named = (name: string) => { const whole = fold(name); if (text.includes(` ${whole} `)) return true; const first = whole.split(' ').filter((word) => word.length > 3)[0]; return Boolean(first) && text.includes(` ${first} `); };
  return cards.filter((card) => played.has(card.id) || named(card.name)).slice(0, 24);
}

