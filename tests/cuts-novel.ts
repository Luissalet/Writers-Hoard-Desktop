// An invented novel and a year of work on it, with the truth kept aside: what
// was really thrown away, and what was only typed, corrected, moved or undone.

export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type Random = () => number;
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)];

const WHO = ['Inés', 'Tomás', 'la farera', 'el capitán Ortiz', 'Marta', 'el notario', 'la niña', 'don Julián', 'la viuda', 'el mecánico', 'Berta', 'el cura', 'su hermana', 'el buzo', 'la maestra', 'Andrés'];
const DID = ['dejó', 'encontró', 'escondió', 'rompió', 'limpió', 'olvidó', 'vendió', 'abrió', 'enterró', 'contó', 'apagó', 'cosió', 'devolvió', 'midió', 'robó', 'pintó', 'quemó', 'colgó', 'partió', 'guardó', 'arrastró', 'empujó', 'recogió', 'dibujó'];
const WHAT = ['la linterna', 'una carta sin sello', 'los guantes del muerto', 'el reloj de pared', 'tres botellas de anís', 'la llave del dique', 'un mapa mojado', 'la jaula vacía', 'el cuaderno de mareas', 'dos monedas portuguesas', 'la fotografía rasgada', 'un cubo de cal', 'la escopeta', 'el abrigo azul', 'una caja de anzuelos', 'el violín', 'las sábanas', 'un saco de sal', 'la campana', 'el vestido de novia', 'una brújula rota', 'los planos del faro', 'la radio', 'un diente de leche'];
const WHERE = ['en el desván', 'detrás del faro', 'junto al pozo', 'bajo la escalera', 'en la sacristía', 'al fondo del muelle', 'en la cocina', 'entre las redes', 'sobre la mesa del comedor', 'en la cuneta', 'dentro del horno', 'en la casa de los Salvat', 'al pie de la grúa', 'en el corral', 'en la barca', 'bajo el puente'];
const WHEN = ['antes de que amaneciera', 'la noche del temporal', 'cuando ya nadie miraba', 'el domingo de Ramos', 'a la hora de la siesta', 'mientras sonaba la sirena', 'el mismo día del entierro', 'con la marea baja', 'después de cenar', 'sin decir una palabra', 'en mitad de la misa', 'la primera semana de marzo'];
const HOW = ['con las manos heladas', 'como quien paga una deuda', 'sin mirar atrás', 'muy despacio', 'con una rabia antigua', 'riéndose por lo bajo', 'como si le fuera la vida', 'con más miedo que pena', 'silbando', 'a oscuras', 'con la boca seca', 'temblando de frío'];
const WHY = ['porque se lo había prometido a su madre', 'para que no lo viera el guardia', 'aunque sabía que era mentira', 'y nadie le preguntó nada', 'pero ya era tarde', 'y el perro no ladró', 'porque el agua subía', 'para no tener que explicarlo', 'y eso fue lo que lo perdió', 'aunque le temblaba el pulso', 'y luego se lavó las manos', 'porque alguien tenía que hacerlo'];
const SKY = ['El viento', 'La lluvia', 'La niebla', 'El polvo', 'La sal', 'El frío', 'La luz', 'El olor a gasóleo', 'El ruido de las grúas', 'La luna'];
const SKYDID = ['se metía por las rendijas', 'borraba el horizonte', 'había comido la pintura de las puertas', 'olía a hierro y a naranjas', 'llegaba hasta la plaza', 'no dejaba dormir a nadie', 'cubría los tejados', 'parecía venir de otro año', 'se pegaba a la ropa', 'entraba y salía como un vecino'];
const SAID = ['No me esperes', 'Aquí no ha pasado nada', 'Eso ya lo sabías', 'Dame la llave', '¿Y quién te lo ha contado?', 'Ese barco no vuelve', 'Tú no estabas', 'Cuenta hasta cien', 'Mañana lo arreglo', 'No era para ti', '¿Has oído eso?', 'Mi padre decía lo mismo'];
const VERB = ['dijo', 'murmuró', 'contestó', 'preguntó', 'repitió', 'mintió'];

export function sentence(random: Random): string {
  const n = Math.floor(10 + random() * 80), kind = random(), who = pick(random, WHO), Who = who[0].toUpperCase() + who.slice(1);
  if (kind < 0.16) return `${pick(random, SKY)} ${pick(random, SKYDID)} ${pick(random, WHEN)}, y ${pick(random, SKYDID)}.`;
  if (kind < 0.34) return `—${pick(random, SAID)} —${pick(random, VERB)} ${who} ${pick(random, WHERE)}, ${pick(random, HOW)}.`;
  if (kind < 0.42) return `Pasaron ${n} ${pick(random, ['minutos', 'días', 'inviernos', 'barcos', 'trenes'])} y ${who} seguía ${pick(random, WHERE)}, ${pick(random, HOW)}.`;
  if (kind < 0.7) return `${Who} ${pick(random, DID)} ${pick(random, WHAT)} ${pick(random, WHERE)} ${pick(random, WHEN)}, ${pick(random, WHY)}.`;
  if (kind < 0.88) return `${Who} ${pick(random, DID)} ${pick(random, WHAT)} ${pick(random, HOW)}, ${pick(random, DID)} ${pick(random, WHAT)} y ${pick(random, DID)} ${pick(random, WHAT)} ${pick(random, WHERE)}.`;
  return `De ${pick(random, WHAT)} ${pick(random, WHERE)} no volvió a hablarse, ${pick(random, WHY)}.`;
}
export const paragraph = (random: Random): string[] => Array.from({ length: 1 + Math.floor(random() * 5) }, () => sentence(random));

/** A chapter: scenes of paragraphs of sentences. */
export type Chapter = string[][][];
export function novel(random: Random, words: number, chapters: number): Chapter[] {
  return Array.from({ length: chapters }, () => {
    const out: Chapter = [[]];
    let count = 0;
    while (count < words / chapters) {
      if (out[out.length - 1].length > 14 && random() < 0.25) out.push([]);
      const next = paragraph(random);
      out[out.length - 1].push(next); count += next.join(' ').split(' ').length;
    }
    return out;
  });
}
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const htmlOf = (chapter: Chapter, tail = ''): string => chapter.map(scene => scene.map(lines => `<p>${escape(lines.join(' '))}</p>`).join('')).join('<hr>') + (tail ? `<p>${escape(tail)}</p>` : '');
export const wordsIn = (chapters: readonly Chapter[]): number => chapters.flat(3).join(' ').split(/\s+/).length;

export interface Save { chapter: number; html: string; at: number; by?: 'agent' }
export interface Truth { /** Sentences really thrown away: not in the book at the end, and more than typing. */ gone: string[]; moved: string[]; undone: string[]; slips: number; rewritten: Array<{ from: string; to: string }> }

const SLIPS: Array<(word: string) => string> = [w => w.slice(0, 2) + w.slice(3), w => w.slice(0, 1) + w[2] + w[1] + w.slice(3), w => w + w[w.length - 1]];
/** `days` sittings over a year. `every` gets each state that reaches the disk, in order. */
export async function year(random: Random, book: Chapter[], days: number, every: (save: Save) => Promise<void> | void, start = Date.UTC(2026, 0, 5, 9)): Promise<Truth> {
  const truth: Truth = { gone: [], moved: [], undone: [], slips: 0, rewritten: [] };
  let at = start;
  const save = async (chapter: number, tail = '', by?: 'agent') => { await every({ chapter, html: htmlOf(book[chapter], tail), at, ...(by ? { by } : {}) }); };
  const beat = (low: number, high: number) => { at += Math.round((low + random() * (high - low)) * 1000); };
  for (let c = 0; c < book.length; c++) await save(c);
  for (let day = 0; day < days; day++) {
    at = start + Math.round(day * 365 / days * 86_400_000 + random() * 3 * 3_600_000) + 86_400_000;
    const c = Math.floor(random() * book.length), chapter = book[c];
    const spot = () => { const scene = Math.floor(random() * chapter.length), line = Math.floor(random() * chapter[scene].length); return { scene, line }; };
    for (let act = 0, acts = 6 + Math.floor(random() * 10); act < acts; act++) {
      const { scene, line } = spot(), here = chapter[scene], kind = random();
      if (!here[line]) continue;
      if (kind < 0.34) {
        // A new paragraph, typed: it reaches the disk by halves, slips included.
        const lines = paragraph(random), where = Math.min(here.length, line + 1);
        here.splice(where, 0, ['']);
        let typed = '';
        for (const text of lines) for (const word of text.split(' ')) {
          if (word.length > 4 && random() < 0.05) { const wrong = pick(random, SLIPS)(word); here[where] = [`${typed}${typed ? ' ' : ''}${wrong}`]; truth.slips++; beat(1, 3); await save(c); }
          typed += (typed ? ' ' : '') + word;
          if (random() < 0.12) { here[where] = [typed]; beat(1.5, 6); await save(c); }
        }
        here[where] = lines; beat(2, 5); await save(c);
      } else if (kind < 0.52) {
        // A sentence said with other words.
        const n = Math.floor(random() * here[line].length), from = here[line][n], words = from.split(' ');
        if (words.length < 8) continue;
        const place = 2 + Math.floor(random() * (words.length - 5)), to = [...words.slice(0, place), pick(random, HOW).split(' ').slice(-1)[0], ...words.slice(place + 2)].join(' ');
        here[line][n] = to; truth.rewritten.push({ from, to }); beat(4, 12); await save(c); beat(50, 80);
      } else if (kind < 0.7) {
        // A sentence out, for good.
        if (here[line].length < 2) continue;
        const n = Math.floor(random() * here[line].length), [text] = here[line].splice(n, 1);
        if (random() < 0.4) { const words = text.split(' '); for (let k = words.length - 3; k > 3; k -= 4) { const half = here[line].slice(); half.splice(n, 0, words.slice(0, k).join(' ')); const whole = here[line]; here[line] = half; beat(1.5, 2.5); await save(c); here[line] = whole; } }
        truth.gone.push(text); beat(2, 6); await save(c); beat(50, 90);
      } else if (kind < 0.8) {
        // A paragraph out.
        if (here.length < 4) continue;
        const [lines] = here.splice(line, 1); truth.gone.push(...lines); beat(2, 6); await save(c); beat(50, 90);
      } else if (kind < 0.88) {
        // Cut and pasted lower down, or in another chapter.
        if (here.length < 4) continue;
        const [lines] = here.splice(line, 1); beat(2, 4); await save(c);
        const target = random() < 0.4 ? Math.floor(random() * book.length) : c, scene2 = book[target][Math.floor(random() * book[target].length)];
        scene2.splice(Math.floor(random() * scene2.length), 0, lines); truth.moved.push(...lines); beat(5, 25); await save(target); beat(50, 80);
      } else if (kind < 0.95) {
        // Deleted, thought better of, undone.
        const [lines] = here.splice(line, 1); beat(2, 4); await save(c); here.splice(line, 0, lines); truth.undone.push(...lines); beat(3, 25); await save(c);
      } else {
        // An agent rewrites a paragraph from end to end.
        const old = here[line]; here[line] = paragraph(random); truth.gone.push(...old); beat(10, 30); await save(c, '', 'agent'); beat(60, 100);
      }
      beat(5, 240);
    }
  }
  const living = new Set(book.flat(3));
  truth.gone = truth.gone.filter(text => !living.has(text));
  return truth;
}
