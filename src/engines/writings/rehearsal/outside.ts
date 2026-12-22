// «Cojo el vaso» told as somebody at the door sees it: «coge el vaso». An actor
// who has been told «you are Marta» says «I» of their own hands half the time,
// and sending that back would be a waste: it is grammar, not a bad line.
import { fold } from './text';
import type { Lang } from './types';

/** First person of the present to third. What is not here and ends in -o is taken for a verb in -ar, which most are. */
const IRREGULAR: Record<string, string> = {
  voy: 'va', doy: 'da', estoy: 'está', soy: 'es', se: 'sabe', he: 'ha', veo: 've', preveo: 'prevé', hago: 'hace', deshago: 'deshace', rehago: 'rehace', satisfago: 'satisface', digo: 'dice', oigo: 'oye', salgo: 'sale', valgo: 'vale',
  traigo: 'trae', atraigo: 'atrae', distraigo: 'distrae', caigo: 'cae', recaigo: 'recae', rio: 'ríe', sonrio: 'sonríe', frio: 'fríe', huyo: 'huye', construyo: 'construye', sustituyo: 'sustituye', distribuyo: 'distribuye', leo: 'lee', releo: 'relee', creo: 'cree', poseo: 'posee',
  sigo: 'sigue', persigo: 'persigue', consigo: 'consigue', prosigo: 'prosigue', distingo: 'distingue', extingo: 'extingue', quepo: 'cabe', tuerzo: 'tuerce', retuerzo: 'retuerce', cuezo: 'cuece', venzo: 'vence', convenzo: 'convence', ejerzo: 'ejerce',
};
const IN_E = new Set(`abro cubro descubro encubro corro recorro descorro socorro barro bebo como meto prometo someto parto reparto comparto sacudo acudo subo escribo describo recibo percibo vivo tiendo extiendo entiendo atiendo desatiendo enciendo desciendo defiendo asciendo pierdo muerdo vuelvo devuelvo envuelvo desenvuelvo revuelvo resuelvo disuelvo muevo remuevo conmuevo lluevo huelo duelo vierto divierto advierto convierto hiervo sirvo visto desvisto revisto mido pido despido impido repito compito gimo exprimo oprimo imprimo comprimo reprimo suprimo hundo fundo confundo escupo interrumpo rompo toso coso descoso lamo temo escondo respondo prendo desprendo aprendo sorprendo comprendo emprendo ofendo vendo suspendo pretendo dependo cedo accedo procedo sucedo concedo puedo quiero hiero prefiero sugiero siento consiento presiento miento desmiento arrepiento muero duermo cumplo asisto resisto insisto existo admito permito omito transmito emito discuto decido divido aplaudo eludo añado persuado resido presido unjo mulla bato combato debato rebato debo bullo zambullo gruño tiño riño ciño frunzo esparzo zurzo uno reuno aturdo rindo incluyo`.split(/\s+/).map(fold));

function third(verb: string): string {
  const plain = fold(verb);
  if (IRREGULAR[plain]) return IRREGULAR[plain];
  for (const [end, put] of [['pongo', 'pone'], ['tengo', 'tiene'], ['vengo', 'viene']] as const) if (plain.endsWith(end)) return verb.slice(0, verb.length - end.length) + put;
  if (/[aeiou]zco$/.test(plain)) return `${verb.slice(0, -3)}ce`;
  if (/(?:fin|diri|exi|eli|corri|co|prote|te|un|afli|infrin|restrin)jo$/.test(plain)) return `${verb.slice(0, -2)}ge`;
  return `${verb.slice(0, -1)}${IN_E.has(plain) ? 'e' : 'a'}`;
}
const NOT_VERB = new Set('no lo todo como poco mucho solo otro medio luego pero dentro nuevo uno alguno ninguno lento quieto serio despacio primero segundo tercero mismo derecho izquierdo'.split(' '));
const IN_DO = /^(?:a[nñ]a|agra|persua|deci|divi|coinci|p[ie]|m[ie]|imp[ie]|desp[ie]|olvi|cui|descui|convi|na|trasla|enfa|resi|presi|ace|ce|conce|proce|suce|ju|que|sacu|acu|ayu|salu|anu|desnu|du|estornu|aplau|elu|pue|enre|here|ro|po|apo|inco?mo|acomo)do$/;
const isFirst = (word: string, clitic: boolean): boolean => {
  const plain = fold(word);
  // «Sentado en la silla» is how they are, not what they do.
  if (/(?:ad|id)o$/.test(plain) && !clitic && !IN_DO.test(plain)) return false;
  return Boolean(IRREGULAR[plain]) && plain !== 'se' && plain !== 'frio' ? true : /^\p{L}{2,}o$/u.test(word) && !/ó$/.test(word) && (!NOT_VERB.has(plain) || (plain === 'como' && clitic));
};

/** A gesture told in the first person, told from outside. Anything else is given back as it is. */
export function fromOutside(text: string, lang: Lang | undefined): string {
  if (lang === 'en' || /^\s*(?:I|I'm|I've)\s/.test(text)) {
    if (!/^\s*(?:I|I'm|I've)\s/.test(text)) return text;
    const verb = (word: string) => ({ have: 'has', am: 'is', do: 'does', go: 'goes', 'don\'t': 'doesn\'t' } as Record<string, string>)[word] ?? (/(?:s|sh|ch|x|z|o)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`);
    return text.trim().replace(/^I'm\s/, 'is ').replace(/^I've\s/, 'has ').replace(/^I\s+([a-z']+)/, (_, word: string) => verb(word)).replace(/(,|\band)\s+(?:I\s+)?([a-z']+)(?=\s)/g, (all, join: string, word: string) => /^(?:the|a|an|then|my|his|her|their|it|with|without|in|on|to)$/.test(word) ? all : `${join} ${verb(word)}`)
      .replace(/\bmy\b/g, 'their').replace(/\bmyself\b/g, 'themselves').replace(/\bme\b/g, 'them');
  }
  // Only where a clause starts: a noun in -o is not touched.
  let told = false;
  const out = text.replace(/(^|, | y | e )((?:no )?(?:(?:me|lo|la|le|los|las|se|te) ){0,2})(\p{L}+)(?=(.{0,12}))/giu, (all, join: string, clitics: string, word: string, next: string) => {
    if (!isFirst(word, Boolean(clitics)) || (!clitics && /^,/.test(next))) return all;
    // After «y» there may be a thing and not a verb: «sirvo agua y vino».
    if (join && !clitics && !IRREGULAR[fold(word)] && !IN_E.has(fold(word)) && !/^ (?:el|la|los|las|un|una|unos|unas|lo|me|mi|mis|su|a|al|hacia|con|otra|otro|dos|tres)(?!\p{L})/u.test(next)) return all;
    told = true;
    const made3 = /\bme $/i.test(clitics) && fold(word) === 'siento' ? 'sienta' : third(word.toLowerCase()), upper = /^\p{Lu}/u.test(clitics || word);
    const made = `${clitics.toLowerCase().replace(/\bme\b/g, 'se')}${made3}`;
    return `${join}${upper && !join ? made.charAt(0).toUpperCase() + made.slice(1) : made}`;
  });
  return told ? out.replace(/(?<!\p{L})mi(s?)(?!\p{L})/gu, 'su$1').replace(/(?<!\p{L})conmigo(?!\p{L})/gu, 'consigo').replace(/(?<!\p{L})mí(?!\p{L})/gu, 'sí') : text;
}
