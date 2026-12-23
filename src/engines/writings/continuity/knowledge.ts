// Who knows what: from the text, each character has seen what happens where they
// are and heard what is said to them. A line that uses something shown only where
// they were not, and that nobody has told them on the page, is reported with the
// passage that shows it. The state ledger is the other half: what the author wrote
// there counts as known, and clearing a report writes it there.
import { foldNames, foldText, nameIndex, SURE, type DialogueAnchor, type DialogueLine, type ReadParagraph, type VoiceCharacter } from '../voice/dialogue';
import { sentencesOf } from '../voice/script';
import type { PlacedLine, Presence } from './ledger';

export interface KnowledgeChapter {
  writingId: string;
  chapter: number | null;
  title: string;
  paragraphs: readonly ReadParagraph[];
  /** Paragraphs that open a scene after a rule. */
  breaks?: readonly number[];
  narratorId?: string;
  /** Days in the world calendar, when dated: an earlier day counts as lived even if it is told later. */
  start?: number | null;
  end?: number | null;
}
export interface KnowledgeInput {
  /** In story order. */
  chapters: readonly KnowledgeChapter[];
  characters: readonly VoiceCharacter[];
  /** What each character's own card says: they know it from the start. */
  cards?: Readonly<Record<string, string>>;
  /** Names of things and places with a card. */
  entities?: ReadonlyArray<{ id: string; names: readonly string[] }>;
  placed?: readonly PlacedLine[];
  presences?: readonly Presence[];
  locale?: 'es' | 'en';
}

export interface PassageRef { writingId: string; chapter: number | null; paragraph: number; column: number; quote: string }
export type KnowingHow = 'witnessed' | 'told' | 'said' | 'learnt';
export interface KnownPassage extends PassageRef { how: KnowingHow; /** Who told it. */ by?: string; ledgerId?: string }
export interface HiddenPassage extends PassageRef { /** Who was there. */ present: string[]; by?: string }
export interface KnowledgeFinding {
  /** Stable while the line and what it gives away stay the same. */
  id: string;
  characterId: string;
  writingId: string;
  chapter: number | null;
  lineId: string;
  anchor: DialogueAnchor;
  /** The line as written. */
  quote: string;
  /** The words of the line that the character has no way of knowing. */
  words: string[];
  /** Where the reader learns it. */
  source: HiddenPassage;
  /** The chapter where the ledger says they do learn it, later. */
  learnsIn?: string;
  /** Enough evidence to stop the reading; the rest are only worth a look. */
  certain: boolean;
}

const STOP = new Set((
  'dentro fuera encima debajo delante detras cerca lejos arriba abajo alrededor adentro afuera enfrente medio lado acaso quiza quizas mientras ahora aquel aquella aquellos aquellas aquello cuyo cuya ambos cierto cierta demasiado inside outside above below behind beside near far maybe perhaps ' +
  'a al algo alguien algun alguna alla alli ante antes aqui asi aun aunque bajo bastante bien cada casi como con contra cosa cosas cual cuando cuanto de del demas desde despues donde durante e el ella ellas ellos en entonces entre era eran eres es esa esas ese eso esos esta estaba estaban estan estar estas este esto estos estoy fue fueron ha habia habian hace hacia han hasta hay he hoy la las le les lo los luego mas me menos mi mia mio mis mismo misma mucha mucho muchos muy nada nadie ni ningun ninguna no nos nosotros nuestra nuestro nunca o os otra otras otro otros para pero poca poco por porque pronto pues que quien quienes se sea ser si sido siempre sin sino sobre solo son soy su sus suya suyo tal tambien tampoco tan tanto te ti toda todas todavia todo todos tras tu tus tuya tuyo un una unas uno unos usted ustedes vez veces y ya yo ' +
  'about after again all also always an and any are as at away back be because been before being but by came can come could did do does down each even ever every for from get go going gone got had has have her here hers him his how i if in into is it its just know like made make me more most much must my never no not nothing now of off on once one only or other our out over own really said same she should so some something still such take tell than that the their them then there these they thing things think this those though through time to too two under until up us very want was way we well went were what when where which while who whom whose why will with would yes yet you your'
).split(' '));
// Everyday words: they say little about a secret on their own.
const PLAIN = new Set((
  'decir dice dijo hacer hizo hago haces ir voy vas vamos van ver veo visto vio mira mirar miro oir oye oigo saber sabe sabes saben querer quiero quiere quieres poder puedo puede puedes deber debe debes tener tengo tiene tienes venir ven viene vino dar dame dio dejar deja dejo poner puso llevar lleva llevo creer creo cree crees pasar pasa paso hablar habla hablo pensar pienso penso parecer parece quedar queda quedo llegar llego llega salir salio sale entrar entro entra volver volvio vuelve seguir sigue siguio esperar espera espero preguntar pregunta pregunto pregunte pregunteme pregunteselo responder contar cuenta conto cuente buscar busca busco encontrar encontro llamar llama llamo sentir siente gustar gusta necesitar necesito perder tomar tomo coger cogio traer trajo trae abrir abrio cerrar cerro ' +
  'dia dias noche noches manana tarde hora horas minuto minutos momento rato ano anos semana mes casa puerta mesa mano manos ojos ojo cara cabeza voz hombre mujer nino nina senor senora gente persona personas vida mundo tiempo lugar sitio verdad nombre gracias favor claro bueno buena buenos buenas malo mala grande pequeno viejo vieja nuevo nueva mejor peor ultimo ultima primera primero madre padre hijo hija hermano hermana abuela abuelo mama papa agua calle pueblo ' +
  'look looked see seen saw hear heard knew known asked answer told talk talked feel felt leave left bring brought give gave find found keep kept put let old new good bad little big long first last next right left day night morning evening hour house door table hand hands eyes face head voice man woman boy girl people life world place name mother father son daughter brother sister water street town please sorry sure maybe'
).split(' '));
// Short English words count as long ones do («key», «jar»), except the ones everybody says all day.
const PLAIN_SHORT = ('add age ago air arm art ask ate bad bag bed big bit boy cup cut dad day die dog dry due ear eat egg end eye far fat few fit fly fun guy hat hit hot ice ill job joy lay leg let lie lip lit lot low mad man men met mix mom mum nod odd oil old own pay per put ran raw red run sad sat saw say sea see set she sir sit six sky son sun ten tea tie tin toe top try use war wet win won aye hey oh ah nor via').split(' ');
for (const word of PLAIN_SHORT) PLAIN.add(word);
const MENTAL = /(^|\P{L})(record|pens|imagin|sonab|sono con|echaba? de menos|extran|escribi|telefone|esper|busc|nombr|menciono|hablab?[ao]? de|remember|thought (?:of|about)|dream|wrote|missed|mention|waited for)/u;
const COPULA = new Set('era eran habia habian tenia tenian solia seria habria vivia llevaba parecia sabia queria debia is was were had would used seemed lived knew wanted'.split(' '));
const PRETERITE = new Set((
  'dijo hizo fue puso vino trajo quiso pudo supo dio vio anduvo tuvo estuvo cupo condujo rio leyo cayo oyo esta estaba estaban entra sale mira dice coge abre cierra sonrie asiente niega ' +
  'went came sat stood took ran left got gave held kept rose fell shook spoke put drew ate drank threw woke bent leaned smiled nodded turned walked looked said'
).split(' '));
const EXIT = /(^|\P{L})(salio|salia|se fue|se marcho|se largo|abandono|se retiro|se alejo|desaparecio|subio a su cuarto|se acosto|se durmio|left(?! hand)|went out|walked out|walked away|went away|went home|went to bed|fell asleep)(?=$|\P{L})/u;
const ENTER = /(^|\P{L})(entro|entraba|llego|aparecio|volvio|regreso|irrumpio|se asomo|came in|entered|arrived|walked in|returned|came back|appeared)(?=$|\P{L})/u;

export function stemWord(word: string): string {
  let s = word.replace(/mente$/u, '');
  s = s.replace(/(?:aciones|acion|amientos?|imientos?|andose|iendose|andola|andolo|ando|iendo|aron|ieron|aban|abas|aba|ados?|adas?|idos?|idas?|arla|arlo|erla|erlo|ares|eres|ar|er|ir|io|ia|an|en|ing|ed)$/u, '');
  s = s.replace(/(?:es|os|as|s)$/u, '').replace(/[aeiou]$/u, '');
  return s.length < 3 ? word.slice(0, 6) : s.slice(0, 9);
}

interface Lexicon { key: string; english: boolean; names: ReturnType<typeof nameIndex>; /** Every word of every name. */ nameWords: ReadonlySet<string>; entities: Array<{ id: string; name: string; search: RegExp }> }

/** The terms of a text: `@id` a character, `#id` a thing or place with a card, a stem for the rest; with the word as written. */
function termsOf(text: string, lexicon: Lexicon): Map<string, string> {
  const out = new Map<string, string>();
  const original = text.normalize('NFC');
  const folded = foldNames(original, lexicon.names);
  // Most names are not in most passages: looking for the letters first is what keeps a long book quick.
  for (const { characterId, folded: name, search } of lexicon.names) {
    const match = folded.includes(name) ? search.exec(folded) : null;
    if (match) out.set(`@${characterId}`, match[0].slice(match[1].length));
  }
  for (const { id, name, search } of lexicon.entities) {
    const match = folded.includes(name) ? search.exec(folded) : null;
    if (match) out.set(`#${id}`, match[0].slice(match[1].length));
  }
  for (const match of original.matchAll(/\p{L}{3,}/gu)) {
    const word = foldText(match[0]);
    if (STOP.has(word) || (word.length < 4 && !lexicon.english && !/^\p{Lu}/u.test(match[0]))) continue;
    if (lexicon.nameWords.has(word)) continue;
    const key = PLAIN.has(word) ? `~${stemWord(word)}` : stemWord(word);
    if (!out.has(key)) out.set(key, match[0]);
  }
  return out;
}

interface Passage extends PassageRef {
  order: number;
  scene: number;
  by: string | null;
  line?: DialogueLine;
  terms: Map<string, string>;
}
interface Scene { writingId: string; chapterIndex: number; from: number; to: number; present: Map<string, Array<[number, number]>> }

export interface KnowledgeBook {
  characters: readonly VoiceCharacter[];
  passages: Passage[];
  scenes: Scene[];
  /** Passages each term appears in. */
  frequency: Map<string, number>;
  findings: KnowledgeFinding[];
  present(characterId: string, passage: Passage): boolean;
}

function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/** Characters who are there in a sentence of narration, as opposed to talked or thought about. */
function actingIn(sentence: string, lexicon: Lexicon): Array<{ id: string; exits: boolean; enters: boolean }> {
  const original = sentence.normalize('NFC');
  const folded = foldNames(original, lexicon.names);
  const out: Array<{ id: string; exits: boolean; enters: boolean }> = [];
  for (const { characterId, folded: name, search } of lexicon.names) {
    const match = folded.includes(name) ? search.exec(folded) : null;
    if (!match || out.some(({ id }) => id === characterId)) continue;
    const at = match.index + match[1].length, end = match.index + match[0].length;
    const before = /(\p{L}+)[^\p{L}]*$/u.exec(folded.slice(0, at))?.[1] ?? '';
    if (/^(de|del|sobre|para|por|sin|contra|segun|of|about|for|without)$/.test(before)) continue;
    const beside = /^(a|con|y|e|junto|with|and|to|at|beside)$/.test(before);
    if (beside && MENTAL.test(folded)) continue;
    // Accents tell «salió» from «salio»; the original words keep them.
    const next = (original.slice(end).match(/\p{L}+/gu) ?? []).slice(0, 7).map((w) => w.toLowerCase());
    const verb = (word: string) => (/(?:ó|aron|ieron|aba|aban|ía|ían)$/u.test(word) || /ed$/.test(word) || PRETERITE.has(foldText(word))) && !COPULA.has(foldText(word));
    const previous = /(\p{L}+)[^\p{L}]*$/u.exec(original.slice(0, at))?.[1].toLowerCase() ?? '';
    const acts = next.some(verb) || verb(previous);
    if (!acts && !beside) continue;
    const rest = folded.slice(at);
    out.push({ id: characterId, exits: EXIT.test(rest) && !beside, enters: ENTER.test(rest) || (ENTER.test(folded.slice(0, at)) && !beside) });
  }
  return out;
}

interface Told { column: number; quote: string; terms: Map<string, string> }
interface Digest { key: string; acts: ReturnType<typeof actingIn>; narrated: Told | null; told: Told | null }
/** What a paragraph says does not change while its text and the cards do not: a book is read again in no time after a keystroke. */
const digests = new WeakMap<ReadParagraph, Digest>();
function digestOf(paragraph: ReadParagraph, lexicon: Lexicon, locale: 'es' | 'en'): Digest {
  const kept = digests.get(paragraph);
  if (kept?.key === lexicon.key) return kept;
  const told = paragraph.spans.filter(({ kind }) => kind !== 'narration'), narrated = paragraph.spans.filter(({ kind }) => kind === 'narration');
  const read = (spans: typeof told, words?: string): Told | null => {
    if (!spans.length) return null;
    const quote = words ?? spans.map(({ start, end }) => paragraph.text.slice(start, end)).join(' ');
    return { column: spans[0].start, quote, terms: termsOf(quote, lexicon) };
  };
  const made: Digest = {
    key: lexicon.key, narrated: read(narrated), told: paragraph.line ? read(told, paragraph.line.text) : null,
    acts: narrated.flatMap(({ start: from, end: to }) => {
      const text = paragraph.text.slice(from, to);
      return sentencesOf(text, locale).flatMap(({ start, end }) => actingIn(text.slice(start, end), lexicon));
    }),
  };
  digests.set(paragraph, made);
  return made;
}

const NAME_WEIGHT = 0.5;
/** Passages of ordinary prose the book is weighed against, so that a short text does not take every word for a rare one. */
const BACKGROUND = 2000;
/** How many passages would share those words by pure chance: under the first it is a coincidence nobody believes, over the second it is one. */
const SURPRISING = 0.05, CHANCE = 1;
/** Told in more places than this, it is no secret. */
const COMMONPLACE = 3;

/** Read the whole manuscript once: scenes, who is in each, what each passage is about, and the lines nobody could say. */
export function readKnowledge(input: KnowledgeInput): KnowledgeBook {
  const locale = input.locale ?? 'es';
  const names = nameIndex(input.characters);
  const lexicon: Lexicon = {
    english: locale === 'en',
    key: JSON.stringify([locale, input.characters.map((c) => [c.id, c.name, c.aliases]), input.entities]),
    names, nameWords: new Set(names.flatMap(({ folded }) => folded.split(' '))),
    entities: (input.entities ?? []).flatMap(({ id, names }) => names.map(foldText).filter((n) => n.length >= 3)
      .map((n) => ({ id, name: n, search: new RegExp(`(^|[^\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`, 'u') }))),
  };
  const passages: Passage[] = [];
  const scenes: Scene[] = [];
  input.chapters.forEach((chapter, chapterIndex) => {
    let scene: Scene | null = null;
    for (const paragraph of chapter.paragraphs) {
      if (!/[\p{L}\p{N}]/u.test(paragraph.text)) { scene = null; continue; }
      if (chapter.breaks?.includes(paragraph.index)) scene = null;
      if (!scene) { scene = { writingId: chapter.writingId, chapterIndex, from: paragraph.index, to: paragraph.index, present: new Map() }; scenes.push(scene); }
      const current: Scene = scene;
      current.to = paragraph.index;
      const arrive = (id: string, enters: boolean, exits: boolean) => {
        const stays = current.present.get(id) ?? [];
        const last = stays.at(-1);
        if (!last) stays.push([enters ? paragraph.index : current.from, exits ? paragraph.index : Infinity]);
        else if (last[1] !== Infinity && last[1] < paragraph.index) stays.push([paragraph.index, exits ? paragraph.index : Infinity]);
        else if (exits) last[1] = paragraph.index;
        current.present.set(id, stays);
      };
      if (chapter.narratorId) arrive(chapter.narratorId, false, false);
      const speaker = paragraph.line?.speakerId ?? null;
      if (speaker) arrive(speaker, false, false);
      const { acts, narrated, told } = digestOf(paragraph, lexicon, locale);
      for (const { id, exits, enters } of acts) arrive(id, enters, exits);
      // A line is one passage, a paragraph of narration another: what is told together is known together.
      const ref = { writingId: chapter.writingId, chapter: chapter.chapter, paragraph: paragraph.index, scene: scenes.length - 1 };
      if (narrated) passages.push({ ...ref, ...narrated, order: passages.length, by: null });
      if (told && paragraph.line) passages.push({ ...ref, ...told, order: passages.length, by: speaker, line: paragraph.line });
    }
  });

  const frequency = new Map<string, number>();
  for (const { terms } of passages) for (const term of terms.keys()) frequency.set(term, (frequency.get(term) ?? 0) + 1);
  const rate = (term: string) => Math.max((frequency.get(term) ?? 0) / (passages.length + BACKGROUND), term.startsWith('~') ? 0.02 : term.startsWith('@') ? 0.01 : 0);
  const weight = (term: string) => {
    if (term.startsWith('@')) return NAME_WEIGHT;
    if (term.startsWith('~')) return 0.2;
    const often = rate(term);
    return often <= 0.004 ? 1 : often <= 0.01 ? 0.6 : 0.2;
  };
  // Expected passages with these words in common, out of every choice of that many words of the line.
  const byChance = (shared: readonly string[], words: number, passagesBefore: number) => {
    let expected = Math.max(200, passagesBefore);
    shared.forEach((term, n) => { expected *= rate(term) * (words - n) / (n + 1); });
    return expected;
  };
  const inScene = (characterId: string, passage: Pick<Passage, 'scene' | 'paragraph'>) =>
    (scenes[passage.scene]?.present.get(characterId) ?? []).some(([from, to]) => passage.paragraph >= from && passage.paragraph <= to);

  // What the author keeps in the ledger, by chapter.
  const chapterOrder = new Map(input.chapters.map((c, index) => [c.writingId, index]));
  const learnt = new Map<string, Array<{ at: number; terms: Set<string>; writingId: string }>>();
  const maybe = new Set<string>();
  for (const { characterId, entry } of input.placed ?? []) {
    const at = chapterOrder.get(entry.writingId);
    if (at === undefined) continue;
    if (entry.kind === 'learns') {
      const terms = new Set(termsOf(`${entry.fact ?? ''} ${entry.quote ?? ''} ${entry.text ?? ''}`, lexicon).keys());
      learnt.set(characterId, [...(learnt.get(characterId) ?? []), { at, writingId: entry.writingId, terms }]);
    } else if (entry.kind !== 'actsOn') maybe.add(`${characterId}|${entry.writingId}`);
  }
  for (const { characterId, writingId } of input.presences ?? []) maybe.add(`${characterId}|${writingId}`);

  const known = new Map(input.characters.map((c) => [c.id, new Set(termsOf(`${c.name} ${input.cards?.[c.id] ?? ''}`, lexicon).keys())]));
  const postings = new Map<string, Passage[]>();
  const findings: KnowledgeFinding[] = [];
  const holds = (set: ReadonlySet<string>, term: string) => set.has(term) || set.has(term.startsWith('~') ? term.slice(1) : `~${term}`);
  const solid = (term: string) => !term.startsWith('@') && !term.startsWith('~');

  for (const passage of passages) {
    const chapterIndex = scenes[passage.scene].chapterIndex;
    const { line } = passage;
    if (line?.speakerId && line.anchor && line.confidence >= SURE) {
      const speaker = line.speakerId, mine = known.get(speaker) ?? new Set<string>();
      const ledger = learnt.get(speaker) ?? [];
      const granted = new Set(ledger.filter(({ at }) => at <= chapterIndex).flatMap(({ terms }) => [...terms]));
      const strange = new Set([...passage.terms.keys()].filter((term) => solid(term) && weight(term) >= 0.6 && !holds(mine, term) && !holds(granted, term)));
      let best: { source: Passage; score: number; unknown: string[]; chance: number } | null = null;
      for (const source of new Set([...strange].flatMap((term) => postings.get(term) ?? []))) {
        if (source.by === speaker || inScene(speaker, source)) continue;
        const shared = [...passage.terms.keys()].filter((term) => source.terms.has(term));
        const unknown = shared.filter((term) => strange.has(term));
        const score = shared.reduce((sum, term) => sum + weight(term), 0);
        if (score < 1.8) continue;
        const chance = byChance(shared, passage.terms.size, passage.order);
        if (chance >= CHANCE) continue;
        if (!best || score > best.score || (score === best.score && source.by === null && best.source.by !== null)) best = { source, score, unknown, chance };
      }
      if (best) {
        const [first, ...rest] = best.unknown.map((term) => postings.get(term) ?? []).sort((a, b) => a.length - b.length);
        if (first.filter((other) => rest.every((list) => list.includes(other))).length > COMMONPLACE) best = null;
      }
      // A day lived before this one counts, even when the book tells it later.
      const day = input.chapters[chapterIndex].start ?? null;
      const wanted = best?.unknown ?? [];
      const lived = best !== null && day !== null && passages.some((other) => {
        const when = input.chapters[scenes[other.scene].chapterIndex].end ?? null;
        return when !== null && when < day && (other.by === speaker || inScene(speaker, other)) && wanted.every((term) => other.terms.has(term));
      });
      if (best && !lived) {
        const { source, score, unknown, chance } = best;
        const later = ledger.find(({ at, terms }) => at > chapterIndex && unknown.some((term) => holds(terms, term)));
        findings.push({
          id: `cannot-know:${speaker}:${hash(`${foldText(line.quote).slice(0, 80)}|${unknown.map((term) => term.startsWith('#') ? foldText(passage.terms.get(term)!) : term).sort().join(',')}`)}`,
          characterId: speaker, writingId: passage.writingId, chapter: passage.chapter, lineId: line.id, anchor: line.anchor, quote: line.text,
          words: unknown.map((term) => passage.terms.get(term)!), source: hiddenRef(scenes, source, input.characters),
          ...(later ? { learnsIn: later.writingId } : {}),
          certain: Boolean(later) || (!maybe.has(`${speaker}|${source.writingId}`) && chance < SURPRISING && (unknown.length >= 2 || score >= 2.5)),
        });
      }
    }
    // Everybody there takes it in; a thought stays with whoever thinks it.
    for (const { id } of input.characters) {
      if (id !== passage.by && (line?.thought || !inScene(id, passage))) continue;
      const set = known.get(id)!;
      for (const term of passage.terms.keys()) set.add(term);
    }
    for (const term of passage.terms.keys()) { const list = postings.get(term); if (list) list.push(passage); else postings.set(term, [passage]); }
  }
  return { characters: input.characters, passages, scenes, frequency, findings, present: inScene };
}

const passageRef = ({ writingId, chapter, paragraph, column, quote }: Passage): PassageRef => ({ writingId, chapter, paragraph, column, quote });
function hiddenRef(scenes: readonly Scene[], passage: Passage, characters: readonly VoiceCharacter[]): HiddenPassage {
  const { present } = scenes[passage.scene];
  const there = characters.filter(({ id }) => (present.get(id) ?? []).some(([from, to]) => passage.paragraph >= from && passage.paragraph <= to)).map(({ id }) => id);
  return { ...passageRef(passage), present: there, ...(passage.by ? { by: passage.by } : {}) };
}

export interface KnowledgeView {
  characterId: string;
  knows: KnownPassage[];
  cannotKnow: HiddenPassage[];
  /** Totals before the limit. */
  total: { knows: number; cannotKnow: number };
}

/**
 * What a character has seen and been told up to a place, and what the reader
 * knows and they do not. Only passages that carry something the story comes back
 * to are listed, the weightiest first when there are too many.
 */
export function knowledgeAt(book: KnowledgeBook, characterId: string, until: { writingId: string; paragraph?: number } | null, placed: readonly PlacedLine[] = [], limit = 40): KnowledgeView {
  let last = until ? 0 : book.passages.length;
  if (until) book.passages.forEach((p, index) => { if (p.writingId === until.writingId && (until.paragraph === undefined || p.paragraph <= until.paragraph)) last = index + 1; });
  const read = book.passages.slice(0, last);
  const seen = new Set<string>();
  const mine: Array<{ passage: Passage; how: KnowingHow }> = [], hidden: Passage[] = [];
  for (const passage of read) {
    const { line } = passage;
    if (passage.by === characterId || (book.present(characterId, passage) && !line?.thought)) {
      mine.push({ passage, how: passage.by === characterId ? 'said' : line ? 'told' : 'witnessed' });
      for (const term of passage.terms.keys()) seen.add(term);
    } else hidden.push(passage);
  }
  const most = Math.max(6, book.passages.length * 0.03);
  const heft = (passage: Passage, fresh: boolean) => [...passage.terms.keys()].filter((term) => {
    const f = book.frequency.get(term) ?? 0;
    return !/^[@~]/.test(term) && f >= 2 && f <= most && (!fresh || !seen.has(term));
  }).length;
  const heaviest = <T,>(rows: readonly T[], passage: (row: T) => Passage, fresh: boolean) => {
    const scored = rows.map((row) => ({ row, w: heft(passage(row), fresh) })).filter(({ w }) => w > 0);
    const kept = new Set([...scored].sort((a, b) => b.w - a.w || passage(a.row).order - passage(b.row).order).slice(0, limit));
    return { rows: scored.filter((item) => kept.has(item)).map(({ row }) => row), total: scored.length };
  };
  const knownRows = heaviest(mine, ({ passage }) => passage, false);
  const hiddenRows = heaviest(hidden, (p) => p, true);
  const chapters = new Set(read.map(({ writingId }) => writingId));
  const ledger: KnownPassage[] = placed.filter((row) => row.characterId === characterId && row.entry.kind === 'learns' && chapters.has(row.entry.writingId))
    .map(({ entry, chapter }) => ({ how: 'learnt' as const, writingId: entry.writingId, chapter, paragraph: -1, column: 0, quote: entry.fact ?? entry.quote ?? entry.text ?? '', ledgerId: entry.id, ...(entry.fromId ? { by: entry.fromId } : {}) }));
  return {
    characterId,
    knows: [...ledger, ...knownRows.rows.map(({ passage, how }) => ({ ...passageRef(passage), how, ...(how === 'told' && passage.by ? { by: passage.by } : {}) }))],
    cannotKnow: hiddenRows.rows.map((passage) => hiddenRef(book.scenes, passage, book.characters)),
    total: { knows: knownRows.total + ledger.length, cannotKnow: hiddenRows.total },
  };
}
