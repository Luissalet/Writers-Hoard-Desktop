// Dialogue lines of a manuscript and who says them. Pure: plain text in, lines out.
//
// Spanish dialogue opens a paragraph with a dash (—) and alternates speech and
// the narrator's aside (inciso) between dashes; English dialogue sits between
// quotes (“ ” or " ") with the narration around it; «» count when the paragraph
// opens with them or a verb of speech or thought introduces them. A paragraph
// that opens with » goes on with the previous speaker. Speech tags identify the
// speaker by name, epithet or, in a clear exchange, pronoun. A narration beat or
// an alternating turn can identify an untagged line. What stays in doubt keeps a
// guess apart from the speaker, and the author's own correction wins over all of
// it. Dialog Scene blocks carry their character explicitly.

export type VoiceGender = 'feminine' | 'masculine' | 'neutral';
export interface VoiceCharacter {
  id: string; name: string; aliases: readonly string[]; gender?: VoiceGender;
  /** What the narrator may call them after a speech verb: «dijo la inspectora». Single words, any form. */
  epithets?: readonly string[];
}
/** Who says a line, corrected by the author or proposed by the model. Follows the line by its words. */
export interface SpeakerMark {
  /** First words of the line as written. */
  quote: string;
  /** Which of the lines with those same words, from 0. */
  occurrence: number;
  paragraph: number;
  /** A character card, or null when nobody says it: it is narration. */
  speakerId: string | null;
  by: 'author' | 'model';
  confidence?: number;
  at: number;
}
export interface VoiceSource {
  writingId: string; chapter: number | null; title: string; text: string;
  /** Italic stretches by paragraph index, as columns: a whole sentence in italics is a thought. */
  italics?: Readonly<Record<number, ReadonlyArray<readonly [number, number]>>>;
  /** Paragraphs that open a scene after a rule: whoever was around before may not be. */
  breaks?: readonly number[];
  marks?: readonly SpeakerMark[];
  /** The character who tells the chapter in the first person. */
  narratorId?: string;
}
export interface VoiceSceneBlock { id: string; sceneId: string; characterId: string; text: string }

export type Attribution = 'tag' | 'pronoun' | 'beat' | 'turn' | 'scene' | 'epithet' | 'continued' | 'reply' | 'narrator' | 'author' | 'model';
export interface DialogueAnchor { paragraph: number; column: number; quote: string }

export interface DialogueLine {
  /** `<writingId>:<paragraph>` or `scene:<blockId>`. */
  id: string;
  writingId?: string;
  sceneId?: string;
  chapter: number | null;
  paragraph: number;
  /** Speech only, asides removed. */
  text: string;
  /** The first stretch of speech exactly as written. */
  quote: string;
  /** Position of that stretch in the manuscript, absent for Dialog Scene blocks. */
  anchor?: DialogueAnchor;
  speakerId: string | null;
  attribution: Attribution | null;
  /** 0..1, how sure the speaker is. */
  confidence: number;
  /** Said inwardly. */
  thought?: boolean;
  /** A likely speaker the text does not confirm. */
  guess?: { id: string; confidence: number };
  /** The name in the tag when no card has it. */
  unknownName?: string;
}

export type SpanKind = 'narration' | 'speech' | 'thought';
/** A stretch of a paragraph, as columns of its text. */
export interface ParagraphSpan { kind: SpanKind; start: number; end: number }
export interface ReadParagraph {
  index: number;
  text: string;
  spans: ParagraphSpan[];
  /** The line this paragraph says, when somebody speaks or thinks in it. */
  line?: DialogueLine;
}

const DASH_START = /^\s*(?:[—―]|-(?!-)(?=\s*[\p{L}¿¡“"]))\s*/u;
const DASH_SPLIT = /\s*[—―]\s*/g;
const HYPHEN_SPLIT = /\s+-\s*|-(?=\s*[.,;:!?…]|$)/g;
const QUOTES = /“([^”]{1,4000})(”|$)|"([^"]{1,4000})("|$)|«([^»]{1,4000})(»|$)/g;
const SPEECH_LEADING = /^[\s.,;:]+/;
const CONTINUED = /^\s*»\s*/;

export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const GENDER_VALUES: Partial<Record<string, VoiceGender>> = {
  femenino: 'feminine', mujer: 'feminine', female: 'feminine', feminine: 'feminine', woman: 'feminine',
  masculino: 'masculine', hombre: 'masculine', male: 'masculine', masculine: 'masculine', man: 'masculine',
  nina: 'feminine', chica: 'feminine', hembra: 'feminine', girl: 'feminine', lady: 'feminine', nino: 'masculine', chico: 'masculine', varon: 'masculine', boy: 'masculine',
  'no binario': 'neutral', 'no binaria': 'neutral', nonbinary: 'neutral', 'non-binary': 'neutral',
};

const GENDER_FIELD = /^(gender|genero|sex|sexo)$/;
/** The card has something to say about it, even if it is not one of the words above. */
export const hasGenderField = (fields: Record<string, string>) => Object.entries(fields).some(([key, value]) => GENDER_FIELD.test(foldText(key.trim())) && value.trim());

/** Codex supports author-defined fields, including gender in either language. */
export function readVoiceGender(fields: Record<string, string>): VoiceGender | undefined {
  const values = Object.entries(fields)
    .filter(([key, value]) => GENDER_FIELD.test(foldText(key.trim())) && value.trim())
    .map(([, value]) => foldText(value.trim()))
    .map((key) => Object.hasOwn(GENDER_VALUES, key) ? GENDER_VALUES[key] : undefined);
  return values.every((value) => value === values[0]) ? values[0] : undefined;
}

const OCCUPATION_FIELD = /^(occupation|profession|job|role|rol|ocupacion|profesion|oficio|cargo|title|titulo|trabajo)$/;

/** Words the narrator can call a character by, from the short fields of their card. */
export function readEpithets(fields: Record<string, string>): string[] {
  return [...new Set(Object.entries(fields)
    .filter(([key, value]) => OCCUPATION_FIELD.test(foldText(key.trim())) && value.trim().length <= 60)
    .flatMap(([, value]) => foldText(value).match(/\p{L}{4,}/gu) ?? [])
    .filter((word) => !GENERIC_ROLES.has(word)))];
}
const GENERIC_ROLES = new Set(['protagonista', 'secundario', 'secundaria', 'personaje', 'principal', 'antagonista', 'protagonist', 'antagonist', 'character', 'main', 'secondary', 'supporting', 'para', 'desde', 'with', 'from']);

const SPEECH_VERBS = new Set((
  'dijo dice decia decian respondio responde respondia contesto contesta contestaba pregunto pregunta preguntaba exclamo exclama exclamaba grito grita gritaba ' +
  'susurro susurra susurraba murmuro murmura murmuraba replico replica replicaba anadio anade anadia afirmo afirma insistio insiste insistia ' +
  'prosiguio continuo interrumpio observo comento explico explicaba declaro suplico protesto balbuceo tartamudeo ' +
  'aseguro advirtio sentencio aclaro admitio reconocio confeso mintio ordeno pidio rogo exigio propuso sugirio anuncio recordo repitio rio ' +
  'solto espeto bramo aullo chillo vocifero rugio mascullo musito siseo cuchicheo gimio sollozo suspiro gruno rezongo farfullo titubeo ' +
  'saludo llamo ofrecio corrigio concluyo zanjo intervino tercio apunto apostillo bromeo ironizo canturreo leyo quiso inquirio objeto asintio nego ' +
  'said says answered answers replied replies asked asks exclaimed cried shouted whispered ' +
  'murmured muttered added continued interrupted observed commented explained declared insisted ' +
  'snapped growled hissed sighed laughed yelled screamed called offered agreed admitted repeated warned ordered begged suggested announced mumbled stammered breathed'
).split(' '));
const THOUGHT_VERBS = new Set('penso pensaba piensa cavilo reflexiono medito razono imagino decidio comprendio thought thinks wondered mused reflected realized realised'.split(' '));
const FIRST_PERSON = new Set((
  'dije respondi conteste pregunte exclame grite susurre murmure replique anadi insisti prosegui explique proteste balbucee asegure adverti admiti confese ' +
  'menti pedi propuse repeti solte mascullé musite suspire intervine pense me'
).split(' ').map(foldText).filter((w) => w !== 'me'));
/** «se dijo», «se preguntó»: said to oneself. */
const REFLEXIVE_THOUGHT = /(^|[^\p{L}])se\s+(dijo|decia|pregunto|preguntaba|repitio|repetia)(?=$|[^\p{L}])/u;
const GENERIC_PEOPLE: Partial<Record<string, VoiceGender>> = {
  mujer: 'feminine', senora: 'feminine', chica: 'feminine', nina: 'feminine', anciana: 'feminine', muchacha: 'feminine', vieja: 'feminine', joven: undefined,
  hombre: 'masculine', senor: 'masculine', chico: 'masculine', nino: 'masculine', anciano: 'masculine', muchacho: 'masculine', viejo: 'masculine',
  woman: 'feminine', girl: 'feminine', lady: 'feminine', man: 'masculine', boy: 'masculine',
};

const wordsOf = (text: string) => foldText(text).match(/\p{L}+/gu) ?? [];
const hasVerb = (text: string, verbs: ReadonlySet<string>) => wordsOf(text).some((word) => verbs.has(word));
const isThoughtAside = (text: string) => hasVerb(text, THOUGHT_VERBS) || REFLEXIVE_THOUGHT.test(foldText(text)) || /(^|\P{L})pense(?=$|\P{L})/u.test(foldText(text));

/** «*Aquí el Santa Brígida*, dijo la radio»: the first word after the italics says so. */
function saidAfter(text: string): boolean {
  const [first = '', second = ''] = wordsOf(text.slice(0, 40));
  return /^["”»]?\s*[,;]?\s*\p{Ll}/u.test(text) && SPEECH_VERBS.has(/^(le|les|me|nos)$/.test(first) ? second : first);
}

const READS = '(?:decia|decian|ponia|ponian|rezaba|rezaban|read|reads|said)';
const WRITTEN = /(^|\P{L})(notas?|cartas?|letra|letras|anotacion|anotaciones|cuaderno|cartel|letrero|rotulo|mensajes?|papel|papelito|titular|pantalla|telegrama|postal|lapida|inscripcion|dedicatoria|diario|note|letter|sign|message|notebook|headline|screen|telegram|postcard|inscription|diary)(?=$|\P{L})/u;
/** «Buscó el cuaderno. Decía: «Todo en orden»»: something read, not something said. */
function isWritten(before: string): boolean {
  const folded = foldText(before), last = folded.split(/[.!?…]\s+/).at(-1) ?? '';
  if (!new RegExp(`(^|\\P{L})${READS}\\s*:?\\s*$`, 'u').test(folded)) return false;
  return WRITTEN.test(last) || (new RegExp(`^\\s*${READS}\\s*:?\\s*$`, 'u').test(last) && WRITTEN.test(folded.slice(-240)));
}

interface Parsed { spans: ParagraphSpan[]; asides: string[]; continued: boolean; open: boolean }

/** The words said, joined with the punctuation an aside leaves behind: «Sí —dijo Ana—. Ya voy» is «Sí. Ya voy». */
function wordsSaid(text: string, said: readonly ParagraphSpan[]): string {
  return said.map(({ start, end }, n) => {
    const stop = n ? /[—―-]\s*([.,;:]+)\s*$/.exec(text.slice(said[n - 1].end, start))?.[1] ?? '' : '';
    return `${n ? `${stop} ` : ''}${text.slice(start, end)}`;
  }).join('');
}

function trimSpan(text: string, kind: SpanKind, start: number, end: number): ParagraphSpan | null {
  const raw = text.slice(start, end);
  const lead = kind === 'narration' ? raw.length - raw.trimStart().length : SPEECH_LEADING.exec(raw)?.[0].length ?? 0;
  const from = start + lead, to = end - (raw.length - raw.trimEnd().length);
  return to > from && (kind !== 'narration' || /[\p{L}\p{N}]/u.test(text.slice(from, to))) ? { kind, start: from, end: to } : null;
}

/** Quoted stretches of a text that are speech or thought, given the narration around them. */
function quotedSpans(text: string, from: number, to: number, opens: boolean): { found: ParagraphSpan[]; open: boolean } {
  const found: ParagraphSpan[] = [];
  let open = false;
  const part = text.slice(from, to);
  const matches = [...part.matchAll(QUOTES)];
  matches.forEach((match, n) => {
    const group = match[1] !== undefined ? 1 : match[3] !== undefined ? 3 : 5;
    const inside = match[group], closed = match[group + 1] !== '';
    const angular = group === 5;
    const before = part.slice(n ? matches[n - 1].index + matches[n - 1][0].length : 0, match.index);
    const after = part.slice(match.index + match[0].length, matches[n + 1]?.index ?? part.length);
    // «No sé —dijo Ana—. Tal vez»: the aside sits inside the quotes, between dashes.
    const inner = [...inside.matchAll(DASH_SPLIT)];
    const pieces = inner.length && inner[0].index > 0 ? inside.slice(0, inner[0].index).trim() && [...inner, null].map((d, k) => [k ? inner[k - 1].index + inner[k - 1][0].length : 0, d ? d.index : inside.length] as const) : null;
    const near = `${before.slice(-70)} ${pieces ? pieces.filter((_, k) => k % 2).map(([a, b]) => inside.slice(a, b)).join(' ') : ''} ${after.slice(0, 70)}`;
    const thought = isThoughtAside(near);
    const spoken = hasVerb(near, SPEECH_VERBS) || hasVerb(near, FIRST_PERSON) || /:\s*$/.test(before);
    const label = (inside.match(/[\p{L}\p{N}]+/gu) ?? []).length <= 4 && !/[.,!?…]\s*$/.test(inside);
    if (!closed && !(opens && n === matches.length - 1)) return;
    // «El cartel decía «Cerrado»»: words on a sign.
    if ((label && /(^|\P{L})(decia|decian|ponia|ponian|rezaba|rezaban|read|reads)\s*:?\s*$/u.test(foldText(before))) || isWritten(before)) return;
    if (!thought && !spoken && (angular ? !opens : inside.trim().length < 2 || (label && !(opens && n === 0)))) return;
    const start = from + match.index + 1;
    const spans = (pieces ? pieces.filter((_, k) => k % 2 === 0) : [[0, inside.length] as const])
      .flatMap(([a, b]) => trimSpan(text, thought ? 'thought' : 'speech', start + a, start + b) ?? []);
    if (!spans.length) return;
    found.push(...spans);
    if (!closed) open = true;
  });
  return { found, open };
}

function withNarration(text: string, found: readonly ParagraphSpan[], from: number, to: number): { spans: ParagraphSpan[]; asides: string[] } {
  const spans: ParagraphSpan[] = [], asides: string[] = [];
  let at = from;
  const narrate = (end: number) => {
    const span = trimSpan(text, 'narration', at, end);
    asides.push(text.slice(at, end).replace(/^[\s”"»]+|[\s“"«]+$/g, ' '));
    if (span) spans.push({ ...span, ...quoteFree(text, span) });
  };
  for (const span of found) { narrate(span.start); spans.push(span); at = span.end; }
  narrate(to);
  return { spans, asides };
}

/** Quote marks and stray punctuation left at the edges of a narration stretch are not read. */
function quoteFree(text: string, span: ParagraphSpan): { start: number; end: number } {
  let { start, end } = span;
  while (start < end && /[\s”"».,;:—―]/.test(text[start])) start++;
  while (end > start && /[\s“"«—―]/.test(text[end - 1])) end--;
  return { start, end };
}

function parseParagraph(paragraph: string, italics: ReadonlyArray<readonly [number, number]> = []): Parsed | null {
  const opening = DASH_START.exec(paragraph);
  if (opening) {
    const spans: ParagraphSpan[] = [], asides: string[] = [];
    let start = opening[0].length, isSpeech = true;
    const add = (end: number) => {
      if (isSpeech) {
        const span = trimSpan(paragraph, 'speech', start, end);
        if (span) spans.push(span);
        return;
      }
      asides.push(paragraph.slice(start, end));
      // «No me creo nada», pensó: a quotation inside the narrator's aside.
      const inner = quotedSpans(paragraph, start, end, false).found;
      spans.push(...withNarration(paragraph, inner, start, end).spans);
    };
    for (const delimiter of paragraph.slice(start).matchAll(opening[0].includes('-') ? HYPHEN_SPLIT : DASH_SPLIT)) {
      const end = opening[0].length + delimiter.index;
      add(end);
      start = end + delimiter[0].length;
      isSpeech = !isSpeech;
    }
    add(paragraph.length);
    if (!spans.some(({ kind }) => kind !== 'narration')) return null;
    if (asides.length && isThoughtAside(asides[0])) for (const span of spans) if (span.kind === 'speech') span.kind = 'thought';
    return { spans, asides, continued: false, open: false };
  }
  const continued = CONTINUED.exec(paragraph);
  if (continued) {
    const close = paragraph.indexOf('»', continued[0].length);
    const span = trimSpan(paragraph, 'speech', continued[0].length, close < 0 ? paragraph.length : close);
    if (!span) return null;
    const rest = withNarration(paragraph, [span], 0, paragraph.length);
    return { ...rest, continued: true, open: close < 0 };
  }
  const { found, open } = quotedSpans(paragraph, 0, paragraph.length, /^\s*[“"«]/.test(paragraph));
  for (const [start, end] of italics) {
    const spoken = saidAfter(paragraph.slice(end));
    const span = trimSpan(paragraph, spoken ? 'speech' : 'thought', start, Math.min(end, paragraph.length));
    if (!span || found.some((other) => span.start < other.end && other.start < span.end)) continue;
    const said = paragraph.slice(span.start, span.end), before = paragraph.slice(0, span.start).trimEnd(), after = paragraph.slice(span.end);
    const whole = /^[¿¡“"«]?\p{Lu}/u.test(said) && (!before || /[.!?…:]["”»]?$/.test(before))
      && (spoken || /[.!?…]["”»]?$/.test(said) || !after.trim() || isThoughtAside(after.slice(0, 40)));
    if (whole && (said.match(/\p{L}+/gu)?.length ?? 0) >= 2) found.push(span);
  }
  if (!found.length) return null;
  found.sort((a, b) => a.start - b.start);
  return { ...withNarration(paragraph, found, 0, paragraph.length), continued: false, open };
}

/** Speech and narration of one paragraph, or null when it is not dialogue. */
export function splitParagraph(paragraph: string): { speech: string[]; narration: string } | null {
  const parsed = parseParagraph(paragraph);
  return parsed && {
    speech: parsed.spans.filter(({ kind }) => kind !== 'narration').map(({ start, end }) => paragraph.slice(start, end)),
    narration: parsed.asides.join(' ').replace(/\s+/g, ' ').trim(),
  };
}

interface NameIndex {
  characterId: string;
  folded: string;
  /** One word of the name: it only counts with its capital letter. */
  proper?: boolean;
  search: RegExp;
  before: RegExp;
  after: RegExp;
}

const TITLES = new Set('don dona senor senora senorita doctor doctora dr dra capitan capitana cabo alferez comandante sargento teniente coronel general comisario comisaria inspector inspectora agente profesor profesora padre madre fray sor hermano hermana tio tia rey reina principe princesa conde condesa duque duquesa san santa el la los las captain corporal sergeant lieutenant colonel detective officer professor father mother brother sister uncle aunt king queen prince princess lord lady sir mr mrs ms miss mister the'.split(' '));
const PARTICLES = new Set('del las los von van der den dos das and'.split(' '));
const TITLED = `(?:(?:${[...TITLES].filter((title) => title.length > 3 || /^(don|sor|sir|mr|mrs|ms|dr|dra)$/.test(title)).join('|')})\\.?\\s+)?`;

export function nameIndex(characters: readonly VoiceCharacter[]): NameIndex[] {
  const names: Pick<NameIndex, 'characterId' | 'folded' | 'proper'>[] = [];
  const single = new Map<string, string[]>();
  for (const c of characters) {
    for (const name of [c.name, ...c.aliases]) {
      const folded = foldText(name.trim());
      if (folded.length >= 2) names.push({ characterId: c.id, folded });
    }
    // «Cabo Ruiz», «Alcalde Pons»: what they are is not one of their names, and the text says it in small letters.
    const words = (foldText(c.name).match(/[\p{L}\p{N}'’-]+/gu) ?? []).filter((word, n, all) => !((TITLES.has(word) || c.epithets?.includes(word)) && n < all.length - 1));
    for (const word of new Set(words)) if (word.length >= 3 && !PARTICLES.has(word)) single.set(word, [...(single.get(word) ?? []), c.id]);
  }
  // A first name or a surname counts when only one character has it, and only with its capital: «Luna» is not «la luna».
  for (const [folded, ids] of single) if (ids.length === 1 && !names.some((n) => n.folded === folded)) names.push({ characterId: ids[0], folded, proper: true });
  return names.sort((a, b) => b.folded.length - a.folded.length).map(({ characterId, folded, proper }) => {
    const name = escapeRegExp(folded);
    const start = '(^|[^\\p{L}\\p{N}])', end = '(?=$|[^\\p{L}\\p{N}])';
    return { characterId, folded, ...(proper ? { proper } : {}), search: new RegExp(start + name + end, 'u'),
      before: new RegExp(start + name + '$', 'u'), after: new RegExp('^' + name + end, 'u') };
  });
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const lowercased = new WeakMap<readonly NameIndex[], RegExp | null>();
/** The text as `foldText` leaves it, letter for letter, without the everyday words that are somebody's surname. */
export function foldNames(text: string, names: readonly NameIndex[]): string {
  let words = lowercased.get(names);
  if (words === undefined) {
    const proper = names.filter((name) => name.proper).map(({ folded }) => escapeRegExp(folded));
    words = proper.length ? new RegExp(`(^|[^\\p{L}\\p{N}])(${proper.join('|')})(?=$|[^\\p{L}\\p{N}])`, 'gu') : null;
    lowercased.set(names, words);
  }
  const original = text.normalize('NFC'), folded = foldText(original);
  if (!words || original.length !== folded.length) return folded;
  return folded.replace(words, (match: string, lead: string, word: string, at: number) => (/\p{Lu}/u.test(original[at + lead.length]) ? match : lead + '·'.repeat(word.length)));
}

/** Characters named in a text, in the order they first appear. */
export function namedIn(text: string, names: readonly NameIndex[]): string[] {
  const folded = foldNames(text, names);
  const hits: Array<{ id: string; at: number }> = [];
  for (const { characterId, folded: name, search } of names) {
    const match = folded.includes(name) ? search.exec(folded) : null;
    if (match) hits.push({ id: characterId, at: match.index + match[1].length });
  }
  hits.sort((a, b) => a.at - b.at);
  return [...new Set(hits.map((h) => h.id))];
}

const callings = new Map<string, RegExp>();
/** A name with the punctuation of calling somebody. Kept: a book asks for the same few names thousands of times. */
function calling(name: string): RegExp {
  let found = callings.get(name);
  if (!found) {
    const n = `${TITLED}${escapeRegExp(name)}`;
    found = new RegExp(`(^|[.!?…¿¡]\\s*|^(?:oye|mira|eh|hey|oh|ay)\\s*,?\\s*)${n}\\s*[,.!?…]|,\\s*${n}\\s*(?=[,.!?…]|$)|^[¿¡]*${n}[!?]*$`, 'u');
    if (callings.size > 4000) callings.clear();
    callings.set(name, found);
  }
  return found;
}
const TITLE_BEFORE = new RegExp(`^(?:(?:el|la|the)\\s+\\p{L}+\\s+|${TITLED})`, 'u');

/** Characters a line calls by name: «Teo, ven aquí», «Pasa, abuela». They are listening, not speaking. */
export function calledIn(speech: string, names: readonly NameIndex[]): string[] {
  const folded = foldNames(speech, names);
  const called = new Set<string>();
  for (const { characterId, folded: name } of names) if (!called.has(characterId) && folded.includes(name) && calling(name).test(folded)) called.add(characterId);
  return [...called];
}

interface TagReading {
  speakers: string[];
  pronouns: VoiceGender[];
  /** A speech verb introduces the subject; otherwise it is only somebody acting beside the line. */
  verb: boolean;
  epithet: boolean;
  firstPerson: boolean;
  /** «dijo el camarero», «dijo Marta»: a subject no card answers to. */
  stranger: string | null;
}

function tagSubjects(asides: readonly string[], names: readonly NameIndex[], characters: readonly VoiceCharacter[]): TagReading {
  const speakers = new Set<string>(), pronouns = new Set<VoiceGender>();
  let verb = false, epithet = false, firstPerson = false;
  let stranger: string | null = null;
  const examine = (text: string, side: 'before' | 'after') => {
    const pronoun = (side === 'before' ? text.match(/(?:^|[^\p{L}])(ella|él|elle|she|he)$/iu)
      : text.match(/^(ella|él|elle|she|he)(?=$|[^\p{L}])/iu))?.[1].toLowerCase();
    if (pronoun) {
      pronouns.add(pronoun === 'elle' ? 'neutral' : ['ella', 'she'].includes(pronoun) ? 'feminine' : 'masculine');
      return;
    }
    const folded = foldNames(text, names);
    // «dijo la inspectora Salas», «said Captain Reed».
    const bare = side === 'after' ? folded.replace(TITLE_BEFORE, '') : folded;
    const beside = (where: string) => names.filter((name) => (side === 'after' ? where.startsWith(name.folded) : where.endsWith(name.folded)) && name[side].test(where));
    const direct = beside(folded), matches = direct.length || bare === folded ? direct : beside(bare);
    for (const match of matches) if (match.folded.length === matches[0].folded.length) speakers.add(match.characterId);
    if (matches.length) return;
    const described = side === 'after' ? /^(?:el|la|un|una|the|a)\s+(\p{L}+)(?:\s+(\p{L}+))?/u.exec(folded)
      : /(?:^|[^\p{L}])(?:el|la|the)\s+(\p{L}+)$/u.exec(folded);
    if (described) {
      const nouns = described.slice(1).filter(Boolean);
      const holders = characters.filter((c) => (c.epithets ?? []).some((e) => nouns.includes(foldText(e))));
      if (holders.length === 1) { speakers.add(holders[0].id); epithet = true; }
      else if (Object.hasOwn(GENERIC_PEOPLE, nouns[0])) { const gender = GENERIC_PEOPLE[nouns[0]]; if (gender) pronouns.add(gender); }
      else if (side === 'after') stranger ??= text.slice(0, described[0].length).replace(/\s+(de|del|con|que|y|en|al|a|sin|desde|mientras|cuando|of|with|and|who|in|from|as|at)$/iu, '');
      return;
    }
    const proper = side === 'after' ? /^(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)?)/u.exec(text) : /(?:^|[.;,]\s*)(\p{Lu}[\p{L}'’-]+)$/u.exec(text);
    if (proper && !/^(I|He|She|They|We|It|You)$/.test(proper[1])) stranger ??= proper[1];
  };
  for (const aside of asides) {
    const text = aside.normalize('NFC');
    for (const word of text.matchAll(/\p{L}+/gu)) {
      const folded = foldText(word[0]);
      if (FIRST_PERSON.has(folded) && /^[\s.,;:]*(me\s+)?$/iu.test(text.slice(0, word.index))) { verb = firstPerson = true; continue; }
      if (!SPEECH_VERBS.has(folded) && !THOUGHT_VERBS.has(folded)) continue;
      verb = true;
      if (/(^|[^\p{L}])I$/u.test(text.slice(0, word.index).trimEnd())) { firstPerson = true; continue; }
      examine(text.slice(0, word.index).trimEnd().replace(/(^|\s)(se|le|les|me|nos)$/iu, '').trimEnd(), 'before');
      examine(text.slice(word.index + word[0].length).trimStart(), 'after');
    }
  }
  if (!verb && asides.length) for (const id of namedIn(asides.join(' '), names)) speakers.add(id);
  return { speakers: [...speakers], pronouns: [...pronouns], verb, epithet, firstPerson, stranger: speakers.size || pronouns.size ? null : stranger };
}

const MARK_WORDS = 160;
/** The words a correction follows a line by. */
export const markQuote = (quote: string) => quote.trim().slice(0, MARK_WORDS);

/** Which line each correction belongs to now: same words and occurrence, or the closest line nearby once edited. */
export function resolveMarks(lines: ReadonlyArray<{ paragraph: number; quote: string }>, marks: readonly SpeakerMark[]): Map<number, SpeakerMark> {
  const out = new Map<number, SpeakerMark>();
  const seen = new Map<string, number[]>();
  for (const line of lines) { const key = foldText(markQuote(line.quote)); seen.set(key, [...(seen.get(key) ?? []), line.paragraph]); }
  const loose: SpeakerMark[] = [];
  for (const mark of [...marks].sort((a, b) => a.at - b.at)) {
    const places = seen.get(foldText(mark.quote));
    if (places) out.set(places[Math.min(mark.occurrence, places.length - 1)], mark);
    else loose.push(mark);
  }
  for (const mark of loose) {
    const wanted = new Set(wordsOf(mark.quote));
    let best: { paragraph: number; score: number } | null = null;
    for (const line of lines) {
      if (out.has(line.paragraph) || Math.abs(line.paragraph - mark.paragraph) > 6) continue;
      const words = new Set(wordsOf(markQuote(line.quote)));
      const shared = [...wanted].filter((w) => words.has(w)).length;
      const score = shared / Math.max(1, wanted.size + words.size - shared);
      if (score >= 0.5 && (!best || score > best.score)) best = { paragraph: line.paragraph, score };
    }
    if (best) out.set(best.paragraph, mark);
  }
  return out;
}

/** Under this, a speaker is only a guess. */
export const SURE = 0.6;
const NEARBY = 14;

/** Every paragraph of a chapter split into narration, speech and thought, each line with who says it. */
export function readChapter(source: VoiceSource, characters: readonly VoiceCharacter[], names = nameIndex(characters)): ReadParagraph[] {
  const genders = new Map(characters.map((character) => [character.id, character.gender]));
  const texts = source.text.split(/\n+/);
  const parsed = texts.map((text, index) => (text.trim() ? parseParagraph(text, source.italics?.[index]) : null));
  const firstSpeech = (index: number) => { const span = parsed[index]!.spans.find(({ kind }) => kind !== 'narration')!; return texts[index].slice(span.start, span.end); };
  const marks = source.marks?.length
    ? resolveMarks(parsed.flatMap((p, index) => p ? [{ paragraph: index, quote: firstSpeech(index) }] : []), source.marks) : new Map<number, SpeakerMark>();
  const out: ReadParagraph[] = [];
  let run: DialogueLine[] = [];
  let previousNarration: string[] | null = null;
  // «Ana miró a Pablo.» before an untagged line: whoever opens the last sentence.
  let previousSubject: string | null = null;
  // «Irene bajó. Teo los seguía.»: with two people doing things, the last one is no more than a guess.
  let severalActed = false;
  let previousOpen = false;
  // Who has been around lately, for guesses only.
  const around = new Map<string, number>();
  // A voice written in italics, as on a radio or a telephone: the italics that follow are the same voice.
  let italicVoice: { id: string | null; name?: string } | null = null;
  const inItalics = (index: number, { start, end }: ParagraphSpan) => Boolean(source.italics?.[index]?.some(([a, b]) => a <= start && end <= b));

  texts.forEach((paragraph, index) => {
    if (!paragraph.trim()) return;
    if (source.breaks?.includes(index)) { around.clear(); run = []; previousNarration = null; previousOpen = false; italicVoice = null; }
    const split = parsed[index];
    const mark = marks.get(index);
    if (!split || mark?.speakerId === null) {
      if (!/[\p{L}\p{N}]/u.test(paragraph)) around.clear();
      run = [];
      previousNarration = namedIn(paragraph, names);
      const lastSentence = foldNames(paragraph.trim().split(/(?<=[.!?…])\s+/).at(-1) ?? '', names);
      // «Ana y Pablo callaban» is about both.
      const subject = names.find(({ after }) => after.test(lastSentence));
      previousSubject = subject && !/^\s*(?:,|y |e |and )/.test(lastSentence.slice(subject.folded.length)) ? subject.characterId : null;
      severalActed = new Set(foldNames(paragraph, names).trim().split(/(?<=[.!?…])\s+/).flatMap((sentence) => names.find(({ after }) => after.test(sentence))?.characterId ?? [])).size > 1;
      for (const id of previousNarration) around.set(id, index);
      previousOpen = false;
      const span = trimSpan(paragraph, 'narration', 0, paragraph.length);
      out.push({ index, text: paragraph, spans: mark && split ? split.spans.map((s) => ({ ...s, kind: 'narration' as const })) : span ? [span] : [] });
      return;
    }
    const said = split.spans.filter(({ kind }) => kind !== 'narration');
    const quote = paragraph.slice(said[0].start, said[0].end);
    const text = wordsSaid(paragraph, said);
    const line: DialogueLine = {
      id: `${source.writingId}:${index}`, writingId: source.writingId, chapter: source.chapter, paragraph: index,
      text, quote, anchor: { paragraph: index, column: said[0].start, quote },
      speakerId: null, attribution: null, confidence: 0, ...(said.every(({ kind }) => kind === 'thought') ? { thought: true } : {}),
    };
    const settle = (id: string, attribution: Attribution, confidence: number) => { line.speakerId = id; line.attribution = attribution; line.confidence = confidence; };
    const tagged = tagSubjects(split.asides, names, characters);
    const called = calledIn(text, names);
    const last = run.at(-1);
    const lastCalled = last ? calledIn(last.text, names) : [];
    const answering = lastCalled.length === 1 ? lastCalled[0] : null;
    const [a, b] = run.slice(-2).map(({ speakerId }) => speakerId);
    const sameVoice = split.continued || (previousOpen && !tagged.verb && !split.asides.join('').trim());
    const italic = said.every((span) => inItalics(index, span));
    // «Irene probó la puerta. Fría, pensó.»: whoever the paragraph opens with.
    const opener = tagged.verb && !tagged.speakers.length && !tagged.pronouns.length && !tagged.firstPerson && !tagged.stranger
      ? foldNames(paragraph.slice(0, said[0].start), names).trim().split(/(?<=[.!?…])\s+/).map((sentence) => names.find(({ after }) => after.test(sentence))?.characterId).filter(Boolean).at(-1) : undefined;
    if (mark?.speakerId) settle(mark.speakerId, mark.by, mark.by === 'author' ? 1 : mark.confidence ?? 0.7);
    else if (italic && italicVoice && !tagged.verb) {
      if (italicVoice.id) settle(italicVoice.id, 'continued', 0.7);
      else line.unknownName = italicVoice.name;
      delete line.thought;
      for (const span of said) span.kind = 'speech';
    }
    else if (sameVoice && last?.speakerId) settle(last.speakerId, 'continued', 0.95);
    else if (tagged.speakers.length === 1 && !tagged.pronouns.length) settle(tagged.speakers[0], tagged.epithet ? 'epithet' : 'tag', tagged.epithet ? 0.85 : tagged.verb ? 0.98 : 0.8);
    else if (opener) settle(opener, 'beat', 0.76);
    else if (tagged.firstPerson && source.narratorId) settle(source.narratorId, 'narrator', 0.95);
    else if (!tagged.speakers.length && tagged.pronouns.length === 1) {
      if (a && b && a !== b && genders.get(a) && genders.get(b)) {
        const matches = [a, b].filter((id) => genders.get(id) === tagged.pronouns[0]);
        if (matches.length === 1) settle(matches[0], 'pronoun', 0.88);
      }
      if (!line.speakerId) {
        const fit = (ids: readonly string[]) => ids.filter((id) => genders.get(id) === tagged.pronouns[0] && !called.includes(id));
        const near = fit([...around.keys()]), named = !run.length && previousNarration ? fit(previousNarration) : [];
        if (near.length === 1 && [...around.keys()].every((id) => genders.get(id))) settle(near[0], 'pronoun', 0.78);
        else if (named.length === 1) settle(named[0], 'pronoun', 0.7);
        else if (near.length === 1) line.guess = { id: near[0], confidence: 0.55 };
      }
    } else if (tagged.stranger) line.unknownName = tagged.stranger;
    else if (!tagged.speakers.length && !tagged.pronouns.length && !tagged.firstPerson) {
      if (!run.length && previousNarration?.length === 1 && !called.includes(previousNarration[0])) settle(previousNarration[0], 'beat', 0.72);
      else if (!run.length && previousNarration && previousSubject && !called.includes(previousSubject)) {
        if (severalActed) line.guess = { id: previousSubject, confidence: 0.5 };
        else settle(previousSubject, 'beat', 0.62);
      }
      else if (a && b && a !== b && !called.includes(a)) settle(a, 'turn', 0.75);
      else if (answering && answering !== last?.speakerId && !called.includes(answering)) settle(answering, 'reply', last?.speakerId ? 0.68 : SURE);
      else if (line.thought && source.narratorId) settle(source.narratorId, 'narrator', 0.8);
      else {
        // Two people around and one just spoke, or was just called: the other. It is only a guess when the scene has more people.
        const near = [...around].filter(([id, at]) => index - at <= NEARBY && id !== last?.speakerId && !called.includes(id)).map(([id]) => id);
        const [before, previous] = run.slice(-2).map((row) => row.speakerId ?? row.guess?.id);
        if (near.length === 1 && around.size === 2 && last?.speakerId) settle(near[0], 'turn', 0.64);
        // Alone in the scene: «—No puede ser —dijo, y su voz le sonó ajena».
        else if (around.size === 1 && tagged.verb && run.every((row) => row.thought)) settle([...around.keys()][0], 'beat', 0.68);
        else if (before && previous && before !== previous && !called.includes(before)) line.guess = { id: before, confidence: 0.5 };
        else if (near.length === 1) line.guess = { id: near[0], confidence: 0.45 };
      }
    } else if (tagged.speakers.length > 1) line.guess = { id: tagged.speakers[0], confidence: 0.45 };
    // Two lines in a row are two people: a weak reading of the one before gives way.
    if (last && line.speakerId && (last.speakerId ?? line.speakerId) === line.speakerId && line.confidence >= 0.75 && last.confidence < 0.75 && !last.unknownName && !split.continued && line.attribution !== 'continued' && last.attribution !== 'model') {
      const others = [...around.keys()].filter((id) => id !== line.speakerId && !calledIn(last.text, names).includes(id));
      if (others.length === 1) { last.speakerId = others[0]; last.attribution = 'turn'; last.confidence = 0.66; delete last.guess; }
      else if ((last.speakerId ?? last.guess?.id) === line.speakerId) {
        last.speakerId = null; last.attribution = null; last.confidence = 0;
        if (others.length) last.guess = { id: others.at(-1)!, confidence: 0.45 };
        else delete last.guess;
      }
    }
    if (italic && tagged.verb && !line.thought) italicVoice = line.speakerId ? { id: line.speakerId } : line.unknownName ? { id: null, name: line.unknownName } : null;
    if (line.speakerId) around.set(line.speakerId, index);
    for (const id of [...called, ...namedIn(split.asides.join(' '), names)]) around.set(id, index);
    run.push(line);
    previousNarration = null;
    previousOpen = split.open;
    out.push({ index, text: paragraph, spans: split.spans, line });
  });
  return out;
}

/** Every dialogue line of the manuscript and the Dialog Scene blocks, attributed where the text allows. */
export function extractDialogue(sources: readonly VoiceSource[], characters: readonly VoiceCharacter[], blocks: readonly VoiceSceneBlock[] = []): DialogueLine[] {
  const names = nameIndex(characters);
  const out = sources.flatMap((source) => readChapter(source, characters, names).flatMap(({ line }) => line ? [line] : []));
  for (const block of blocks) {
    if (!block.text.trim()) continue;
    out.push({ id: `scene:${block.id}`, sceneId: block.sceneId, chapter: null, paragraph: 0, text: block.text.trim(), quote: block.text.trim(), speakerId: block.characterId, attribution: 'scene', confidence: 1 });
  }
  return out;
}
