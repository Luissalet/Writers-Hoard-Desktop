// From a take to pages. The narrator chooses, joins and cuts; what it may not do
// is checked line by line: no line nobody said, nothing from a head that is not
// the teller's, none of the tired phrases. A paragraph that fails is done again.
import { splitParagraph } from '../voice/dialogue';
import { declines } from './parse';
import type { Craft } from './engine';
import { RehearsalError } from './engine';
import { mendMessages, narratorMessages, type Message, type Telling } from './prompts';
import { faultGroup } from './reader';
import { styleGap, styleInWords, type NarrationStyle } from './style';
import { fold, sentences, shortName, wordsIn } from './text';
import { MANNERS, type Beat, type Draft, type DraftParagraph, type Lang, type Manner, type Setup } from './types';
import { proseIn, vicesIn, type Fault, type ViceGroup } from './vices';
import { slipsIn } from './wall';

export const PROSE_GROUPS: readonly ViceGroup[] = [
  { id: 'invented', part: 'says', name: { es: 'Réplica que nadie ha dicho', en: 'A line nobody said' }, ask: { es: 'Esa réplica no está en la toma. Quítala o pon la que hay.', en: 'That line is not in the take. Drop it or use the one there is.' } },
  { id: 'head', part: 'does', name: { es: 'Entra en otra cabeza', en: 'Goes into another head' }, ask: { es: 'Eso no lo puede saber quien cuenta. Solo lo que se ve.', en: 'Whoever tells it cannot know that. Only what can be seen.' } },
  { id: 'gloss', part: 'does', name: { es: 'Explica lo que se acaba de ver', en: 'Explains what was just seen' }, ask: { es: 'No lo expliques. Quita esa frase.', en: 'Do not explain it. Cut that sentence.' } },
  { id: 'worn', part: 'does', name: { es: 'Frase gastada', en: 'Worn phrase' }, ask: { es: 'Dilo con lo que hay delante, o no lo digas.', en: 'Say it with what is there, or leave it out.' } },
];

const WORN: Record<Lang, Array<readonly [string, Fault['weight'], RegExp]>> = {
  es: [
    ['worn', 3, /algo en (?:su|la) (?:voz|mirada|gesto|tono|interior|cara|expresion)|no pudo evitar|por primera vez en (?:anos|mucho tiempo|la noche|semanas|meses)|una mezcla de|cargad[oa]s? de|tenid[oa]s? de|el peso de|la sombra de|las palabras (?:quedaron|flotaron|se quedaron|cayeron)|qued(?:o|aron) (?:flotando|suspendid)|en el aire/gu],
    ['worn', 2, /de (?:pronto|repente)|en ese (?:momento|instante)|fue entonces cuando|y entonces|solo entonces|sin decir (?:nada|una palabra|palabra)|ninguno de los dos|durante (?:un (?:momento|instante|segundo)|unos segundos)|se limito a|como si|parecio (?:que|dudar|pensar)|parecia (?:que|querer|buscar|esperar)/gu],
    ['gloss', 3, /(?:era|fue|no era) (?:su (?:manera|forma) de|una (?:manera|forma) de|lo mas parecido a|una (?:respuesta|pregunta|disculpa|tregua|despedida|confesion|rendicion))|lo que (?:no (?:decia|dijo|habia dicho|decian)|queria decir)|(?:sabia|supo|entendio|comprendio) (?:entonces )?que (?:ya )?(?:no|nada|todo|algo|aquello)|habia (?:algo|mas) (?:de|que)/gu],
  ],
  en: [
    ['worn', 3, /something in (?:his|her|their|the) (?:voice|eyes|face|tone|expression)|could(?:n't| not) help|for the first time in (?:years|a long time|months|weeks)|a mix(?:ture)? of|heavy with|laden with|the weight of|the shadow of|the words (?:hung|fell|floated|lingered)|hung in the air/gu],
    ['worn', 2, /suddenly|in that (?:moment|instant)|that was when|only then|without a word|neither of them|for a (?:moment|second|beat)|as if|as though|seemed to/gu],
    ['gloss', 3, /it was (?:his|her|their) way of|it was a (?:way of|kind of (?:answer|apology|truce|goodbye|confession))|what (?:he|she|they) (?:did not|didn't|had not|hadn't) (?:say|said)|(?:he|she|i) (?:knew|understood|realized|realised) (?:then )?that (?:nothing|everything|something|it)/gu],
  ],
};
const THINKS: Record<Lang, string> = {
  es: '(?:penso|pensaba|sabia|supo|recordo|recordaba|sintio|sentia|temia|queria|quiso|imagino|sospechaba|comprendio|entendio|decidio|deseo|creia|se pregunto|se dijo)',
  en: '(?:thought|knew|remembered|felt|feared|wanted|imagined|suspected|understood|decided|wished|believed|wondered)',
};

/** What a fault is called and what is asked for instead. */
export const faultName = ({ id, name }: Pick<Fault, 'id' | 'name'>, lang: Lang): string => name ?? proseGroup(id).name[lang];
const askFor = ({ id, quote, ask }: Fault, lang: Lang): string => `- «${quote.trim()}»: ${ask ?? proseGroup(id).ask[lang]}`;
const toLookAt = (faults: readonly Fault[]): NonNullable<DraftParagraph['faults']> => faults.filter(({ weight }) => weight >= 2).map(({ id, quote, name }) => ({ id, quote, ...(name ? { name } : {}) }));
/** What the author does in their own pages. */
export const habitsOf = (pages: readonly string[], lang: Lang): ReadonlySet<string> => new Set(proseIn(pages.join('\n'), lang).map(({ id }) => id));

export const proseGroup = (id: string): ViceGroup => PROSE_GROUPS.find((group) => group.id === id) ?? faultGroup(id);

export interface ProseContext {
  setup: Setup;
  /** Beats that are being told. */
  kept: readonly Beat[];
  /** The whole take, for what the teller has taken in. */
  path: readonly Beat[];
  banned?: readonly string[];
  /** Habits the author has too: what their own pages do is not held against the narrator. */
  habits?: ReadonlySet<string>;
}

const covers = (said: readonly string[], line: readonly string[]): number => {
  // Words of the line found in the take's own line, in the same order.
  let at = 0, hits = 0;
  for (const word of said) { const next = line.indexOf(word, at); if (next >= 0) { hits++; at = next + 1; } }
  return said.length ? hits / said.length : 1;
};

export function readParagraph(text: string, context: ProseContext, last = false): Fault[] {
  const { setup, kept, path } = context, { lang, teller } = setup;
  const split = splitParagraph(text), told = split ? split.narration : text, folded = fold(text);
  const out: Fault[] = [];
  const add = (id: string, quote: string, weight: Fault['weight']) => {
    const start = Math.max(0, folded.indexOf(fold(quote)));
    if (!out.some((fault) => fault.id === id && fault.quote === quote)) out.push({ id, part: 'does', quote, start, end: start + quote.length, weight });
  };
  const lines = kept.flatMap((beat) => beat.says ? [wordsIn(`${beat.says} ${beat.unsaid ?? ''}`)] : []);
  for (const speech of split?.speech ?? []) {
    const words = wordsIn(speech);
    if (words.length && !lines.some((line) => covers(words, line) >= 0.75) && covers(words, lines.flat()) < 0.9) add('invented', speech, 3);
  }
  for (const fault of vicesIn(told, 'does', lang, context.banned)) if (fault.id !== 'mood' || fault.weight > 1) add(fault.id, fault.quote, fault.id === 'mood' || fault.id === 'mind' || fault.id === 'simile' ? 1 : fault.weight);
  const plain = fold(told);
  for (const [id, weight, pattern] of WORN[lang]) for (const match of plain.matchAll(pattern)) add(id, told.normalize('NFC').slice(match.index, match.index + match[0].length), weight);
  for (const role of setup.roles) {
    if (role.id === teller.roleId) continue;
    const name = fold(shortName(role.name));
    const inside = new RegExp(`(?<!\\p{L})${name}(?: (?:no|ya|se|le|lo|la))* ${THINKS[lang]}`, 'u').exec(plain);
    if (inside) add('head', told.normalize('NFC').slice(inside.index, inside.index + inside[0].length), 3);
  }
  if (teller.roleId) for (const slip of slipsIn(told, setup, path, teller.roleId)) if (slip.names) add('slip', slip.words.split(', ')[0], 3);
  for (const fault of proseIn(text, lang)) if (!context.habits?.has(fault.id) && !out.some((own) => own.start < fault.end && fault.start < own.end)) out.push(fault);
  if (last) {
    const end = sentences(told).at(-1) ?? '';
    for (const fault of vicesIn(end, 'says', lang)) if (fault.id === 'poster') add('gloss', end, 3);
  }
  return out;
}

/** The assistant talking to whoever asked, before or after the page. */
const ASIDE = /^[¡¿("*\s]*(?:(?:claro|por supuesto|perfecto|de acuerdo|vale|sure|of course|certainly|great)[!,.:]*\s*¡?(?:(?:aqui|te dejo|ahi va|here)[^.!?]{0,160}[:.!]*)?$|(?:aqui (?:tienes|va|esta|te dejo)|here(?:'s| is| you go))[^.!?]{0,160}[:.!]+$|quieres que (?:la|lo|te|siga|contin|haga|cambi|ajust)|espero que (?:te|os|le|sea|sirva|guste|encaje)|si quieres,? (?:puedo|te|la|lo|que)|dime si|would you like|let me know|i hope (?:this|it|you)|if you(?:'d| would)? (?:want|like),? (?:i|me|a)|(?:notas?|notes?|aclaracion)(?: [^:]{0,24})?:)/;

/** The paragraphs of an answer, and the turns each one says it tells. */
export function readPages(answer: string, kept: readonly Beat[]): DraftParagraph[] {
  if (declines(answer)) return [];
  const shown = kept.filter((beat) => !['cut', 'note', 'goal'].includes(beat.kind));
  const text = answer.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').replace(/```\w*/g, '').replace(/(\*{1,3})(?=\S)([^*\n]+?)\1/g, '$2').trim();
  const rows = text.split(/\n\s*\n/).flatMap((block) => block.split(/\n(?=\s*[—–-]\s*\S)/)).map((block) => block.replace(/\s*\n\s*/g, ' ').trim()).filter((block) => /\p{L}/u.test(block) && !/^#+\s/.test(block)).filter((block, index, all) => all.length < 2 || (index && index < all.length - 1) || !ASIDE.test(fold(block)));
  return rows.map((row) => {
    const beats: string[] = [];
    const clean = row.replace(/\s*\[([\d\s,;y–-]+)\]\s*/g, (_, numbers: string) => {
      for (const range of numbers.split(/[,;y]/)) {
        const [from, to = from] = range.split(/[–-]/).map((n) => Number(n.trim()));
        for (let n = from; Number.isFinite(from) && n <= to && n - from < 40; n++) if (shown[n - 1]) beats.push(shown[n - 1].id);
      }
      return ' ';
    }).replace(/^\s*[—–-]\s*(?=[\p{L}¿¡«"])/u, '—').replace(/\s+/g, ' ').trim();
    return { text: clean, ...(beats.length ? { beats: [...new Set(beats)] } : {}) };
  }).filter(({ text: clean }) => clean);
}

function acrossPage(paragraphs: readonly string[], lang: Lang, habits: ReadonlySet<string>): Fault[][] {
  const starts: number[] = [];
  let at = 0;
  for (const text of paragraphs) { starts.push(at); at += text.length + 2; }
  const found = proseIn(paragraphs.join('\n\n'), lang).filter(({ id }) => !habits.has(id));
  return paragraphs.map((text, index) => found.filter(({ start }) => start >= starts[index] && start < starts[index] + text.length).map((fault) => ({ ...fault, start: fault.start - starts[index], end: Math.min(text.length, fault.end - starts[index]), quote: fault.quote.split('\n')[0].slice(0, 160) })));
}

export interface Pages {
  /** Pages of the author to write like. */
  pages: readonly string[];
  style: NarrationStyle | null;
  before: string;
  after: string;
}

const score = (paragraphs: readonly DraftParagraph[], faults: ReadonlyMap<string, Fault[]>): number => paragraphs.reduce((sum, { text }) => sum + (faults.get(text) ?? []).reduce((all, { weight }) => all + weight, 0), 0) / Math.max(1, paragraphs.length);

async function tell(manner: Manner, given: ProseContext, pages: Pages, craft: Craft): Promise<{ manner: Manner; paragraphs: DraftParagraph[]; distance: number; worth: number }> {
  const { setup, kept } = given, { lang } = setup, context = { ...given, habits: given.habits ?? habitsOf(pages.pages, lang) };
  const telling: Telling = { pages: pages.pages, figures: pages.style ? styleInWords(pages.style, lang) : '', before: pages.before, after: pages.after, manner };
  const messages: Message[] = narratorMessages(setup, kept, telling);
  const options = { kind: 'narrator' as const, temperature: 0.8, maxTokens: 2600, signal: craft.signal };
  const answer = await craft.ask(messages, options);
  const rows = readPages(answer, kept);
  if (!rows.length) throw new RehearsalError('model', lang === 'es' ? 'El modelo no ha contestado nada que se pueda usar.' : 'The model gave nothing usable.');
  const found = new Map<string, Fault[]>();
  const spoken: Message[] = [...messages, { role: 'assistant', content: answer.trim() }];
  // Some habits only show over the whole page: three paragraphs that end alike, the same turn twice.
  const whole = acrossPage(rows.map(({ text }) => text), lang, context.habits);
  await Promise.all(rows.map(async (row, index) => {
    let faults = readParagraph(row.text, context, index === rows.length - 1);
    for (const fault of whole[index]) if (!faults.some((own) => own.start < fault.end && fault.start < own.end)) faults.push(fault);
    for (let tries = 0; tries < 2 && (faults.some(({ weight }) => weight === 3) || faults.reduce((s, f) => s + f.weight, 0) >= 3); tries++) {
      const why = faults.slice().sort((a, b) => b.weight - a.weight).slice(0, 4).map((fault) => askFor(fault, lang)).join('\n');
      const again = (await craft.ask(mendMessages(spoken, row.text, { before: rows[index - 1]?.text ?? '', after: rows[index + 1]?.text ?? '' }, why, lang), { ...options, maxTokens: 700 })).trim();
      const next = readPages(again, kept).map(({ text }) => text);
      // A paragraph of narration must not come back as three; one of dialogue may lose its line.
      const text = next.length <= 2 ? next.join('\n') : '';
      if (!text) continue;
      const left = readParagraph(text, context, index === rows.length - 1);
      if (left.reduce((s, f) => s + f.weight, 0) < faults.reduce((s, f) => s + f.weight, 0)) { row.text = text; faults = left; }
    }
    found.set(row.text, faults);
    if (faults.some(({ weight }) => weight >= 2)) row.faults = toLookAt(faults);
  }));
  const paragraphs = rows.flatMap((row) => row.text.split('\n').map((text) => ({ ...row, text })));
  const distance = pages.style ? styleGap(paragraphs.map(({ text }) => text).join('\n'), pages.style).total : 0;
  return { manner, paragraphs, distance, worth: score(paragraphs, found) + distance * 2 };
}

/** Several ways of telling the same take; the closest to the author with the least to forgive comes first. */
export async function narrate(takeId: string, context: ProseContext, pages: Pages, craft: Craft, manners: readonly Manner[] = MANNERS): Promise<Draft> {
  if (!context.kept.length) throw new RehearsalError('nobody', context.setup.lang === 'es' ? 'No hay turnos que contar.' : 'There are no turns to tell.');
  const settled = await Promise.allSettled(manners.map((manner) => tell(manner, context, pages, craft)));
  const versions = settled.flatMap((row) => row.status === 'fulfilled' ? [row.value] : []).sort((a, b) => a.worth - b.worth);
  if (!versions.length) throw settled[0].status === 'rejected' ? settled[0].reason : new RehearsalError('model', 'No answer.');
  const [first] = versions;
  return {
    takeId, manner: first.manner, paragraphs: first.paragraphs, distance: first.distance, at: (craft.now ?? Date.now)(),
    versions: versions.map(({ manner, paragraphs, distance }) => ({ manner, paragraphs, distance })),
  };
}

/** One paragraph told again, with what the author has to say about it. */
export async function retell(draft: Draft, index: number, why: string, given: ProseContext, pages: Pages, craft: Craft): Promise<DraftParagraph> {
  const { setup, kept } = given, { lang } = setup, context = { ...given, habits: given.habits ?? habitsOf(pages.pages, lang) }, row = draft.paragraphs[index], last = index === draft.paragraphs.length - 1;
  const telling: Telling = { pages: pages.pages, figures: pages.style ? styleInWords(pages.style, lang) : '', before: pages.before, after: pages.after, manner: draft.manner };
  const messages: Message[] = [...narratorMessages(setup, kept, telling), { role: 'assistant', content: draft.paragraphs.map(({ text }) => text).join('\n\n') }];
  const reason = why.trim() || (lang === 'es' ? 'Cuéntalo de otra manera.' : 'Tell it another way.');
  let best: DraftParagraph | null = null, least = Infinity, asked = `- ${reason}`;
  for (let tries = 0; tries < 3 && least >= 3; tries++) {
    const answer = await craft.ask(mendMessages(messages, row.text, { before: draft.paragraphs[index - 1]?.text ?? '', after: draft.paragraphs[index + 1]?.text ?? '' }, asked, lang), { kind: 'narrator', temperature: 0.85, maxTokens: 700, signal: craft.signal });
    const text = readPages(answer, kept).map((made) => made.text).join(' ');
    if (!text) continue;
    const faults = readParagraph(text, context, last), weight = faults.reduce((sum, fault) => sum + fault.weight, 0);
    if (weight < least) { least = weight; best = { text, ...(row.beats ? { beats: row.beats } : {}), ...(faults.some((fault) => fault.weight >= 2) ? { faults: toLookAt(faults) } : {}) }; }
    asked = [`- ${reason}`, ...faults.filter((fault) => fault.weight >= 2).slice(0, 3).map((fault) => askFor(fault, lang))].join('\n');
  }
  if (!best) throw new RehearsalError('model', lang === 'es' ? 'El modelo no ha contestado nada que se pueda usar.' : 'The model gave nothing usable.');
  return best;
}
