// What the manuscript says of a place or an object that its card does not: the
// lighthouse that burned down, the ship that sank, the compass that broke in two.
// The same care as with people: the sentence has to name it, and say it of it and
// not of what is in it («en el faro ardió una vela» says nothing of the lighthouse).
import { foldText, type ReadParagraph } from '@/engines/writings/voice/dialogue';
import { sentencesOf } from '@/engines/writings/voice/script';
import { BEFORE, COLORS, covered, DENIED, findingKey, MIN_CONFIDENCE, stems, UNREAL, type TraitFinding } from './detect';
import { fold } from './lexicon';
import type { TraitRow } from './model';
import type { StoryPoint } from './types';

export interface StoryThing { id: string; kind: 'place' | 'object'; name: string; aliases: readonly string[] }
type Lang = 'es' | 'en';
interface Said { trait: 'state' | 'color' | 'name' | { es: string; en: string }; value: string; kind?: TraitFinding['kind']; sure?: number }

const TRAITS = { state: { es: 'Estado', en: 'State' }, color: { es: 'Color', en: 'Colour' }, name: { es: 'Nombre', en: 'Name' } } as const;
const ARTICLE = /(?:(?<![\p{L}])(?:el|la|los|las|aquel|aquella|aquellos|aquellas|este|esta|estos|estas|ese|esa|su|sus|mi|mis|tu|tus|nuestro|nuestra|un|una|viejo|vieja|antiguo|antigua|pobre|the|his|her|their|my|your|our|its|old|poor)\s+)+$/u;
const DEFINITE = /(?<![\p{L}])(?:el|la|los|las|del|al|aquel|aquella|su|nuestro|nuestra|viejo|vieja|the|his|her|their|our|old)\s+$/u;
/** What comes after one of these is where something happens, or whose it is: not who it happens to. */
const PREPOSITION = /(?<![\p{L}])(?:en|desde|hasta|hacia|a|al|ante|bajo|con|contra|de|del|entre|para|por|segun|sin|sobre|tras|junto a|in|at|from|of|to|near|by|with|into|onto|on|inside|outside|behind|under|over|through|past|for|towards?|beyond|around|across|off)\s+$/u;
const CLAUSE = /(?:^|[.,;:!?¿¡—–«"“(]|(?<![\p{L}])(?:que|cuando|y|pero|donde|porque|mientras|that|when|where|and|but|because|while))\s*$/u;
/** Between the name and what happens to it: «entero», «por fin», an aside. */
const FILLER = '^(?:\\s+(?:enter[oa]|tambien|ya|por fin|al fin|mism[oa]|itself|too|finally|now|\\p{L}+mente))?(?:(,[^,.;:!?]{2,60},)|,)?(?:\\s*,?\\s+(?:que|which|that))?\\s+';
const HAVE = '(?:(?:habia|habian|ha|han)\\s+)?';

/** «se quemó», «había ardido» → «quemado», to agree with the name. */
const HAPPENS: Array<{ words: string; stem: string; only?: StoryThing['kind'] }> = [
  { words: `(?:habia|habian)\\s+ardido|ardio|ardieron|se\\s+${HAVE}(?:quemado|quemo|quemaron|incendiado|incendio|incendiaron|calcinado|calcino)`, stem: 'quemad' },
  { words: `se\\s+${HAVE}(?:derrumbado|derrumbo|derrumbaron|desplomado|desplomo|desplomaron|venido\\s+abajo|vino\\s+abajo|vinieron\\s+abajo)|(?:habia|habian)\\s+colapsado|colapso`, stem: 'derrumbad' },
  { words: `se\\s+${HAVE}(?:hundido|hundio|hundieron|ido\\s+a\\s+pique|fue\\s+a\\s+pique)|(?:habia\\s+)?(?:naufragado|naufrago)`, stem: 'hundid' },
  { words: `se\\s+${HAVE}(?:inundado|inundo|inundaron|anegado|anego|anegaron)`, stem: 'inundad' },
  { words: `se\\s+${HAVE}(?:despoblado|despoblo)`, stem: 'despoblad', only: 'place' },
  { words: `se\\s+${HAVE}(?:roto|rompio|rompieron|quebrado|quebro|hecho\\s+(?:pedazos|anicos|trizas)|hizo\\s+(?:pedazos|anicos|trizas))`, stem: 'rot', only: 'object' },
  { words: `se\\s+${HAVE}(?:partido|partio|partieron)`, stem: 'partid', only: 'object' },
  { words: `se\\s+${HAVE}(?:agrietado|agrieto|rajado|rajo|resquebrajado|resquebrajo)`, stem: 'agrietad' },
  { words: `se\\s+${HAVE}(?:oxidado|oxido|oxidaron)`, stem: 'oxidad' },
  { words: `${HAVE}(?:embarrancado|embarranco|encallado|encallo)`, stem: 'encallad', only: 'object' },
  { words: `${HAVE}(?:cerrado|cerro)\\s+(?:para\\s+siempre|definitivamente|sus\\s+puertas)`, stem: 'cerrad' },
];
/** «quemaron el faro», «habían reconstruido la taberna». */
const DONE: Array<{ words: string; stem: string; only?: StoryThing['kind'] }> = [
  ['quemado|quemo|quemaron|incendiado|incendio|incendiaron', 'quemad'], ['destruido|destruyo|destruyeron', 'destruid'], ['arrasado|arraso|arrasaron', 'arrasad'], ['demolido|demolio|demolieron', 'demolid'],
  ['derribado|derribo|derribaron', 'derribad'], ['reconstruido|reconstruyo|reconstruyeron|(?:vuelto|volvio|volvieron)\\s+a\\s+(?:levantar|construir)', 'reconstruid'], ['restaurado|restauro|restauraron', 'restaurad'], ['reparado|reparo|repararon|arreglado|arreglo|arreglaron', 'reparad'],
  ['saqueado|saqueo|saquearon', 'saquead'], ['clausurado|clausuro|clausuraron', 'clausurad'], ['tapiado|tapio|tapiaron', 'tapiad'], ['hundido|hundio|hundieron', 'hundid'], ['inundado|inundo|inundaron', 'inundad'],
  ['bombardeado|bombardeo|bombardearon', 'bombardead'], ['vendido|vendio|vendieron', 'vendid'], ['volado|volo|volaron|dinamitado|dinamito|dinamitaron', 'destruid', 'place'], ['tragado|trago|tragaron', 'arrasad', 'place'], ['tragado|trago|tragaron', 'hundid', 'object'], ['forzado|forzo|forzaron', 'forzad', 'object'], ['roto|rompio|rompieron|destrozado|destrozo|destrozaron', 'rot', 'object'], ['partido|partio|partieron', 'partid', 'object'],
].map(([words, stem, only]) => ({ words: `(?:(?:habia|habian|ha|han)\\s+)?(?:${words})`, stem, ...(only ? { only: only as StoryThing['kind'] } : {}) }));
const PIECES = '(?:\\s+(en\\s+(?:dos|tres|mil\\s+pedazos|pedazos|trozos)|por\\s+la\\s+mitad))?';
const LASTING = 'abandonad[oa]s?|en\\s+ruinas|derruid[oa]s?|derrumbad[oa]s?|destruid[oa]s?|destrozad[oa]s?|arrasad[oa]s?|calcinad[oa]s?|quemad[oa]s?|inundad[oa]s?|tapiad[oa]s?|clausurad[oa]s?|saquead[oa]s?|reducid[oa]s?\\s+a\\s+(?:cenizas|escombros)|hundid[oa]s?|oxidad[oa]s?|agrietad[oa]s?|partid[oa]s?(?:\\s+en\\s+dos|\\s+por\\s+la\\s+mitad)?|rot[oa]s?|cerrad[oa]s?\\s+para\\s+siempre|inservibles?|irreconocibles?';
/** «tenía la lente rajada»: the piece, and how it is. */
const HURT = '(?:rot|rajad|partid|oxidad|agrietad|quemad|hundid|arrancad|torcid|mellad|abollad|astillad|desconchad|carcomid|destrozad)[oa]s?';
const HEAP = '(?:(?:ya\\s+)?no\\s+era\\s+(?:mas\\s+que|sino)|era(?:\\s+(?:ya|ahora|solo))?|quedo\\s+(?:hech[oa]|convertid[oa]\\s+en))\\s+(un\\s+monton\\s+de\\s+(?:piedras|escombros|cenizas|ruinas|cascotes|tablas|astillas|hierros?|chatarra)|(?:un\\s+)?esqueleto|ruinas|cenizas)';
const MADE = 'quemad[oa]s?|incendiad[oa]s?|destruid[oa]s?|arrasad[oa]s?|demolid[oa]s?|derribad[oa]s?|reconstruid[oa]s?|restaurad[oa]s?|reparad[oa]s?|saquead[oa]s?|clausurad[oa]s?|abandonad[oa]s?|bombardead[oa]s?|tapiad[oa]s?|vendid[oa]s?|hundid[oa]s?|saquead[oa]s?';
/** What can be missing of a thing or of a building: «había perdido el rumbo» is not it. */
const PIECE = 'tapa|agujas?|manecillas?|asas?|mango|hoja|punta|filo|empunadura|cuerda|correa|ruedas?|velas?|mastil|timon|ancla|puertas?|tejado|techo|torre|campanario|campana|letrero|cristal(?:es)?|ventanas?|cubierta|lomo|paginas?|piedra|joya|gema|cadena|cierre|patas?|respaldo|aspas?|lentes?|cerradura|vigas?|escalera|barandilla|quilla|proa|popa';
const PIECE_EN = 'lid|hands?|handle|blade|tip|string|strap|wheels?|sails?|mast|rudder|anchor|doors?|roof|tower|bell|sign|glass|windows?|deck|spine|pages?|stone|jewel|gem|chain|clasp|legs?|lens|lock|stairs';
const LASTING_EN = 'abandoned|in\\s+ruins|ruined|destroyed|demolished|burn(?:ed|t)(?:\\s+down|\\s+to\\s+the\\s+ground)?|gutted|flooded|boarded\\s+up|looted|rebuilt|restored|repaired|rusted|cracked|broken(?:\\s+in\\s+two)?|snapped\\s+in\\s+two|sunk|torn\\s+down|pulled\\s+down|sold';

const built = new Map<string, RegExp>();
const pattern = (source: string): RegExp => { let re = built.get(source); if (!re) { re = new RegExp(source, 'u'); built.set(source, re); } return re; };
const lacking = (piece: string) => /s$/.test(piece) ? 'le faltan' : 'le falta';
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
export const bareName = (name: string) => clean(name).replace(/^(?:el|la|los|las|the)\s+(?=\S)/iu, '');
/** Nouns that any town has many of: one of them alone does not name a card. */
const COMMON = /^(?:casa|calle|plaza|ciudad|pueblo|isla|puerto|sala|habitacion|cuarto|camino|puente|carta|libro|espada|cuchillo|llave|caja|anillo|house|street|square|city|town|village|island|room|road|bridge|letter|book|sword|knife|key|box|ring)$/;

interface Caller { id: string; re: RegExp; /** Its capital or its article tells it from the common word. */ word?: boolean; head?: boolean; sure: number }

/** The ways a chapter calls each thing: its name, its aliases and, when it is the only one, its noun. */
function callers(things: readonly StoryThing[]): Caller[] {
  const out: Caller[] = [], add = (id: string, name: string, more: Partial<Caller> = {}) => { const text = foldText(bareName(name)); if (text.length > 2) out.push({ id, re: new RegExp(`(?<![\\p{L}\\p{N}])${esc(text)}(?![\\p{L}\\p{N}])`, 'gu'), sure: 0.9, ...(/\s/.test(text) ? {} : { word: true }), ...more }); };
  const heads = things.map(row => ({ id: row.id, words: foldText(bareName(row.name)).split(/\s+/) }));
  for (const row of things) for (const name of new Set([row.name, ...row.aliases])) add(row.id, name);
  for (const { id, words } of heads) if (words.length > 1 && words[0].length > 3 && /^(?:de|del|of|to|[\p{L}]+)$/u.test(words[1]) && heads.filter(row => row.words[0] === words[0]).length === 1) add(id, words[0], { head: true, word: true, sure: COMMON.test(words[0]) ? 0 : 0.75 });
  return out.sort((a, b) => b.re.source.length - a.re.source.length);
}

/** The card may say it in a description, under any name. */
function known(rows: readonly TraitRow[], value: string): boolean {
  const wanted = stems(value), all = stems(rows.map(row => row.value).join(' '));
  return wanted.size > 0 && [...wanted].every(word => all.has(word));
}

/** Masculine or feminine, one or many: as the text has it before the name, else by how the name ends. */
function agree(stem: string, before: string, name: string): string {
  const article = [...before.matchAll(/(?<![\p{L}])(el|la|los|las|del|al|aquel|aquella|aquellos|aquellas)\s+/gu)].pop()?.[1];
  const word = fold(bareName(name)).split(/\s+/)[0], many = article ? /^(?:los|las|aquell[oa]s)$/.test(article) : false;
  const feminine = article ? /^(?:la|las|aquellas?)$/.test(article) : /a$/.test(word);
  return `${stem}${feminine ? 'a' : 'o'}${many ? 's' : ''}`;
}

interface Place { thing: StoryThing; before: string; after: string; rawAfter: string }

/** What is said of a thing around its name, and the stretch that says it. */
function read({ thing, before, after, rawAfter }: Place): (Said & { from: 'before' | 'after'; at: number; end: number }) | null {
  const article = ARTICLE.exec(before)?.[0] ?? '', lead = before.slice(0, before.length - article.length), subject = !PREPOSITION.test(lead);
  const only = <T extends { only?: StoryThing['kind'] }>(rows: T[]) => rows.filter(row => !row.only || row.only === thing.kind);
  const hit = (source: string): RegExpExecArray | null => { const match = pattern(`${FILLER}${source}`).exec(after); return match && (!match[1] || CLAUSE.test(lead)) ? match : null; };
  const last = (source: string) => pattern(`(?<![\\p{L}])(?:${source})\\s+$`).exec(lead);
  const raw = (match: RegExpExecArray, group: string) => clean(rawAfter.slice(match.index + match[0].length - group.length, match.index + match[0].length));
  const follows = (match: RegExpExecArray, said: Said) => ({ ...said, from: 'after' as const, at: match.index, end: match.index + match[0].length });
  const leads = (match: RegExpExecArray, said: Said) => ({ ...said, from: 'before' as const, at: match.index, end: before.length });

  if (subject) {
    for (const row of only(HAPPENS)) {
      const match = hit(`(?:${row.words})(?![\\p{L}])${PIECES}(?!\\s+en\\s+(?:la\\s+|el\\s+)?(?:niebla|bruma|sombras?|oscuridad|silencio|noche|penumbra))`);
      if (match) return follows(match, { trait: 'state', value: clean(`${agree(row.stem, before, thing.name)} ${match[2] ?? ''}`) });
      // «La Gaviota chocó contra las rocas y se partió en dos»
      const then = /^\W*$/u.test(lead) ? pattern(`^\\s+\\p{L}{3,}[^.,;:!?—]{0,50}\\s+y\\s+(?=se\\s)(?:${row.words})(?![\\p{L}])${PIECES}(?!\\s+(?:en|a|de|con)\\s)`).exec(after) : null;
      if (then) return follows(then, { trait: 'state', value: clean(`${agree(row.stem, before, thing.name)} ${then[1] ?? ''}`), sure: -0.1 });
      const said = last(row.words);
      if (said) return leads(said, { trait: 'state', value: agree(row.stem, before, thing.name) });
    }
    let match = hit(`(?:fue|fueron|habia\\s+sido|habian\\s+sido|ha\\s+sido)\\s+(${MADE})(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'state', value: raw(match, match[2]) });
    match = hit(`(?:(?:se\\s+)?${HAVE}(?:quedado|quedo|quedaron|aparecido|aparecio|amanecido|amanecio)|(?:estaba|estaban|esta|estan|seguia|seguian|llevaba(?:\\s+\\p{L}+){1,3}|era|eran)(?:\\s+(?:ya|ahora|completamente|totalmente|medio))?)\\s+(${LASTING})(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'state', value: raw(match, match[2]), ...(/estaba|esta|segui|llevab|era/.test(match[0]) ? { kind: 'missing' as const } : {}) });
    match = hit(`(?:${HEAP})(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'state', value: raw(match, match[2]), kind: 'missing' });
    match = hit(`llevaba(?:n)?(?:\\s+\\p{L}+){1,3}\\s+(cerrad[oa]s?|vaci[oa]s?|desiert[oa]s?|deshabitad[oa]s?)(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'state', value: raw(match, match[2]), kind: 'missing' });
    match = hit(`ten(?:ia|ian)\\s+(?:el|la|los|las|un|una)\\s+(\\p{L}+(?:\\s+(?:de\\s+)?\\p{L}+)?)\\s+(${HURT})(?![\\p{L}])`);
    if (match) { const piece = cap(clean(rawAfter.slice(match.index + match[0].length - match[3].length - 1 - match[2].length, match.index + match[0].length - match[3].length - 1))); return follows(match, { trait: { es: piece, en: piece }, value: raw(match, match[3]), kind: 'missing' }); }
    match = pattern(`^,\\s+(?:ya\\s+|ahora\\s+|medio\\s+)?(${LASTING})(?=[\\s]*[,.;])`).exec(after);
    if (match) return follows(match, { trait: 'state', value: raw(match, match[1]), kind: 'missing', sure: -0.05 });
    match = hit(`(?:estaba|era|aparecio|amanecio|habia\\s+sido|fue)\\s+(?:ahora\\s+|ya\\s+)?(?:re)?pintad[oa]s?\\s+de\\s+(${COLORS})(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'color', value: raw(match, match[2]), kind: 'missing' });
    match = hit('(?:ahora\\s+se\\s+llamaba|se\\s+llamaba\\s+ahora|(?:habia\\s+pasado|paso)\\s+a\\s+llamarse)\\s+([^.,;:!?—]{2,40})');
    if (match) return follows(match, { trait: 'name', value: raw(match, match[2]) });
    match = hit(`(?:${HAVE}(?:aparecido|aparecio|quedado|quedo|vuelto|volvio|llegado|llego)|seguia|estaba)\\s+con\\s+(?:el|la|los|las|un|una)\\s+(\\p{L}+)\\s+(${HURT})(?![\\p{L}])`);
    if (match) { const [piece, how] = clean(rawAfter.slice(match.index + match[0].length - match[3].length - match[2].length - 1, match.index + match[0].length)).split(' '); return follows(match, { trait: { es: cap(piece), en: cap(piece) }, value: how, kind: 'missing' }); }
    match = hit(`(?:(?:se\\s+)?${HAVE}(?:quedado|quedo)|estaba|seguia)\\s+sin\\s+(?:el\\s+|la\\s+|los\\s+|las\\s+)?(${PIECE})(?![\\p{L}])`) ?? hit(`(?:habia\\s+perdido|perdio)\\s+(?:el|la|los|las|un|una)\\s+(${PIECE})(?![\\p{L}])`);
    if (match) { const piece = cap(raw(match, match[2])); return follows(match, { trait: { es: piece, en: piece }, value: lacking(piece) }); }
    // English
    match = hit(`(?:(?:had\\s+)?burn(?:ed|t)(?:\\s+down|\\s+to\\s+the\\s+ground)|(?:had\\s+)?(collapsed|crumbled|sunk|sank|rusted|cracked|shattered|flooded)|(?:had\\s+)?(?:snapped|broken|broke)\\s+in\\s+(?:two|half))(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'state', value: /burn/.test(match[0]) ? 'burned down' : match[2] ? (match[2] === 'sank' ? 'sunk' : match[2]) : 'broken in two' });
    match = hit(`(?:was|were|lay|stood|had\\s+been|is|are)\\s+(?:now\\s+|already\\s+|nothing\\s+but\\s+|only\\s+)?(${LASTING_EN}|a\\s+(?:heap|pile)\\s+of\\s+(?:ashes|rubble|stones?|ruins))(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'state', value: raw(match, match[2]), ...(/^\s*(?:lay|stood|is|are)/.test(match[0]) ? { kind: 'missing' as const } : {}) });
    match = hit(`(?:was|were|had\\s+been)\\s+(?:now\\s+)?(?:re)?painted\\s+(${COLORS})(?![\\p{L}])`);
    if (match) return follows(match, { trait: 'color', value: raw(match, match[2]) });
    match = hit(`(?:had\\s+)?lost\\s+(?:its|the|an?|one\\s+of\\s+its)\\s+(${PIECE_EN})(?![\\p{L}])`);
    if (match) { const piece = cap(raw(match, match[2])); return follows(match, { trait: { es: piece, en: piece }, value: 'missing' }); }
    // Somebody does it
    const colour = pattern(`^\\s+(?:de\\s+)?(${COLORS})(?![\\p{L}])`).exec(after), painted = last('(?:(?:habia|habian|han)\\s+)?(?:pintado|pinto|pintaron|repintado|repinto|repintaron|(?:vuelto|volvio|volvieron)\\s+a\\s+pintar)|(?:had\\s+)?(?:re)?painted');
    if (painted && colour) return { trait: 'color', value: clean(rawAfter.slice(colour[0].length - colour[1].length, colour[0].length)), from: 'before', at: painted.index, end: before.length };
    const became = last(`${HAVE}(?:convertido|convirtio|convirtieron|transformado|transformo|transformaron)`), into = /^\s+en\s+((?:un|una)\s+[^.,;:!?—]{3,40})/u.exec(after);
    if (became && into) return leads(became, { trait: 'state', value: `${agree('convertid', before, thing.name)} en ${raw(into, into[1])}` });
    const shut = last(`${HAVE}(?:cerrado|cerro|cerraron)`);
    if (shut && /^\s+(?:para\s+siempre|definitivamente|por\s+orden)(?![\p{L}])/u.test(after)) return leads(shut, { trait: 'state', value: agree('cerrad', before, thing.name) });
    for (const row of DONE) {
      const done = last(row.words), pieces = pattern(`^${PIECES}`).exec(after)?.[1];
      // «partió la ermita» is leaving it; «por la mitad» is not.
      if (!done || (row.only && row.only !== thing.kind && !pieces)) continue;
      return leads(done, { trait: 'state', value: clean(`${agree(row.stem, before, thing.name)} ${pieces ?? ''}`) });
    }
    const did = last('(?:had\\s+)?(burned\\s+down|torched|destroyed|demolished|tore\\s+down|torn\\s+down|rebuilt|restored|repaired|sank|sunk|looted)');
    if (did) return leads(did, { trait: 'state', value: ({ torched: 'burned down', 'tore down': 'demolished', 'torn down': 'demolished', sank: 'sunk' } as Record<string, string>)[clean(did[1])] ?? clean(did[1]) });
  }
  // «al reloj le faltaba la tapa», «las ruinas del faro»
  const lacks = pattern(`^,?\\s+(?:ya\\s+)?le\\s+falta(?:ba)?n?\\s+(?:el|la|los|las|un|una)\\s+(${PIECE})(?![\\p{L}])`).exec(after);
  if (lacks && /(?<![\p{L}])(?:al|a)\s+$/u.test(lead)) { const piece = cap(raw(lacks, lacks[1])); return follows(lacks, { trait: { es: piece, en: piece }, value: lacking(piece), kind: 'missing' }); }
  // «del faro no quedaba más que la torre», «el viento se había llevado el tejado de la ermita»
  const left = /^\s+(?:ya\s+)?((?:no|solo|apenas)\s+queda(?:ba|ban)?\s+(?:mas\s+que|sino|en\s+pie\s+mas\s+que|en\s+pie|nada|\p{L}+)[^.,;:!?—]{0,40})/u.exec(after);
  if (left && /(?:^|[.,;:!?¿¡—–«"“(]\s*|(?<![\p{L}])(?:que|y|pero)\s+)(?:del|de)\s+$/u.test(lead)) return follows(left, { trait: 'state', value: raw(left, left[1]), kind: 'missing' });
  const taken = pattern(`(?<![\\p{L}])(?:(?:se\\s+)?(?:habia\\s+)?(?:llevado|llevo|arrancado|arranco|volado|volo|perdido|perdio))\\s+(?:el|la|los|las)\\s+(${PIECE})\\s+(?:de|del)\\s+$`).exec(lead);
  if (taken) { const piece = cap(taken[1]); return leads(taken, { trait: { es: piece, en: piece }, value: lacking(piece), sure: -0.05 }); }
  const given = pattern(`^,?\\s+le\\s+(?:habia|habian|han|ha)\\s+puesto\\s+(?:el|la|los|las|un|una|unos|unas)\\s+(${PIECE})\\s+([^.,;:!?—]{3,30})`).exec(after);
  if (given && /(?<![\p{L}])(?:al|a)\s+$/u.test(lead)) { const piece = cap(given[1]); return follows(given, { trait: { es: piece, en: piece }, value: raw(given, given[2]) }); }
  const none = /(?<![\p{L}])(no\s+queda(?:ba)?\s+nada|nothing\s+(?:was\s+)?left)\s+(?:de|del|of)\s+$/u.exec(lead);
  if (none) return leads(none, { trait: 'state', value: /not/.test(none[1]) ? 'nothing left' : 'no queda nada' });
  const ruins = /(?<![\p{L}])(ruinas|escombros|cenizas|ruins|ashes|rubble)\s+(?:de|del|of)\s+$/u.exec(lead);
  if (ruins && thing.kind === 'place') return { trait: 'state', value: /ruins|ashes|rubble/.test(ruins[1]) ? 'in ruins' : 'en ruinas', kind: 'missing', sure: -0.05, from: 'before', at: ruins.index, end: before.length };
  return null;
}

export interface ThingsInput {
  chapters: ReadonlyArray<{ writingId: string; paragraphs: readonly ReadParagraph[] }>;
  things: readonly StoryThing[];
  cardAt: (id: string, point: StoryPoint) => readonly TraitRow[];
  languageOf?: (id: string) => Lang;
}

export function findThingChanges({ chapters, things, cardAt, languageOf = () => 'es' }: ThingsInput): TraitFinding[] {
  if (!things.length) return [];
  const names = callers(things), byId = new Map(things.map(row => [row.id, row])), out = new Map<string, TraitFinding>();
  for (const { writingId, paragraphs } of chapters) {
    const folded = paragraphs.map(row => foldText(row.text)), whole = folded.join('\n');
    const called = new Set(names.filter(row => !row.head && (row.re.lastIndex = 0, row.re.test(whole))).map(row => row.id));
    paragraphs.forEach((paragraph, index) => {
      if (folded[index].length !== paragraph.text.length) return;
      for (const span of paragraph.spans) for (const cut of sentencesOf(paragraph.text.slice(span.start, span.end), 'es')) {
        const start = span.start + cut.start, end = span.start + cut.end, text = folded[index].slice(start, end), raw = paragraph.text.slice(start, end);
        if (text.length < 8 || /\?\s*["”»]?\s*$/.test(text)) continue;
        const taken: Array<[number, number]> = [];
        for (const name of names) {
          name.re.lastIndex = 0;
          for (const hit of text.matchAll(name.re)) {
            const from = hit.index, to = from + hit[0].length, before = text.slice(0, from);
            if (taken.some(([a, b]) => from < b && to > a)) continue;
            const capital = /\p{Lu}/u.test(raw[from]) && !name.head, definite = DEFINITE.test(before);
            if (name.word && !(capital || definite)) continue;
            if (name.head && !called.has(name.id) && name.sure === 0) continue;
            taken.push([from, to]);
            const thing = byId.get(name.id)!, said = read({ thing, before, after: text.slice(to), rawAfter: raw.slice(to) });
            if (!said) continue;
            const first = said.from === 'before' ? said.at : from, upto = said.from === 'before' ? to : to + said.end;
            if (DENIED.test(text.slice(0, first)) || UNREAL.test(text.slice(0, upto))) continue;
            const sure = Math.round(((name.head && called.has(name.id) ? 0.8 : name.head ? 0.65 : name.sure) + (said.sure ?? 0) - (span.kind === 'narration' ? 0 : 0.05)) * 100) / 100;
            if (sure < MIN_CONFIDENCE) continue;
            const lang = languageOf(thing.id), label = typeof said.trait === 'string' ? TRAITS[said.trait] : said.trait, trait = label[lang], part = said.trait === 'name' ? 'other' as const : 'look' as const;
            const rows = cardAt(thing.id, { writingId }), card = covered(rows, { part, ...label, value: said.value });
            if (card.covered || (said.trait === 'state' && known(rows, said.value))) continue;
            const key = findingKey(part, trait, said.value), id = `${thing.id}:${key}`;
            if (out.has(id)) continue;
            const was = BEFORE.test(text);
            out.set(id, { id, key, characterId: thing.id, writingId, paragraph: index, column: start, quote: raw.trim(), kind: said.kind === 'missing' && !card.known ? 'missing' : said.kind === 'missing' ? 'differs' : 'changed', part, trait, value: said.value, known: card.known, ...(was ? { before: true } : {}), confidence: sure });
          }
        }
      }
    });
  }
  return [...out.values()];
}
