// The traits of a card along the story and what the text says that the card does not. No database, no window.
import assert from 'node:assert/strict';
import { readChapter, type VoiceCharacter } from '@/engines/writings/voice/dialogue';
import { findTraitChanges, type TraitFinding } from '@/engines/codex/traits/detect';
import { splitAppearance } from '@/engines/codex/traits/lexicon';
import { ageText, differences, momentsOf, readNumber, SEEN, stagesOf, traitsAt, valuesOf } from '@/engines/codex/traits/model';
import { checkRows } from '@/services/cardTraits/modelPass';
import type { TraitChange } from '@/engines/codex/traits/types';
import type { CodexEntry } from '@/types';

const card = (title: string, fields: Record<string, string>, changes: TraitChange[] = [], more: Partial<CodexEntry> = {}): CodexEntry => ({
  id: title.toLowerCase(), projectId: 'p', type: 'character', title, fields, content: '', tags: [], relations: [], createdAt: 1, updatedAt: 1, ...(changes.length ? { traits: { changes } } : {}), ...more,
});
const change = (writingId: string, part: TraitChange['part'], trait: string, value: string, more: Partial<TraitChange> = {}): TraitChange => ({ id: `${writingId}-${trait}`, part, trait, value, writingId, createdAt: 1, ...more });
const MOMENTS = momentsOf([1, 2, 3, 4, 5, 6, 7].map(n => ({ id: `c${n}`, title: `Título ${n}`, chapter: n })));

const NEREA: VoiceCharacter = { id: 'nerea', name: 'Nerea Vidal', aliases: [], gender: 'feminine', epithets: ['capitana'] };
const TEO: VoiceCharacter = { id: 'teo', name: 'Teo Ansúrez', aliases: [], gender: 'masculine' };
const INES: VoiceCharacter = { id: 'ines', name: 'Inés', aliases: [], gender: 'feminine' };
const CAST = [NEREA, TEO, INES];
const CARDS: Record<string, CodexEntry> = {
  nerea: card('Nerea', { role: 'Capitana del puerto', edad: '34', physicalDescription: 'Alta y delgada, de ojos verdes y pelo negro, largo hasta los hombros.', personality: 'Confiada y alegre' }),
  teo: card('Teo', { physicalDescription: 'Bajo, con barba de una semana y una cicatriz en la barbilla. Lleva gafas.', edad: '41' }),
  ines: card('Inés', { physicalDescription: 'Rubia, de ojos azules' }),
};
function find(text: string, options: { narratorId?: string; cards?: Record<string, CodexEntry> } = {}): TraitFinding[] {
  const paragraphs = readChapter({ writingId: 'c3', chapter: 3, title: 'x', text, ...(options.narratorId ? { narratorId: options.narratorId } : {}) }, CAST);
  return findTraitChanges({ chapters: [{ writingId: 'c3', paragraphs, narratorId: options.narratorId }], characters: CAST, cardAt: (id, point) => traitsAt((options.cards ?? CARDS)[id], point, { moments: MOMENTS }) });
}
const said = (rows: TraitFinding[]) => rows.map(row => `${row.characterId}|${row.trait}|${row.value}`);

/** What a novel says of somebody who is no longer as they were, and who. */
export const POSITIVE: Array<[string, string]> = [
  ['Nerea se había cortado el pelo por la nuca.', 'nerea|Pelo|corto, por la nuca'],
  ['Cuando Nerea volvió del astillero, nadie la reconoció. Se había rapado la cabeza.', 'nerea|Pelo|rapado'],
  ['Teo miró a Nerea. Se había teñido el pelo de rojo.', 'nerea|Pelo|teñido de rojo'],
  ['—¿Te has cortado el pelo, Nerea? —preguntó Teo.', 'nerea|Pelo|corto'],
  ['—Me he cortado el pelo —dijo Nerea.', 'nerea|Pelo|corto'],
  ['Teo se afeitó la barba delante del espejo roto.', 'teo|Barba|'],
  ['Teo ya no llevaba gafas.', 'teo|Gafas|'],
  ['A Nerea el pelo se le había vuelto blanco.', 'nerea|Pelo|blanco'],
  ['Una cicatriz le cruzaba la ceja izquierda a Nerea.', 'nerea|Cicatriz|en la ceja izquierda'],
  ['Nerea se apartó el pelo. La herida le había dejado una cicatriz en la ceja que aún picaba.', 'nerea|Cicatriz|en la ceja'],
  ['Teo había perdido dos dedos de la mano izquierda en la serrería.', 'teo|Manos|le faltan dos dedos de la mano izquierda'],
  ['A Teo le amputaron la pierna derecha aquella misma noche.', 'teo|Piernas|le falta la pierna derecha'],
  ['Nerea se quedó ciega de un ojo.', 'nerea|Ojos|ciega de un ojo'],
  ['Teo se había quedado cojo.', 'teo|Andares|cojo'],
  ['La voz se le había vuelto ronca. Nerea carraspeó.', 'nerea|Voz|ronca'],
  ['Desde el incendio, Nerea hablaba despacio. Desde entonces hablaba en un susurro.', 'nerea|Voz|en un susurro'],
  ['Nerea se había vuelto desconfiada y huraña.', 'nerea|Carácter|desconfiada y huraña'],
  ['Teo se había amargado.', 'teo|Carácter|se ha amargado'],
  ['Nerea había cumplido treinta y cinco años en alta mar.', 'nerea|Edad|35 años'],
  ['—Cumplí cuarenta y dos en marzo —dijo Teo.', 'teo|Edad|42 años'],
  ['Teo había adelgazado diez kilos.', 'teo|Constitución|ha adelgazado diez kilos'],
  ['A Nerea la ascendieron a almirante.', 'nerea|Papel|almirante'],
  ['Nerea se tatuó un ancla en la muñeca.', 'nerea|Tatuaje|un ancla en la muñeca'],
  ['Inés levantó sus ojos grises.', 'ines|Ojos|grises'],
  ['Los ojos marrones de Nerea no se movieron.', 'nerea|Ojos|marrones'],
  ['Teo se había dejado crecer el bigote.', 'teo|Bigote|sí'],
  ['Desde entonces llevaba un parche en el ojo. Nerea nunca se lo quitó.', 'nerea|Parche|parche en el ojo'],
  ['Nerea cambió el uniforme por un abrigo de lana gris.', 'nerea|Ropa|un abrigo de lana gris'],
  ['Nerea apareció con el pelo cortísimo.', 'nerea|Pelo|cortísimo'], ['Nerea volvió con la cabeza rapada.', 'nerea|Pelo|rapado'], ['Teo había encanecido de golpe aquel invierno.', 'teo|Pelo|canoso'], ['Nerea se había puesto mechas azules.', 'nerea|Pelo|con mechas azules'],
  ['A Nerea le había crecido el pelo hasta la cintura.', 'nerea|Pelo|largo, hasta la cintura'], ['Nerea se dejó el flequillo.', 'nerea|Pelo|con flequillo'], ['A Teo le habían saltado dos dientes en la pelea.', 'teo|Dientes|le faltan dos dientes'], ['Teo volvió de la guerra sin una pierna.', 'teo|Piernas|le falta una pierna'],
  ['Teo arrastraba la pierna izquierda.', 'teo|Andares|arrastra la pierna izquierda'], ['Inés iba en silla de ruedas.', 'ines|Andares|en silla de ruedas'], ['Inés necesitaba bastón desde la operación.', 'ines|Bastón|sí'], ['Desde el susto, Teo tartamudeaba.', 'teo|Voz|tartamudea'],
  ['Inés hablaba en un hilo de voz desde la operación.', 'ines|Voz|en un hilo de voz'], ['Teo hablaba ahora con acento francés.', 'teo|Voz|con acento francés'], ['Nerea vestía de negro desde el entierro.', 'nerea|Ropa|de negro'], ['Nerea ya no era confiada.', 'nerea|Carácter|ya no es confiada'],
  ['—Estás más delgada, Inés —dijo Teo.', 'ines|Constitución|más delgada'], ['Teo engordó quince kilos en un año.', 'teo|Constitución|ha engordado quince kilos'], ['El fuego le había comido media cara a Teo.', 'teo|Rostro|media cara destrozada'], ['Una quemadura le cubría el cuello a Teo.', 'teo|Quemadura|en el cuello'],
  ['El almirante ascendió a Teo a sargento.', 'teo|Papel|sargento'], ['Teo llevaba un ojo de cristal.', 'teo|Ojos|un ojo de cristal'],
  ['Nerea had cut her hair short.', 'nerea|Pelo|short'],
  ['Teo had lost an eye in the war.', 'teo|Ojos|missing an eye'],
  ['There was a new scar across her left eyebrow, and Nerea did not hide it.', 'nerea|Cicatriz|across her left eyebrow'],
];
/** Nothing changes here, or nobody can say of whom, or the card has it already. */
export const NEGATIVE: string[] = [
  'Nerea no se había cortado el pelo.', 'Nerea soñó que se había cortado el pelo.', 'Si se cortara el pelo, Teo no la reconocería.', 'Nerea quería cortarse el pelo.', 'Se había cortado el pelo.',
  'Nerea y Teo entraron en la barbería. El barbero cortaba el pelo a un niño.', 'Nerea tenía los ojos verdes, como su madre.', 'Nerea se recogió el pelo negro.', 'Teo se pasó la mano por la cicatriz de la barbilla.',
  'Teo se quitó las gafas.', 'Nerea cumplió su palabra.', 'Nerea cumplió con lo que había prometido.', 'Teo perdió la mano de cartas.', 'Teo perdió el tren.', 'Nerea perdió la paciencia.', 'Nerea perdió los nervios.',
  'El pan se había quedado duro.', 'La tarde se volvió gris.', 'Se volvió hacia Nerea.', 'Teo se volvió despacio.', 'Nerea se volvió a sentar.', 'Se le había hecho tarde a Teo.', 'Teo había tenido el pelo así desde siempre, y nadie lo sabía mejor que él.',
  'Nerea se quedó callada.', 'Nerea se quedó sola en el muelle.', 'Teo se quedó dormido.', 'Teo se cortó con el cuchillo.', 'Nerea se cortó la mano al abrir la lata.', 'Nerea se puso el abrigo.', 'Nerea llevaba un vestido azul.',
  'Ahora llevaba la carta en el bolsillo. Nerea sonrió.', 'El barco había perdido un ojo de buey.', 'Le habían cortado la luz a Teo.', 'Teo dejó crecer la hierba.', 'La casa había envejecido.', 'Nerea nunca había perdido un dedo.',
  'Teo had lost his way.', 'Nerea turned twice.', 'She turned one corner and then another.', 'Teo cut the bread.', 'El mar tenía el color de los ojos de su padre.', 'Nerea miró el cielo azul.',
  'El perro de Teo cojeaba.', 'La abuela de Nerea usaba bastón.', 'Nerea hablaba con el tendero desde la puerta.', 'Teo vestía a su hijo desde la cama.', 'Teo andaba buscando trabajo desde el verano.', 'Teo estaba más viejo en la foto que en persona.', 'Nerea iba con el pelo mojado.', 'Teo volvió de la feria sin un duro.',
  'A Teo le partieron la cartera.', 'Nerea ya no era la primera de la fila.', 'Nombraron a Teo en la radio.', 'Nerea creyó que Teo se había dejado bigote.',
];

export function runTraitsLogicTests(): string[] {
  const passed: string[] = [];
  const check = (label: string, run: () => void) => { run(); passed.push(label); };

  check('an appearance is read phrase by phrase', () => {
    const rows = Object.fromEntries(splitAppearance('Alta y delgada, de ojos verdes y pelo negro, largo y rizado. Una cicatriz en la ceja izquierda; lleva gafas').map(row => [row.trait, row.value]));
    assert.deepEqual(rows, { Constitución: 'Alta y delgada', Ojos: 'verdes', Pelo: 'negro, largo y rizado', Cicatriz: 'en la ceja izquierda', Gafas: 'sí' });
    const english = Object.fromEntries(splitAppearance('Tall, with green eyes and long black hair. A scar on her left eyebrow', 'en').map(row => [row.trait, row.value]));
    assert.deepEqual(english, { Build: 'Tall', Eyes: 'green', Hair: 'long black', Scar: 'on her left eyebrow' });
  });
  check('numbers in words', () => assert.deepEqual(['34', 'treinta y cuatro', 'unos cuarenta', 'veintidós años', 'forty two', 'nadie'].map(readNumber), [34, 34, 40, 22, 42, null]));
  check('a scar of chapter 3 is not there in chapter 2, nor before its paragraph', () => {
    const entry = card('Nerea', { physicalDescription: 'Ojos verdes, pelo largo', personality: 'Alegre' }, [change('c3', 'look', 'Cicatriz', 'en la ceja izquierda', { paragraph: 12 }), change('c5', 'look', 'Pelo', 'corto'), change('c6', 'look', 'cicatriz', '')]);
    const at = (writingId: string, paragraph?: number) => valuesOf(traitsAt(entry, { writingId, ...(paragraph === undefined ? {} : { paragraph }) }, { moments: MOMENTS })).look;
    assert.deepEqual(at('c2'), { Ojos: 'verdes', Pelo: 'largo' });
    assert.equal(at('c3', 11)?.Cicatriz, undefined);
    assert.equal(at('c3', 12)?.Cicatriz, 'en la ceja izquierda');
    assert.equal(at('c3')?.Cicatriz, 'en la ceja izquierda');
    assert.deepEqual(at('c5'), { Ojos: 'verdes', Pelo: 'corto', Cicatriz: 'en la ceja izquierda' });
    assert.deepEqual(valuesOf(traitsAt(entry, null, { moments: MOMENTS })).look, { Ojos: 'verdes', Pelo: 'corto' });
    const stages = stagesOf(entry, { moments: MOMENTS });
    assert.deepEqual(stages.map(stage => [stage.at, stage.set.look]), [['start', { Ojos: 'verdes', Pelo: 'largo' }], ['c3', { Cicatriz: 'en la ceja izquierda' }], ['c5', { Pelo: 'corto' }], ['c6', { Cicatriz: null }]]);
    assert.deepEqual(differences(stages[0].values, stages[1].values, ['voice', 'temper']), []);
    assert.deepEqual(differences(stages[0].values, stages[1].values, SEEN).map(row => row.trait), ['Cicatriz']);
  });
  check('age follows the calendar, and only when it shows', () => {
    const dated = momentsOf([0, 100, 400, 365 * 3, 365 * 7].map((day, i) => ({ id: `d${i}`, title: `${i}`, chapter: i + 1, day })));
    const stages = stagesOf(card('Lía', { edad: '9' }), { moments: dated });
    assert.deepEqual(stages.map(stage => stage.values.age), [{ Edad: '9 años' }, { Edad: '12 años' }, { Edad: '16 años' }]);
    assert.equal(stagesOf(card('Teo', { edad: '41' }), { moments: dated }).length, 2);
    assert.equal(ageText(1, 'es'), '1 año');
  });
  check('a change of the text reaches the right person', () => {
    const wrong = POSITIVE.filter(([text, expected]) => !said(find(text)).includes(expected)).map(([text, expected]) => `${text}\n    esperaba ${expected}\n    salió    ${said(find(text)).join('  ') || 'nada'}`);
    assert.equal(wrong.length, 0, `${wrong.length} de ${POSITIVE.length}\n${wrong.join('\n')}`);
  });
  check('what says nothing new is left alone', () => {
    const wrong = NEGATIVE.flatMap(text => find(text).map(row => `${text}  →  ${said([row]).join()} (${row.confidence})`));
    assert.equal(wrong.length, 0, `${wrong.length} de ${NEGATIVE.length}\n${wrong.join('\n')}`);
  });
  check('once on the card it is not said again', () => {
    const cards = { ...CARDS, nerea: { ...CARDS.nerea, traits: { changes: [change('c3', 'look', 'Pelo', 'corto, por la nuca')] } } };
    assert.deepEqual(find('Nerea se había cortado el pelo por la nuca.', { cards }), []);
    assert.equal(find('Nerea se había cortado el pelo. Nerea se había cortado el pelo.').length, 1);
  });
  check('the narrator who tells the book, and what was so before it', () => {
    assert.deepEqual(said(find('Me había cortado el pelo la víspera.', { narratorId: 'nerea' })), ['nerea|Pelo|corto']);
    const before = find('De niña, Nerea se había quedado sorda.');
    assert.equal(before[0]?.before, true);
    assert.equal(find('Inés levantó sus ojos grises.')[0].kind, 'differs');
    assert.equal(find('Una cicatriz le cruzaba la ceja izquierda a Nerea.')[0].kind, 'missing');
  });
  check('what the model proposes stands only on words of the text', () => {
    const paragraphs = readChapter({ writingId: 'c4', chapter: 4, title: '', text: 'Nerea volvió del norte con dos dedos menos.\nTeo encendió la pipa.' }, CAST);
    const rows = [
      { id: 'nerea', part: 'look', trait: 'dedos', value: 'le faltan dos', p: 0, quote: 'con dos dedos menos' },
      { id: 'nerea', part: 'look', trait: 'dedos', value: 'le faltan dos', p: 1, quote: 'con dos dedos menos' },      // another paragraph
      { id: 'nerea', part: 'look', trait: 'nariz', value: 'rota', p: 0, quote: 'con la nariz rota' },                 // not in the text
      { id: 'nadie', part: 'look', trait: 'dedos', value: 'ocho', p: 0, quote: 'con dos dedos menos' },               // nobody
      { id: 'nerea', part: 'plot', trait: 'viaje', value: 'al norte', p: 0, quote: 'volvió del norte' },              // not of how they are
      { id: 'nerea', part: 'look', trait: 'ojos', value: 'verdes', p: 0, quote: 'Nerea volvió del norte' },           // already on the card
    ];
    const cardAt = (id: string) => traitsAt(CARDS[id as keyof typeof CARDS], null, { moments: MOMENTS });
    const found = checkRows(rows, { writingId: 'c4', paragraphs, characters: CAST, cardAt });
    assert.deepEqual(found.map(row => [row.characterId, row.trait, row.value, row.paragraph, row.quote, row.by]), [['nerea', 'Dedos', 'le faltan dos', 0, 'con dos dedos menos', 'model']]);
    const things = [{ id: 'faro', kind: 'place' as const, name: 'Faro de Punta Negra', aliases: [] }], place = readChapter({ writingId: 'c4', chapter: 4, title: '', text: 'Del faro solo salía humo.' }, CAST);
    const smoke = { id: 'faro', part: 'look', trait: 'estado', value: 'quemado', p: 0, quote: 'solo salía humo' };
    assert.deepEqual(checkRows([smoke, { ...smoke, part: 'temper' }], { writingId: 'c4', paragraphs: place, characters: CAST, things, cardAt: () => [] }).map(row => [row.characterId, row.trait, row.value]), [['faro', 'Estado', 'quemado']]);
    assert.deepEqual(checkRows('nothing', { writingId: 'c4', paragraphs, characters: CAST, cardAt }), []);
  });
  return passed;
}
