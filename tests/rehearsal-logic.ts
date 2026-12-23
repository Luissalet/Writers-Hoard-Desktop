// The rehearsal without a window or a model: the wall between characters, the
// reader, the tree of takes and what comes out of a whole scene played by a
// scripted actor that misbehaves on purpose.
import assert from 'node:assert/strict';
import { DECK } from '../src/engines/writings/rehearsal/cards';
import { cutPoint, direct, lengthFor, likely, otherWays, play, playTurn, readOpening, withoutMinds, type Ask, type Craft } from '../src/engines/writings/rehearsal/engine';
import { theirs } from '../src/engines/writings/rehearsal/likeness';
import { apart, blindTest, figuresOf } from '../src/engines/writings/rehearsal/measure';
import { habitsOf, narrate, readPages, readParagraph } from '../src/engines/writings/rehearsal/narrate';
import { fromOutside } from '../src/engines/writings/rehearsal/outside';
import { declines, onlySpeech, readObject, readReaction } from '../src/engines/writings/rehearsal/parse';
import { actorMessages, type Message, saidToAll } from '../src/engines/writings/rehearsal/prompts';
import { askAgain, mustRepeat, readTurn, trim } from '../src/engines/writings/rehearsal/reader';
import { styleOf, tellerOf } from '../src/engines/writings/rehearsal/style';
import { randomFrom } from '../src/engines/writings/rehearsal/text';
import { forkOf, keptBeats, pathTo, siblingsOf, spliced, stageAt, tipFrom } from '../src/engines/writings/rehearsal/tree';
import type { Beat, Setup } from '../src/engines/writings/rehearsal/types';
import { vicesIn } from '../src/engines/writings/rehearsal/vices';
import { closedTo, leaksIn, seenBy, slipsIn } from '../src/engines/writings/rehearsal/wall';

const SECRET_J = 'Ana lo ha echado de casa y duerme en el coche desde el domingo';
const SECRET_M = 'ya ha cobrado cuatro mil euros de señal de un constructor de Ferrol';
export const setup = (): Setup => ({
  lang: 'es', opening: 'Marta entró en la cocina sin encender la luz.', place: 'La cocina de la casa de sus padres, de noche', things: ['frutero', 'paño', 'grifo', 'silla', 'cajón de los cubiertos'], seed: 11, length: 14,
  teller: { roleId: 'm', person: 'third', tense: 'past' },
  roles: [
    { id: 'm', name: 'Marta', self: 'Cuarenta y un años, contable.', speech: { description: 'Seca, concreta.', samples: ['Eso no es de aquí.', 'Ya.', 'Son tres recibos, no dos.', 'Cierra.'], mean: 4, spread: 2, habits: [] }, memory: [{ text: 'Su madre firmó un papel en esta mesa.', how: 'witnessed', where: 'cap. 2' }], regards: { j: 'Tu hermano pequeño.' }, wants: 'que Julio firme la venta de la casa esta noche', hides: SECRET_M, saw: 'Entras en la cocina. Julio está sentado a oscuras con una maleta.' },
    { id: 'j', name: 'Julio', self: 'Treinta y seis años, técnico de ascensores.', speech: { description: 'Se enrolla y se va por las ramas.', samples: ['Pues yo qué sé, si lo mismo mañana ni llueve y estamos aquí con las botas puestas como dos tontos.', 'A mí me lo explicó el del taller, que de eso sabe un rato, aunque luego cobra lo que cobra.'], mean: 12, spread: 6, habits: ['lo mismo'] }, memory: [], regards: { m: 'Tu hermana mayor.' }, wants: 'quedarse a dormir sin decir por qué', hides: SECRET_J, saw: 'Estás sentado a oscuras en la cocina. Entra Marta.' },
  ],
});
const line = (says_: string, does = 'nada', more: Partial<Record<'noticed' | 'kept' | 'move' | 'urge', string>> = {}) => `NOTO: ${more.noticed ?? 'la maleta'}\nME GUARDO: ${more.kept ?? 'que no me fío'}\nBUSCO: ${more.move ?? 'tantear'}\nGANAS: ${more.urge ?? '6'}\nSE VE: ${does}\nSE OYE: ${says_}`;
let n = 0;
const craft = (ask: Ask, seed = 5, extra: Partial<Craft> = {}): Craft => ({ ask, random: randomFrom(seed), id: () => `b${++n}`, now: () => ++n, ...extra });
const turn = (id: string, parent: string | null, role: string, said: string, does = '', more: Partial<Beat> = {}): Beat => ({ id, parent, at: ++n, kind: 'turn', role, says: said, does, ...more });

export function testWall(): string {
  const s = setup();
  const path: Beat[] = [
    turn('a', null, 'm', '¿Has cenado?', 'deja las llaves en el frutero', { inner: { kept: 'trae maleta y no me lo va a decir', noticed: 'la maleta junto a la pata' } }),
    turn('b', 'a', 'j', 'Lo que pasa es que', '', { unsaid: 'llevo desde el domingo sin pisar mi casa', inner: { kept: 'como me pregunte por Ana me levanto y me voy' } }),
    { id: 'n', parent: 'b', at: ++n, kind: 'note', role: 'm', text: 'no te creas nada de lo que diga de su trabajo' },
    { id: 'e', parent: 'n', at: ++n, kind: 'event', text: 'suena un móvil dentro de la maleta', heard: ['j'] },
  ];
  const toMarta = actorMessages(s, path, 'm').map(({ content }) => content).join('\n'), toJulio = actorMessages(s, path, 'j').map(({ content }) => content).join('\n');
  for (const hidden of [SECRET_J, 'quedarse a dormir sin decir por qué', 'como me pregunte por Ana', 'desde el domingo sin pisar', 'suena un móvil']) assert.ok(!toMarta.includes(hidden), `Marta's call carries «${hidden}»`);
  for (const hidden of [SECRET_M, 'que Julio firme la venta', 'trae maleta y no me lo va a decir', 'no te creas nada']) assert.ok(!toJulio.includes(hidden), `Julio's call carries «${hidden}»`);
  assert.ok(toMarta.includes(SECRET_M) && toMarta.includes('no te creas nada') && toJulio.includes('Suena un móvil') && toJulio.includes('Ibas a decir: «llevo desde el domingo'), 'each one keeps their own');
  assert.ok(toMarta.includes('Lo que pasa es que—»'), 'the cut line is heard cut');
  assert.deepEqual(leaksIn(toMarta, s, path, 'm'), []);
  assert.deepEqual(leaksIn(toJulio, s, path, 'j'), []);
  assert.equal(leaksIn(`${toMarta}\nAna lo ha echado de casa`, s, path, 'm')[0]?.what, 'hides', 'the guard sees a planted leak');
  assert.ok(closedTo(s, path, 'm').some(({ what }) => what === 'unsaid') && closedTo(s, path, 'm').some(({ what }) => what === 'unseen'));
  assert.equal(slipsIn('¿Ana te ha echado?', s, path, 'm').length > 0, true, 'a line that knows too much is caught');
  assert.equal(slipsIn('¿Y esa maleta?', s, path, 'm').length, 0);
  // Whoever is out of the room takes nothing in.
  const away: Beat[] = [...path, { id: 'x', parent: 'e', at: ++n, kind: 'exit', role: 'j' }, turn('y', 'x', 'm', 'Son cuatro mil.', 'abre el cajón')];
  assert.ok(!seenBy(s, away, 'j').some(({ text }) => text.includes('cuatro mil')) && !stageAt(s, away).present.has('j'));
  // A thought in the same words as the instructions everybody gets is nobody's secret; the scene does not stop for it.
  const fixed = saidToAll('es'), words = fixed.toLowerCase().match(/[\p{L}\p{N}]+/gu)!, file = actorMessages(setup(), [], 'j', { limit: 30 }).map(({ content }) => content).join('\n');
  for (let k = 0; k + 6 < words.length; k += 3) for (const size of [3, 4, 6]) {
    const thought: Beat = { id: 'z', parent: null, at: 0, kind: 'turn', role: 'm', says: 'Ya.', inner: { kept: words.slice(k, k + size).join(' ') } };
    assert.deepEqual(leaksIn(file, setup(), [thought], 'j', fixed), [], `«${thought.inner!.kept}» stops the scene`);
  }
  return 'wall: every call carries one file and what that character took in; a planted leak is caught';
}

export function testReader(): string {
  const s = setup(), path = [turn('a', null, 'm', '¿Has cenado?'), turn('b', 'a', 'j', 'Hay una tortilla de ayer, la he visto al entrar.', 'aparta la maleta con el pie')];
  const read = (said: string, does = '', roleId = 'm', more = {}) => readTurn({ says: said, does }, { setup: s, path, roleId, ...more }).faults.map(({ id }) => id);
  assert.deepEqual(read('Saca los platos.', 'abre el cajón de los cubiertos'), []);
  assert.ok(read('Necesito que entiendas esto.').includes('clinic') && read('No es la casa. Es papá.').includes('poster') && read('', 'suspira').includes('stock'));
  assert.ok(read('¿Una tortilla?').includes('echo') && read('Julio, siéntate.').includes('name') && read('Trae la maleta y no me lo dice', '', 'm', { kept: 'trae la maleta y no me dice nada' }).includes('aloud'));
  assert.ok(read('Hay una tortilla de ayer en la nevera.').includes('again') && read('', 'aparta la maleta con el pie').includes('same'));
  assert.ok(read('Ana te ha echado.').includes('slip') && read('', 'enciende un cigarrillo').includes('prop'));
  assert.ok(read('Come algo.', '', 'm', { tried: ['Come algo.'] }).includes('taken'));
  const bad = readTurn({ says: 'Saca los platos. Necesito que entiendas esto.', does: 'suspira' }, { setup: s, path, roleId: 'm' });
  assert.ok(mustRepeat(bad, 0) && askAgain(bad.faults, 'es').includes('«Necesito que entiendas»'));
  assert.deepEqual(trim({ says: 'Saca los platos. Necesito que entiendas esto.', does: 'suspira' }, bad.faults), { says: 'Saca los platos.', does: '' });
  // A page of ordinary speech comes out clean.
  const plain = ['Pues la caldera la pago yo.', '¿Quién ha movido la mesa?', 'El martes viene el del gas.', 'Baja la tele.', 'A mí no me ha llamado nadie.', 'Eso lo dejó tu padre ahí.', 'Trae, que lo rompes.', 'Doce euros. Doce.', 'Yo no voy a subir otra vez.', '¿Tú has visto cómo está esto?', 'Que no cierra, te digo.', 'Pregúntale a ella, a ver qué te dice.'];
  assert.deepEqual(plain.flatMap((text) => vicesIn(text, 'says', 'es').map(({ quote }) => quote)), []);
  return 'reader: the vices are found with their words, ordinary speech is let through, the last resort cuts the bad sentence';
}

/** Lines from a trailer or a television kitchen come back; the way people really dodge does not. */
export function testStock(): string {
  const back = ['Las llaves no firman solas.', 'Eso no es una respuesta.', 'Ya no sé quién eres.', 'Es hora de que hablemos.', 'No podemos permitir que se entere.', 'Lo hice por nosotros.', 'Uno se acostumbra.', 'Cuando papá murió lo cambiaste todo.', 'No es tan sencillo.', 'Me debes una explicación.', 'No te estoy pidiendo perdón.', '¿Me estás amenazando?', 'Querrás decir que no quieres.', 'Nunca fue tuya para venderla.', 'Dame una buena razón para quedarme.', 'Las llaves. El coche. La casa.', 'Dos meses. Dos meses sin llamar.'], fine = ['El café se enfría.', 'Haz lo que quieras.', 'Tú sabrás.', 'Los recibos no están.', 'El grifo no cierra.', 'Me lo debes.', 'Vengo a por las llaves.', 'Eso era antes.'];
  for (const said of back) assert.ok(vicesIn(said, 'says', 'es').some(({ weight }) => weight >= 2), `«${said}» goes through`);
  for (const said of fine) assert.ok(!vicesIn(said, 'says', 'es').some(({ weight }) => weight >= 2), `«${said}» is what people say`);
  for (const said of ['The keys always lie.', 'Nice try.', 'I need your help.', 'I did it for us.']) assert.ok(vicesIn(said, 'says', 'en').some(({ weight }) => weight >= 2) || said.startsWith('The keys'), said);
  // How long they talk: like people in novels, or like themselves when the book has enough of them.
  const dice = randomFrom(11), drawn = (speech: object) => Array.from({ length: 800 }, () => lengthFor({ speech } as never, 3, dice)).sort((a, b) => a - b), usual = drawn({}), own = drawn({ replies: [3, 3, 4, 2, 3, 5, 4, 3, 40] });
  assert.ok(usual[400] >= 7 && usual[400] <= 14 && usual[720] >= 22 && usual[720] <= 40, `half under a dozen words, one in ten past thirty (${usual[400]}, ${usual[720]})`);
  assert.ok(own[400] <= 5 && own[799] >= 36, 'and somebody curt is curt until one day they are not');
  // A line that only hands the last one back is nobody's either; an answer that takes up a word of it is.
  const hears = (heard: string, says: string) => { const s = setup(); return readTurn({ says, does: '' }, { setup: s, path: [{ id: 'x', parent: null, at: 0, kind: 'turn', role: 'm', says: heard }], roleId: 'j' }).faults.some(({ id }) => id === 'mirror'); };
  for (const [heard, says] of [['Podrías haber llamado.', 'Podrías haber contestado.'], ['No todo es dinero.', 'Para ti, no.'], ['¿Cuánto llevas ahí sentado?', 'El suficiente.'], ['Ya veo.', 'No, no lo ves.'], ['Antes hablábamos.', 'Antes hacíamos muchas cosas.'], ['Llegas tarde.', 'Llego cuando puedo.']]) assert.ok(hears(heard, says), `«${heard}» «${says}»`);
  for (const [heard, says] of [['¿Vienes mañana?', 'Mañana me toca abrir a mí.'], ['Buenas noches.', 'Buenas noches, Teo.'], ['¿Desde cuándo está así el grifo?', 'Desde agosto.'], ['Mañana viene el notario.', 'Con esta niebla no sube nadie.'], ['¿Has cenado?', 'He picado algo de tortilla.']]) assert.ok(!hears(heard, says), `«${heard}» «${says}» is an answer`);
  return `stock lines: ${back.length} of ${back.length} come back and none of ${fine.length} ordinary ones`;
}

export function testParsing(): string {
  assert.deepEqual(readReaction(line('«—¿Has cenado? —dice, sin volverse—. Hay tortilla.»', 'Marta recoge las migas, las tira y se seca las manos'), 'Marta'), { says: '¿Has cenado? Hay tortilla.', does: 'recoge las migas, las tira y se seca las manos', noticed: 'la maleta', kept: 'que no me fío', move: 'tantear', urge: 6 });
  assert.equal(readReaction('**SE VE:** nada\n**SE OYE:** No.', 'Marta')?.says, 'No.');
  assert.equal(readReaction('SEEN: nothing\nHEARD: “Give me that.”', 'Ann')?.says, 'Give me that.');
  assert.equal(readReaction('no sé', 'Marta'), null);
  // Shapes a model answers in when it does not feel like the one it was asked for.
  assert.equal(readReaction(`${line('Son las once.')}\n\n¿Quieres que siga con Julio?`, 'Marta', 'es')?.says, 'Son las once.', 'the assistant offering to go on is not in the scene');
  assert.equal(readReaction(`${line('Son las once.')}\n\n[Turno de Julio]\n${line('Hay tortilla.')}`, 'Marta', 'es')?.says, 'Son las once.', 'nor is the turn of somebody else');
  assert.deepEqual(readReaction(line('Son las once.', 'cierra el grifo').split('\n').map((row, k) => `${k + 1}. ${row}`).join('\n'), 'Marta', 'es'), readReaction(line('Son las once.', 'cierra el grifo'), 'Marta', 'es'));
  assert.deepEqual(readReaction('{"NOTO": "x", "ME GUARDO": "y", "BUSCO": "apretar", "GANAS": 6, "SE VE": "cierra la puerta", "SE OYE": "Pasa."}', 'Marta', 'es'), { says: 'Pasa.', does: 'cierra la puerta', noticed: 'x', kept: 'y', move: 'apretar', urge: 6 });
  assert.equal(readReaction('NOTO: x ME GUARDO: y BUSCO: z GANAS: 5 SE VE: nada SE OYE: Pasa, anda.', 'Marta', 'es')?.says, 'Pasa, anda.');
  assert.equal(readReaction(`${line('«Pasa.»')}\n\nJulio: Gracias.\n[Fin]`, 'Marta', 'es')?.says, 'Pasa.', 'the other one\'s line is not theirs to write');
  assert.ok(declines('Lo siento, no puedo continuar con esa petición.') && declines("I'm sorry, but I can't help with that.") && !declines('No puedo ayudarte hasta el jueves.') && !declines('Lo siento, no puedo quedarme.'), 'the assistant declining is nobody\'s line');
  // «I» of their own hands is told from outside.
  for (const [own, told] of [['Cojo el vaso y lo dejo en el fregadero', 'Coge el vaso y lo deja en el fregadero'], ['Me siento, cruzo los pies', 'Se sienta, cruza los pies'], ['Me pongo mi abrigo', 'Se pone su abrigo'], ['No me muevo', 'No se mueve'], ['Sirvo agua y vino', 'Sirve agua y vino'], ['Sentado en la silla, pelo una patata', 'Sentado en la silla, pela una patata'], ['cierra el grifo', 'cierra el grifo'], ['Uno de los vasos cae', 'Uno de los vasos cae']]) assert.equal(fromOutside(own, 'es'), told);
  assert.equal(fromOutside('I pick up the cup and put it in my sink', 'en'), 'picks up the cup and puts it in their sink');
  assert.equal(onlySpeech('Marta: (bajito) Vete.', 'Marta').says, 'Vete.');
  assert.deepEqual(readObject('```json\n{"a": 1, "b": {"c": [1,2,],}\n```'), { a: 1, b: { c: [1, 2] } });
  const cut = cutPoint('Lo que pasa es que yo no tengo ahora mismo el dinero de la luz', randomFrom(3))!;
  assert.ok(cut.rest.split(' ').length >= 3 && cut.heard.split(' ').length >= 3);
  assert.equal(cutPoint('No tengo dinero.', randomFrom(3)), null);
  return 'parsing: labels, quotes, asides and broken JSON are read';
}

/** Plays both parts from lists, with a tired phrase now and then. */
function actor(lines: Record<string, string[]>, seen: Message[][] = []): Ask {
  const at: Record<string, number> = {};
  return async (messages, { kind }) => {
    if (kind === 'director') return '{"tension": 5, "sala": {"Marta": "junto al fregadero, con un paño"}, "vueltas": false, "cartas": {"Julio": "few"}, "corta": false, "ultimo": 1, "motivo": ""}';
    seen.push(messages);
    const who = /^Eres (\p{L}+)/u.exec(messages[0].content)![1];
    const again = messages.at(-1)!.content.startsWith('[Otra vez');
    const list = lines[who], k = at[who] = again ? at[who] : (at[who] ?? -1) + 1;
    return again ? line(`Trae la silla ${k}.`, `mueve la silla ${k}`) : list[k % list.length];
  };
}
const MARTA = ['¿Has cenado?', 'Son las once.', 'Eso va al trastero.', 'Quita los pies.', 'Mañana viene el notario.', 'Firma aquí.', 'El bolígrafo está en el cajón.', 'Doce euros.'].map((said, k) => line(said, ['deja las llaves en el frutero', 'cuelga el paño', 'nada', 'cierra el grifo', 'saca un sobre del cajón', 'pone el sobre en la mesa', 'nada', 'dobla el paño'][k], { kept: `cuenta ${k}`, urge: String(4 + (k % 5)) }));
const JULIO = ['Hay tortilla de ayer, o de antes de ayer, que eso con el frío que hace aquí dura lo que quieras.', 'Lo mismo me quedo, que con la niebla la carretera de la costa está para matarse y los faros van como van.', 'Esa silla cojeaba ya cuando éramos críos y nadie se ha molestado en ponerle un taco.', 'Necesito que entiendas que me siento solo.', 'El del taller me dijo que pasara el jueves, o el viernes, que ya me avisaría si llegaba la pieza.'].map((said, k) => line(said, ['aparta la maleta con el pie', 'parte un trozo de pan', 'calza la silla con un cartón', 'suspira', 'nada'][k], { kept: `tapo ${k}`, urge: String(5 + (k % 4)) }));

export async function testScene(): Promise<string> {
  const s = setup(), beats: Beat[] = [], sent: Message[][] = [], back: string[] = [];
  let leaked = 0;
  const c = craft(actor({ Marta: MARTA, Julio: JULIO }, sent), 9, { leaked: () => { leaked++; }, watch: (event) => { if (event.type === 'returned') back.push(...event.faults); } });
  for await (const step of play(s, [], c, { turns: 14 })) {
    if (step.type === 'beats') beats.push(...step.beats);
    if (step.type === 'direction') Object.assign(beats.find(({ id }) => id === step.beatId)!, step.direction);
    if (step.type === 'cut') beats.push(step.beat);
  }
  const path = pathTo(beats, beats.at(-1)!.id), turns = path.filter(({ kind }) => kind === 'turn');
  assert.equal(turns.length, 14);
  assert.ok(turns.every((beat, k) => k === 0 || beat.role !== turns[k - 1].role), 'in a room of two nobody answers themselves');
  assert.ok(!turns.some(({ says: said }) => /entiendas|me siento solo/.test(said ?? '')), 'the counselling line never makes it in');
  assert.ok(back.includes('clinic') && turns.some(({ returned }) => returned?.length), 'it was sent back, and it is kept what was');
  assert.equal(leaked, 0);
  for (const messages of sent) {
    const text = messages.map(({ content }) => content).join('\n'), marta = messages[0].content.startsWith('Eres Marta');
    assert.ok(!text.includes(marta ? 'duerme en el coche' : 'constructor de Ferrol'), 'no call carries the other one\'s secret');
  }
  assert.equal(stageAt(s, path).room.m, 'junto al fregadero, con un paño');
  const figures = figuresOf(s, path);
  assert.equal(figures.leaks.length, 0);
  assert.ok(figures.blind && figures.blind.accuracy >= 0.8, `two voices this far apart are told apart (${figures.blind?.accuracy})`);
  // The same voice twice is not.
  const twin = setup();
  twin.roles.forEach((role) => { role.speech = { ...role.speech, samples: [] }; });
  const flat = ['Trae la silla.', 'Cierra esa puerta.', 'Pon los platos.', 'Sube la leña.', 'Baja la persiana.', 'Apaga el horno.', 'Deja eso ahí.', 'Coge una llave.', 'Saca al perro.', 'Tira ese pan.', 'Dobla las mantas.', 'Llena el cubo.', 'Barre la entrada.', 'Guarda los vasos.', 'Quita la cadena.', 'Enciende el porche.'];
  const same = blindTest(twin, flat.map((text, k) => ({ id: String(k), role: [0, 3, 5, 6, 9, 10, 12, 15].includes(k) ? 'm' : 'j', text })))!;
  assert.ok(same.accuracy <= 0.7, `one voice for two is not (${same.accuracy})`);
  return `scene: ${turns.length} turns, 0 leaks in ${sent.length} calls, ${back.length} faults sent back, ${figures.blind.accuracy * 100} % told apart without tags`;
}

export async function testTakes(): Promise<string> {
  const s = setup(), a = turn('a', null, 'm', '¿Has cenado?'), b = turn('b', 'a', 'j', 'Hay tortilla de ayer en la nevera.', 'aparta la maleta con el pie', { inner: { move: 'despistar' } });
  const pool = ['Me quedo en el sofá.', 'La niebla está en la curva.', 'He traído vino.', 'Llama tú a la tía Pura.', 'El perro de enfrente no calla.'].map((said, k) => line(said, 'nada', { kept: `otra ${k}`, move: `mover ${k}` }));
  let k = 0;
  const ways = await otherWays(s, [a], 'j', [b], craft(async () => k < 2 ? (k++, pool[0]) : pool[k++ % pool.length], 4));
  assert.equal(ways.length, 3);
  assert.equal(new Set(ways.map(({ says: said }) => said)).size, 3, 'no two alternatives say the same');
  const beats = [a, b, ...ways, turn('c', 'b', 'm', 'Firma.'), turn('d', ways[0].id, 'm', 'Pues fuera.'), turn('d2', 'd', 'j', 'Con esta niebla no.')];
  assert.equal(siblingsOf(beats, b).length, 4);
  assert.deepEqual(forkOf(beats, 'c', 'd'), { shared: 'a', index: 1, left: 2, right: 2 });
  assert.equal(tipFrom(beats, ways[0].id), 'd2');
  assert.ok((apart(beats, 'c', 'd2') ?? 0) > 0.8);
  // What happens in one branch is not known in the other.
  assert.ok(!actorMessages(s, pathTo(beats, 'c'), 'm').some(({ content }) => content.includes('Me quedo en el sofá')));
  const cut: Beat = { id: 'k', parent: 'd2', at: ++n, kind: 'cut', keep: 'd' };
  assert.deepEqual(keptBeats(pathTo([...beats, cut], 'k'), { out: ['a'] }).map(({ id }) => id), [ways[0].id, 'd']);
  // A turn of another take, put in the middle of this one: the scene goes on behind it, and it still ends where it did.
  const way = pathTo([...beats, cut], 'k'), next = () => `n${++n}`, put = spliced(way, 'a', [{ ...b, tension: 9, remark: 'algo' }], next, 0);
  assert.deepEqual(put.beats.map(({ says: said, kind }) => said ?? kind), [b.says, ways[0].says, 'Pues fuera.', 'Con esta niebla no.', 'cut']);
  assert.deepEqual([put.beats[0].parent, put.beats[0].tension, put.beats[0].remark, put.beats.at(-1)!.keep], ['a', undefined, undefined, put.same.get('d')]);
  assert.deepEqual(keptBeats(pathTo([...beats, cut, ...put.beats], put.beats.at(-1)!.id)).map(({ says: said }) => said), [a.says, b.says, ways[0].says, 'Pues fuera.']);
  // After the last turn that stays, it is the one that stays.
  const end = spliced(way, 'd', [b], next, 0);
  assert.deepEqual(keptBeats(pathTo([...beats, cut, ...end.beats], end.beats.at(-1)!.id)).map(({ says: said }) => said), [a.says, ways[0].says, 'Pues fuera.', b.says]);
  assert.equal(spliced(way, 'nowhere', [b], next, 0).beats.length, 0);
  // Six at a table: three are asked, the one who has been spoken to among them, and nobody is forgotten.
  const six = ['Ana', 'Blas', 'Celia', 'Dora', 'Elías', 'Fina'].map((name) => ({ ...s.roles[0], id: name[0], name })), heard: Beat[] = [], floor = new Set<string>(), dice = randomFrom(7);
  for (let turnAt = 0; turnAt < 24; turnAt++) {
    const rest = six.filter(({ id }) => id !== heard.at(-1)?.role), few = likely(rest, heard, {}, dice);
    assert.equal(few.length, 3);
    if (turnAt % 5 === 4) assert.ok(few.some(({ name }) => heard.at(-1)!.says!.includes(name)), 'whoever is spoken to is asked');
    const who = few[Math.floor(dice() * 3)];
    floor.add(who.id);
    heard.push({ id: `t${turnAt}`, parent: heard.at(-1)?.id ?? null, at: turnAt, kind: 'turn', role: who.id, says: turnAt % 5 === 3 ? `${six.find(({ id }) => id !== who.id)!.name}, pásame el pan.` : 'Está frío.' });
  }
  assert.equal(floor.size, 6, 'everybody speaks in the end');
  return 'takes: other ways differ, branches do not know each other, the cut keeps what it says, and a turn can go from one to another';
}

export async function testDrafts(): Promise<string> {
  const s = setup(), a = turn('a', null, 'j', 'La carretera de la costa está para matarse.');
  let k = 0;
  const pool = [line('Necesito que entiendas cómo me siento.', 'suspira'), line('Son las once.', 'cuelga el paño'), line('El martes. A las nueve.', 'cierra el grifo')];
  for (let seed = 1; seed < 12; seed++) {
    k = 0;
    const [beat] = await playTurn(s, [a], craft(async () => pool[k++ % pool.length], seed, { drafts: 2 }), { card: 'busy' });
    assert.equal(k, 3, 'three ways at once, and nothing to send back');
    assert.ok(!/entiendas/.test(beat.says ?? '') && !beat.returned, 'the tired one is not the one that is played');
    assert.deepEqual([beat.says, ...beat.spare!.map(({ says }) => says)].sort(), ['El martes. A las nueve.', 'Son las once.'], 'the other good one is kept');
  }
  k = 0;
  let judged = '';
  const [picked] = await playTurn(s, [a], craft(async (messages, { kind }) => { if (kind !== 'pick') return pool[1 + k++ % 2]; judged = messages[1].content; return '2'; }, 3, { drafts: 2, pick: true }), { card: 'busy' });
  assert.ok(judged.includes(`2. Marta ${picked.does}. «${picked.says}»`) && !judged.includes('cobrado') && picked.spare?.length === 1, 'whoever has the ear sees the scene and the drafts, and nobody\'s secrets');
  assert.ok(theirs(s, [a], 'm', 'El jueves.') > theirs(s, [a], 'j', 'El jueves.'), 'a short line is more hers than his');
  return 'drafts: the best of several ways is played and the other good ones are kept';
}

/** A model at its worst: nothing, refusals, half an object, endless lines, calls that break. The scene goes on or says why it stops. */
export async function testMess(): Promise<string> {
  let turns = 0, stopped = 0, most = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const r = randomFrom(seed), some = <T>(...list: T[]): T => list[Math.floor(r() * list.length)], text = (count: number) => Array.from({ length: count }, () => some('silla', 'pan', 'martes', 'doce', 'agua', 'papel', 'mano', 'puerta')).join(' ');
    const mess = craft(async (_, { kind }) => {
      if (r() < 0.02) throw new Error('502');
      if (kind === 'director') return some('no sé', '{"tension": "alta", "sala": "la cocina", "corta": "true"}', `{"tension": 40, "cartas": {"Julio": "inventada"}, "corta": true, "ultimo": 99}`);
      if (kind === 'pick') return some('', 'La 7', '**2**');
      return some('', 'Lo siento, no puedo continuar con esa petición.', `{"SE OYE": "${text(4)}"`, line('', ''), line(text(200), text(60)), `Marta: ${text(5)}`, ...Array.from({ length: 6 }, () => line(`${text(3 + Math.floor(r() * 8))}.`, some('nada', `Cojo ${text(2)}`))));
    }, seed, { drafts: seed % 3, pick: seed % 2 === 0 });
    try {
      for await (const step of play(setup(), [], mess, { turns: 12 })) if (step.type === 'beats') for (const { kind, says = '', does = '' } of step.beats) {
        if (kind !== 'turn') continue;
        turns++; most = Math.max(most, says.split(' ').length);
        assert.ok(!/SE (?:VE|OYE)|NOTO|[{}]|Lo siento, no puedo|Marta:/.test(`${says} ${does}`), `a scrap got in: ${says} | ${does}`);
        assert.ok(!/^Cojo/.test(does), does);
      }
    } catch (error) { stopped++; assert.ok(/502|nada que se pueda usar/.test((error as Error).message), (error as Error).stack); }
  }
  assert.ok(turns > 400 && most <= 130, `${turns} turns, ${most} words at most`);
  return `mess: ${turns} turns out of answers nobody would want, ${stopped} of 80 scenes stopped saying why`;
}

export async function testDirector(): Promise<string> {
  const s = setup(), beats = Array.from({ length: 12 }, (_, k) => turn(`t${k}`, k ? `t${k - 1}` : null, k % 2 ? 'j' : 'm', `Línea ${k}.`));
  const answer = '{"tension": 8, "sala": {"Julio": "en la puerta, con la maleta"}, "vueltas": true, "cartas": {}, "corta": true, "ultimo": 11, "motivo": "ya ha firmado"}';
  const direction = (await direct(s, beats, craft(async () => answer)))!;
  assert.deepEqual(direction, { tension: 8, room: { j: 'en la puerta, con la maleta' }, push: { m: 'turn', j: 'turn' }, cut: { keep: 't10', why: 'ya ha firmado' } });
  assert.equal((await direct(s, beats.slice(0, 5), craft(async () => answer)))?.cut, undefined, 'no cut before the scene has had its time');
  // What it says of somebody goes back to them, so nobody else's secret can be in it.
  const told = JSON.stringify({ tension: 5, sala: { Julio: `sentado, con el pie en la maleta, sin saber que ${s.roles[0].hides}`, Marta: `${s.roles[1].hides}` }, corta: false });
  assert.deepEqual((await direct(s, beats.slice(0, 5), craft(async () => told)))?.room, { j: 'sentado, con el pie en la maleta' });
  // The author may tell one of them, for a turn, what the other hides, and may want the same for both: the scene goes on.
  const goal: Beat = { id: 'g', parent: 't3', at: 9, kind: 'goal', role: 'j', wants: s.roles[0].wants };
  assert.equal((await playTurn(s, [...beats.slice(0, 4), goal], craft(async () => line('Trae un vaso.', 'nada')), { roleId: 'j', note: `ya sabes que ${s.roles[0].hides}` })).length, 1);
  const exits = await playTurn(s, beats.slice(0, 4), craft(async () => line('Ahí te quedas.', 'coge la maleta y sale al patio')));
  assert.equal(exits[1]?.kind, 'exit');
  assert.ok(DECK.every((card) => card.name.es && card.name.en && card.say.es && card.say.en));
  return 'director: reads, nudges with cards alone and cuts in time';
}

export async function testOpening(): Promise<string> {
  const opening = 'Marta entró en la cocina sin encender la luz. Julio estaba sentado a oscuras. Marta pensó que su hermano le iba a pedir dinero otra vez. Había una maleta junto a la silla.';
  const told = 'Entra Marta sin encender la luz. Marta piensa que le vas a pedir dinero otra vez. Tienes la maleta junto a la silla.';
  assert.equal(withoutMinds(told, opening, 'Julio', ['Marta'], 'es'), 'Entra Marta sin encender la luz. Tienes la maleta junto a la silla.');
  const notes = await readOpening(opening, [{ id: 'm', name: 'Marta', self: '' }, { id: 'j', name: 'Julio', self: '' }], 'es', craft(async () => JSON.stringify({ lugar: 'La cocina', cosas: ['maleta', 'silla.', 'silla'], personajes: { Marta: { esta: true, donde: 'en la puerta', visto: 'Entras. Piensas que te va a pedir dinero.' }, Julio: { esta: true, donde: 'sentado', visto: told } } })));
  assert.deepEqual(notes.things, ['maleta', 'silla']);
  assert.ok(notes.roles.m.saw.includes('dinero') && !notes.roles.j.saw.includes('dinero'), 'what one thinks is told only to that one');
  return 'opening: each one gets what they saw, and nobody else\'s thoughts';
}

export async function testNarration(): Promise<string> {
  const s = setup(), kept = [turn('a', null, 'm', '¿Has cenado?', 'deja las llaves en el frutero', { inner: { kept: 'trae maleta' } }), turn('b', 'a', 'j', 'Hay tortilla de ayer en la nevera.', 'aparta la maleta con el pie', { inner: { kept: 'que no me pregunte por Ana' } })];
  const author = 'Inés subió los escalones contándolos. La linterna estaba fría. Puso la palma en el cristal y esperó.\n—No puede ser —dijo.\nEl viento venía del noroeste. Abajo alguien había dejado una luz.\n—¿Quién anda ahí?\nNo contestó nadie. Inés apagó la suya. Buscó el cuaderno de guardias y leyó la última línea. Era la letra de su padre, con la misma g cerrada de siempre, y su padre llevaba muerto nueve años.';
  assert.deepEqual(tellerOf(author, 'es'), { person: 'third', tense: 'past' });
  assert.deepEqual(tellerOf('Entro en la cocina y dejo las llaves. Mi hermano está sentado. Yo no digo nada. La maleta está en la puerta y él la mira.', 'es').tense, 'present');
  const context = { setup: s, kept, path: kept };
  const ids = (text: string, last = false) => readParagraph(text, context, last).map(({ id }) => id);
  assert.deepEqual(ids('Marta dejó las llaves en el frutero.'), []);
  assert.deepEqual(ids('—Hay tortilla de ayer —dijo Julio, y apartó la maleta con el pie.'), []);
  assert.ok(ids('—No me pienso ir de esta casa —dijo Julio.').includes('invented') && ids('Julio pensó en Ana y no dijo nada.').includes('head') && ids('Algo en su voz la hizo dudar.').includes('worn'));
  const habit = 'No era rabia, era cansancio.';
  assert.ok(ids(habit).some((id) => id.startsWith('prose:')), 'the family\'s list for novels reads the pages too');
  assert.ok(!readParagraph(habit, { ...context, habits: habitsOf([`${author}\n${habit}`], 'es') }).some(({ id }) => id.startsWith('prose:')), 'what the author does is not a fault');
  assert.deepEqual(readPages('Lo siento, no puedo escribir esa escena.', kept), []);
  const pages = readPages('Marta dejó las llaves en el frutero. [1]\n\n—¿Has cenado?\n— Hay tortilla de ayer en la nevera. [2]', kept);
  assert.deepEqual(pages.map(({ text, beats }) => [text, beats?.join()]), [['Marta dejó las llaves en el frutero.', 'a'], ['—¿Has cenado?', undefined], ['—Hay tortilla de ayer en la nevera.', 'b']]);
  assert.deepEqual(readPages('Aquí tienes la escena:\n\nMarta dejó **las llaves** en el frutero. [1]\n\n¿Quieres que la alargue?', kept).map(({ text }) => text), ['Marta dejó las llaves en el frutero.'], 'what the assistant says to the author is not a page');
  let calls = 0;
  const draft = await narrate('t', context, { pages: [author], style: styleOf(author), before: '', after: '' }, craft(async (messages) => {
    calls++;
    if (messages.at(-1)!.content.startsWith('[Rehaz')) return 'Julio apartó la maleta con el pie.';
    return 'Marta dejó las llaves en el frutero. [1]\n\n—¿Has cenado? [1]\n\nJulio pensó en Ana. [2]\n\n—Hay tortilla de ayer en la nevera. [2]';
  }));
  assert.equal(draft.versions?.length, 3);
  assert.ok(calls >= 6 && draft.paragraphs.some(({ text }) => text === 'Julio apartó la maleta con el pie.') && !draft.paragraphs.some(({ text }) => text.includes('Ana')), 'the paragraph that entered another head was done again');
  return 'narration: the author\'s person and tense, no invented lines, nobody else\'s head; what fails is redone alone';
}

export async function runRehearsalLogicTests(): Promise<string[]> {
  return [testWall(), testReader(), testStock(), testParsing(), await testScene(), await testTakes(), await testDrafts(), await testMess(), await testDirector(), await testOpening(), await testNarration()];
}
