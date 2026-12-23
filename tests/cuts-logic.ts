import assert from 'node:assert/strict';
import { considerDraft, emptyWatch, livingHashes, observe, settle, type FoundCut, type Turn } from '@/services/cuts/engine';
import { hashOf, plain, readBlocks, sentencesOf, inlineHtml, wordCount } from '@/services/cuts/text';
import { finderOf, mannerOf, toneOf } from '@/services/cuts/colour';
import { Recall } from '@/services/cuts/recall';
import { lifeOf, pastOf, scenesOf, type Version } from '@/services/cuts/versions';
import { htmlOf, novel, seeded, wordsIn, year } from './cuts-novel';

const p = (...lines: string[]) => lines.map(line => line === '***' ? '<hr>' : `<p>${line}</p>`).join('');
const SEC = 1000, MIN = 60 * SEC, DAY = 24 * 60 * MIN;
const A = 'Inés dejó la taza junto a la ventana.', B = 'La lluvia llevaba tres días hablando sola en los canalones.', C = 'Nadie vino a preguntar por el muerto.', D = 'Cerró la puerta con dos vueltas de llave.';

export async function testCuts(): Promise<string[]> {
  const done: string[] = [];
  const check = (name: string, run: () => void) => { run(); done.push(name); };
  const see = (watch: ReturnType<typeof emptyWatch>, html: string, at: number, by?: 'agent') => observe(watch, readBlocks(html), at, { by });
  const start = () => { const watch = emptyWatch(0); see(watch, p(`${A} ${B}`, `${C} ${D}`), SEC); return watch; };

  check('reads a chapter without a DOM: emphasis, notes, breaks and entities', () => {
    const blocks = readBlocks('<p>Hola <em>mundo &amp; <strong>más</strong></em>.<sup data-footnote-id="1" data-footnote="nota &gt; 1"></sup></p><hr><blockquote><p>cita</p></blockquote><p>* * *</p><p></p>');
    assert.deepEqual(blocks.map(block => [block.k, block.t]), [['p', 'Hola mundo & más.'], ['note', 'nota > 1'], ['sep', ''], ['q', 'cita'], ['sep', '']]);
    assert.equal(inlineHtml(blocks[0].t, blocks[0].m), 'Hola <em>mundo &amp; <strong>más</strong></em>.');
    assert.deepEqual(sentencesOf('—¿Qué? —dijo Inés—. No lo sé. El Sr. Ruiz vino a las 5. Se fue… pero volvió.').map(item => item.t), ['—¿Qué? —dijo Inés—.', 'No lo sé.', 'El Sr. Ruiz vino a las 5.', 'Se fue… pero volvió.']);
  });
  check('typing, slips, undo and moving are not cuts', () => {
    const watch = start(), base = p(`${A} ${B}`, `${C} ${D}`);
    for (const [at, tail] of [[5, 'El per'], [8, 'El perro ladr'], [12, 'El perro ladró toda la nohce.'], [20, 'El perro ladró toda la noche.']] as const) assert.equal(see(watch, base + p(tail), at * SEC).cuts.length, 0);
    see(watch, p(A, `${C} ${D}`, 'El perro ladró toda la noche.'), 5 * MIN); see(watch, base + p('El perro ladró toda la noche.'), 5 * MIN + 10 * SEC);
    see(watch, p(`${C} ${D}`, `${A} ${B}`, 'El perro ladró toda la noche.'), 9 * MIN);
    const found = settle(watch, 12 * MIN);
    assert.deepEqual([found.cuts.length, found.turns.length], [0, 0]);
  });
  check('a sentence deleted letter by letter is kept whole, with what was around it', () => {
    const watch = start();
    for (const [at, half] of [[0, 'La lluvia llevaba tres días hablando'], [2, 'La lluvia llevaba'], [4, '']] as const) see(watch, p(`${A} ${half}`, `${C} ${D}`), 8 * MIN + at * SEC);
    const [cut, ...more] = settle(watch, 10 * MIN).cuts;
    assert.equal(more.length, 0);
    assert.deepEqual([cut.kind, cut.paragraphs[0].t, cut.before, cut.after.startsWith(C), cut.scene], ['sentence', B, A, true, 0]);
  });
  check('a short paragraph of one sentence is known as a paragraph; the last sentence of another is not', () => {
    const alone = start(); see(alone, p(`${A} ${B}`, D), 8 * MIN);
    const inside = start(); see(inside, p(A, `${C} ${D}`), 8 * MIN);
    see(alone, p(`${A} ${B}`), 9 * MIN);
    assert.deepEqual([settle(alone, 12 * MIN).cuts.find(cut => cut.paragraphs[0].t === D)?.own, settle(inside, 12 * MIN).cuts[0].own], [1, undefined]);
  });
  check('a clause taken out of a sentence is a cut; the sentence goes on', () => {
    const watch = emptyWatch(0), long = 'Inés dejó la taza junto a la ventana, donde su madre había puesto siempre las flores de los muertos, y no dijo nada.';
    see(watch, p(long), 0); see(watch, p('Inés dejó la taza junto a la ventana y no dijo nada.'), 5 * MIN);
    const { cuts, turns } = settle(watch, 8 * MIN);
    assert.deepEqual(cuts.map(cut => [cut.kind, cut.paragraphs[0].t]), [['clause', 'donde su madre había puesto siempre las flores de los muertos']]);
    assert.equal(turns.length, 1);
  });
  check('a scene goes as one passage, and says who took it out', () => {
    const random = seeded(4), [chapter] = novel(random, 2400, 1), watch = emptyWatch(0);
    see(watch, htmlOf(chapter), 0);
    const scene = chapter.splice(1, 1)[0];
    const found = see(watch, htmlOf(chapter), DAY, 'agent'); assert.equal(found.draft?.why, 'big-cut');
    const { cuts } = settle(watch, DAY + 2 * MIN);
    assert.deepEqual([cuts.length, cuts[0].kind, cuts[0].by, cuts[0].paragraphs.length], [1, 'scene', 'agent', scene.length]);
  });
  check('drafts: growing makes none, changing what was there does', () => {
    const random = seeded(9), [chapter] = novel(random, 900, 1), watch = emptyWatch(0), drafts: string[] = [];
    const look = (at: number) => { const { draft } = see(watch, htmlOf(chapter), at); if (draft) { if (draft.replaces) drafts.splice(drafts.indexOf(draft.replaces), 1); drafts.push(draft.id); } };
    look(0);
    for (let day = 1; day < 12; day++) { chapter[chapter.length - 1].push([`Aquel día ${day} no hubo nada que contar salvo el viento de la tarde.`]); look(day * DAY); }
    assert.equal(drafts.length, 1);
    chapter[0].splice(0, 4); look(20 * DAY); look(21 * DAY); chapter[0].push(['Y ya está, no hay más.']); look(22 * DAY);
    assert.equal(drafts.length, 2);
    assert.equal(considerDraft(watch, 'session')?.replaces === undefined, false);
  });
  check('how a sentence came to be what it is', () => {
    const watch = start(), turns: Turn[] = [], say = (text: string, at: number) => { turns.push(...see(watch, p(`${A} ${B}`, `${C} ${text}`), at).turns); };
    say('Cerró la puerta despacio, con dos vueltas.', DAY); say('Cerró despacio, con dos vueltas, como quien reza.', 2 * DAY); say('Cerró despasio, con dos vueltas, como quien reza.', 3 * DAY); say('Cerró despacio, con dos vueltas, como quien reza.', 4 * DAY); say('Cerró despacio, como quien reza.', 5 * DAY);
    turns.push(...settle(watch, 6 * DAY).turns);
    assert.deepEqual(pastOf('Cerró despacio, como quien reza.', turns, []).map(reading => reading.text), ['Cerró despacio, como quien reza.', 'Cerró despacio, con dos vueltas, como quien reza.', 'Cerró la puerta despacio, con dos vueltas.', D]);
  });
  check('a scene is followed through the drafts, and idle ones are left out', () => {
    const random = seeded(12), [chapter] = novel(random, 2600, 1), versions: Version[] = [], add = (at: number) => versions.push({ key: `d${at}`, at, words: 0, title: '', scenes: scenesOf(htmlOf(chapter)) });
    add(1); chapter[0].splice(2, 2); add(2); chapter[1].splice(0, 2); add(3); chapter.unshift([['Una escena nueva que no estaba y que cuenta otra cosa muy distinta.']]); add(4); chapter[2].splice(3, 3); 
    const now: Version = { key: 'now', at: 5, words: 0, title: '', now: true, scenes: scenesOf(htmlOf(chapter)) };
    assert.deepEqual(lifeOf(now.scenes[2], now, versions).map(step => step.version.key), ['now', 'd4', 'd2']);
  });
  check('tone, manner and who is there', () => {
    assert.equal(toneOf('Lloró hasta que no le quedaron lágrimas y se quedó mirando el ataúd.'), 'sadness');
    assert.equal(toneOf('Le apuntó con la pistola y nadie en el bar se atrevió a moverse.'), 'tension');
    assert.equal(toneOf('Compró dos barras de pan y subió andando.'), null);
    assert.equal(mannerOf([{ t: '—¿Vienes?' }, { t: '—No.' }]), 'dialogue');
    const finder = finderOf([{ id: 'i', kind: 'character', name: 'Inés Valverde', aliases: ['la farera'] }, { id: 'o', kind: 'character', name: 'Clara Ortiz', aliases: [] }, { id: 'f', kind: 'place', name: 'El faro', aliases: [] }]);
    assert.deepEqual(finder.find('Inés subió con la farera; estaba clara la noche.'), ['i']);
  });
  check('the margin speaks only when there is something to say', () => {
    const recall = new Recall(), old = [
      'La farera contaba los barcos por las noches para no contar a los muertos, y siempre le salía uno de más.', 'El notario tenía las uñas negras de tinta y una hija que no le hablaba.', 'En la casa de los Salvat las sábanas se tendían dentro, para que nadie supiera quién dormía con quién.',
      'Tomás aprendió a nadar el mismo día que su hermano aprendió a no volver.', 'El violín se rompió en la mudanza y nadie quiso decir quién lo había pisado.', 'A la maestra le daba miedo la tiza cuando chirriaba como un pájaro.', 'Los domingos el cura bendecía las redes y luego pedía un pulpo.', 'La sal había comido las bisagras y la puerta cantaba al abrirse.',
    ];
    old.forEach((text, i) => recall.add(`c${i}`, text, { writingId: 'w', at: 0, words: wordCount(text), open: true }));
    const say = (text: string) => recall.best(text, undefined, () => true)?.id ?? null;
    assert.equal(say('Aquella noche contó los barcos que entraban, uno por uno, como si al contarlos dejara de contar a sus muertos.'), 'c0');
    assert.equal(say('Nunca supieron quién había roto el violín durante la mudanza.'), 'c4');
    assert.equal(say('Compró pan, subió la cuesta y llamó dos veces al timbre de la pensión.'), null);
    assert.equal(say('El cura llegó tarde y la maestra no quiso esperarle.'), null);
  });

  const random = seeded(2112), book = novel(random, 30_000, 12), watches = new Map<number, ReturnType<typeof emptyWatch>>(), cuts = new Map<string, FoundCut>(), returned = new Set<string>(), turns: Turn[] = [];
  let saves = 0, spent = 0, slowest = 0, asked = 0;
  const words = wordsIn(book), truth = await year(random, book, Number(process.env.DAYS ?? 240), ({ chapter, html, at, by }) => {
    let watch = watches.get(chapter);
    if (!watch) watches.set(chapter, watch = emptyWatch(at));
    const others = [...watches].filter(([other]) => other !== chapter), sets: Array<Set<string>> = [];
    const elsewhere = (hash: string) => { asked++; if (!sets.length) sets.push(...others.map(([, other]) => new Set(livingHashes(other)))); return sets.some(set => set.has(hash)); };
    const before = performance.now(), found = observe(watch, readBlocks(html), at, { by, elsewhere }), took = performance.now() - before;
    spent += took; slowest = Math.max(slowest, took); saves++;
    for (const cut of found.cuts) { cuts.set(cut.id, cut); returned.delete(cut.id); }
    turns.push(...found.turns);
  });
  for (const [chapter, watch] of watches) { const found = settle(watch, Date.UTC(2027, 3, 1), { force: true, elsewhere: hash => [...watches].some(([other, row]) => other !== chapter && livingHashes(row).includes(hash)) }); for (const cut of found.cuts) cuts.set(cut.id, cut); turns.push(...found.turns); }
  const living = new Set([...watches.values()].flatMap(livingHashes)), kept = ` ${[...cuts.values()].map(cut => plain(cut.paragraphs.map(part => part.t).join(' '))).join(' | ')} `;
  // Kept as a passage or as an earlier reading of the sentence that took its place: nothing written is lost.
  const readings = new Set(turns.map(turn => turn.fromHash)), missed = truth.gone.filter(text => !kept.includes(plain(text)) && !living.has(hashOf(text)) && !readings.has(hashOf(text)));
  // Something kept that nobody threw away: neither gone nor part of a sentence that was changed.
  const real = ` ${[...truth.gone, ...truth.rewritten.map(item => item.from)].map(plain).join(' | ')} `;
  const wrong = [...cuts.values()].filter(cut => cut.paragraphs.some(part => sentencesOf(part.t).some(({ t }) => !real.includes(plain(t)))));
  const found = turns.filter(turn => !turn.slip), told = truth.rewritten.filter(({ from, to }) => found.some(turn => plain(turn.from) === plain(from) && plain(turn.to) === plain(to)));
  console.log(`year: ${words} words at first, ${wordsIn(book)} at the end, ${saves} saves, ${truth.slips} slips, ${truth.moved.length} moved, ${truth.undone.length} undone`);
  console.log(`kept ${cuts.size} passages; ${truth.gone.length - missed.length} of ${truth.gone.length} sentences thrown away; ${wrong.length} that nobody threw away; ${told.length} of ${truth.rewritten.length} changes of words`);
  console.log(`engine: ${(spent / saves).toFixed(2)} ms a save, ${slowest.toFixed(1)} ms the slowest, ${asked} questions about other chapters`);
  for (const text of missed.slice(0, 8)) console.log('  missed:', text);
  for (const cut of wrong.slice(0, 8)) console.log('  not a cut:', cut.kind, JSON.stringify(cut.paragraphs.map(part => part.t)).slice(0, 300), '| instead:', cut.instead);
  check('a year of work: what was thrown away is there, and nothing else', () => {
    assert.ok(missed.length <= truth.gone.length * 0.015, `${missed.length} missed`);
    assert.ok(wrong.length <= cuts.size * 0.03, `${wrong.length} wrong`);
    assert.ok(told.length >= truth.rewritten.length * 0.9, `${told.length} told`);
  });
  return done;
}
