// What the manuscript says of a place or an object that its card does not. No database, no window.
import assert from 'node:assert/strict';
import { readChapter } from '@/engines/writings/voice/dialogue';
import type { TraitFinding } from '@/engines/codex/traits/detect';
import { momentsOf, traitsAt } from '@/engines/codex/traits/model';
import { findThingChanges, type StoryThing } from '@/engines/codex/traits/things';
import type { TraitChange } from '@/engines/codex/traits/types';
import type { CodexEntry } from '@/types';

const MOMENTS = momentsOf([1, 2, 3, 4, 5].map(n => ({ id: `c${n}`, title: `Título ${n}`, chapter: n })));
const card = (id: string, type: 'location' | 'item', fields: Record<string, string>, changes: TraitChange[] = []): CodexEntry => ({
  id, projectId: 'p', type, title: id, fields, content: '', tags: [], relations: [], createdAt: 1, updatedAt: 1, ...(changes.length ? { traits: { changes } } : {}),
});
const THINGS: StoryThing[] = [
  { id: 'faro', kind: 'place', name: 'Faro de Punta Negra', aliases: [] }, { id: 'taberna', kind: 'place', name: 'La Sirena Varada', aliases: ['la taberna de Abel'] }, { id: 'casa', kind: 'place', name: 'Casa de los Vidal', aliases: [] },
  { id: 'albatros', kind: 'object', name: 'Albatros', aliases: [] }, { id: 'reloj', kind: 'object', name: 'Reloj de bitácora', aliases: [] }, { id: 'brujula', kind: 'object', name: 'Brújula', aliases: [] }, { id: 'mill', kind: 'place', name: 'The Old Mill', aliases: [] },
];
const CARDS: Record<string, CodexEntry> = {
  faro: card('faro', 'location', { climate: 'Viento y niebla', notable: 'Torre blanca de cuarenta metros' }), taberna: card('taberna', 'location', { notable: 'Techo bajo, mesas de roble' }), casa: card('casa', 'location', { descripcion: 'Cerrada y medio derruida desde la guerra' }),
  albatros: card('albatros', 'item', { type: 'Barco correo', material: 'Madera de roble' }), reloj: card('reloj', 'item', { material: 'Latón' }), brujula: card('brujula', 'item', { estado: 'nueva', material: 'Latón' }), mill: card('mill', 'location', {}),
};
function find(text: string, cards = CARDS, writingId = 'c3'): TraitFinding[] {
  const paragraphs = readChapter({ writingId, chapter: 3, title: 'x', text }, []);
  return findThingChanges({ chapters: [{ writingId, paragraphs }], things: THINGS, cardAt: (id, point) => traitsAt(cards[id], point, { moments: MOMENTS }) });
}
const said = (rows: TraitFinding[]) => rows.map(row => `${row.characterId}|${row.trait}|${row.value}`);

const POSITIVE: Array<[string, string]> = [
  ['El Faro de Punta Negra había ardido aquella noche.', 'faro|Estado|quemado'],
  ['Nerea subió la cuesta hacia el Faro de Punta Negra. El faro estaba en ruinas.', 'faro|Estado|en ruinas'],
  ['Cuando volvieron, La Sirena Varada se había quemado hasta los cimientos.', 'taberna|Estado|quemada'],
  ['Quemaron la taberna de Abel antes del alba.', 'taberna|Estado|quemada'],
  ['Los vecinos habían reconstruido La Sirena Varada.', 'taberna|Estado|reconstruida'],
  ['El Albatros se hundió frente al cabo.', 'albatros|Estado|hundido'],
  ['Aquella noche se hundió el Albatros.', 'albatros|Estado|hundido'],
  ['El Albatros, que tantas veces había vuelto, naufragó en marzo.', 'albatros|Estado|hundido'],
  ['La Brújula se partió en dos.', 'brujula|Estado|partida en dos'],
  ['Teo rompió la brújula contra la mesa.', 'brujula|Estado|rota'],
  ['El reloj de bitácora había perdido las agujas.', 'reloj|Agujas|le faltan'],
  ['Al reloj de bitácora le faltaba la tapa.', 'reloj|Tapa|le falta'],
  ['Habían pintado el Faro de Punta Negra de rojo.', 'faro|Color|rojo'],
  ['El Faro de Punta Negra, ahora abandonado, seguía en pie.', 'faro|Estado|abandonado'],
  ['De las ruinas del Faro de Punta Negra salía humo.', 'faro|Estado|en ruinas'],
  ['La Sirena Varada ahora se llamaba El Ancla.', 'taberna|Nombre|El Ancla'],
  ['—El Faro de Punta Negra se ha derrumbado —dijo Teo.', 'faro|Estado|derrumbado'],
  ['El reloj de bitácora tenía el cristal rajado.', 'reloj|Cristal|rajado'],
  ['Del Faro de Punta Negra no quedaba más que la escalera.', 'faro|Estado|no quedaba más que la escalera'],
  ['Habían convertido La Sirena Varada en un almacén.', 'taberna|Estado|convertida en un almacén'],
  ['El vendaval se había llevado el techo de La Sirena Varada.', 'taberna|Techo|le falta'],
  ['La Sirena Varada llevaba tres años cerrada.', 'taberna|Estado|cerrada'],
  ['El Albatros chocó contra las rocas y se partió en dos.', 'albatros|Estado|partido en dos'],
  ['El Albatros encalló en los bajíos.', 'albatros|Estado|encallado'],
  ['The Old Mill had burned down.', 'mill|Estado|burned down'],
  ['They rebuilt the Old Mill in the spring.', 'mill|Estado|rebuilt'],
  ['The Old Mill lay in ruins.', 'mill|Estado|in ruins'],
];
const NEGATIVE: string[] = [
  'En el Faro de Punta Negra ardió una vela.', 'La puerta de La Sirena Varada se rompió.', 'El Faro de Punta Negra no había ardido.', 'Nerea soñó que el Faro de Punta Negra había ardido.', 'Abandonaron el Faro de Punta Negra al amanecer.',
  'Frente al Faro de Punta Negra se hundió una barca.', 'La Sirena Varada estaba cerrada a esas horas.', 'La Sirena Varada estaba desierta.', 'El Albatros se hundió en la niebla.', 'El Albatros había perdido el rumbo.', '¿Había ardido el Faro de Punta Negra?',
  'Si el Faro de Punta Negra ardiera, lo verían desde el mar.', 'Nerea rompió el silencio de La Sirena Varada.', 'Teo rompió a reír en La Sirena Varada.', 'Nerea cruzó La Sirena Varada y se hundió en la silla.', 'Nerea reparó en el Faro de Punta Negra.',
  'La Casa de los Vidal estaba medio derruida.', 'Un reloj se rompió.', 'La casa se quemó.', 'Sacó una brújula rota del cajón.', 'El Faro de Punta Negra estaba encendido.', 'El Albatros casi se hundió.', 'La Sirena Varada había perdido la clientela.',
  'Teo pintó el Faro de Punta Negra en una acuarela.', 'Quizá el Albatros se hundió en marzo.', 'El Albatros atracó junto a la barca, que se había quemado.', 'They walked past the Old Mill and burned the letter.', 'Nothing in the Old Mill was broken.',
  'Nadie había quemado el Faro de Punta Negra.', 'El camino de La Sirena Varada estaba inundado.', 'El Albatros viró y se hundió en la bruma.', 'La campana del Faro de Punta Negra se había rajado.', 'El Albatros tenía las velas recogidas.', 'La brújula se le cayó, pero no se rompió.',
];

export function runThingsLogicTests(): string[] {
  const passed: string[] = [];
  const check = (label: string, run: () => void) => { run(); passed.push(label); };
  check('what happens to a place or an object reaches its card', () => {
    const wrong = POSITIVE.filter(([text, expected]) => !said(find(text)).includes(expected)).map(([text, expected]) => `${text}\n    esperaba ${expected}\n    salió    ${said(find(text)).join('  ') || 'nada'}`);
    assert.equal(wrong.length, 0, `${wrong.length} de ${POSITIVE.length}\n${wrong.join('\n')}`);
  });
  check('what happens in it, near it or to something else does not', () => {
    const wrong = NEGATIVE.flatMap(text => find(text).map(row => `${text}  →  ${said([row]).join()} (${row.confidence})`));
    assert.equal(wrong.length, 0, `${wrong.length} de ${NEGATIVE.length}\n${wrong.join('\n')}`);
  });
  check('burned in one chapter and rebuilt in another', () => {
    const changes: TraitChange[] = [{ id: 'x', part: 'look', trait: 'Estado', value: 'quemado', writingId: 'c2', createdAt: 1 }];
    const cards = { ...CARDS, faro: card('faro', 'location', { notable: 'Torre blanca' }, changes) };
    assert.deepEqual(find('El Faro de Punta Negra se había quemado.', cards), []);
    assert.deepEqual(find('Habían reconstruido el Faro de Punta Negra.', cards).map(row => [row.value, row.known, row.kind]), [['reconstruido', 'quemado', 'changed']]);
  });
  return passed;
}
