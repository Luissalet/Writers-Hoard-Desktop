// The chapter as a reading: sentences in order, each with who says it, how, and
// the pause after it. Pure; the same chapter gives the same script.
import { foldText, type Attribution, type DialogueLine, type ReadParagraph, type SpanKind } from './dialogue';

export const DELIVERIES = ['neutral', 'whisper', 'murmur', 'shout', 'exclaim', 'hurried', 'slow', 'trembling', 'cold', 'thought'] as const;
export type Delivery = (typeof DELIVERIES)[number];

export interface ReadingSegment {
  /** `<writingId>:<paragraph>:<column>`: where it is, so the text can follow it. */
  id: string;
  paragraph: number;
  column: number;
  text: string;
  kind: SpanKind;
  /** The dialogue line it belongs to; absent in narration. */
  lineId?: string;
  speakerId: string | null;
  attribution: Attribution | null;
  confidence: number;
  /** Nobody is sure who says it: read by the likely speaker, and offered for correction. */
  doubtful?: boolean;
  unknownName?: string;
  delivery: Delivery;
  /** Silence after it, in milliseconds. */
  pauseMs: number;
  /** First sentence of a scene. */
  scene?: boolean;
}

const words = (list: string) => list.split(' ');
const DELIVERY_WORDS: Array<[Delivery, string[]]> = [
  ['whisper', words('susurro susurra susurraba susurrando cuchicheo cuchicheaba siseo musito whispered whispers whispering hissed breathed')],
  ['shout', words('grito grita gritaba gritando chillo chillaba vocifero bramo aullo rugio shouted shouts yelled screamed bellowed roared')],
  ['murmur', words('murmuro murmura murmuraba mascullo farfullo rezongo murmured murmurs muttered mumbled')],
  ['trembling', words('balbuceo tartamudeo titubeo sollozo sollozaba sollozando gimio temblorosa tembloroso stammered stuttered sobbed trembling')],
  ['exclaim', words('exclamo exclama exclamaba exclaimed cried')],
  ['hurried', words('deprisa atropelladamente apresuradamente jadeo jadeando hurriedly panted panting')],
  ['cold', words('friamente secamente espeto heladora gelida coldly flatly dryly')],
  ['slow', words('lentamente despacio cansada cansado cansinamente slowly wearily tiredly')],
];
const DELIVERY_PHRASES: Array<[Delivery, RegExp]> = [
  ['whisper', /al oido|en un hilo de voz|under (?:his|her|their) breath/],
  ['shout', /a gritos|a voz en (?:grito|cuello)|at the top of/],
  ['murmur', /en voz baja|para si\b|entre dientes|in a low voice/],
  ['trembling', /voz (?:temblorosa|rota|quebrada)|entre lagrimas|(?:shaky|broken|trembling) voice/],
  ['hurried', /sin aliento|de un tiron|out of breath/],
  ['cold', /con (?:frialdad|desprecio|sequedad)|sin emocion/],
];

/** How a line is said, from the narrator's words around it. */
export function deliveryOf(asides: string, speech: string, kind: SpanKind): Delivery {
  const folded = foldText(asides), found = new Set(folded.match(/\p{L}+/gu) ?? []);
  for (const [delivery, pattern] of DELIVERY_PHRASES) if (pattern.test(folded)) return delivery;
  for (const [delivery, list] of DELIVERY_WORDS) if (list.some((word) => found.has(word))) return delivery;
  if (kind === 'thought') return 'thought';
  return /^\s*¡[^¡]*!\s*$/.test(speech) || /^[^.?]+!\s*$/.test(speech) ? 'exclaim' : 'neutral';
}

const segmenters = new Map<string, Intl.Segmenter>();
/** Sentences of a stretch with their offsets. Abbreviations and initials do not end one. */
export function sentencesOf(text: string, locale: 'es' | 'en'): Array<{ start: number; end: number }> {
  if (!segmenters.has(locale)) segmenters.set(locale, new Intl.Segmenter(locale, { granularity: 'sentence' }));
  const out: Array<{ start: number; end: number }> = [];
  for (const { segment, index } of segmenters.get(locale)!.segment(text)) {
    const start = index + segment.length - segment.trimStart().length, end = index + segment.trimEnd().length;
    if (end <= start) continue;
    const last = out.at(-1);
    const previous = last ? text.slice(last.start, last.end) : '';
    // «D. Gaspar», «Sr. Ruiz», «Cap. 3», or a piece with no letters of its own.
    const joined = last && (/(?:^|\s)(?:\p{Lu}|Sr|Sra|Srta|Dr|Dra|Prof|Cap|Ud|Uds|Vd|Mr|Mrs|Ms|St|núm|pág|etc)\.$/u.test(previous) || !/[\p{L}\p{N}]/u.test(text.slice(start, end)) || !/[\p{L}\p{N}]/u.test(previous));
    if (joined) last.end = end; else out.push({ start, end });
  }
  return out;
}

const TAG_ONLY = 5;
/** An aside that only says who speaks: «dijo Ana», «respondió ella». */
export function isBareTag(aside: string): boolean {
  const list = foldText(aside).match(/\p{L}+/gu) ?? [];
  return list.length > 0 && list.length <= TAG_ONLY && /^(?:(?:le|les|se|me|nos)\s+)?(?:dij|dec|dic|respond|contest|pregunt|replic|anad|afirm|insist|said|says|asked|replied|answered)/u.test(foldText(aside).trim())
    && !/[,;]/.test(aside);
}

export interface ScriptOptions {
  locale: 'es' | 'en';
  /** Paragraphs that open a scene (after a rule). */
  breaks?: readonly number[];
  /** Leave out «dijo Ana»: the voice already says who it is. */
  skipTags?: boolean;
}

const PAUSE = { sentence: 220, turn: 130, paragraph: 480, dialogue: 340, scene: 1300 };

export function buildScript(writingId: string, paragraphs: readonly ReadParagraph[], options: ScriptOptions): ReadingSegment[] {
  const out: ReadingSegment[] = [];
  let scene = true;
  paragraphs.forEach((paragraph, n) => {
    if (options.breaks?.includes(paragraph.index) || !/[\p{L}\p{N}]/u.test(paragraph.text)) {
      scene = true;
      const last = out.at(-1);
      if (last) last.pauseMs = PAUSE.scene;
    }
    if (!paragraph.spans.length) return;
    const line: DialogueLine | undefined = paragraph.line;
    const asides = paragraph.spans.filter(({ kind }) => kind === 'narration').map(({ start, end }) => paragraph.text.slice(start, end));
    const from = out.length;
    for (const span of paragraph.spans) {
      const text = paragraph.text.slice(span.start, span.end);
      if (span.kind === 'narration' && line && options.skipTags && isBareTag(text)) continue;
      const own = span.kind !== 'narration' && line;
      const delivery = own ? deliveryOf(asides.join(' '), text, span.kind) : 'neutral';
      const pieces = sentencesOf(text, options.locale).filter(({ start, end }) => /[\p{L}\p{N}]/u.test(text.slice(start, end)));
      pieces.forEach((piece, index) => {
        const column = span.start + piece.start;
        const speakerId = own ? line.speakerId ?? line.guess?.id ?? null : null;
        out.push({
          id: `${writingId}:${paragraph.index}:${column}`, paragraph: paragraph.index, column, text: text.slice(piece.start, piece.end), kind: span.kind,
          ...(own ? { lineId: line.id } : {}), speakerId, attribution: own ? line.attribution : null, confidence: own ? line.speakerId ? line.confidence : line.guess?.confidence ?? 0 : 1,
          ...(own && !line.speakerId && !line.unknownName ? { doubtful: true } : {}), ...(own && line.unknownName ? { unknownName: line.unknownName } : {}),
          delivery, pauseMs: index < pieces.length - 1 ? PAUSE.sentence : PAUSE.turn, ...(scene ? { scene: true } : {}),
        });
        scene = false;
      });
    }
    if (out.length > from) out.at(-1)!.pauseMs = line && paragraphs[n + 1]?.line ? PAUSE.dialogue : PAUSE.paragraph;
  });
  return out;
}

/** The sentence a place in the text falls in, or the next one after it. */
export function segmentAt(script: readonly ReadingSegment[], place: { paragraph: number; column: number }): number {
  let next = -1;
  for (let index = 0; index < script.length; index++) {
    const segment = script[index];
    if (segment.paragraph < place.paragraph || (segment.paragraph === place.paragraph && segment.column + segment.text.length < place.column)) continue;
    next = index;
    break;
  }
  return next < 0 ? Math.max(0, script.length - 1) : next;
}
