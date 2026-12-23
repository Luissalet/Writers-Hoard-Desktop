// The letter a book is translated under, proposed from what the manuscript
// already says: who tells it and when, who calls whom «usted» and where that
// changes, how each character talks, and every name with a decision to take.
// A model may improve the proposal; the author has the last word.
import type { VoiceProfile } from '@/engines/writings/voice/profile';
import type { CodexEntry, Writing } from '@/types';
import { readAliases } from '@/services/codexReference/aliases';
import { generateId } from '@/utils/idGenerator';
import type { ChapterCast } from './cast';
import { baseOf, profileOf, TWO_FORMS } from './languages';
import type { SourceBlock } from './source';
import { findForms, foldSame, withoutArticle } from './terms';
import type { Address, AddressForm, Charter, Term, TermKind, VoiceNote } from './types';

export interface CharterChapter { writing: Pick<Writing, 'id' | 'title' | 'chapter'>; blocks: SourceBlock[]; cast: ChapterCast }
export interface CharterInput {
  chapters: readonly CharterChapter[];
  codex: readonly CodexEntry[];
  profiles: readonly VoiceProfile[];
  descriptions: Readonly<Record<string, string>>;
  /** Where in the story a character begins to talk another way, already said in words. */
  turns?: Readonly<Record<string, string>>;
  source: string;
  target: string;
  /** The author's language: the letter is written for them. */
  locale: 'es' | 'en';
}
export interface CharterFacts { person: 'first' | 'third' | 'unknown'; tense: 'past' | 'present' | 'unknown'; otherTense: string[]; units: string[]; narration: string[] }
export interface CharterProposal { charter: Charter; terms: Term[]; facts: CharterFacts; counts: Record<string, number> }

const set = (list: string) => new Set(list.split(' '));
const FIRST: Record<string, ReadonlySet<string>> = { es: set('yo me mi mis conmigo nosotros nosotras nos nuestro nuestra nuestros nuestras'), en: set('i me my mine we us our'), fr: set('je me moi mon ma mes nous notre nos'), de: set('ich mich mir mein meine meinen wir uns unser'), it: set('io mi me mio mia miei noi ci nostro'), pt: set('eu me mim meu minha meus comigo nós nosso nossa') };
const PAST: Record<string, RegExp> = {
  es: /^(?:era|eran|fue|fueron|hubo|dijo|hizo|vio|dio|puso|tuvo|vino|quiso|supo|pudo|trajo|\p{L}{3,}(?:ó|aba|aban|ía|ían|aron|ieron))$/u,
  en: /^(?:was|were|had|did|said|went|came|saw|took|got|made|knew|thought|told|felt|left|kept|stood|sat|began|\p{L}{3,}ed)$/u,
};
const PRESENT: Record<string, ReadonlySet<string>> = { es: set('es son está están hay tiene tienen dice va hace mira sale llega parece puede quiere sabe entra abre cierra sube baja vuelve lleva deja sigue pone coge queda'), en: set('is are has have does says goes comes sees takes gets makes knows thinks looks opens turns walks stands sits') };

const ADDRESS: Record<string, Array<[AddressForm, RegExp]>> = {
  es: [
    ['vos', /(?<!\p{L})(?:vos|sos|tenés|querés|podés|sabés|venís|andás|mirá|decime|vení|dejá|hacé|sentate|callate)(?!\p{L})/giu],
    ['usted', /(?<!\p{L})(?:usted|ustedes|dígame|perdone|disculpe|oiga|mire|venga|pase|siéntese|espere|diga|déjeme|permítame|tenga|créame|váyase|cállese|don \p{Lu}\p{L}+|doña \p{Lu}\p{L}+|señor|señora|señorita)(?!\p{L})/giu],
    ['tu', /(?<!\p{L})(?:tú|ti|te|tus?|contigo|eres|estás|tienes|quieres|puedes|sabes|vienes|vas|has|haces|dices|crees|ves|piensas|debes|necesitas|recuerdas|acuerdas|llevas|dime|oye|ven|cállate|siéntate|déjame|mírame|escúchame|dímelo|fuiste|hiciste|dijiste|viste|tenías|eras|estabas|serás|podrás)(?!\p{L})/giu],
  ],
  fr: [['usted', /(?<!\p{L})(?:vous|votre|vos|monsieur|madame)(?!\p{L})/giu], ['tu', /(?<!\p{L})(?:tu|te|toi|ton|ta|tes|t['’])(?!\p{L})/giu]],
  de: [['usted', /(?<!\p{L})(?:Sie|Ihnen|Ihr|Ihre|Ihren)(?!\p{L})/gu], ['tu', /(?<!\p{L})(?:du|dich|dir|dein|deine|deinen)(?!\p{L})/giu]],
  it: [['usted', /(?<!\p{L})(?:Lei|La prego|signore|signora)(?!\p{L})/gu], ['tu', /(?<!\p{L})(?:tu|ti|te|tuo|tua|tuoi|sei|hai|vuoi|puoi)(?!\p{L})/giu]],
};

/** «Pues corta, Eladio»: an order to somebody called by name. */
const ORDER = /^[\s¿¡]*(?:(?:pues|anda|venga|bueno|ya|no)\s*,?\s+)?(?:corta|sube|baja|entra|sal|calla|toma|trae|cuenta|dame|ponte|quédate|vete|espera|escucha|abre|cierra|deja|coge|pasa|vuelve|habla|háblame|di|haz|pon|ten|perdona|perdóname|ayúdame|enséñame|dale|corre|para|sigue|empieza|acaba)(?!\p{L})/iu;

const UNITS: Array<[string, RegExp]> = [
  ['kilómetros|kilometres', /(?<!\p{L})(?:kil[oó]metros?|km|kilomet(?:re|er)s?)(?!\p{L})/iu], ['metros|metres', /(?<!\p{L})(?:metros?|met(?:re|er)s?)(?!\p{L})/iu], ['leguas|leagues', /(?<!\p{L})(?:leguas?|leagues?)(?!\p{L})/iu],
  ['millas|miles', /(?<!\p{L})(?:millas?|miles?)(?!\p{L})/iu], ['grados|degrees', /(?<!\p{L})(?:grados|degrees)(?!\p{L})/iu], ['kilos|kilos', /(?<!\p{L})(?:kilos?|kilogramos?|pounds?)(?!\p{L})/iu],
  ['litros|litres', /(?<!\p{L})(?:litros?|lit(?:re|er)s?)(?!\p{L})/iu], ['pesetas|pesetas', /(?<!\p{L})(?:pesetas?|duros?)(?!\p{L})/iu], ['euros|euros', /(?<!\p{L})euros?(?!\p{L})/iu],
];
const CULTURE = 'siesta tapa tapas botijo sobremesa verbena romería cortijo masía patio tertulia duende mantilla capea chiringuito aguardiente orujo vermú vermut merienda churros gazpacho turrón villancico sereno porrón alpargatas boina guardia_civil mus zarzuela copla botica ultramarinos estanco peineta procesión'.split(' ').map((w) => w.replace('_', ' '));
const PLACE_WORDS = set('torre puerta río rio monte bosque calle callejón plaza casa caserón castillo isla valle lago mar cabo faro puente ciudad villa pueblo barrio camino sierra cueva templo iglesia ermita palacio reino imperio puerto playa muelle estación hospital hotel café bar taberna posada molino fuente cementerio parque avenida paseo mercado tower gate river mount forest street square house castle island valley lake sea cape bridge city town road cave temple church palace kingdom empire port harbour harbor beach station inn tavern mill market');
const GROUP_WORDS = set('consejo orden gremio compañía hermandad casa banda guardia ejército comisión junta council order guild company brotherhood guard army');
const PLACE_FIELD = /habla|voz|voice|speech|speaks|dialect|acento|accent/i;

const lower = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];
const chapterName = (writing: CharterChapter['writing'], es: boolean) => typeof writing.chapter === 'number' ? `${es ? 'capítulo' : 'chapter'} ${writing.chapter}` : `«${writing.title}»`;

function narrationOf(chapter: CharterChapter): string[] {
  return chapter.blocks.filter((b) => b.role === 'text').flatMap((block) => block.sentences.flatMap((s, at) => chapter.cast.of(block.index, at).kind === 'narration' ? [s.plain] : []));
}
function tenseOf(texts: readonly string[], tag: string): { past: number; present: number } {
  const past = PAST[baseOf(tag)], present = PRESENT[baseOf(tag)], out = { past: 0, present: 0 };
  if (past && present) for (const word of texts.flatMap(lower)) { if (past.test(word)) out.past++; else if (present.has(word)) out.present++; }
  return out;
}

function readFacts({ chapters, source, locale }: CharterInput): CharterFacts {
  const narration = chapters.flatMap(narrationOf), all = narration.flatMap(lower), first = FIRST[baseOf(source)];
  const mine = first ? all.filter((word) => first.has(word)).length / Math.max(1, all.length) : 0;
  const total = tenseOf(narration, source), text = chapters.flatMap((c) => c.blocks.map((b) => b.plain)).join('\n');
  const tense = total.past + total.present < 6 ? 'unknown' : total.past >= total.present ? 'past' : 'present';
  const otherTense = tense === 'unknown' ? [] : chapters.filter((c) => { const t = tenseOf(narrationOf(c), source); return t.past + t.present >= 8 && (tense === 'past' ? t.present > t.past * 1.5 : t.past > t.present * 1.5); }).map((c) => chapterName(c.writing, locale === 'es'));
  return {
    person: !first || all.length < 40 ? 'unknown' : mine > 0.02 ? 'first' : 'third', tense, otherTense,
    units: UNITS.filter(([, pattern]) => pattern.test(text)).map(([name]) => name.split('|')[locale === 'es' ? 0 : 1]), narration: narration.slice(0, 60),
  };
}

/** Each pair that talks, with the form of address stretch by stretch: a new stage opens when it changes and stays. */
export function readAddress(chapters: readonly CharterChapter[], source: string): Address[] {
  const forms = ADDRESS[baseOf(source)];
  if (!forms) return [];
  const pairs = new Map<string, Address>(), named = new Set<string>();
  for (const { writing, blocks, cast } of chapters) for (const line of cast.lines) {
    // A form of address only counts when the text itself says who is talking.
    if (!line.toId || !line.sure) continue;
    const counts = forms.map(([form, pattern]) => ({ form, hits: line.text.match(pattern)?.length ?? 0 }));
    if (line.called && baseOf(source) === 'es' && ORDER.test(line.text)) counts.find((c) => c.form === 'tu')!.hits++;
    const best = counts.filter((c) => c.hits).sort((a, b) => b.hits - a.hits);
    if (!best.length || (best[1] && best[1].hits === best[0].hits)) continue;
    const id = `${line.speakerId}>${line.toId}`, pair = pairs.get(id) ?? { id, from: line.speakerId, to: line.toId, stages: [], target: '', by: 'proposal' as const };
    pairs.set(id, pair);
    if (line.called) named.add(id);
    const last = pair.stages.at(-1);
    if (last?.form === best[0].form) { last.count++; continue; }
    const paragraph = blocks.filter((b) => b.role === 'text').findIndex((b) => b.index === line.block);
    pair.stages.push({ form: best[0].form, writingId: writing.id, paragraph, quote: line.text.slice(0, 140), count: 1 });
  }
  // One stray form between two stretches of the other is a slip or another reading, not a change of treatment.
  for (const pair of pairs.values()) {
    pair.stages = pair.stages.filter((stage, i, all) => !(stage.count === 1 && i > 0 && i < all.length - 1 && all[i - 1].form === all[i + 1].form));
    pair.stages = pair.stages.reduce<Address['stages']>((out, stage) => { const last = out.at(-1); if (last?.form === stage.form) last.count += stage.count; else out.push({ ...stage }); return out; }, []);
  }
  const times = (pair: Address) => pair.stages.reduce((n, s) => n + s.count, 0);
  // Heard once and without a name, it may have been said to somebody else in the room.
  return [...pairs.values()].filter((pair) => named.has(pair.id) || times(pair) > 1).sort((a, b) => times(b) - times(a));
}

function addressPlan(pair: Address, target: string, chapters: readonly CharterChapter[], es: boolean): string {
  const two = TWO_FORMS[baseOf(target)], first = pair.stages[0]?.form, last = pair.stages.at(-1)?.form;
  const turn = pair.stages.length > 1 ? chapters.find((c) => c.writing.id === pair.stages.at(-1)!.writingId) : undefined, where = turn && chapterName(turn.writing, es);
  const said = (form: AddressForm | undefined) => two ? form === 'usted' ? two.usted : two.tu
    : form === 'usted' ? es ? 'distancia: apellido o «sir»/«ma’am», frases completas, sin contracciones' : 'distance: surname or “sir”/“ma’am”, full sentences, no contractions'
      : es ? 'cercanía: nombre de pila y contracciones' : 'closeness: first name and contractions';
  if (where && first !== last) return es ? `${cap(said(first))}. Desde ${where.startsWith('«') ? '' : 'el '}${where}, ${said(last)}.` : `${cap(said(first))}. From ${where} on, ${said(last)}.`;
  return `${cap(said(first))}.`;
}
const cap = (text: string) => text ? text[0].toUpperCase() + text.slice(1) : text;

function voiceNotes({ codex, profiles, descriptions, turns = {}, locale }: CharterInput): VoiceNote[] {
  const es = locale === 'es';
  return codex.filter((e) => e.type === 'character').flatMap((entry): VoiceNote[] => {
    const profile = profiles.find((p) => p.characterId === entry.id);
    const written = descriptions[entry.id] ?? Object.entries(entry.fields ?? {}).find(([key, value]) => PLACE_FIELD.test(key) && value.trim())?.[1].trim();
    if (!written && !turns[entry.id] && (!profile || profile.lines < 3)) return [];
    const measured: string[] = [];
    if (profile && profile.lines >= 3) {
      if (profile.sentenceMean && profile.sentenceMean <= 5.5) measured.push(es ? 'frases muy cortas' : 'very short sentences');
      else if (profile.sentenceMean >= 13) measured.push(es ? 'frases largas' : 'long sentences');
      if (profile.questions >= 0.45) measured.push(es ? 'contesta con preguntas' : 'answers with questions');
      if (profile.exclamations >= 0.35) measured.push(es ? 'exclama mucho' : 'exclaims a lot');
      if (profile.ellipses >= 0.3) measured.push(es ? 'deja frases sin acabar' : 'leaves sentences unfinished');
      if (profile.catchphrases.length) measured.push(`${es ? 'repite' : 'repeats'} ${profile.catchphrases.slice(0, 3).map((c) => `«${c.phrase}»`).join(', ')}`);
    }
    const source = [written?.replace(/\s+/g, ' ').slice(0, 300), measured.length ? cap(measured.join(', ')) : '', turns[entry.id]].filter(Boolean).map((t) => t!.replace(/\.$/, '')).join('. ');
    return source ? [{ characterId: entry.id, source: `${source}.`, target: '', by: 'proposal' }] : [];
  }).slice(0, 24);
}

const RUN = 5, REFRAIN = 7;
/** Words no phrase ends on. */
const LOOSE = set('y e o u la el los las lo le les de del que a al en un una con por para su sus se me te no and or the a an of to in on at with for his her its their that he she it');
/** Runs of words the book says more than once, as long as they go: a refrain, a formula, a way of starting. */
export function refrainsOf(sentences: readonly string[]): Array<{ text: string; count: number }> {
  const lists = sentences.map((s) => [...s.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ word: foldSame(m[0]), start: m.index, end: m.index + m[0].length })));
  const grams = new Map<string, Array<[number, number]>>();
  lists.forEach((list, i) => { for (let k = 0; k + RUN <= list.length; k++) { const key = list.slice(k, k + RUN).map((w) => w.word).join(' '); grams.set(key, [...(grams.get(key) ?? []), [i, k]]); } });
  const found = new Map<string, { text: string; where: Set<number> }>();
  for (const places of grams.values()) {
    if (places.length < 2 || places.length > 40) continue;
    const [i, k] = places[0];
    for (const [j, m] of places.slice(1)) {
      if (i === j) continue;
      let before = 0, after = RUN;
      while (k - before > 0 && m - before > 0 && lists[i][k - before - 1].word === lists[j][m - before - 1].word) before++;
      while (k + after < lists[i].length && m + after < lists[j].length && lists[i][k + after].word === lists[j][m + after].word) after++;
      const run = lists[i].slice(k - before, k + after);
      while (run.length && LOOSE.has(run.at(-1)!.word)) run.pop();
      const key = run.map((w) => w.word).join(' ');
      if (run.length < RUN || run.length > 18 || run.filter((w) => w.word.length >= 5).length < 2) continue;
      // «En el escalón cuarenta y uno», twice, is a place in the story; a refrain is long, or insists.
      if (run.length < REFRAIN) { const text = run.map((w) => w.word).join(' '); if (lists.filter((l) => ` ${l.map((w) => w.word).join(' ')} `.includes(` ${text} `)).length < 3) continue; }
      const row = found.get(key) ?? { text: sentences[i].slice(run[0].start, run.at(-1)!.end), where: new Set([i]) };
      row.where.add(j);
      found.set(key, row);
    }
  }
  const rows = [...found].map(([key, { text, where }]) => ({ key, text, count: where.size })).sort((a, b) => b.key.length - a.key.length);
  return rows.filter((row, i) => !rows.slice(0, i).some((longer) => longer.count >= row.count && longer.key.includes(row.key))).sort((a, b) => b.count - a.count || b.key.length - a.key.length).map(({ text, count }) => ({ text, count }));
}

/** Names, places, nicknames, refrains and words of the house, each with what to do about it. */
function proposeTerms({ chapters, codex, source, locale }: CharterInput): { terms: Term[]; counts: Record<string, number> } {
  const es = locale === 'es', tag = source, sentences = chapters.flatMap((c) => c.blocks.flatMap((b) => b.sentences.map((s) => s.plain)));
  const text = sentences.join('\n'), common = new Set((text.match(/(?<![\p{L}])\p{Ll}\p{L}{2,}/gu) ?? []).map(foldSame));
  const terms: Term[] = [], counts: Record<string, number> = {}, known = new Set<string>();
  const add = (kind: TermKind, rule: Term['rule'], name: string, extra: Partial<Term> = {}) => {
    const clean = kind === 'phrase' ? name.trim() : withoutArticle(name, tag), key = foldSame(clean);
    const count = findForms(text, [clean, ...(extra.forms ?? [])]).length;
    if (!clean || known.has(key) || !count) return;
    known.add(key);
    const id = generateId('tt');
    counts[id] = count;
    terms.push({ id, source: clean, target: rule === 'keep' ? clean : '', kind, rule, by: 'proposal', ...extra });
  };
  const speaks = (name: string) => name.split(/\s+/).some((word) => word.length > 3 && (PLACE_WORDS.has(word.toLowerCase()) || GROUP_WORDS.has(word.toLowerCase()) || common.has(foldSame(word))));
  for (const entry of codex) {
    const title = entry.title.trim(), aliases = readAliases(entry.fields ?? {});
    if (entry.type === 'character') {
      const nick = (name: string) => /^(?:el|la|los|las|the|le|les|der|die)\s/i.test(name) || !/\p{Lu}/u.test(name);
      // «la Chispa» among the other names of «Chispa» gives it away.
      if (nick(title) || aliases.some((a) => nick(a) && foldSame(withoutArticle(a, tag)) === foldSame(title))) add('nickname', 'translate', title, { codexId: entry.id, why: es ? 'Es un mote: dice algo de quien lo lleva.' : 'A nickname: it says something about them.' });
      else add('person', 'keep', title, { codexId: entry.id, forms: [...new Set([title.split(/\s+/)[0], ...aliases.filter((a) => !nick(a))])].filter((f) => f !== title && f.length > 2) });
      for (const alias of aliases.filter(nick)) add('nickname', 'translate', alias, { codexId: entry.id, why: es ? `Así llaman a ${title}.` : `What they call ${title}.` });
    } else if (['location', 'faction', 'item'].includes(entry.type)) {
      const kind: TermKind = entry.type === 'location' ? 'place' : entry.type === 'faction' ? 'group' : 'object', plain = speaks(withoutArticle(title, tag));
      if (/\p{Lu}/u.test(withoutArticle(title, tag)[0] ?? '') || plain) add(kind, plain ? 'translate' : 'keep', title, { codexId: entry.id, forms: aliases, ...(plain ? { why: es ? 'El nombre describe el sitio.' : 'The name describes it.' } : {}) });
    }
  }
  // Capitals in the middle of a sentence that no card holds.
  const found = new Map<string, { count: number; article: number; at: number; near: number }>();
  for (const sentence of sentences) for (const match of sentence.matchAll(/(?<=[\p{Ll},;:»”] )\p{Lu}[\p{L}'’-]+(?: (?:de|del|de la|de los|de las|of|of the|y) \p{Lu}[\p{L}'’-]+| \p{Lu}[\p{L}'’-]+)*/gu)) {
    const row = found.get(match[0]) ?? { count: 0, article: 0, at: 0, near: 0 }, before = sentence.slice(0, match.index);
    row.count++;
    if (/(?:^|\s)(?:en|desde|hacia|hasta|in|from|towards?|near)\s$/i.test(before)) row.at++;
    else if (/(?:^|\s)(?:a|de|por|to|of|through)\s$/i.test(before)) row.near++;
    if (/(?:^|\s)(?:el|la|los|las|del|al|the)\s$/i.test(sentence.slice(0, match.index))) row.article++;
    found.set(match[0], row);
  }
  for (const [name, { count, article, at, near }] of [...found].sort((a, b) => b[1].count - a[1].count)) {
    const several = name.includes(' '), describes = article > 0 && speaks(name);
    if (known.has(foldSame(name)) || /^(?:Dios|God|Usted|I)$/.test(name) || (several ? count < (describes ? 1 : 2) : count < (describes ? 2 : 3))) continue;
    if (terms.some((t) => [t.source, ...(t.forms ?? [])].some((form) => foldSame(form).split(' ').includes(foldSame(name))))) continue;
    // Somewhere one is, or goes to: it may have a name of its own in the other language, so nobody decides it blind.
    const place = at > 0 && at + near >= count * 0.6;
    const first = name.toLowerCase().split(' ')[0], kind: TermKind = place || PLACE_WORDS.has(first) ? 'place' : GROUP_WORDS.has(first) ? 'group' : describes ? 'object' : 'person';
    add(kind, describes || place ? 'translate' : 'keep', name);
  }
  // What the book comes back to has to say the same thing every time.
  for (const { text: refrain, count } of refrainsOf(chapters.flatMap((c) => c.blocks.filter((b) => b.role === 'text').flatMap((b) => b.sentences.map((s) => s.plain)))).slice(0, 12)) add('phrase', 'translate', refrain, { why: es ? `Se repite ${count} veces: siempre con las mismas palabras.` : `Comes back ${count} times: always in the same words.` });
  if (baseOf(source) === 'es') for (const word of CULTURE) add('culture', 'keep', word, { why: es ? 'No tiene un equivalente exacto.' : 'It has no exact equivalent.' });
  return { terms: terms.slice(0, 160), counts };
}

export function proposeCharter(input: CharterInput): CharterProposal {
  const es = input.locale === 'es', facts = readFacts(input), english = baseOf(input.target) === 'en', fromSpanish = baseOf(input.source) === 'es';
  const address = readAddress(input.chapters, input.source).slice(0, 40);
  for (const pair of address) pair.target = addressPlan(pair, input.target, input.chapters, es);
  const person = facts.person === 'first' ? es ? 'Primera persona' : 'First person' : facts.person === 'third' ? es ? 'Tercera persona' : 'Third person' : '';
  const other = facts.otherTense.length ? facts.otherTense.join(', ') : '';
  const tense = facts.tense === 'past'
    ? (es ? 'En pasado' : 'Past tense') + (english && fromSpanish ? es ? ': past simple; el imperfecto, «used to» o «would» solo cuando es costumbre' : ': past simple; the Spanish imperfect becomes “used to” or “would” only for habits' : '') + '.'
    : facts.tense === 'present' ? es ? 'En presente, también en la traducción.' : 'Present tense, in the translation too.' : '';
  return {
    facts, ...proposeTerms(input),
    charter: {
      narrator: person ? `${person}. ${es ? 'La misma distancia, el mismo largo de frase y las repeticiones que el autor ha querido.' : 'The same distance, the same length of sentence and the repetitions the author chose.'}` : '',
      tense: tense + (tense && other ? es ? ` Cambia en ${other}: se respeta.` : ` It changes in ${other}: kept.` : ''),
      units: facts.units.length ? es ? `Aparecen ${facts.units.join(', ')}. Se quedan como están.` : `The book uses ${facts.units.join(', ')}. They stay as they are.` : '',
      keep: '', notes: '', dialogue: profileOf(input.target).dialogue, address, voices: voiceNotes(input),
    },
  };
}
