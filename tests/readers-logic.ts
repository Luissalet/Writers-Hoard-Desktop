// Readers who have not read the end: what they are told, what they forget, what
// they find in a novel with its faults put there on purpose.
import assert from 'node:assert/strict';
import { leakGuard, readBook, until, type BookChapter } from '@/services/upTo';
import { proposeReaders, READER_CATALOG } from '@/services/readers/catalog';
import { changesOf } from '@/services/readers/compare';
import { curvesOf, pulseOf } from '@/services/readers/curves';
import { look } from '@/services/readers/eye';
import { findingsOf, wouldLeave, type Finding } from '@/services/readers/findings';
import { mindAfter, recall } from '@/services/readers/memory';
import { alikeNames, mentions, sameName } from '@/services/readers/names';
import { findWords, notAReaction, parseNote } from '@/services/readers/note';
import { plainCheck } from '@/services/readers/plain';
import { makeAnchor } from '@/services/betaReading/anchor';
import { peopleOf } from '@/services/readers/people';
import type { BetaCommentRow } from '@/services/betaReading/types';
import { progressOf, type ReaderProgress } from '@/services/readers/plan';
import { memoryStore, ModelDown, readTogether, type RunOptions } from '@/services/readers/run';
import { askMessages, askReader } from '@/services/readers/talk';
import type { Reader, ReaderTraits, ReadingEntry, SceneNote } from '@/services/readers/types';
import { pretendReader } from './fixtures/pretendReader';
import { mendedAgua, novelHtml, readersNovel } from './fixtures/readersNovel';

const chaptersOf = (novel = readersNovel): BookChapter[] => novel.map((chapter, i) => ({ writingId: `w${i + 1}`, chapter: i + 1, title: chapter.title, html: novelHtml(chapter) }));
const bookOf = (novel = readersNovel) => readBook(chaptersOf(novel));
const asReader = (traits: ReaderTraits & { kind?: string }, i: number): Reader => ({ ...traits, id: `r${i + 1}`, projectId: 'p', manuscriptId: 'main', order: i, createdAt: 0, updatedAt: 0 });
const kinds = ['clues', 'commuter', 'bedtime', 'club', 'beach'];
const group = kinds.map((kind, i) => asReader({ kind, ...READER_CATALOG.find((row) => row.kind === kind)!.es, ...(({ patience, memory, suspicion, experience, mixesNames }) => ({ patience, memory, suspicion, experience, mixesNames }))(READER_CATALOG.find((row) => row.kind === kind)!) }, i));
const [julian, marisa, rosa, teresa, quique] = group;

const emptyNote = (extra: Partial<SceneNote> = {}): SceneNote => ({ happened: 'Pasa algo.', people: [], felt: [], lost: [], doubts: [], guesses: [], questions: [], settled: [], skipped: [], kept: [], pull: 'goes', why: '', ...extra });

export async function runReadersLogicTests(): Promise<string[]> {
  const done: string[] = [];
  let clock = 1_000, ids = 0;
  const options: RunOptions = { locale: 'es', lanes: 3, now: () => ++clock, newId: () => `e${++ids}` };
  const progress = async (store: ReturnType<typeof memoryStore>, book = bookOf(), readers = group): Promise<ReaderProgress[]> => Promise.all(readers.map(async (reader) => { const { entries, replaced } = await store.load(reader.id); return progressOf(book, reader, entries, replaced); }));

  {
    for (const [a, b] of [['Marcos', 'Marcial'], ['Elvira', 'Elisa'], ['doña Marta', 'María'], ['Anna', 'Anne']]) assert.ok(alikeNames(a, b), `${a}/${b}`);
    for (const [a, b] of [['Nuria', 'Adela'], ['Juan', 'Pedro'], ['Ana', 'Inés'], ['Marcos', 'Marcos'], ['Teresa', 'Teo']]) assert.ok(!alikeNames(a, b), `${a}/${b}`);
    assert.ok(sameName('Marcos', 'el doctor Marcos Vidal') && !sameName('Marcos', 'Marcial') && mentions('Lo dijo Marcos.', 'Marcos') && !mentions('Marcosa llegó', 'Marcos'));
    done.push('names that are easy to take for each other are told from the ones that are not');
  }
  {
    const inventory = bookOf().scenes.find(({ paragraphs }) => paragraphs.some(({ text }) => text.includes('mostrador de nogal')))!;
    const fast = look(quique, inventory.paragraphs), slow = look(teresa, inventory.paragraphs);
    assert.ok(fast.skipped.length > 0 && slow.skipped.length === 0);
    const cut = fast.seen.find(({ skimmed }) => skimmed)!, whole = inventory.paragraphs.find(({ index }) => index === cut.index)!;
    assert.ok(cut.text.length < whole.text.length / 2 && cut.text.includes('[…]'));
    assert.ok(!fast.seen[0].skimmed && !fast.seen.at(-1)!.skimmed, 'the first and last paragraphs are read');
    const talk = bookOf().scenes[2];
    assert.equal(look(quique, talk.paragraphs).skipped.length, 0, 'nobody skips a conversation');
    assert.ok(look(marisa, inventory.paragraphs, ['drags', 'drags']).skipped.reduce((n, { from, to }) => n + to - from + 1, 0) >= look(marisa, inventory.paragraphs, ['hooked', 'hooked']).skipped.reduce((n, { from, to }) => n + to - from + 1, 0));
    done.push('whoever is in a hurry slides over a long inventory and what they slid over does not reach them');
  }
  {
    const scenes = (count: number, first: Partial<SceneNote>) => [{ words: 1500, names: ['Lázaro', 'Lucio'], note: emptyNote(first) }, ...Array.from({ length: count }, () => ({ words: 1500, names: [], note: emptyNote() }))];
    const first: Partial<SceneNote> = { people: [{ name: 'Lázaro', does: 'trae el correo' }], questions: [{ id: 'q1', paragraph: 0, quote: '', text: '¿Qué abre la llave?' }] };
    const at = (reader: ReaderTraits, count: number) => recall(reader, mindAfter(scenes(count, first)), 'Lázaro llamó a la puerta.');
    assert.equal(at(rosa, 0).people[0].text, 'trae el correo');
    assert.deepEqual(at(rosa, 4).people, []);
    assert.deepEqual(at(rosa, 4).forgotten, ['Lázaro']);
    assert.deepEqual(at(rosa, 8).questions, []);
    assert.equal(at(julian, 8).people[0].text, 'trae el correo');
    assert.equal(at(julian, 8).questions.length, 1);
    const men: Partial<SceneNote> = { people: [{ name: 'Marcos', does: 'es el médico' }, { name: 'Marcial', does: 'arregla lo que se rompe' }] };
    const blurred = recall(marisa, mindAfter(scenes(0, men)), ''), clear = recall(julian, mindAfter(scenes(0, men)), '');
    assert.deepEqual(blurred.mixed.map(({ names }) => names), [['Marcos', 'Marcial']]);
    assert.ok(blurred.people.length === 0 && clear.mixed.length === 0 && clear.people.length === 2);
    done.push('what is not met again fades, sooner for some, and two alike names run together');
  }
  {
    assert.equal(findWords('—¿Quién anda ahí? —preguntó Inés, sin aliento.', '"¿quien anda ahi?" preguntó inés'), 'Quién anda ahí? —preguntó Inés');
    assert.equal(findWords('Era de cartón duro, con las esquinas de latón.', 'era de cartón duro con esquinas'), 'Era de cartón duro, con');
    assert.equal(findWords('Era de cartón duro.', 'una caja de madera'), null);
    for (const text of ['Yo quitaría este párrafo.', 'La escena debería empezar antes.', 'Le falta ritmo.', 'I\'d cut this.', 'This chapter needs to be shorter.']) assert.equal(notAReaction(text), 'advice', text);
    for (const text of ['Excelente descripción.', 'La autora consigue meterte.', 'Beautifully written.', 'Genera tensión.']) assert.equal(notAReaction(text), 'praise', text);
    assert.equal(notAReaction('Un 8/10.'), 'mark');
    for (const text of ['Inés debería irse de ahí ya.', 'Me ha dado frío esa cocina.', 'Le falta un tornillo a este hombre.', 'No me fío de él ni un pelo.', 'She should run.', 'Lo he leído dos veces.']) assert.equal(notAReaction(text), null, text);
    const seen = [{ index: 4, text: 'Debajo de la cama había una maleta azul.' }, { index: 5, text: 'Nuria acercó la oreja.' }];
    let n = 0;
    const parse = (value: unknown, leaks = (_: string): string[] => []) => parseNote(typeof value === 'string' ? value : JSON.stringify(value), { seen, recall: { people: [], mixed: [], events: [], questions: [{ id: 'q1', text: '¿Quién la espera?' }], guesses: [], distrusts: [], forgotten: [] }, slid: [], nextId: (kind) => `${kind}${++n + 1}`, leaks, locale: 'es' });
    const good = parse({
      happened: 'Encuentra una maleta.', people: [{ name: 'Nuria', does: 'mira debajo de la cama' }, { name: 'Gaspar', does: 'no está' }],
      felt: [{ p: 9, quote: 'acercó la oreja', tone: 'tense', text: 'He aguantado la respiración.' }, { p: 4, quote: 'una maleta roja y enorme de cuero', tone: 'liked', text: 'Esa maleta me gusta.' }, { p: 4, quote: 'maleta azul', tone: 'liked', text: 'Excelente descripción.' }],
      questions: [{ p: 4, quote: 'maleta azul', text: '¿Qué hay dentro?' }, { p: 4, quote: 'maleta azul', text: '¿Quién la espera?' }], settled: [{ id: 'q9', how: 'answered', p: 4, quote: 'maleta' }], pull: 'wants', why: 'Quiero abrirla.',
    });
    assert.deepEqual(good.note!.felt.map(({ paragraph, quote }) => [paragraph, quote]), [[5, 'acercó la oreja']], 'a wrong paragraph number is put right; invented words and praise stay out');
    assert.deepEqual(good.note!.people.map(({ name }) => name), ['Nuria']);
    assert.deepEqual(good.note!.questions.map(({ text }) => text), ['¿Qué hay dentro?'], 'what they already wondered is not wondered twice');
    assert.deepEqual(good.note!.settled, [], 'only what was pending can be settled');
    assert.equal(good.dropped, 2);
    assert.equal(parse('Claro, aquí tienes mis notas').note, null);
    assert.equal(parse({ pull: 'goes' }).note, null);
    assert.deepEqual(parse({ happened: 'Algo.', felt: [{ p: 4, quote: 'maleta azul', tone: 'tense', text: 'Seguro que es de Pilar.' }], pull: 'goes' }, (text) => text.includes('Pilar') ? ['Pilar'] : []).note!.felt, []);
    const soundsMade = await plainCheck();
    for (const text of ['No es solo una casa: es un espejo de su soledad.', 'Hay algo en su silencio que resuena en mí, como un susurro.', 'Me ha parecido un momento que invita a la reflexión.']) assert.ok(soundsMade(text), text);
    for (const reader of READER_CATALOG) for (const text of [...reader.es.voice, ...reader.en.voice]) assert.ok(!soundsMade(text) && notAReaction(text) === null, text);
    const made = parseNote(JSON.stringify({ happened: 'Encuentra una maleta.', felt: [{ p: 4, quote: 'maleta azul', tone: 'moved', text: 'No es solo una maleta: es todo lo que no ha dicho.' }, { p: 5, quote: 'la oreja', tone: 'tense', text: 'He dejado de respirar con ella.' }], pull: 'goes' }), { seen, recall: { people: [], mixed: [], events: [], questions: [], guesses: [], distrusts: [], forgotten: [] }, slid: [], nextId: (kind) => `${kind}1`, leaks: () => [], machine: soundsMade, locale: 'es' });
    assert.deepEqual(made.note!.felt.map(({ text }) => text), ['He dejado de respirar con ella.'], 'what sounds made is left out');
    done.push('a note keeps reactions with words that are in the scene: no advice, no praise, no marks, no invented quotes');
  }
  {
    const crime = proposeReaders(['Mystery'], 'es'), any = proposeReaders([], 'en'), fantasy = proposeReaders(['Fantasía oscura', 'Fantasy'], 'es');
    for (const list of [crime, any, fantasy]) { assert.equal(list.length, 5); assert.equal(new Set(list.map(({ name }) => name)).size, 5); assert.ok(new Set(list.map(({ patience }) => patience)).size >= 3); }
    assert.ok(crime.some(({ kind }) => kind === 'clues') && fantasy.some(({ kind }) => kind === 'sagas') && crime.some(({ memory }) => memory <= 2));
    assert.ok(!proposeReaders(['Mystery'], 'es', { size: 2, without: ['clues'] }).some(({ kind }) => kind === 'clues'));
    done.push('a group is proposed by genre, with somebody who forgets and somebody in a hurry');
  }

  // The whole novel, with a word nobody else uses in every scene, title and all.
  const marks = ['zorbal', 'quindre', 'farpen', 'lomzo', 'trivax', 'dulfer', 'nepral', 'goskin', 'wabeto', 'hirzam', 'jucelo'];
  let k = 0;
  const marked = readersNovel.map((chapter, i) => ({ title: `${chapter.title} ${['Aldux', 'Bemor', 'Cisfel', 'Dromil', 'Ezquar', 'Fintol'][i]}`, scenes: chapter.scenes.map((scene) => [`${scene[0]} Sonó ${marks[k]}, y otra vez ${marks[k++]}.`, ...scene.slice(1)]) }));
  {
    const book = bookOf(marked), pretend = pretendReader(), store = memoryStore();
    assert.equal(book.scenes.length, marks.length);
    const report = await readTogether(book, group, store, pretend.ask, options);
    assert.deepEqual([report.read, report.calls, report.stuck.length, report.stopped], [55, 55, 0, undefined]);
    const guard = leakGuard(book), titles = ['Aldux', 'Bemor', 'Cisfel', 'Dromil', 'Ezquar', 'Fintol'];
    for (const { messages, scene } of pretend.log) {
      const order = marks.findIndex((mark) => scene.includes(mark)), all = messages.map(({ content }) => content).join('\n');
      assert.ok(order >= 0);
      marks.slice(order + 1).forEach((mark) => assert.ok(!all.includes(mark), `${mark} reached a reader at scene ${order}`));
      titles.slice(Number(book.scenes[order].writingId.slice(1))).forEach((title) => assert.ok(!all.includes(title), `${title} reached a reader at scene ${order}`));
      assert.deepEqual(guard.leaks(messages[1].content, { sceneId: book.scenes[order].id }, [messages[0].content, group.map((reader) => JSON.stringify(reader)).join()]).filter(({ certain }) => certain), []);
      assert.ok(!/\b11\b[^\n]*escenas|quedan \d+/.test(all));
    }
    for (const { note, recall: had, order } of store.all()) marks.slice(order + 1).forEach((mark) => assert.ok(!JSON.stringify([note, had]).includes(mark)));
    done.push('no reader is told or writes anything of a scene they have not read: a word planted in each one proves it');
  }

  const book = bookOf(), store = memoryStore(), pretend = pretendReader();
  await readTogether(book, group, store, pretend.ask, options);
  const read = await progress(store), found = findingsOf(book, read), of = (kind: Finding['kind']) => found.filter((row) => row.kind === kind);
  const names = (list: readonly string[]) => list.map((id) => group.find((reader) => reader.id === id)!.name).sort();
  {
    const [open] = of('open');
    assert.equal(of('open').length, 1);
    assert.equal(open.place.quote, 'No abrir hasta que vuelva C');
    assert.equal(open.place.writingId, 'w1');
    assert.ok(open.readers.length === 5 && !open.waiting);
    const [turn] = of('twist');
    assert.equal(of('twist').length, 1);
    assert.equal(turn.place.quote, 'Lo dijo despacio');
    assert.deepEqual(names(turn.readers), ['Julián', 'Teresa']);
    assert.ok(turn.clues!.every(({ quote, writingId, scenes }) => quote === 'Abrió el primer cajón del aparador' && writingId === 'w2' && scenes >= 5));
    assert.deepEqual(names(turn.against!.map(({ readerId }) => readerId)), ['Marisa', 'Quique', 'Rosa']);
    const [mixed] = of('mixed');
    assert.deepEqual([...mixed.names!].sort(), ['Marcial', 'Marcos']);
    assert.deepEqual(names(mixed.readers), ['Marisa', 'Quique', 'Rosa']);
    assert.ok(mixed.voices.some(({ text }) => /cuál es el médico/.test(text)) && mixed.others.length >= 2);
    const lost = of('lost').find(({ place }) => place.writingId === 'w4')!;
    assert.equal(lost.place.quote, 'La niña no quería entrar en el agua');
    assert.equal(lost.readers.length, 5);
    const skipped = of('skipped').find(({ place }) => place.writingId === 'w3')!;
    assert.ok(skipped.readers.length >= 2 && skipped.to! >= skipped.place.paragraph && !skipped.readers.includes(teresa.id));
    const split = of('split').find(({ place }) => place.writingId === 'w3')!;
    assert.ok(split.voices.length && split.against!.length && split.voices.every(({ readerId }) => !split.against!.some((other) => other.readerId === readerId)));
    assert.deepEqual(names(of('distrust').find(({ names: who }) => who![0] === 'Adela')?.readers ?? []), []);
    done.push('they find the loose end, the turn seen coming and its clue, the two men taken for each other, the jump in time and the pages nobody reads');
  }
  {
    const curves = curvesOf(book, read), inventory = curves.find(({ writingId, start }) => writingId === 'w3' && start === Math.min(...curves.filter((row) => row.writingId === 'w3').map((row) => row.start)))!;
    assert.ok(curves.every(({ interest, followed }) => interest && followed && interest.low <= interest.mean && interest.mean <= interest.high));
    assert.equal(Math.min(...curves.map(({ interest }) => interest!.mean)), inventory.interest!.mean, 'the inventory is the lowest point');
    const agua = curves.find(({ sceneId }) => sceneId === 'w4#0')!;
    const least = [...curves].sort((a, b) => a.followed!.mean - b.followed!.mean).slice(0, 4).map(({ sceneId }) => sceneId);
    assert.ok(least.includes('w4#0') && least.includes('w4#1'), `1979 and the two men are the least understood: ${least.join()}`);
    assert.ok(inventory.interest!.by[quique.id] < inventory.interest!.by[teresa.id], 'readers differ and it shows');
    const pulse = pulseOf(book.scenes[agua.order], read.map(({ steps }) => steps[agua.order].entry!));
    assert.equal(pulse.length, book.scenes[agua.order].paragraphs.length);
    assert.ok(pulse[0].followed < pulse.at(-1)!.followed);
    const dull = { reader: { ...quique, patience: 1 as const }, steps: read[4].steps.map((step, i) => ({ ...step, entry: { ...step.entry!, note: { ...step.entry!.note, pull: i === 3 || i === 4 ? 'drags' as const : 'goes' as const } } })) };
    assert.equal(wouldLeave(dull)?.scene.order, 4);
    assert.equal(wouldLeave({ ...dull, reader: teresa }), null);
    done.push('the two lines come from what each one did, and the lowest points are where the faults are');
  }
  {
    const again = await readTogether(book, group, store, pretend.ask, options);
    assert.deepEqual([again.read, again.calls], [0, 0]);
    const mended = readersNovel.map((chapter, i) => i === 3 ? { ...chapter, scenes: [mendedAgua, chapter.scenes[1]] } : chapter), now = bookOf(mended);
    const before = store.all().filter(({ sceneId }) => sceneId === 'w4#0'), calls = pretend.log.length;
    const report = await readTogether(now, group, store, pretend.ask, { ...options, scope: 'changed' });
    assert.deepEqual([report.read, pretend.log.length - calls], [5, 5], 'five readers, one scene');
    const fresh = store.all().filter(({ before: old }) => old);
    for (const entry of fresh) assert.deepEqual(entry.recall, before.find(({ readerId }) => readerId === entry.readerId)!.recall, 'they read it with what they had in mind then');
    const then = await progress(store, now);
    assert.ok(!findingsOf(now, then).some(({ kind, place }) => kind === 'lost' && place.writingId === 'w4' && place.sceneId === 'w4#0'));
    const [change] = changesOf(then, new Map(store.all().map((entry) => [entry.id, entry])));
    assert.equal(change.sceneId, 'w4#0');
    assert.ok(change.followed > 0.1 && change.readers.length === 5 && change.readers.every(({ gone, still, fresh: more }) => gone.length === 1 && !still.length && !more.length));
    assert.equal((await readTogether(now, group, store, pretend.ask, options)).calls, 0, 'and the rest of the book is not read again');
    done.push('changing one scene costs one reading each, with the memory they had then, and shows what stopped happening');
  }
  {
    // A paragraph more in the first scene of a chapter moves the second: its notes move with it, unread.
    const longer = readersNovel.map((chapter, i) => i === 0 ? { ...chapter, scenes: [[...chapter.scenes[0].slice(0, 3), 'Hacía un frío de los que no se comentan.', ...chapter.scenes[0].slice(3)], chapter.scenes[1]] } : chapter), now = bookOf(longer);
    const [first] = await progress(store, now), steps = first.steps;
    assert.deepEqual(steps.slice(0, 3).map(({ state }) => state), ['changed', 'read', 'read']);
    const question = steps[1].entry!.note.questions[0], scene = now.scenes[1];
    assert.ok(scene.paragraphs.find(({ index }) => index === question.paragraph)!.text.includes(question.quote));
    // The chapters change places: nothing is read again but what is new to that point.
    const swapped = readBook([...chaptersOf().slice(0, 2), chaptersOf()[4], chaptersOf()[2], chaptersOf()[3], chaptersOf()[5]]);
    const { steps: moved } = progressOf(swapped, julian, (await store.load(julian.id)).entries);
    assert.equal(moved.filter(({ state }) => state === 'read').length, 8, 'only what moved, and the scene that was mended');
    done.push('notes follow their words when a chapter grows above them or changes place');
  }
  {
    const past = (order: number) => until(book, { sceneId: book.scenes[order].id }), guard = leakGuard(book);
    const entries = read[0].steps.map(({ entry }) => entry!), asking = (order: number, question: string) => ({ reader: julian, past: past(order), entries: entries.slice(0, order + 1), question, leaks: (text: string, known: readonly string[]) => guard.leaks(text, { sceneId: book.scenes[order].id }, known) });
    const { messages, lines } = askMessages(asking(2, '¿Por qué no te fías de Adela?'), 'es'), sent = messages.map(({ content }) => content).join('\n');
    assert.ok(sent.includes('no sabe dónde están sus cucharas') && lines.some(({ text }) => text.includes('Abrió el primer cajón')));
    for (const later of ['mostrador', 'Eusebio', 'Inventario', '1979', 'lunar', 'camelia']) assert.ok(!sent.includes(later), later);
    assert.ok(askMessages(asking(2, '¿Sospechabas ya que Pilar la había suplantado?'), 'es').messages[1].content.includes('no lo has leído todavía: Pilar'));
    let turn = 0;
    const answers = ['{"answer":"Porque se llama Pilar, no Adela.","quotes":[]}', '{"answer":"Por las cucharas. Treinta años en una casa y abre el cajón de las velas.","quotes":[{"n":1,"quote":"Abrió el primer cajón del aparador"},{"n":2,"quote":"esto no está"}]}'];
    const answer = await askReader(asking(2, '¿Por qué no te fías de Adela?'), async () => ({ text: answers[turn++], model: 'pretend' }), { locale: 'es' });
    assert.equal(turn, 2, 'an answer with something of a later page is asked again');
    assert.deepEqual(answer.quotes.map(({ writingId, quote }) => [writingId, quote]), [['w2', 'Abrió el primer cajón del aparador']]);
    done.push('a reader answers from the page they were on, with words that are there');
  }
  {
    const part = memoryStore(), stop = new AbortController();
    let count = 0;
    const first = await readTogether(book, group, part, pretendReader().ask, { ...options, signal: stop.signal, onRead: () => { if (++count === 12) stop.abort(); } });
    assert.equal(first.stopped, 'cancelled');
    const kept = part.all().length;
    assert.ok(kept >= 12 && kept <= 17, String(kept));
    const rest = await readTogether(book, group, part, pretendReader().ask, options);
    assert.equal(rest.read, 55 - kept, 'it goes on where it was');
    const spoiled = pretendReader({ spoil: (call) => (call === 0 ? 'No puedo ayudarte con eso.' : undefined) }), one = memoryStore();
    const retried = await readTogether(book, [julian], one, spoiled.ask, { ...options, upTo: { sceneId: 'w2#0' } });
    assert.deepEqual([retried.read, retried.calls], [3, 4], 'an answer that is no note is asked again once');
    const down = await readTogether(book, group, memoryStore(), async () => { throw new ModelDown('unreachable', 'apagado'); }, options);
    assert.deepEqual([down.read, down.stopped, down.stuck.length], [0, 'model', 0]);
    assert.ok(down.calls <= 3, 'with the model off nobody insists');
    const mute = await readTogether(book, [julian], memoryStore(), async () => ({ text: 'no', model: 'x' }), options);
    assert.deepEqual([mute.read, mute.calls, mute.stuck[0].why], [0, 2, 'unreadable']);
    done.push('it can be stopped and picked up, an unreadable note is asked for once more and a model that is off stops everybody');
  }
  {
    // What a later note leaned on is gone: it is pointed out, and only that is read again.
    const store2 = memoryStore();
    await readTogether(book, [julian, teresa], store2, pretend.ask, options);
    const without = readersNovel.map((chapter, i) => i === 1 ? { ...chapter, scenes: [chapter.scenes[0].map((line) => line.startsWith('Abrió el primer cajón') ? 'Abrió el cajón de abajo, sacó las cucharas sin mirar y las repartió.' : line)] } : chapter), now = bookOf(without);
    await readTogether(now, [julian, teresa], store2, pretend.ask, { ...options, scope: 'changed' });
    const steps = await progress(store2, now, [julian, teresa]);
    assert.deepEqual(steps.map(({ steps: list }) => list.filter(({ shaken }) => shaken).map(({ scene }) => scene.id)), [['w6#0'], ['w6#0']]);
    const report = await readTogether(now, [julian, teresa], store2, pretend.ask, { ...options, scope: 'shaken' });
    assert.equal(report.read, 2);
    const after = await progress(store2, now, [julian, teresa]);
    assert.ok(after.every(({ steps: list }) => list.every(({ shaken, state }) => !shaken && state === 'read')));
    assert.equal(findingsOf(now, after).filter(({ kind }) => kind === 'twist').length, 0, 'without the drawer nobody sees it coming');
    done.push('taking the clue away reaches only the notes that leaned on it');
  }
  {
    // What people wrote keeps its place while the chapter changes.
    const line = readersNovel[1].scenes[0].find((text) => text.startsWith('Abrió el primer cajón'))!, anchor = makeAnchor([line], 0, 0, line.indexOf(':')), quote = anchor.quote;
    const said = (id: string, anchor: Partial<BetaCommentRow['anchor']>, more: Partial<BetaCommentRow> = {}): BetaCommentRow => ({ id, projectId: 'p', responseId: 'r', packageId: 'k', packageVersion: 1, reader: 'Carmen', writingId: 'w2', anchor: { quote: '', prefix: '', suffix: '', paragraph: 0, ...anchor }, text: `nota ${id}`, createdAt: 0, importedAt: 0, updatedAt: 0, anchorState: 'attached', matchParagraph: null, matchStart: null, matchEnd: null, evaluatedHash: '', resolved: false, ...more });
    const rows = [said('a', anchor), said('b', {}), said('c', anchor, { resolved: true }), said('d', { quote: 'Un submarino amarillo cruzó la plaza de toros' }), said('e', anchor, { writingId: 'w99' })];
    const now = peopleOf(book, rows), scene = book.scenes.find(({ id }) => id === 'w2#0')!;
    assert.deepEqual(now.map(({ commentId, sceneId, quote: words }) => [commentId, sceneId, words]), [['b', 'w2#0', ''], ['a', 'w2#0', quote]]);
    assert.equal(now[0].paragraph, scene.paragraphs[0].index);
    assert.ok(scene.paragraphs.find(({ index }) => index === now[1].paragraph)!.text.includes(quote));
    const longer = readersNovel.map((chapter, i) => (i === 1 ? { ...chapter, scenes: [['Llovía.', 'Seguía lloviendo.', ...chapter.scenes[0].map((text) => (text === line ? text.replace('primer cajón', 'segundo cajón') : text))]] } : chapter));
    const moved = peopleOf(bookOf(longer), rows).find(({ commentId }) => commentId === 'a')!;
    assert.equal(moved.paragraph, now[1].paragraph + 2);
    assert.match(moved.quote, /segundo cajón/);
    done.push('what people wrote stays at its words when the chapter grows and changes');
  }
  return done;
}
export type { ReadingEntry };
