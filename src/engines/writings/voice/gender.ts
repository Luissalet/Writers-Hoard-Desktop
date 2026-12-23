// Whether a character is a woman or a man when the card has no field for it:
// from how others call them («la farera»), their trade and their first name.
// Signs that disagree say nothing, and the card's own field always wins.
import { foldText, type VoiceGender } from './dialogue';

const list = (text: string) => new Set(text.split(' '));
const WOMEN = list(
  'ines carmen isabel raquel pilar mercedes dolores remedios beatriz ruth esther irene leonor soledad luz mar nieves lourdes belen miriam noemi concepcion angeles consuelo amparo rosario rocio socorro charo ' +
  'milagros montserrat judith maite itziar abigail nerea iris flor asuncion encarnacion trinidad inmaculada penelope chloe zoe salome agnes ester araceli isis marisol rebeca ' +
  'mary elizabeth anne ann jane emily sarah margaret alice kate claire helen grace rose charlotte catherine katherine harriet dorothy ellen edith florence ivy ruby pearl hazel evelyn megan jennifer susan karen nancy betty ' +
  'lucy molly daisy holly amy sally jill joan eleanor abby madeleine scarlett vivian',
);
const MEN = list(
  'mateo tomas gaspar luis andres javier miguel daniel juan jose manuel carlos martin victor ruben adrian ivan oscar hector angel rafael gabriel samuel david jorge vicente felipe jaime enrique nicolas lucas marcos jesus simon joaquin ' +
  'agustin sebastian fermin elias damian julian cristian raul saul abel isaac noel joel ismael baltasar melchor leon borja luca garcia salvador ramon anton german hernan ulises aquiles teo xavier iker unai aitor ' +
  'john william james henry george thomas charles edward robert peter jack arthur paul mark michael richard joseph frank harry walter oliver ben sam tom bill joe adam alan brian colin derek eric fred graham ian keith ' +
  'kevin neil nigel patrick philip roger simon stephen steven stuart timothy joshua noah ezra',
);
const LADY = /^(dona|senora|senorita|sor|lady|mrs|ms|miss|queen|reina|princesa|princess|madame|tia|aunt|abuela|madre)$/;
const LORD = /^(don|senor|fray|lord|sir|mr|king|rey|principe|prince|monsieur|tio|uncle|abuelo|padre)$/;
const HER_TRADE = /(era|ora|ena|ana|ina|iza|esa|triz|oga|ica|ona|ada|uena)$/, HIS_TRADE = /(ero|or|eno|ano|ino|izo|ogo|ico|on|ado|ueno|ito)$/;
const EITHER_TRADE = /(ista|cia|guia|guardia|piloto|soldado|cura|poeta|medico|testigo)$/;

export function inferGender(name: string, aliases: readonly string[], fields: Record<string, string>): VoiceGender | undefined {
  const votes = new Set<VoiceGender>();
  for (const alias of aliases) {
    const article = /^(la|una|el|un)\s/.exec(foldText(alias.trim()))?.[1];
    if (article) votes.add(article.startsWith('l') || article === 'una' ? 'feminine' : 'masculine');
  }
  const words = foldText(name).match(/\p{L}+/gu) ?? [];
  if (LADY.test(words[0] ?? '')) votes.add('feminine');
  else if (LORD.test(words[0] ?? '')) votes.add('masculine');
  const first = (LADY.test(words[0] ?? '') || LORD.test(words[0] ?? '') ? words[1] : words[0]) ?? '';
  if (WOMEN.has(first)) votes.add('feminine');
  else if (MEN.has(first)) votes.add('masculine');
  for (const [key, value] of Object.entries(fields)) {
    if (!/^(ocupacion|profesion|oficio|cargo|occupation)$/.test(foldText(key.trim()))) continue;
    const trade = foldText(value).match(/\p{L}+/u)?.[0] ?? '';
    // Only Spanish trades tell; «doctor» or «sailor» may be anybody in English.
    if (trade.length < 5 || EITHER_TRADE.test(trade) || foldText(key.trim()) === 'occupation') continue;
    if (HER_TRADE.test(trade)) votes.add('feminine');
    else if (HIS_TRADE.test(trade)) votes.add('masculine');
  }
  if (votes.size) return votes.size === 1 ? [...votes][0] : undefined;
  return first.length < 3 ? undefined : first.endsWith('a') ? 'feminine' : first.endsWith('o') ? 'masculine' : undefined;
}
