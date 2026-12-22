// Do two characters speak alike? Measured, not judged: a blind reader learns
// both voices without the line in front of it and says whose it is. When it
// cannot tell them apart and the figures of both profiles sit close together,
// the pair is reported with those figures and the lines anyone could swap.
import type { DialogueLine } from './dialogue';
import { addressOf, words, type AddressCounts, type VoiceProfile } from './profile';

/** Fewer lines or words than this say nothing about a pair. */
export const MIN_PAIR_LINES = 8;
export const MIN_PAIR_WORDS = 60;
/** Share of lines the blind reader places right below which two voices sound the same (0.5 is chance). */
export const ALIKE = 0.64;

export type TraitKey = 'sentence' | 'marks' | 'address' | 'longWords' | 'catchphrases' | 'function';
export interface PairTrait {
  key: TraitKey;
  /** The figure of each one, ready to show. */
  a: number | string;
  b: number | string;
  /** Close enough to sound the same. */
  close: boolean;
}
export interface SwapLine { lineId: string; speakerId: string; /** How much better it fits the other, per word. */ margin: number }
export interface VoicePair {
  aId: string;
  bId: string;
  /** 0..1, how often the blind reader names the right one. */
  accuracy: number;
  judged: number;
  /** Chance of doing at least this well by luck. */
  luck: number;
  traits: PairTrait[];
  close: number;
  alike: boolean;
  /** Lines that would pass for the other's, the clearest first. */
  swaps: SwapLine[];
}

const FUNCTION = new Set((
  'a al algo ante aunque bien como con cuando de del desde donde e el ella en entonces es eso esta este esto hay la las le lo los mas me mi mucho muy nada ni no nos o para pero ' +
  'poco por porque pues que quien se si sin sobre solo son su sus tal también te tu un una uno y ya yo ' +
  'the an and as at be but by do for from have he i if in is it just me my no not of on or she so that then they this to was we well what with you your'
).split(' '));

interface Sample { id: string; speaker: 0 | 1; words: string[]; mean: number; marks: [boolean, boolean, boolean, boolean]; address: AddressCounts }

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const sentenceLengths = (text: string) => text.split(/[.!?¡¿…]+/).map((s) => words(s).length).filter((n) => n > 0);

/** A line is in as many pairs as characters there are: it is read once. */
const measured = new WeakMap<DialogueLine, Omit<Sample, 'speaker'>>();
function sampleOf(line: DialogueLine, speaker: 0 | 1): Sample {
  let read = measured.get(line);
  if (!read) {
    read = { id: line.id, words: words(line.text), mean: mean(sentenceLengths(line.text)), marks: [/[!¡]/.test(line.text), /[?¿]/.test(line.text), /…|\.\.\./.test(line.text), /,/.test(line.text)], address: addressOf(line.text) };
    measured.set(line, read);
  }
  return { ...read, speaker };
}

interface Voice { counts: Map<string, number>; total: number; n: number; logMean: number; logSd: number; marks: number[]; address: AddressCounts }

function voiceOf(samples: readonly Sample[]): Voice {
  const counts = new Map<string, number>();
  let total = 0;
  const address: AddressCounts = { tu: 0, usted: 0, vos: 0 };
  for (const sample of samples) {
    for (const word of sample.words) { counts.set(word, (counts.get(word) ?? 0) + 1); total++; }
    for (const key of ['tu', 'usted', 'vos'] as const) address[key] += sample.address[key];
  }
  const logs = samples.map((s) => Math.log(1 + s.mean));
  const m = mean(logs), sd = Math.sqrt(mean(logs.map((x) => (x - m) ** 2)));
  return { counts, total, n: samples.length, logMean: m, logSd: Math.max(0.25, sd), marks: [0, 1, 2, 3].map((k) => (samples.filter((s) => s.marks[k]).length + 1) / (samples.length + 2)), address };
}

/** Log-likelihood of a line under a voice, per word: vocabulary, sentence length, punctuation and address. */
function fit(sample: Sample, voice: Voice, vocabulary: number): number {
  let score = 0;
  for (const word of sample.words) score += Math.log(((voice.counts.get(word) ?? 0) + 0.5) / (voice.total + 0.5 * vocabulary));
  const z = (Math.log(1 + sample.mean) - voice.logMean) / voice.logSd;
  score += -0.5 * z * z - Math.log(voice.logSd);
  sample.marks.forEach((on, k) => { score += Math.log(on ? voice.marks[k] : 1 - voice.marks[k]); });
  const used = voice.address.tu + voice.address.usted + voice.address.vos;
  for (const key of ['tu', 'usted', 'vos'] as const) if (sample.address[key]) score += Math.log((voice.address[key] + 0.5) / (used + 1.5));
  return score / Math.max(1, sample.words.length);
}

/** Probability of `hits` or more right answers out of `n` by guessing. */
function byLuck(hits: number, n: number): number {
  let sum = 0, term = 0.5 ** n;
  for (let k = 0; k <= n; k++) { if (k >= hits) sum += term; term = term * (n - k) / (k + 1); }
  return Math.min(1, sum);
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0, na = 0, nb = 0;
  for (const word of FUNCTION) { const x = a.get(word) ?? 0, y = b.get(word) ?? 0; dot += x * y; na += x * x; nb += y * y; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** At most `n` of a list, taken evenly along it. */
function evenly<T>(list: readonly T[], n: number): T[] {
  return list.length <= n ? [...list] : Array.from({ length: n }, (_, k) => list[Math.floor((k * list.length) / n)]);
}

export function comparePair(lines: readonly DialogueLine[], a: VoiceProfile, b: VoiceProfile): VoicePair {
  const samples = lines.flatMap((line) => line.speakerId === a.characterId ? [sampleOf(line, 0)] : line.speakerId === b.characterId ? [sampleOf(line, 1)] : []).filter((s) => s.words.length > 0);
  const vocabulary = new Set(samples.flatMap((s) => s.words)).size;
  const sides = [samples.filter((s) => s.speaker === 0), samples.filter((s) => s.speaker === 1)] as const;
  const full = [voiceOf(sides[0]), voiceOf(sides[1])] as const;
  const size = Math.max(1, Math.min(sides[0].length, sides[1].length) - 1);
  const judged = samples.filter((s) => s.words.length >= 3);
  const right = [0, 0], seen = [0, 0];
  const swaps: SwapLine[] = [];
  const cut = [voiceOf(evenly(sides[0], size)), voiceOf(evenly(sides[1], size))] as const;
  for (const sample of judged) {
    // The line is left out of its own voice, and both voices are cut to the same size,
    // or a talkative character would win every line by knowing more words.
    const own = voiceOf(evenly(sides[sample.speaker].filter((s) => s !== sample), size));
    const other = cut[sample.speaker ? 0 : 1];
    const margin = fit(sample, other, vocabulary) - fit(sample, own, vocabulary);
    seen[sample.speaker]++;
    if (margin < 0) right[sample.speaker]++;
    else swaps.push({ lineId: sample.id, speakerId: sample.speaker ? b.characterId : a.characterId, margin: round(margin) });
  }
  const accuracy = round(mean([0, 1].filter((k) => seen[k]).map((k) => right[k] / seen[k])));
  const pct = (x: number) => Math.round(x * 100);
  const form = (p: VoiceProfile) => p.addressForm ?? (p.address.tu + p.address.usted + p.address.vos ? 'mixed' : '');
  const shared = a.catchphrases.filter((x) => b.catchphrases.some((y) => y.phrase === x.phrase || y.phrase.includes(x.phrase) || x.phrase.includes(y.phrase)));
  const likeness = cosine(full[0].counts, full[1].counts);
  const traits: PairTrait[] = [
    { key: 'sentence', a: a.sentenceMean, b: b.sentenceMean, close: Math.abs(a.sentenceMean - b.sentenceMean) <= Math.max(1.5, 0.25 * Math.max(a.sentenceMean, b.sentenceMean)) },
    { key: 'marks', a: `${pct(a.exclamations)} / ${pct(a.questions)} / ${pct(a.ellipses)}`, b: `${pct(b.exclamations)} / ${pct(b.questions)} / ${pct(b.ellipses)}`,
      close: Math.max(Math.abs(a.exclamations - b.exclamations), Math.abs(a.questions - b.questions), Math.abs(a.ellipses - b.ellipses)) <= 0.18 },
    { key: 'address', a: form(a), b: form(b), close: form(a) === form(b) || !form(a) || !form(b) },
    { key: 'longWords', a: pct(a.longWords), b: pct(b.longWords), close: Math.abs(a.longWords - b.longWords) <= 0.07 },
    { key: 'catchphrases', a: a.catchphrases[0]?.phrase ?? '', b: b.catchphrases[0]?.phrase ?? '', close: shared.length > 0 || (!a.catchphrases.length && !b.catchphrases.length) },
    { key: 'function', a: pct(likeness), b: pct(likeness), close: likeness >= 0.72 },
  ];
  const close = traits.filter((trait) => trait.close).length;
  swaps.sort((x, y) => y.margin - x.margin || x.lineId.localeCompare(y.lineId));
  return {
    aId: a.characterId, bId: b.characterId, accuracy, judged: judged.length, luck: round(byLuck(right[0] + right[1], judged.length), 3), traits, close,
    alike: accuracy <= ALIKE && close >= 4 && traits[0].close, swaps: swaps.slice(0, 12),
  };
}

export interface VoiceSimilarity {
  /** Closest first. */
  pairs: VoicePair[];
  /** Characters with too few lines to compare, with how many they have. */
  tooFew: Array<{ characterId: string; lines: number }>;
}

/** Every pair of characters with enough lines, the ones that sound most alike first. */
export function compareVoices(lines: readonly DialogueLine[], profiles: readonly VoiceProfile[]): VoiceSimilarity {
  const ready = profiles.filter((p) => p.lines >= MIN_PAIR_LINES && p.words >= MIN_PAIR_WORDS).sort((a, b) => b.lines - a.lines || a.characterId.localeCompare(b.characterId)).slice(0, 24);
  const pairs = ready.flatMap((a, i) => ready.slice(i + 1).map((b) => comparePair(lines, a, b)));
  return {
    pairs: pairs.sort((x, y) => Number(y.alike) - Number(x.alike) || x.accuracy - y.accuracy || y.close - x.close || x.aId.localeCompare(y.aId)),
    tooFew: profiles.filter((p) => !ready.includes(p)).map((p) => ({ characterId: p.characterId, lines: p.lines })),
  };
}
