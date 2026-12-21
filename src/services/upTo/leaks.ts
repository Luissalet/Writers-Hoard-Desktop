// What a text gives away: names, telling words and phrases that belong to a part
// of the story its author could not know. The guard before every call to the
// model, and the proof afterwards.
import type { StoryBook } from './scenes';
import { placeOf, type StoryPoint } from './until';

export interface Giveaway {
  kind: 'name' | 'word' | 'phrase';
  text: string;
  /** A name nobody has said yet or a whole phrase. The rest may be a coincidence. */
  certain: boolean;
}

const RUN = 4;
const LITTLE = new Set((
  'a al algo ante antes aqui asi aun aunque bajo bien cada casi como con contra cosa cual cuando cuanto de del desde despues donde dos durante e el ella ellas ellos en entonces entre era eran es esa ese eso esta estaba este esto fue ha habia han hasta hay la las le les lo los mas me mi mientras muy nada ni no nos o otra otro para pero poco por porque pues que quien se sea ser si sin sobre solo son su sus tambien tan te tenia tiene todo todos tu tus un una uno unos vez y ya yo ' +
  'about after all also an and any are as at be because been before but by can could did do down for from had has have he her him his how i if in into is it its just like me more my no not now of off on one or our out over own she so some than that the their them then there they this to too two up us was we were what when where which who will with would you your'
).split(' '));

interface Token { word: string; start: number; end: number; name: boolean }

function tokensOf(text: string): Token[] {
  const original = text.normalize('NFC'), out: Token[] = [];
  for (const match of original.matchAll(/[\p{L}\p{N}]+/gu)) {
    const raw = match[0], before = original.slice(Math.max(0, match.index - 4), match.index);
    // A capital inside a sentence is a name; at the start of one it says nothing.
    const opens = !before.trim() || /[.!?…:;\n—―–\-«“"'‘(¿¡[]\s*$/u.test(before) || match.index === 0;
    out.push({ word: raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), start: match.index, end: match.index + raw.length, name: /^\p{Lu}/u.test(raw) && !opens });
  }
  return out;
}

interface Seen { at: number; times: number; named: number; plain: number }

/** When each word and each run of words first turns up. Built once per book. */
export interface FirstTimes { words: Map<string, Seen>; runs: Map<string, number> }

function firstTimes(texts: Iterable<readonly [text: string, at: number]>): FirstTimes {
  const words = new Map<string, Seen>(), runs = new Map<string, number>();
  for (const [text, at] of texts) {
    const tokens = tokensOf(text);
    tokens.forEach((token, i) => {
      const known = words.get(token.word) ?? { at, times: 0, named: 0, plain: 0 };
      known.at = Math.min(known.at, at);
      known.times++;
      if (token.name) known.named++; else if (/^\p{Ll}/u.test(text.normalize('NFC')[token.start] ?? '')) known.plain++;
      words.set(token.word, known);
      if (i + RUN > tokens.length) return;
      const run = tokens.slice(i, i + RUN).map(({ word }) => word).join(' ');
      const first = runs.get(run);
      if (first === undefined || at < first) runs.set(run, at);
    });
  }
  return { words, runs };
}

/** What `text` says that first turns up after `point`. */
function after({ words, runs }: FirstTimes, text: string, point: number): Giveaway[] {
  const tokens = tokensOf(text), original = text.normalize('NFC'), out = new Map<string, Giveaway>();
  const add = (kind: Giveaway['kind'], start: number, end: number, certain: boolean) => {
    const said = original.slice(start, end), key = `${kind}:${said.toLowerCase()}`, before = out.get(key);
    if (!before || (certain && !before.certain)) out.set(key, { kind, text: said, certain });
  };
  for (const { word, start, end } of tokens) {
    const seen = words.get(word);
    if (!seen || seen.at <= point) continue;
    if (seen.named > 0 && seen.plain === 0) { if (word.length > 1) add('name', start, end, true); }
    else if (/\p{N}/u.test(word) ? word.length > 2 : word.length > 4 && seen.times > 1 && !LITTLE.has(word)) add('word', start, end, false);
  }
  for (let i = 0; i + RUN <= tokens.length; i++) {
    const starts = (at: number) => (runs.get(tokens.slice(at, at + RUN).map(({ word }) => word).join(' ')) ?? -1) > point;
    if (!starts(i)) continue;
    let last = i + RUN - 1;
    while (last + 1 < tokens.length && starts(last - RUN + 2)) last++;
    const heavy = tokens.slice(i, last + 1).filter(({ word }) => word.length > 3 && !LITTLE.has(word));
    const fresh = heavy.filter(({ word }) => (words.get(word)?.at ?? -1) > point);
    if (heavy.length >= 2) add('phrase', tokens[i].start, tokens[last].end, heavy.length >= 3 || fresh.length >= 2 || last - i >= 5);
    i = last;
  }
  return [...out.values()];
}

/** What appears in `text`, is in `hidden` and is not in `seen`. */
export function giveaways(text: string, { hidden, seen }: { hidden: readonly string[]; seen: readonly string[] }): Giveaway[] {
  return after(firstTimes([...seen.map((part) => [part, 0] as const), ...hidden.map((part) => [part, 1] as const)]), text, 0);
}

const PLACE = 1_000_000;

export interface LeakGuard {
  /** What `text` gives away of what comes after `point`. `known` is anything else its author has a right to know. */
  leaks(text: string, point: StoryPoint, known?: readonly string[]): Giveaway[];
}

/** One guard per book: the reading of the whole text is done once, not per question. */
export function leakGuard(book: StoryBook): LeakGuard {
  const times = firstTimes((function* () {
    for (const scene of book.scenes) {
      if (scene.n === 0) yield [scene.title, scene.order * PLACE] as const;
      for (const { index, text } of scene.paragraphs) yield [text, scene.order * PLACE + index] as const;
    }
  })());
  return {
    leaks(text, point, known = []) {
      const { order, paragraph } = placeOf(book, point);
      const found = after(times, text, order * PLACE + paragraph);
      if (!found.length || !known.length) return found;
      const allowed = new Set(known.flatMap((part) => tokensOf(part).map(({ word }) => word)));
      return found.filter(({ text: said }) => tokensOf(said).some(({ word }) => !allowed.has(word)));
    },
  };
}

export const leaks = (text: string, book: StoryBook, point: StoryPoint, known: readonly string[] = []): Giveaway[] => leakGuard(book).leaks(text, point, known);
