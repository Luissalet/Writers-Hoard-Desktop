// What happened to the group, on the text: where more than one got lost, what
// gave the turn away, what was promised and never paid, who they took for
// somebody else, where they would have put the book down. Put together from the
// notes, without a model, and always with who, where and in whose words.
import { hashText } from '@/services/betaReading/text';
import type { StoryBook } from '@/services/upTo';
import { mindAfter, remembers } from './memory';
import { alikeNames, foldName, mentions, sameName } from './names';
import type { ReaderProgress, SceneStep } from './plan';
import { overlap, sharedWords, topicOf } from './topic';
import { COLD, type Lost, type Reader, type Spot } from './types';

export const FINDING_KINDS = ['lost', 'twist', 'open', 'mixed', 'left', 'forgot', 'skipped', 'split', 'distrust'] as const;
export type FindingKind = typeof FINDING_KINDS[number];

export interface Place extends Spot { writingId: string; sceneId: string; order: number }
/** What one reader wrote, at its place. */
export interface Voice extends Place { readerId: string; entryId: string; text: string }
export interface Clue extends Voice { sure: 1 | 2 | 3; /** Scenes and words between the clue and the turn. */ scenes: number; words: number }

export interface Finding {
  /** The same while the words it hangs from are the same. */
  id: string;
  kind: FindingKind;
  place: Place;
  /** Whom it happened to. */
  readers: string[];
  /** Who read the same and it did not. */
  others: string[];
  voices: Voice[];
  /** Twist: who saw it coming, from what words. */
  clues?: Clue[];
  /** Twist: whom it caught by surprise. Split: who felt the opposite. */
  against?: Voice[];
  /** Mixed, forgotten, distrusted: who. */
  names?: string[];
  /** Skipped: up to this paragraph. */
  to?: number;
  /** Open: who has forgotten they were waiting; the ones who got an answer are in `others`. */
  gone?: string[];
  /** Open: the last page has not been read yet, so it may still be paid. */
  waiting?: true;
  weight: number;
}

interface Read { reader: Reader; step: SceneStep; place: (spot: Spot) => Place; voice: (spot: Spot, text: string) => Voice }

const plain = ({ writingId, sceneId, order, paragraph, quote, readerId, entryId, text }: Voice): Voice => ({ writingId, sceneId, order, paragraph, quote, readerId, entryId, text });
const near = (a: Place, b: Place, reach: number) => a.sceneId === b.sceneId && a.paragraph >= 0 && b.paragraph >= 0 && Math.abs(a.paragraph - b.paragraph) <= reach;
const unique = (list: readonly string[]) => [...new Set(list)];

/** Groups what falls together. `joins` says whether a voice belongs with one already there. */
function group<T>(rows: readonly T[], joins: (a: T, b: T) => boolean): T[][] {
  const out: T[][] = [];
  for (const row of rows) {
    const found = out.filter((cluster) => cluster.some((other) => joins(row, other)));
    if (!found.length) { out.push([row]); continue; }
    found[0].push(row);
    for (const extra of found.slice(1)) { found[0].push(...extra); out.splice(out.indexOf(extra), 1); }
  }
  return out;
}
/** The place most of them point to. */
function centre<T extends Place>(rows: readonly T[]): T {
  const votes = (row: T) => rows.filter((other) => other.paragraph === row.paragraph).length;
  return [...rows].sort((a, b) => votes(b) - votes(a) || Number(Boolean(b.quote)) - Number(Boolean(a.quote)) || a.order - b.order || a.paragraph - b.paragraph)[0];
}

const DULL = [0, 2, 3, 4, 6, Infinity] as const;

/** The scene where each reader would have put the book down, if there is one. */
export function wouldLeave({ reader, steps }: Pick<ReaderProgress, 'reader' | 'steps'>): SceneStep | null {
  let dull = 0;
  for (const step of steps) {
    const pull = step.entry?.note.pull;
    if (!pull) continue;
    dull = pull === 'drags' ? dull + 1 : 0;
    if (pull === 'stop' || dull >= DULL[reader.patience]) return step;
  }
  return null;
}

/** How far a guess has to be from the turn to say it was seen coming. */
const AHEAD_WORDS = 1_000;

export function findingsOf(book: StoryBook, group_: readonly ReaderProgress[]): Finding[] {
  const starts: number[] = [];
  book.scenes.reduce((sum, { words }, i) => { starts[i] = sum; return sum + words; }, 0);
  const reads: Read[] = group_.flatMap(({ reader, steps }) => steps.filter(({ entry }) => entry).map((step): Read => {
    const place = ({ paragraph, quote }: Spot): Place => ({ paragraph, quote, writingId: step.scene.writingId, sceneId: step.scene.id, order: step.scene.order });
    return { reader, step, place, voice: (spot, text) => ({ ...place(spot), readerId: reader.id, entryId: step.entry!.id, text }) };
  }));
  const readersOf = (sceneId: string) => unique(reads.filter(({ step }) => step.scene.id === sceneId).map(({ reader }) => reader.id));
  const size = group_.length, out: Finding[] = [];
  /** A scene by its first words: they stay when chapters change place. */
  const opening = (order: number) => foldName(book.scenes[order].paragraphs[0].text.split(/\s+/).slice(0, 8).join(' '));
  const add = (kind: FindingKind, place: Place, readers: string[], key: string, rest: Partial<Finding> & { weight: number }) => {
    // Two or three words can be anywhere: the scene they are in tells them apart.
    let id = `${kind}:${hashText(key.split(' ').length > 3 ? key : `${opening(place.order)}|${key}`)}`;
    for (let n = 2; out.some((other) => other.id === id); n++) id = `${kind}:${hashText(`${key}|${n}`)}`;
    out.push({ kind, place, readers: unique(readers), others: readersOf(place.sceneId).filter((reader) => !readers.includes(reader)), voices: [], ...rest, id });
  };
  const share = (n: number) => n / Math.max(1, size);

  // Skipped: the stretch most eyes slid over.
  const jumps = reads.flatMap(({ step, voice }) => step.entry!.note.skipped.filter(({ from }) => from >= 0).map((row) => ({ ...voice({ paragraph: row.from, quote: '' }, row.text), to: row.to })));
  for (const cluster of group(jumps, (a, b) => a.sceneId === b.sceneId && a.paragraph <= b.to && b.paragraph <= a.to)) {
    const readers = unique(cluster.map(({ readerId }) => readerId));
    if (readers.length < Math.min(2, size)) continue;
    const from = Math.min(...cluster.map(({ paragraph }) => paragraph)), scene = book.scenes[cluster[0].order];
    const times = (index: number) => unique(cluster.filter((row) => row.paragraph <= index && index <= row.to).map(({ readerId }) => readerId)).length;
    const inside = scene.paragraphs.map(({ index }) => index).filter((index) => index >= from && times(index) >= Math.min(2, size));
    if (!inside.length) continue;
    const first = inside[0], quote = scene.paragraphs.find(({ index }) => index === first)!.text.split(/\s+/).slice(0, 8).join(' ');
    add('skipped', { writingId: scene.writingId, sceneId: scene.id, order: scene.order, paragraph: first, quote }, readers, foldName(quote), { voices: cluster.filter(({ text }) => text).map(plain), to: inside.at(-1)!, weight: share(readers.length) });
  }

  // Where they would leave.
  for (const progress of group_) {
    const step = wouldLeave(progress);
    if (!step?.entry) continue;
    const read = reads.find((row) => row.reader === progress.reader && row.step === step)!, { note } = step.entry;
    const cold = [...note.felt.filter(({ tone }) => COLD.has(tone)), ...note.lost].filter(({ paragraph }) => paragraph >= 0).at(-1);
    const last = note.skipped.filter(({ to }) => to >= 0).at(-1), end = step.scene.paragraphs.at(-1)!;
    const spot: Spot = cold ?? (last ? { paragraph: last.to, quote: '' } : { paragraph: end.index, quote: '' });
    const same = out.find(({ kind, place }) => kind === 'left' && place.sceneId === step.scene.id), said = read.voice(spot, note.why || cold?.text || '');
    if (same) { same.readers.push(progress.reader.id); same.others = same.others.filter((id) => id !== progress.reader.id); same.voices.push(said); same.weight = share(same.readers.length); }
    else add('left', read.place(spot), [progress.reader.id], opening(step.scene.order), { voices: [said], weight: share(1) });
  }

  // What the names do to them: taken for one another, or a name with nobody behind.
  interface NameTrouble extends Voice { names: string[] }
  const mixed: NameTrouble[] = [], forgot: NameTrouble[] = [], told = new Set<Lost>();
  for (const { step, voice } of reads) {
    const { scene } = step, { recall, note } = step.entry!, text = scene.paragraphs.map((row) => row.text).join('\n');
    const first = (name: string): Spot => { const at = scene.paragraphs.find((row) => mentions(row.text, name)); return { paragraph: at?.index ?? -1, quote: at ? name : '' }; };
    const spoken = (names: readonly string[]) => { const mark = note.lost.find((row) => names.some((name) => mentions(`${row.text} ${row.quote}`, name))); if (mark) told.add(mark); return mark; };
    for (const { names } of recall.mixed) {
      const here = names.find((name) => mentions(text, name));
      if (!here) continue;
      const own = spoken(names);
      mixed.push({ ...voice(own ?? first(here), own?.text ?? ''), names: [...names] });
    }
    // Whom they put in the scene is not in it, and somebody with a name like that is.
    for (const { name, does } of note.people) {
      if (!/\p{Lu}/u.test(name) || mentions(text, name)) continue;
      const real = [...recall.people.map((row) => row.name), ...note.people.map((row) => row.name)].find((other) => !sameName(other, name) && mentions(text, other) && alikeNames(other, name));
      if (real) mixed.push({ ...voice(first(real), `${name}: ${does}`), names: [name, real] });
    }
    for (const name of recall.forgotten) { const own = spoken([name]); forgot.push({ ...voice(own ?? first(name), own?.text ?? ''), names: [name] }); }
  }
  const pairKey = (names: readonly string[]) => names.map((name) => foldName(name)).sort().join('|');
  for (const cluster of group(mixed, (a, b) => a.names.every((name) => b.names.some((other) => sameName(name, other))))) {
    const readers = unique(cluster.map(({ readerId }) => readerId)), said = cluster.filter(({ text }) => text), place = [...(said.length ? said : cluster)].sort((a, b) => a.order - b.order)[0];
    add('mixed', place, readers, pairKey(cluster[0].names), { voices: said.map(plain), names: cluster[0].names, weight: share(readers.length) + 0.05 * Math.min(4, unique(cluster.map(({ sceneId }) => sceneId)).length) });
  }
  for (const cluster of group(forgot, (a, b) => a.sceneId === b.sceneId && sameName(a.names[0], b.names[0]))) {
    const readers = unique(cluster.map(({ readerId }) => readerId)), place = centre(cluster);
    // Only the one who forgets everything has forgotten: that says more of them than of the book.
    if (readers.length < 2 && size > 2 && group_.find(({ reader }) => reader.id === readers[0])!.reader.memory < 3 && !cluster.some(({ text }) => text)) continue;
    add('forgot', place, readers, `${opening(place.order)}|${foldName(cluster[0].names[0])}`, { voices: cluster.filter(({ text }) => text).map(plain), names: cluster[0].names, weight: share(readers.length) });
  }

  // Lost, for any reason but the names, which are told above.
  const lost = reads.flatMap(({ step, voice }) => step.entry!.note.lost.filter((mark) => !told.has(mark)).map((mark) => voice(mark, mark.text))).filter(({ paragraph }) => paragraph >= 0);
  for (const cluster of group(lost, (a, b) => near(a, b, 1))) {
    const readers = unique(cluster.map(({ readerId }) => readerId)), place = centre(cluster);
    add('lost', place, readers, foldName(place.quote) || `${opening(place.order)}:${place.paragraph - book.scenes[place.order].paragraphs[0].index}`, { voices: cluster, weight: share(readers.length) });
  }

  // Seen coming: a guess that came true, made well before.
  const right: Array<Clue & { turn: Place }> = [];
  for (const { reader, steps } of group_) {
    const guesses = new Map(steps.flatMap((step) => step.entry?.note.guesses.map((guess) => [guess.id, { guess, step }] as const) ?? []));
    for (const step of steps) for (const settled of step.entry?.note.settled ?? []) {
      const made = guesses.get(settled.ref);
      if (settled.how !== 'right' || !made || made.step.scene.order >= step.scene.order) continue;
      const from = made.step.scene, words = starts[step.scene.order] - starts[from.order];
      right.push({
        paragraph: made.guess.paragraph, quote: made.guess.quote, writingId: from.writingId, sceneId: from.id, order: from.order, readerId: reader.id, entryId: made.step.entry!.id, text: made.guess.text, sure: made.guess.sure,
        scenes: step.scene.order - from.order, words, turn: { paragraph: settled.paragraph, quote: settled.quote, writingId: step.scene.writingId, sceneId: step.scene.id, order: step.scene.order },
      });
    }
  }
  for (const cluster of group(right, (a, b) => a.turn.sceneId === b.turn.sceneId && (near(a.turn, b.turn, 2) || overlap(topicOf(a.text), topicOf(b.text)) >= 0.5))) {
    const early = cluster.filter(({ scenes, words }) => scenes >= 2 || words >= AHEAD_WORDS);
    if (!early.length) continue;
    const readers = unique(early.map(({ readerId }) => readerId)), turn = centre(cluster.map((row) => row.turn));
    const against = reads.filter(({ reader, step }) => step.scene.id === turn.sceneId && !readers.includes(reader.id)).flatMap(({ step, voice }) => step.entry!.note.felt.filter(({ tone }) => tone === 'surprised').slice(0, 1).map((mark) => voice(mark, mark.text)));
    const clues = early.map((row): Clue => ({ ...plain(row), sure: row.sure, scenes: row.scenes, words: row.words })).sort((a, b) => a.order - b.order || a.paragraph - b.paragraph);
    add('twist', turn, readers, foldName(turn.quote) || opening(turn.order), { clues, against, voices: [], weight: share(readers.length) * (1 + 0.1 * Math.max(...early.map(({ sure }) => sure))) });
  }

  // Promised and never paid.
  const asked: Array<Voice & { ref: string; answered: boolean; gone: boolean; finished: boolean; topic: Set<string> }> = [];
  for (const { reader, steps } of group_) {
    const read = steps.filter(({ entry }) => entry), last = read.at(-1);
    if (!last) continue;
    const settled = new Set(read.flatMap(({ entry }) => entry!.note.settled.map(({ ref }) => ref))), mind = mindAfter(read.map(({ entry }) => entry!));
    for (const row of reads.filter((item) => item.reader === reader)) for (const question of row.step.entry!.note.questions) {
      const kept = mind.questions.find(({ id }) => id === question.id);
      asked.push({
        ...row.voice(question, question.text), ref: question.id, answered: settled.has(question.id), gone: !!kept && !remembers(reader, kept.at, mind.clock),
        finished: last.scene.order === book.scenes.length - 1, topic: topicOf(`${question.text} ${question.quote}`),
      });
    }
  }
  const together = (a: typeof asked[number], b: typeof asked[number]) => (near(a, b, 2) && overlap(a.topic, b.topic) >= 0.25) || (sharedWords(a.topic, b.topic) >= 2 && overlap(a.topic, b.topic) >= 0.5);
  for (const cluster of group(asked, together)) {
    const unpaid = cluster.filter(({ answered }) => !answered), paid = unique(cluster.filter(({ answered }) => answered).map(({ readerId }) => readerId));
    const readers = unique(unpaid.map(({ readerId }) => readerId)).filter((id) => !paid.includes(id));
    // When most of whoever asked got an answer, the book gave one.
    if (!readers.length || paid.length > readers.length) continue;
    const mine = unpaid.filter(({ readerId }) => readers.includes(readerId)), place = centre(mine);
    add('open', place, readers, foldName(place.quote || mine[0].text), {
      others: paid, voices: mine.map(plain), gone: unique(mine.filter(({ gone }) => gone).map(({ readerId }) => readerId)), ...(mine.some(({ finished }) => finished) ? {} : { waiting: true as const }), weight: share(readers.length),
    });
  }

  // The same lines, read with opposite moods.
  for (const { id, order } of book.scenes) {
    const here = reads.filter(({ step }) => step.scene.id === id);
    const warm = here.flatMap(({ step, voice }) => step.entry!.note.felt.filter(({ tone, paragraph }) => !COLD.has(tone) && paragraph >= 0).map((mark) => voice(mark, mark.text)));
    const cold = here.flatMap(({ step, voice }) => step.entry!.note.felt.filter(({ tone, paragraph }) => COLD.has(tone) && paragraph >= 0).map((mark) => voice(mark, mark.text)));
    const pairs = cold.flatMap((c) => warm.filter((w) => w.readerId !== c.readerId && near(c, w, 1)).map((w) => [c, w] as const));
    if (pairs.length) {
      const place = centre(pairs.map(([c]) => c)), voices = unique(pairs.map(([c]) => c.readerId)).map((readerId) => pairs.find(([c]) => c.readerId === readerId)![0]), against = unique(pairs.map(([, w]) => w.readerId)).map((readerId) => pairs.find(([, w]) => w.readerId === readerId)![1]);
      add('split', place, voices.map(({ readerId }) => readerId), foldName(place.quote) || opening(order), { voices, against, others: against.map(({ readerId }) => readerId), weight: share(voices.length + against.length) * 0.8 });
      continue;
    }
    const out_ = here.filter(({ step }) => ['stop', 'drags'].includes(step.entry!.note.pull)), in_ = here.filter(({ step }) => ['wants', 'hooked'].includes(step.entry!.note.pull));
    if (!out_.length || !in_.length) continue;
    const start = { paragraph: book.scenes[order].paragraphs[0].index, quote: '' }, say = (row: Read) => row.voice(start, row.step.entry!.note.why);
    add('split', out_[0].place(start), out_.map(({ reader }) => reader.id), `${opening(order)}|pull`, { voices: out_.map(say).filter(({ text }) => text), against: in_.map(say).filter(({ text }) => text), others: in_.map(({ reader }) => reader.id), weight: share(out_.length + in_.length) * 0.6 });
  }

  // Whom they stopped believing, and since when.
  const doubts = reads.flatMap(({ step, voice }) => step.entry!.note.doubts.map((mark) => ({ ...voice(mark, mark.text), who: mark.who })));
  for (const cluster of group(doubts, (a, b) => sameName(a.who, b.who))) {
    const readers = unique(cluster.map(({ readerId }) => readerId)), sorted = [...cluster].sort((a, b) => a.order - b.order || a.paragraph - b.paragraph);
    if (readers.length < Math.min(2, size)) continue;
    const firsts = readers.map((id) => sorted.find(({ readerId }) => readerId === id)!), place = firsts.filter(({ paragraph }) => paragraph >= 0)[0] ?? firsts[0];
    add('distrust', place, readers, foldName(cluster[0].who), { names: [cluster[0].who], voices: firsts.map(plain), weight: share(readers.length) * 0.7 });
  }

  const rank = new Map(FINDING_KINDS.map((kind, i) => [kind, i]));
  return out.sort((a, b) => rank.get(a.kind)! - rank.get(b.kind)! || b.weight - a.weight || a.place.order - b.place.order || a.place.paragraph - b.place.paragraph);
}
