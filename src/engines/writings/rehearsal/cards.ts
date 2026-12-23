// The nudges a turn can be played with. Left alone, a model answers what it was
// asked, in a full sentence, every time. A card asks for one thing people do
// and models do not: stay quiet, answer something else, stop halfway. The deck
// is dealt from the scene as it stands and from a seed, so two takes differ and
// either can be played again.
import { pickOne, type Random } from './text';
import type { Beat, Lang, Role } from './types';

export interface Card {
  id: string;
  name: { es: string; en: string };
  say: { es: string; en: string };
  /** Nothing is said this turn. */
  silent?: boolean;
  /** Most words. */
  max?: number;
  /** How likely, as things stand; 0 leaves it in the deck. */
  weight: (mood: Mood) => number;
}

export interface Mood {
  tension: number;
  /** Turns since somebody last kept quiet. */
  sinceSilence: number;
  /** Turns since anybody spoke at length. */
  sinceLong: number;
  /** How many of the last lines in a row were six words or fewer. */
  clipped: number;
  /** How many lines in a row have answered the one before. */
  answering: number;
  /** The last thing heard was a question to them. */
  asked: boolean;
  /** The same move twice or more in a row. */
  stuck: boolean;
  /** Words per sentence they usually use. */
  mean: number;
  turns: number;
  /** Busy with something since before. */
  busy: boolean;
  /** Something of theirs from before to bring up. */
  past: boolean;
  last: string[];
}

export const DECK: readonly Card[] = [
  { id: 'quiet', silent: true, name: { es: 'calla', en: 'keeps quiet' }, weight: (m) => m.sinceSilence < 3 ? 0 : 0.6 + 0.25 * Math.min(6, m.sinceSilence - 3) + (m.asked ? 0.8 : 0),
    say: { es: 'No digas nada. Haz algo con lo que tengas a mano, y que se entienda como quieran.', en: 'Say nothing. Do something with what is within reach, and let them make of it what they will.' } },
  { id: 'aside', name: { es: 'a otra cosa', en: 'something else' }, weight: (m) => (m.asked ? 1.4 : 0.5) + 0.35 * m.answering,
    say: { es: 'No contestes a lo último. Habla de algo práctico que tienes delante, como si no lo hubieras oído.', en: 'Do not answer that. Talk about something practical in front of you, as if you had not heard.' } },
  { id: 'halfway', name: { es: 'a medias', en: 'halfway' }, weight: (m) => 0.5 + 0.08 * m.tension,
    say: { es: 'Empieza a decirlo y déjalo a medias, sin puntos suspensivos: la frase se queda donde se queda.', en: 'Start to say it and stop halfway, no ellipsis: the sentence stays where it stays.' } },
  { id: 'few', max: 3, name: { es: 'tres palabras', en: 'three words' }, weight: (m) => m.clipped > 2 ? 0 : 0.7 + (m.mean < 6 ? 0.8 : 0) + 0.06 * m.tension,
    say: { es: 'Tres palabras como mucho.', en: 'Three words at most.' } },
  { id: 'ramble', max: 55, name: { es: 'se enreda', en: 'rambles' }, weight: (m) => (m.clipped < 4 && m.sinceLong < 5) || m.mean < 5 ? 0 : 0.5 + 0.1 * Math.min(8, Math.max(0, m.sinceLong - 5)) + 0.5 * Math.max(0, m.clipped - 3),
    say: { es: 'Habla de más: tres o cuatro frases, y te enredas en un detalle que no hacía falta contar.', en: 'Talk too much: three or four sentences, and get tangled in a detail nobody needed.' } },
  { id: 'odd', max: 12, name: { es: 'pregunta rara', en: 'odd question' }, weight: (m) => m.asked ? 0.7 : 0.4,
    say: { es: 'Pregunta algo concreto que nadie espera, de una cosa pequeña.', en: 'Ask something concrete nobody expects, about something small.' } },
  { id: 'correct', max: 14, name: { es: 'corrige', en: 'corrects' }, weight: (m) => m.turns < 2 ? 0 : 0.45,
    say: { es: 'Corrige un detalle sin importancia de lo que acaba de decir, y no digas nada más.', en: 'Correct a trivial detail of what was just said, and nothing else.' } },
  { id: 'turn', name: { es: 'cambia de táctica', en: 'changes tack' }, weight: (m) => m.stuck ? 3 : 0.15,
    say: { es: 'Lo que estabas haciendo no funciona. Ve a por lo mismo por un sitio completamente distinto.', en: 'What you were doing is not working. Go after the same thing by a completely different way.' } },
  { id: 'old', name: { es: 'saca algo viejo', en: 'digs up something old' }, weight: (m) => !m.past || m.turns < 4 ? 0 : 0.35 + 0.07 * m.tension,
    say: { es: 'Saca algo concreto de lo que has vivido (un día, un dinero, una comida) que no viene a cuento. Una frase, sin explicarlo.', en: 'Bring up something concrete you lived through (a day, some money, a meal) that is beside the point. One sentence, unexplained.' } },
  { id: 'yesbut', max: 10, name: { es: 'dice que sí y hace que no', en: 'says yes, does no' }, weight: (m) => m.asked ? 0.6 : 0.2,
    say: { es: 'Di que sí, y haz lo contrario.', en: 'Say yes, and do the opposite.' } },
  { id: 'order', max: 9, name: { es: 'manda algo pequeño', en: 'gives a small order' }, weight: (m) => 0.35 + (m.turns < 6 ? 0.2 : 0),
    say: { es: 'Manda hacer algo pequeño, ya.', en: 'Order something small done, now.' } },
  { id: 'mishear', max: 14, name: { es: 'oye otra cosa', en: 'mishears' }, weight: (m) => m.turns < 3 ? 0 : 0.22,
    say: { es: 'No has entendido bien lo último. Contesta a lo que has creído oír, sin pedir que lo repita.', en: 'You did not catch that properly. Answer what you think you heard, without asking to have it repeated.' } },
  { id: 'busy', name: { es: 'sigue a lo suyo', en: 'carries on' }, weight: (m) => m.busy ? 0.9 : 0.4,
    say: { es: 'Estás en mitad de algo con las manos. No lo dejas mientras hablas.', en: 'You are in the middle of something with your hands. You do not stop while you talk.' } },
  { id: 'lie', name: { es: 'miente', en: 'lies' }, weight: (m) => m.asked ? 0.5 + 0.05 * m.tension : 0.1,
    say: { es: 'Miente, con un detalle para que cuele.', en: 'Lie, with one detail to make it stick.' } },
  { id: 'slip', max: 14, name: { es: 'se le escapa', en: 'lets it slip' }, weight: (m) => m.tension < 6 || m.turns < 8 ? 0 : 0.5 + 0.2 * (m.tension - 6),
    say: { es: 'Se te escapa un trozo pequeño de lo que callas. Lo tapas enseguida con otra cosa.', en: 'A small piece of what you hide slips out. You cover it at once with something else.' } },
  { id: 'joke', max: 14, name: { es: 'quita hierro', en: 'makes light' }, weight: (m) => m.tension < 4 ? 0.15 : 0.4,
    say: { es: 'Quítale importancia con una broma que no hace gracia.', en: 'Make light of it with a joke that does not land.' } },
];
export const cardOf = (id: string | undefined): Card | undefined => id ? DECK.find((card) => card.id === id) : undefined;

/** The things a line can try to do to somebody, for playing the same moment another way. */
export const MOVES: Record<Lang, readonly string[]> = {
  es: ['tantear', 'apretar', 'dar pena', 'despistar', 'pinchar', 'ablandar', 'ganar tiempo', 'ofrecer algo', 'humillar', 'echar', 'retener', 'hacerse el tonto', 'dar la vuelta', 'castigar con el silencio', 'halagar', 'asustar', 'negociar', 'provocar', 'cuidar', 'quitar importancia'],
  en: ['test', 'press', 'draw pity', 'throw off', 'needle', 'soften up', 'buy time', 'offer something', 'humiliate', 'drive out', 'hold back', 'play dumb', 'turn it round', 'punish with silence', 'flatter', 'scare', 'bargain', 'provoke', 'look after', 'play down'],
};

const QUESTION = /\?\s*[»"”]?$/;
export function moodOf(role: Role, path: readonly Beat[], tension: number): Mood {
  const turns = path.filter((beat) => beat.kind === 'turn');
  const since = (test: (beat: Beat) => boolean) => { for (let k = turns.length - 1, n = 0; k >= 0; k--, n++) if (test(turns[k])) return n; return turns.length + 2; };
  const own = turns.filter((beat) => beat.role === role.id), last = turns.at(-1);
  const moves = own.slice(-3).map((beat) => beat.inner?.move?.toLowerCase()).filter(Boolean);
  let answering = 0, clipped = 0;
  for (let k = turns.length - 1; k >= 0 && turns[k].says && turns[k].says!.split(/\s+/).length <= 6; k--) clipped++;
  for (let k = turns.length - 1; k > 0 && turns[k].says && turns[k - 1].says && turns[k].role !== turns[k - 1].role && !['aside', 'quiet', 'old', 'odd', 'mishear'].includes(turns[k].card ?? ''); k--) answering++;
  const did = own.at(-1)?.does ?? '';
  return {
    tension, clipped, sinceSilence: since((beat) => !beat.says), sinceLong: since((beat) => (beat.says?.split(/\s+/).length ?? 0) > 28), answering,
    asked: Boolean(last?.says && last.role !== role.id && QUESTION.test(last.says)), stuck: moves.length >= 2 && new Set(moves.slice(-2)).size === 1,
    mean: role.speech.mean ?? 7, turns: turns.length, busy: /\p{L}/u.test(did), past: role.memory.length > 0, last: own.slice(-4).flatMap((beat) => beat.card ? [beat.card] : []),
  };
}

/** Half of the turns go without a card; a scene of tricks is as false as one without any. */
const PLAIN = 0.46;

export function deal(mood: Mood, random: Random, options: { lang: Lang; push?: string; ban?: readonly string[]; always?: boolean }): Card | undefined {
  const pushed = cardOf(options.push);
  if (pushed && !options.ban?.includes(pushed.id)) return pushed;
  if (!options.always && !mood.stuck && mood.answering < 5 && random() < PLAIN) return undefined;
  const hand = DECK.map((card) => ({ card, weight: options.ban?.includes(card.id) || mood.last.includes(card.id) ? 0 : card.weight(mood) })).filter(({ weight }) => weight > 0);
  if (!hand.length) return undefined;
  let at = random() * hand.reduce((sum, { weight }) => sum + weight, 0);
  for (const { card, weight } of hand) if ((at -= weight) <= 0) return card;
  return pickOne(hand, random).card;
}
