// The reader who lets nothing through: the list of vices plus what only shows
// against the scene itself, who has said what, who knows what, what is in the
// room. It points at the words and says what to do instead; it never rewrites.
import { stemWord } from '../continuity/knowledge';
import { addressOf } from '../voice/profile';
import { cardOf } from './cards';
import { fold, grams, jaccard, meaning, overlap, sentences, shortName, wordsIn } from './text';
import { stageAt, turnsOf } from './tree';
import type { Beat, Setup } from './types';
import { GROUPS, vicesIn, type Fault, type Part, type ViceGroup } from './vices';
import { slipsIn } from './wall';

export const CONTEXT_GROUPS: readonly ViceGroup[] = [
  { id: 'echo', part: 'says', name: { es: 'Repite como pregunta lo que oye', en: 'Repeats what it hears as a question' }, ask: { es: 'No repitas lo que acaba de decir.', en: 'Do not repeat what was just said.' } },
  { id: 'mirror', part: 'says', name: { es: 'Devuelve la frase', en: 'Hands the line back' }, ask: { es: 'No le devuelvas su frase del revés. Contesta con una cosa, o habla de lo tuyo.', en: 'Do not hand their line back to them. Answer with a thing, or talk about your own business.' } },
  { id: 'name', part: 'says', name: { es: 'Llama por el nombre', en: 'Calls by name' }, ask: { es: 'Sin nombres: sabéis de sobra quién sois.', en: 'No names: you know who you are.' } },
  { id: 'aloud', part: 'says', name: { es: 'Dice lo que calla', en: 'Says what it keeps' }, ask: { es: 'Eso es justo lo que no ibas a decir. Déjalo dentro y habla de otra cosa.', en: 'That is exactly what you were not going to say. Keep it in and talk about something else.' } },
  { id: 'again', part: 'says', name: { es: 'Ya lo ha dicho', en: 'Has said it already' }, ask: { es: 'Eso ya está dicho. Avanza o calla.', en: 'That has been said. Move on or keep quiet.' } },
  { id: 'taken', part: 'says', name: { es: 'Igual que en otra toma', en: 'Same as another take' }, ask: { es: 'Ya salió así en otra toma. Otra cosa.', en: 'It came out like that in another take. Something else.' } },
  { id: 'opening', part: 'says', name: { es: 'Empieza siempre igual', en: 'Always starts the same' }, ask: { es: 'Entra directo, sin esa palabra delante.', en: 'Start straight in, without that word.' } },
  { id: 'dots', part: 'says', name: { es: 'Puntos suspensivos', en: 'Ellipses' }, ask: { es: 'Sin puntos suspensivos.', en: 'No ellipses.' } },
  { id: 'long', part: 'says', name: { es: 'Habla demasiado', en: 'Talks too much' }, ask: { es: 'Más corto.', en: 'Shorter.' } },
  { id: 'address', part: 'says', name: { es: 'Cambia de tú a usted', en: 'Changes form of address' }, ask: { es: 'Mantén el trato de siempre.', en: 'Keep to your usual form of address.' } },
  { id: 'slip', part: 'says', name: { es: 'Sabe lo que no puede saber', en: 'Knows what it cannot know' }, ask: { es: 'Eso no te lo ha dicho nadie. Habla de lo que sabes.', en: 'Nobody told you that. Talk about what you know.' } },
  { id: 'same', part: 'does', name: { es: 'Ese gesto ya ha salido', en: 'Gesture used already' }, ask: { es: 'Ese gesto ya se ha hecho. Otro, o ninguno.', en: 'That has been done already. Another one, or none.' } },
  { id: 'prop', part: 'does', name: { es: 'No está en la sala', en: 'Not in the room' }, ask: { es: 'Eso no está en la sala. Usa lo que hay.', en: 'That is not in the room. Use what is there.' } },
  { id: 'nothing', part: 'does', name: { es: 'Ni dice ni hace', en: 'Neither says nor does' }, ask: { es: 'Haz algo o di algo, aunque sea poco.', en: 'Do something or say something, however little.' } },
  { id: 'mine', part: 'says', name: { es: 'Palabra vetada por el autor', en: 'Word the author has banned' }, ask: { es: 'Sin esas palabras.', en: 'Without those words.' } },
];
const ALL = [...GROUPS, ...CONTEXT_GROUPS];
export const faultGroup = (id: string): ViceGroup => ALL.find((group) => group.id === id) ?? CONTEXT_GROUPS.at(-1)!;

const FILLERS: Record<Setup['lang'], ReadonlySet<string>> = {
  es: new Set(['mira', 'escucha', 'oye', 'bueno', 'pues', 'ya', 'no', 'claro', 'veras', 'sabes', 'entonces', 'si', 'vale', 'y', 'pero', 'venga', 'anda', 'que']),
  en: new Set(['look', 'listen', 'well', 'so', 'oh', 'no', 'yes', 'yeah', 'right', 'okay', 'but', 'and', 'you']),
};
/** Answers that only exist to cap the line before. */
const RETORT: Record<Setup['lang'], RegExp> = {
  es: /^(?:no,? (?:no|tu no) lo \p{L}+|(?:nunca|siempre) lo (?:es|fue|ha sido|he sabido|supe)|(?:lo se[.,] )?siempre lo (?:he sabido|supe)|(?:para|a|por) (?:ti|mi),? (?:no|si|tambien|tampoco)|y (?:tu|yo),? (?:la|el|los|las) que(?: \p{L}+){1,4}|(?:el|lo) (?:suficiente|justo|necesario)|desde (?:siempre|el principio)|(?:el|la|lo) de siempre|como siempre|y no lo (?:es|soy|eres|fue)|cuando si no|quien si no|que si no|pero no lo (?:haras|hiciste|hiciste nunca|hare)|y (?:aun asi|sin embargo)(?: \p{L}+){1,3})[.!?…]*$/u,
  en: /^(?:no,? you (?:don'?t|didn'?t|won'?t|can'?t)|(?:it )?(?:never|always) (?:is|was|does|did|has)|not (?:to|for) (?:me|you)|(?:to|for) (?:me|you),? (?:no|yes|it is|it isn'?t)|and you(?: were)? the one who(?: \p{L}+){1,4}|long enough|since always|same as always|as always|isn'?t it|when else|who else|what else|but you (?:didn'?t|won'?t)|and yet(?: \p{L}+){1,3})[.!?…]*$/u,
};
const LEAD = new Set('yo tu no y pero pues i you and but well'.split(' '));
const TURNED = /(?<!\p{L})(?:no|nunca|tampoco|siempre|tambien|never|not|always|neither|too)(?!\p{L})|n['’]t(?!\p{L})/u;
const GREETING = /^[¿¡"“]*(?:hola|buen[oa]s|adios|hasta|gracias|hello|hi|good (?:morning|evening|night|afternoon)|bye|thanks?)(?!\p{L})/u;
/** The line before said back with a twist: the same opening, the same words turned round, or one of those answers. */
function handsBack(says: string, heard: string, lang: Setup['lang']): boolean {
  const said = fold(says).replace(/^[¿¡"“\s]+/, ''), mine = wordsIn(says);
  if (RETORT[lang].test(said)) return true;
  if (mine.length > 10 || mine.length < 2 || GREETING.test(said)) return false;
  const ending = sentences(heard).at(-1) ?? heard, theirs = wordsIn(ending);
  if (mine.length > 2 && theirs.length > 2 && theirs.length < 10 && mine[0] === theirs[0] && mine[1] === theirs[1] && mine.join(' ') !== theirs.join(' ')) return true;
  const [a, b] = [mine, theirs].map((words) => words.find((word, k) => k > 1 || !LEAD.has(word)) ?? '');
  if (mine.length < 8 && theirs.length > 1 && theirs.length < 8 && !ending.includes('?') && a.length > 3 && stemWord(a) === stemWord(b) && mine.join(' ') !== theirs.join(' ')) return true;
  if (wordsIn(heard).length > 16 || says.includes('?')) return false;
  const stems = [...new Set(meaning(says))], known = new Set(meaning(heard)), shared = stems.filter((stem) => known.has(stem)).length;
  return (shared >= 2 && shared * 2 >= stems.length) || (shared > 0 && shared === stems.length && TURNED.test(said) && mine.length <= 7);
}
/** Things people put in a scene without looking whether they are there. */
const PROPS: Record<Setup['lang'], RegExp> = {
  es: /(?<![\p{L}])(cigarr(?:o|illo)s?|mechero|cenicero|whisky|copas? de vino|botella|revolver|pistola|cuchillo|navaja|telefono|movil|carta|foto(?:grafia)?|marco|libro|cuaderno|periodico|maleta|bolso|mochila|abrigo|bufanda|paraguas|llaves|anillo|alianza|reloj|espejo|lampara|vela|radio|television|flores|jarron|guitarra|piano|chimenea|perro|gato|manta|cojin)(?![\p{L}])/gu,
  en: /(?<![\p{L}])(cigarettes?|lighter|ashtray|whisk(?:e)?y|wine|bottle|revolver|gun|pistol|knife|phone|letter|photo(?:graph)?|frame|book|notebook|newspaper|suitcase|handbag|backpack|coat|scarf|umbrella|keys|ring|watch|clock|mirror|lamp|candle|radio|television|flowers|vase|guitar|piano|fireplace|dog|cat|blanket|cushion)(?![\p{L}])/gu,
};

export interface ReadContext {
  setup: Setup;
  path: readonly Beat[];
  roleId: string;
  /** What they meant to keep to themselves this turn. */
  kept?: string;
  /** Most words this turn. */
  limit?: number;
  card?: string;
  /** Words the author does not want in this book. */
  banned?: readonly string[];
  /** What they said at this same moment in other takes. */
  tried?: readonly string[];
}

export interface Reading {
  faults: Fault[];
  /** How bad, 0 is clean. */
  score: number;
}

export function readTurn(turn: { says: string; does: string }, context: ReadContext): Reading {
  const { setup, path, roleId, card } = context, { lang } = setup;
  const faults = [...vicesIn(turn.says, 'says', lang, context.banned), ...vicesIn(turn.does, 'does', lang, context.banned)];
  const add = (id: string, part: Part, quote: string, weight: Fault['weight']) => {
    const text = part === 'says' ? turn.says : turn.does, start = Math.max(0, fold(text).indexOf(fold(quote)));
    faults.push({ id, part, quote, start, end: start + quote.length, weight });
  };
  const turns = turnsOf(path), own = turns.filter((beat) => beat.role === roleId && beat.says), last = turns.at(-1);
  const role = setup.roles.find(({ id }) => id === roleId)!;
  const { says, does } = turn;

  if (says) {
    const words = wordsIn(says), stems = meaning(says), first = sentences(says)[0] ?? says;
    if (last?.says && last.role !== roleId && /\?/.test(first) && wordsIn(first).length <= 7) {
      const asked = meaning(first), heard = new Set(meaning(last.says));
      if (asked.length && asked.every((stem) => heard.has(stem))) add('echo', 'says', first, 2);
    }
    if (last?.says && last.role !== roleId && !faults.some(({ id }) => id === 'echo') && handsBack(says, last.says, lang)) add('mirror', 'says', first, 2);
    for (const other of setup.roles) {
      if (other.id === roleId) continue;
      const short = shortName(other.name);
      const called = new RegExp(`(?:^|[,.!?¿¡]\\s*)(${short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=\\s*[,.!?…]|$)`, 'u').exec(says);
      if (called) {
        const before = own.slice(-7).some((beat) => new RegExp(`(?:^|[,.!?¿¡]\\s*)${short}(?=\\s*[,.!?…]|$)`, 'u').test(beat.says!));
        add('name', 'says', called[1], before ? 2 : 1);
      }
    }
    const inside = meaning(context.kept ?? '');
    if (inside.length >= 2 && stems.length >= 2 && overlap(stems, inside) >= 0.6 && stems.filter((s) => inside.includes(s)).length >= 2) add('aloud', 'says', first, 3);
    else {
      const secret = meaning(stageAt(setup, path).hides[roleId] ?? ''), out = new Set(own.flatMap((beat) => meaning(beat.says!)));
      const told = [...new Set(stems)].filter((stem) => secret.includes(stem) && !out.has(stem));
      if (told.length >= 2 && told.length >= Math.min(3, Math.ceil(new Set(secret).size * 0.4))) add('aloud', 'says', first, card === 'slip' ? 1 : 3);
    }
    if (words.length >= 4) {
      const said = new Set(turns.flatMap((beat) => grams(wordsIn(beat.says ?? ''), 4)));
      const run = grams(words, 4).find((gram) => said.has(gram) && meaning(gram).length);
      if (run) add('again', 'says', run, 2);
      else if (stems.length >= 3 && own.slice(-6).some((beat) => jaccard(stems, meaning(beat.says!)) >= 0.6)) add('again', 'says', first, 2);
    }
    // The lines from the book are there to sound like, not to be said again.
    const habits = role.speech.habits.map(fold), book = new Set([...role.speech.samples, ...(role.speech.exchange ?? []).map(({ text }) => text)].flatMap((text) => grams(wordsIn(text), 4)));
    const quoted = grams(words, 4).find((gram) => book.has(gram) && meaning(gram).length && !habits.some((habit) => habit.includes(gram)));
    if (quoted && !faults.some(({ id }) => id === 'again')) add('again', 'says', quoted, 2);
    for (const tried of context.tried ?? []) {
      const theirs = wordsIn(tried), alike = meaning(tried);
      if ((words.length >= 2 && words.join(' ') === theirs.join(' ')) || (stems.length >= 2 && jaccard(stems, alike) >= 0.5) || grams(words, 5).some((gram) => grams(theirs, 5).includes(gram))) { add('taken', 'says', first, 2); break; }
    }
    if (FILLERS[lang].has(words[0]) && own.slice(-4).filter((beat) => wordsIn(beat.says!)[0] === words[0]).length >= 2) add('opening', 'says', says.split(/\s+/)[0], 2);
    const dots = says.match(/…|\.{3}/g)?.length ?? 0;
    if (dots > 1 || (dots && own.slice(-4).filter((beat) => /…|\.{3}/.test(beat.says!)).length >= 2)) add('dots', 'says', '…', 2);
    if (context.limit && words.length > context.limit * 1.5 + 4) add('long', 'says', first, words.length > context.limit * 2 + 10 ? 2 : 1);
    if (lang === 'es' && role.speech.address) {
      const used = addressOf(says), wanted = role.speech.address === 'tú' ? 'tu' : role.speech.address;
      const wrong = (['tu', 'usted', 'vos'] as const).find((form) => form !== wanted && used[form] > 0);
      if (wrong && !used[wanted]) add('address', 'says', first, 1);
    }
    const slip = slipsIn(says, setup, path, roleId)[0];
    if (slip) add('slip', 'says', slip.words.split(', ')[0], 3);
  }

  if (!says && !does) faults.push({ id: 'nothing', part: 'does', quote: '', start: 0, end: 0, weight: 3 });
  if (does) {
    const stems = meaning(does), before = path.flatMap((beat) => [beat.does ?? '', ...Object.values(beat.others ?? {}).map((row) => row.does ?? '')]).filter(Boolean).slice(-12);
    if (stems.length && before.some((old) => { const theirs = meaning(old); return jaccard(stems, theirs) >= 0.5 || (stems.length >= 2 && stems[0] === theirs[0] && stems[1] === theirs[1]); })) add('same', 'does', does, 2);
    if (setup.things.length) {
      const there = fold([setup.place, setup.opening, ...setup.things, ...setup.roles.flatMap((r) => [r.saw, r.at ?? '', r.self]), ...path.flatMap((beat) => [beat.text ?? '', beat.does ?? '', beat.says ?? ''])].join(' '));
      for (const match of fold(does).matchAll(PROPS[lang])) if (!there.includes(match[1].replace(/s$/, ''))) { add('prop', 'does', does.slice(match.index, match.index + match[1].length), 1); break; }
    }
    if (slipsIn(does, setup, path, roleId).some((slip) => slip.names)) add('slip', 'does', does, 3);
  }
  if (cardOf(card)?.id === 'ramble' && wordsIn(says).length <= (context.limit ?? 55) * 2) { const at = faults.findIndex((fault) => fault.id === 'long'); if (at >= 0) faults.splice(at, 1); }
  return { faults, score: faults.reduce((sum, { weight }) => sum + weight, 0) };
}

/** Worth sending back: something bad enough alone, or two things at once; the first time, any clear fault. */
export const mustRepeat = ({ faults, score }: Reading, tries: number): boolean => faults.some(({ weight }) => weight === 3) || score >= 3 || (tries === 0 && score >= 2);

/** What the actor is told: the words that will not do and what to do instead, three things at most. */
export function askAgain(faults: readonly Fault[], lang: Setup['lang']): string {
  const seen = new Set<string>();
  const rows = [...faults].sort((a, b) => b.weight - a.weight).filter(({ id }) => !seen.has(id) && seen.add(id)).slice(0, 3);
  return rows.map(({ id, quote }) => `- ${quote.trim() ? `«${quote.trim()}»: ` : ''}${faultGroup(id).ask[lang]}`).join('\n');
}

/**
 * Last resort when it will not come out clean: cut instead of asking. The bad
 * sentence goes if something is left without it, and so does the bad gesture.
 */
export function trim(turn: { says: string; does: string }, faults: readonly Fault[], limit = 0): { says: string; does: string } {
  const bad = faults.filter(({ id, weight }) => weight >= 2 && id !== 'long');
  let { says } = turn;
  if (bad.some(({ part }) => part === 'says')) {
    const parts = sentences(says);
    let at = 0;
    const kept = parts.filter((sentence) => {
      const start = says.indexOf(sentence, at), end = start + sentence.length;
      at = end;
      return !bad.some((fault) => fault.part === 'says' && fault.start < end && fault.end > start);
    });
    if (kept.length && kept.length < parts.length) says = kept.join(' ');
  }
  // Somebody who goes on and on is cut where a sentence ends, or a clause when it never does.
  if (limit && faults.some(({ id, weight }) => id === 'long' && weight >= 2)) {
    const most = Math.round(limit * 1.5) + 4, parts = sentences(says);
    let count = 0;
    const kept = parts.filter((sentence, k) => { count += wordsIn(sentence).length; return !k || count <= most; });
    says = kept.join(' ');
    if (wordsIn(says).length > most * 1.6) { const cut = says.split(/\s+/).slice(0, most).join(' '), clause = cut.search(/[,;:][^,;:]*$/); says = `${(clause > cut.length * 0.4 ? cut.slice(0, clause) : cut).replace(/[,;:]$/, '')}.`; }
  }
  // Of two movements the good one stays.
  let from = 0;
  const steps = turn.does.split(', ').filter((step) => { const start = from, end = from + step.length; from = end + 2; return !bad.some((fault) => fault.part === 'does' && fault.start < end && fault.end > start); });
  return { says, does: steps.join(', ') };
}
