// The book up to a page: scenes, the cut, and what a text gives away of the rest.
import assert from 'node:assert/strict';
import { bookChapters, giveaways, leakGuard, leaks, placeOf, readBook, until, type BookChapter } from '@/services/upTo';
import { readManuscriptText } from '@/engines/writings/voice/manuscriptText';

const p = (...lines: string[]) => lines.map((line) => `<p>${line}</p>`).join('');
const long = (seed: string, words: number) => Array.from({ length: words }, (_, i) => `${seed}${i % 7}`).join(' ');
const chapter = (writingId: string, html: string, n = 1, title = `Capítulo ${n}`): BookChapter => ({ writingId, chapter: n, title, html });

const story: BookChapter[] = [
  chapter('a', `${p('Inés subió al faro contando los escalones, como todas las noches de aquel invierno tan largo que ya nadie recordaba cómo había empezado ni quién encendió la primera luz en el espigón del norte, donde el agua golpea.', '—¿Quién anda ahí? —preguntó.')}<hr>${p('Abajo, Mateo cerró la puerta del bar y contó el dinero dos veces, porque la primera no le había gustado, y luego guardó la caja en el hueco de la chimenea, detrás de la leña mojada que nadie iba a tocar hasta el lunes.')}`, 1, 'La luz'),
  chapter('b', p('Remedios sabía que la caja estaba vacía desde el martes.', '—La vació Lázaro —dijo—. El sobrino del notario, antes de coger el barco de Ultramar.'), 2, 'Lo que hizo Lázaro'),
];

export function runUpToLogicTests(): string[] {
  const done: string[] = [];
  {
    const { scenes } = readBook(story);
    assert.deepEqual(scenes.map(({ id, order, opens }) => [id, order, opens]), [['a#0', 0, 'chapter'], ['a#1', 1, 'break'], ['b#0', 2, 'chapter']]);
    const lines = readManuscriptText(story[0].html).text.split(/\n+/);
    for (const { index, text } of scenes.slice(0, 2).flatMap(({ paragraphs }) => paragraphs)) assert.equal(lines[index], text);
    done.push('scenes keep the paragraph numbers of the manuscript');
  }
  {
    const filler = long('uno', 60), other = long('dos', 60);
    const kinds: Array<[string, number]> = [
      [`${p(filler)}<p></p>${p(other)}`, 2], [`${p(filler)}<p><br></p>${p(other)}`, 2], [p(filler, '***', other), 2], [p(filler, '* * *', other), 2], [p(filler, '⁂', other), 2],
      [p(filler, '2', other), 2], [p(filler, '—…', other), 1], [p(filler, '—¿Tú?', other), 1], [p('Madrid, 1987', '***', filler), 1], ['', 0],
      // A chapter typed with a blank line between every two paragraphs has no breaks at all.
      [Array.from({ length: 12 }, (_, i) => `${p(long(`p${i}x`, 30))}<p></p>`).join(''), 1],
    ];
    for (const [html, expected] of kinds) assert.equal(readBook([chapter('x', html)]).scenes.length, expected, html.slice(0, 200));
    done.push('a rule, stars, an empty line or a lone number open a scene; a silent line of dialogue and a date do not');
  }
  {
    const paragraphs = Array.from({ length: 60 }, (_, i) => long(`w${i}y`, 90));
    const before = readBook([chapter('x', p(...paragraphs))]).scenes;
    assert.ok(before.length >= 3 && before.every(({ words }) => words <= 1900 && words >= 500), JSON.stringify(before.map(({ words }) => words)));
    const edited = [...paragraphs];
    edited[2] = `${edited[2]} y una frase nueva que alarga este párrafo bastante más de lo que estaba`;
    const now = readBook([chapter('x', p(...edited))]).scenes;
    const same = now.filter(({ hash }) => before.some((scene) => scene.hash === hash)).length;
    assert.ok(same >= before.length - 2, `${same} of ${before.length} untouched`);
    done.push('a long chapter is read in parts, and editing one leaves the others as they were');
  }
  {
    const book = readBook(story);
    const first = until(book, { sceneId: 'a#0' });
    assert.deepEqual(first.scenes.map(({ id }) => id), ['a#0']);
    const text = JSON.stringify(first);
    for (const later of ['Mateo', 'Remedios', 'Lázaro', 'Ultramar', 'b#0', 'a#1']) assert.ok(!text.includes(later), later);
    const cut = until(book, { writingId: 'a', paragraph: 0 });
    assert.equal(cut.scenes.length, 1);
    assert.deepEqual(cut.scenes[0].paragraphs.map(({ index }) => index), [0]);
    assert.ok(!JSON.stringify(cut).includes('anda ahí'));
    assert.deepEqual(placeOf(book, { writingId: 'a', paragraph: 2 }), { order: 1, paragraph: 2 });
    assert.deepEqual(until(book, { writingId: 'a' }).scenes.map(({ id }) => id), ['a#0', 'a#1']);
    assert.equal(until(book, { sceneId: 'b#0', paragraph: 0 }).at.paragraph, 0);
    assert.throws(() => until(book, { sceneId: 'zzz' }), /story_point_missing/);
    assert.throws(() => { (first.scenes as unknown as unknown[]).push(1); });
    done.push('the book up to a page holds nothing of what comes after, not even its titles');
  }
  {
    const book = readBook(story), guard = leakGuard(book);
    const names = (text: string, point: Parameters<typeof guard.leaks>[1]) => guard.leaks(text, point).filter(({ certain }) => certain).map((item) => item.text);
    assert.deepEqual(names('No me fío de Mateo.', { sceneId: 'a#0' }), ['Mateo']);
    assert.deepEqual(names('No me fío de Mateo.', { sceneId: 'a#1' }), []);
    assert.deepEqual(names('Seguro que fue Lázaro.', { sceneId: 'a#1' }), ['Lázaro']);
    assert.deepEqual(names('Me gusta Inés y el faro.', { sceneId: 'a#0' }), []);
    assert.deepEqual(names('Guardó la caja en el hueco de la chimenea.', { sceneId: 'a#0' }), ['Guardó la caja en el hueco de la chimenea']);
    assert.deepEqual(names('Creo que la caja está vacía.', { sceneId: 'a#1' }), []);
    assert.deepEqual(guard.leaks('Lázaro, el lector, dice que sigue.', { sceneId: 'a#0' }, ['Te llamas Lázaro.']), []);
    assert.deepEqual(leaks('Lo hizo Lázaro', book, { writingId: 'b', paragraph: 0 }).map(({ text }) => text), [], 'the chapter title has already said it');
    assert.deepEqual(leaks('El sobrino del notario cogió el barco de Ultramar', book, { writingId: 'b', paragraph: 0 }).filter(({ certain }) => certain).map(({ kind }) => kind).sort(), ['name', 'phrase', 'phrase']);
    done.push('a name or a phrase of a later page is caught, and what was already read is not');
  }
  {
    const seen = ['Teo ha visto a su abuela esconder algo en el reloj.'], hidden = ['Remedios piensa vender la casa de la playa antes de que Teo se entere.'];
    assert.deepEqual(giveaways('¿Vas a vender la casa de la playa?', { hidden, seen }).filter(({ certain }) => certain).map(({ kind }) => kind), ['phrase']);
    assert.deepEqual(giveaways('¿Qué has escondido en el reloj, abuela?', { hidden, seen }).filter(({ certain }) => certain), []);
    done.push('what others hide and this one has not heard is told apart without a book');
  }
  {
    const rows = [
      { id: '1', title: 'Dos', content: p('b'), chapter: 2 }, { id: '2', title: 'Uno', content: p('a'), chapter: 1 }, { id: '3', title: 'Idea', content: p('c') },
      { id: '4', title: 'Fuera', content: p('d'), chapter: 3, heldBack: true }, { id: '5', title: 'Otro libro', content: p('e'), chapter: 1, manuscriptId: 'm2' },
    ];
    assert.deepEqual(bookChapters(rows).map(({ writingId }) => writingId), ['2', '1']);
    assert.deepEqual(bookChapters(rows, 'm2').map(({ writingId }) => writingId), ['5']);
    done.push('the book is its numbered chapters in order, without ideas, what is held back or other manuscripts');
  }
  return done;
}
