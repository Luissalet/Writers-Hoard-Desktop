// The book in another language: how the original is cut and put back, what the
// letter proposes, the passes with a stand-in for the model, the author's
// changes sentence by sentence, the words with a decision and the checks.
import { db } from '@/db';
import { readBlocks, renderBlocks, unitsOf } from '@/services/translation/source';
import { plainOf, readMarked, writeRuns } from '@/services/translation/markup';
import { splitSentences } from '@/services/translation/sentences';
import { refrainsOf } from '@/services/translation/charter';
import { lineUp } from '@/services/translation/match';
import { numbersIn, numbersThatDiffer } from '@/services/translation/numbers';
import { replaceTarget, termsIn } from '@/services/translation/terms';
import { setMarks } from '@/services/translation/typography';
import { readDoubts, readFixes, readMarks } from '@/services/translation/prompts';
import { checkBook, progressOf } from '@/services/translation/book';
import { runner } from '@/services/translation/runner';
import * as edit from '@/services/translation/edit';
import * as store from '@/services/translation/store';
import type { Term, Translation } from '@/services/translation/types';
import { useLocaleStore } from '@/stores/localeStore';
import type { CodexEntry, Project, Writing } from '@/types';
import { STORY, STORY_CARDS, STORY_PLACES, STORY_TITLE, storyHtml } from './fixtures/translationStory';
import { english, fakeModel } from './fixtures/translationEnglish';

export const P = 'translation-check';
export function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
export const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

export async function seedStory() {
  await db.projects.put({ id: P, title: STORY_TITLE, description: '', mode: 'novelist', type: 'standalone', status: 'draft', color: '#c4973b', enabledEngines: ['writings', 'codex', 'translation'], engineOrder: ['writings', 'codex', 'translation'], createdAt: 1, updatedAt: 1 } as unknown as Project);
  await db.codexEntries.bulkPut([...STORY_CARDS.map((c) => ({ ...c, type: 'character', content: '' })), ...STORY_PLACES.map((c) => ({ ...c, type: 'location', fields: {} }))].map((c) => ({ ...c, projectId: P, tags: [], relations: [], createdAt: 1, updatedAt: 1 }) as unknown as CodexEntry));
  await db.writings.bulkPut(STORY.map((c, i): Writing => ({ id: c.id, projectId: P, title: c.title, status: 'finished', content: storyHtml(c), wordCount: 1, chapter: i + 1, tags: [], createdAt: i + 1, updatedAt: 1 } as unknown as Writing)));
}

export async function testTranslationText(): Promise<string[]> {
  const passed: string[] = [];
  // ---- light text and back
  const html = '<p>—Ven —dijo <em>muy</em> <strong><em>despacio</em></strong> <a href="hoard://writer/codex/1" data-x="1">Inés</a>—. No<sup data-footnote-id="n1" data-footnote="Una nota." class="wh-footnote-ref"></sup> importa. *¿Sí?*</p><hr><p>Uno.<br>Dos.</p><ul><li><p>Tres cosas.</p></li></ul><p>* * *</p><p>Fin.</p>';
  const writing = { title: 'Prueba', content: html };
  const blocks = readBlocks(writing, 'es');
  equal(blocks.map((b) => b.role), ['title', 'text', 'text', 'text', 'text', 'note'], 'Blocks');
  equal(blocks[1].sentences.map((s) => s.text), ['—Ven —dijo *muy* ***despacio*** <g1>Inés</g1>—.', 'No<x1/> importa.', '\\*¿Sí?\\*'], 'Sentences with their marks');
  equal([blocks[2].scene, blocks[2].sentences.map((s) => s.line ?? false), blocks[4].scene, blocks[3].scene ?? false], [true, [false, true], true, false], 'Scenes and lines');
  for (const s of blocks.flatMap((b) => b.sentences)) equal(writeRuns(readMarked(s.text)), s.text, 'Round trip');
  const same = renderBlocks(writing, 'es', 'es', () => null);
  assert(same.html.includes('<em>muy</em> <strong><em>despacio</em></strong> <a href="hoard://writer/codex/1" data-x="1">Inés</a>—.') && same.html.includes('Uno.<br>Dos.') && same.html.includes('data-footnote="Una nota."'), `The original did not survive the trip: ${same.html}`);
  const words: Record<string, string> = { '1:0': '“Come,” said <g1>Inés</g1>, *very* ***slowly***.', '1:1': 'It doesn’t matter.', '1:2': '\\*Yes?\\*', '2:0': 'One.', '2:1': 'Two.', '5:0': 'A note.', '0:0': 'Test' };
  const out = renderBlocks(writing, 'es', 'en-GB', (b, s) => words[`${b}:${s}`] ?? null);
  assert(out.title === 'Test' && out.html.includes('<p>“Come,” said <a href="hoard://writer/codex/1" data-x="1">Inés</a>, <em>very</em> <strong><em>slowly</em></strong>. It doesn’t matter. *Yes?*<sup data-footnote-id="n1" data-footnote="A note."') && out.html.includes('<p>One.<br>Two.</p>') && out.html.includes('<li><p>Tres cosas.</p></li>'), `Rendered: ${out.html}`);
  passed.push('a chapter is cut into sentences with their format, and put back with the notes, links and line breaks it had');

  equal(splitSentences('—¿Vienes? —preguntó Ana—. No tardes. Don E. Ruiz dijo que sí… Tal vez a las 3.30 h. El Sr. Gil no.', 'es').length, 5, 'Sentences');
  equal(splitSentences('—Todos las tocan. —Se quitó la gorra—. Usted también.', 'es').length, 3, 'What he does between two things he says');
  equal(numbersIn('En 1981 tenía ciento cuarenta y dos escalones, 3.000 euros y tres hijos', 'es').map((n) => n.value).sort((a, b) => a - b), [3, 142, 1981, 3000], 'Spanish numbers');
  equal(numbersIn('In nineteen eighty-one it had one hundred and forty-two steps, 3,000 euros and two thousand five hundred and six doors', 'en').map((n) => n.value).sort((a, b) => a - b), [142, 1981, 2506, 3000], 'English numbers');
  const off = numbersThatDiffer('dieciséis cartas en cuatro montones, en 1893', 'es', 'fifteen cards in four piles, in 1893', 'en');
  equal([off.missing.map((n) => n.value), off.added.map((n) => n.value)], [[16], [15]], 'Numbers that differ');
  equal(setMarks(['"I don\'t know," said Ana.', '"Maybe... it\'s \'fine\' -- or not."'], 'en-US', 'double'), ['“I don’t know,” said Ana.', '“Maybe… it’s ‘fine’—or not.”'], 'English marks');
  equal(setMarks(['“Come,” he said. “It’s “late”.”'], 'en-GB', 'single'), ['‘Come,’ he said. ‘It’s “late”.’'], 'British marks');
  const marks = readMarks('<translation>\n⟦1⟧ One. ⟦2⟧⟦3⟧ Two and three.\n\n[[4]] Four.\n⟦6⟧ Six ⟦7⟧\n</translation>', 7);
  equal([[...marks.texts], [...marks.joined]], [[[1, 'One.'], [2, 'Two and three.'], [4, 'Four.'], [6, 'Six']], [[3, 2], [7, 6]]], 'Marks');
  // Dialogue whose quotation marks nobody escaped
  const loose = readFixes('<fixes>[{"n": 2, "problem": "meaning", "why": "Dice "no", y no "nunca".", "text": ""No," she said, "not that one.""},\n{"n": 3, "why": "Una línea\nen dos.", "text": "He said \\"fine\\"."}]</fixes>');
  equal(loose.map((f) => [f.n, f.why, f.text]), [[2, 'Dice "no", y no "nunca".', '"No," she said, "not that one."'], [3, 'Una línea en dos.', 'He said "fine".']], 'Unescaped quotation marks');
  equal(readDoubts('<doubts>[{"n": 1, "kind": "pun", "about": "Partida", "why": "x", "options": [{"text": ""Deal," he said.", "note": "a"}, {"text": "“Cut,” he said.", "note": "b"}]}, {broken]</doubts>').map((d) => d.doubt.options.map((o) => o.text)), [['"Deal," he said.', '“Cut,” he said.']], 'A broken entry leaves the others');
  const tower = { id: 't', source: 'Torre Partida', target: 'the Broken Tower', kind: 'place', rule: 'translate', by: 'author' } as Term;
  equal(termsIn('Subió a la Torre Partida y a otra torre partida.', [tower], 'es')[0].at.length, 1, 'A name is not a description');
  equal(replaceTarget('The Broken Tower was a broken tower; an old Broken Tower’s door.', ['Broken Tower'], 'the Open Tower', 'en'), 'The Open Tower was a broken tower; an old Open Tower’s door.', 'A word changed');
  equal(replaceTarget('It was a Broken Tower.', ['Broken Tower'], 'Open Tower', 'en'), 'It was an Open Tower.', 'The article follows');
  equal(numbersThatDiffer('A las seis y cuarto subió al único cuarto, en el escalón veinte', 'es', 'By a quarter past six she went up to the only room, on the twentieth step', 'en'), { missing: [], added: [] }, 'A quarter, a room and an ordinal');
  equal(refrainsOf(['Se quitó la gorra y la dejó en la silla.', 'Luego se quitó la gorra y la colgó.', 'En la Torre nadie pierde dos veces, dijo.', 'Porque en la Torre nadie pierde dos veces.']).map((r) => r.text), ['En la Torre nadie pierde dos veces'], 'A refrain, not a gesture');
  passed.push('sentences, numbers in words, quotation marks and decided words are read and set by rule in both languages');

  // ---- the author's changes
  const before = readBlocks({ title: 'T', content: '<p>Uno dos tres. Cuatro cinco seis. Siete ocho.</p><p>Nueve diez once.</p>' }, 'es');
  const segments = before.flatMap((b) => b.sentences.map((s, i) => ({ id: `${b.index}.${i}`, role: b.role, source: s.text, target: `[${s.plain}]` })));
  const states = (content: string) => lineUp(readBlocks({ title: 'T', content }, 'es'), segments).filter((c) => c.sentence?.plain !== 'T').map((c) => `${c.state}:${c.segment?.id ?? '-'}`);
  equal(states('<p>Uno dos tres. Cuatro CINCO y medio seis. Siete ocho.</p><p>Nueve diez once.</p>'), ['done:1.0', 'stale:1.1', 'done:1.2', 'done:2.0'], 'One sentence touched');
  equal(states('<p>Uno dos tres. Una nueva aquí. Cuatro cinco seis.</p><p>Siete ocho.</p><p>Nueve diez once.</p>'), ['done:1.0', 'empty:-', 'done:1.1', 'done:1.2', 'done:2.0'], 'A new sentence and a new paragraph');
  equal(states('<p>Uno dos tres. Siete ocho.</p><p>Nueve diez once. Uno dos tres.</p>'), ['done:1.0', 'gone:1.1', 'done:1.2', 'done:2.0', 'empty:-'], 'A sentence gone and one repeated');
  equal(states('<p><strong>Uno</strong> dos tres. Cuatro cinco seis. Siete ocho.</p><p>Nueve diez once.</p>'), ['done:1.0', 'done:1.1', 'done:1.2', 'done:2.0'], 'Bold changes nothing');
  passed.push('when the original changes only the sentence that was touched is old, wherever the others have moved');
  return passed;
}

/** A model that fails, one that is cut short, a run stopped half way, and a book from English into Spanish. */
export async function testTranslationRuns(): Promise<string[]> {
  const passed: string[] = [];
  useLocaleStore.setState({ locale: 'es' });
  await seedStory();
  await db.codexEntries.update('eladio', { traits: { changes: [{ id: 'turn', part: 'voice', trait: 'Trato', value: 'Tutea a Nuria', writingId: 'c3', createdAt: 1 }] } });
  const made = await store.createTranslation(P, { target: 'en-US', locale: 'es' }), done = async (id = 'c1') => progressOf((await store.loadBook(made.id)).chapters.find((c) => c.writing.id === id)!.cells);
  const his = made.charter.voices.find((v) => v.characterId === 'eladio')!.source;
  assert(his.includes('Refranes torcidos') && his.includes('Desde «Lo que vale»: Tutea a Nuria'), `The turn of his voice is not on the letter: ${his}`);
  const { ask } = fakeModel(), wait = runner.wait;
  runner.wait = async () => {};
  // ---- It fails, says so and goes on from there
  let calls = 0, broken: 'network' | 'garbage' | null = 'network';
  runner.ask = async (prompt, options) => { calls++; if (broken === 'network') throw new Error('The model is not answering.'); if (broken === 'garbage') return 'I am sorry, I cannot help with that.'; return ask(prompt, options); };
  await runner.start({ translationId: made.id, writingIds: ['c1'] }); await runner.settled();
  equal([runner.snapshot().running, runner.snapshot().error, calls, (await done()).done], [false, 'The model is not answering.', 3, 0], 'Three tries and a reason');
  broken = 'garbage';
  await runner.resume(); await runner.settled();
  assert(runner.snapshot().error && (await done()).done === 0, 'An answer without the text was taken for a translation');
  broken = null;
  let page = '';
  const plain = runner.ask;
  runner.ask = async (prompt, options) => { if (options.step === 'reading') page += prompt.user; const answer = await plain(prompt, options); return options.step === 'draft' ? answer.replace('There was no sound.', 'There was no sound, a testament to the depth of the tower.') : answer; };
  await runner.resume(); await runner.settled();
  assert(/# Worn phrases[^#]*«a testament to»/.test(page) && !/Torre|escalones|dijo/.test(page.replace(/# The author's manner[^#]*/g, '')), `The reader is not told of the worn phrase: ${page.slice(0, 600)}`);
  equal([runner.snapshot().error, (await done()).empty], [undefined, 0], 'It goes on once the model is back');
  // ---- Stopped after the draft of the second chapter's first piece: the draft stays and the rest follows later
  runner.ask = async (prompt, options) => { if (options.step === 'contrast') { runner.stop(); throw new Error('too late'); } return ask(prompt, options); };
  await runner.start({ translationId: made.id, writingIds: ['c2'] }); await runner.settled();
  const half = await done('c2');
  assert(half.done > 0 && half.empty > 0 && !runner.snapshot().running && !runner.snapshot().error, `Stopping: ${JSON.stringify(half)}`);
  runner.ask = ask;
  await runner.resume(); await runner.settled();
  equal((await done('c2')).empty, 0, 'The rest of the chapter');
  passed.push('a run that fails three times stops and says why, never takes an apology for a translation, and goes on from the last piece it saved');

  // ---- The other way round, with the dash of Spanish dialogue
  const E = 'translation-english';
  await db.projects.put({ ...(await db.projects.get(P))!, id: E, title: 'The Lighthouse' });
  await db.codexEntries.bulkPut([{ id: 'ruth', title: 'Ruth Pell' }, { id: 'tom', title: 'Tom Garrity' }].map((c) => ({ ...c, projectId: E, type: 'character', content: '', fields: {}, tags: [], relations: [], createdAt: 1, updatedAt: 1 }) as unknown as CodexEntry));
  await db.writings.put({ id: 'e1', projectId: E, title: 'The Lamp', status: 'finished', chapter: 1, tags: [], wordCount: 1, createdAt: 1, updatedAt: 1, content: '<p>Ruth Pell had kept the lamp for twenty-two years.</p><p>“You’re late,” said Ruth. “The oil is gone.”</p><p>“I walked,” Tom Garrity said. He put the 3 cans on the floor.</p>' } as unknown as Writing);
  const other = await store.createTranslation(E, { target: 'es', locale: 'es' });
  equal([other.source, other.charter.dialogue, other.terms.find((t) => t.source === 'Ruth Pell')?.rule], ['en', 'dash', 'keep'], 'Read from English');
  const said = ['La lámpara', 'Ruth Pell llevaba veintidós años cuidando la lámpara.', '—Llegas tarde —dijo Ruth—.', 'No queda aceite.', '—He venido andando —dijo Tom Garrity.', 'Dejó los 3 bidones en el suelo.'];
  runner.ask = async (_prompt, { step }) => step === 'draft' ? `<translation>${said.map((text, i) => `⟦${i + 1}⟧ ${text}`).join(' ')}</translation>` : step === 'contrast' ? '<fixes>[]</fixes>' : step === 'reading' ? '<marks>[]</marks>' : '<verdicts>[]</verdicts>';
  await runner.start({ translationId: other.id }); await runner.settled();
  const book = await store.loadBook(other.id), findings = checkBook(book).get('e1')!;
  equal([runner.snapshot().error, progressOf(book.chapters[0].cells).empty, findings.map((f) => `${f.kind}:${f.what}`)], [undefined, 0, []], 'Nothing to say about a good Spanish page');
  await store.editSegment(other.id, 'e1', book.chapters[0].cells.find((c) => c.sentence?.plain.startsWith('“You’re late'))!.segment!.id, (s) => edit.write(s, { text: '“Llegas tarde”, dijo Tom.', stage: 'author', by: 'author' }));
  const wrong = new Set(checkBook(await store.loadBook(other.id)).get('e1')!.map((f) => f.kind));
  assert(wrong.has('quotes') || wrong.has('dialogue'), `English quotes in a Spanish dialogue were not seen: ${[...wrong]}`);
  runner.ask = null; runner.wait = wait;
  passed.push('a book goes from English into Spanish with its dashes, and English quotes left in a dialogue are told');
  return passed;
}

export async function testTranslation(): Promise<string[]> {
  const passed: string[] = [];
  useLocaleStore.setState({ locale: 'es' });
  await seedStory();
  const made = await store.createTranslation(P, { target: 'en-gb', locale: 'es' });
  const row = async () => (await db.translations.get(made.id)) as Translation;
  equal([made.source, made.target, made.charter.dialogue], ['es', 'en-GB', 'single'], 'Languages');
  // ---- The letter
  assert(/Tercera persona/.test(made.charter.narrator) && /En pasado/.test(made.charter.tense), `Narrator: ${made.charter.narrator} ${made.charter.tense}`);
  const pair = made.charter.address.find((a) => a.from === 'eladio' && a.to === 'nuria');
  equal(pair?.stages.map((s) => [s.form, s.writingId]), [['usted', 'c1'], ['tu', 'c3']], 'He stops calling her usted in the last chapter');
  assert(pair!.target.includes('capítulo 3'), `Plan: ${pair!.target}`);
  equal(made.charter.address.find((a) => a.from === 'nuria' && a.to === 'eladio')?.stages.map((s) => [s.form, s.writingId]), [['usted', 'c2'], ['tu', 'c3']], 'And she answers in kind');
  assert(!made.charter.address.some((a) => a.from === 'eladio' && a.to === 'chispa'), 'What he says once, to somebody else, is not how he talks to his granddaughter');
  assert(made.charter.voices.find((v) => v.characterId === 'eladio')?.source.includes('Refranes torcidos'), 'His voice is not on the letter');
  const term = (source: string, from = made) => from.terms.find((t) => t.source === source);
  equal([term('Nuria Beltrán')?.rule, term('Nuria Beltrán')?.target, term('Torre Partida')?.rule, term('Torre Partida')?.target, term('Zurdo')?.kind, term('Chispa')?.kind, term('mus')?.kind], ['keep', 'Nuria Beltrán', 'translate', '', 'nickname', 'nickname', 'culture'], 'Words with a decision');
  assert(made.terms.some((t) => t.kind === 'phrase' && t.source.startsWith('En la Torre Partida nadie pierde dos veces')), `The refrain is missing: ${made.terms.filter((t) => t.kind === 'phrase').map((t) => t.source)}`);
  passed.push('the letter is proposed from the manuscript: narrator, tense, who says «usted» and where it changes, voices, names, nicknames and the refrain');

  await store.updateTranslation(made.id, () => ({ charter: { ...made.charter, dialogue: 'double', own: ['dialogue'] } }));
  await store.setTerm(made.id, { source: 'Torre Partida', target: 'the Parted Tower' }, { why: (a, b) => `${a} → ${b}` });
  for (const [source, target] of [['Zurdo', 'Lefty'], ['Chispa', 'Spark']]) await store.setTerm(made.id, { source, target }, { why: () => '' });
  // ---- The passes
  const { ask, calls } = fakeModel();
  runner.ask = ask;
  await runner.start({ translationId: made.id, writingIds: ['c1'] });
  await runner.settled();
  assert(!runner.snapshot().error, `The run stopped: ${runner.snapshot().error}`);
  let book = await store.loadBook(made.id), chapter = book.chapters[0];
  const segment = (start: string) => { const cell = chapter.cells.find((c) => c.sentence?.plain.startsWith(start)); assert(cell?.segment, `No sentence «${start}»`); return cell.segment; };
  const progress = progressOf(chapter.cells);
  equal([progress.empty, progress.stale, progress.gone], [0, 0, 0], 'Sentences left');
  equal(calls.filter((c) => c.step === 'draft').length > unitsOf(chapter.blocks).length, true, 'The sentence that was missing was asked for again');
  equal(segment('No se oyó nada').target, 'There was no sound.', 'The missing sentence');
  const cards = segment('Era una sala redonda');
  equal([cards.target.includes('sixteen'), cards.past?.at(-1)?.why, cards.stage], [true, 'Son dieciséis cartas, no quince.', 'read'], 'The comparison with the original');
  assert(calls.find((c) => c.step === 'contrast')!.user.includes('figures: missing dieciséis; not in the original: fifteen'), 'The comparison is not told what the rules saw');
  equal(segment('Don Eladio la miró como').target, english('Don Eladio la miró como'), 'The reading');
  equal(segment('Siguió subiendo').target, 'He went on climbing.', 'What the reader got wrong stays');
  const reader = calls.find((c) => c.step === 'reading')!;
  assert(!/Torre|escalones|dijo/.test(reader.user.split('# The page')[1]), 'The reader has seen the original');
  const joined = segment('La diputación quería vender'), buys = segment('Un hotel de Burdeos');
  equal([buys.joined, joined.target], [joined.id, 'The county wanted to sell and a hotel in Bordeaux wanted to buy.'], 'Two sentences in one');
  const doubt = segment('La Torre Partida tenía').doubts?.[0];
  equal([doubt?.kind, doubt?.options.length], ['pun', 2], 'The pun reaches the margin with its ways out');
  assert(term('anís', await row())?.target === 'anisette', 'A new word was not kept');
  const draft = calls[0].user;
  assert(draft.includes('Torre Partida → the Parted Tower') && /Eladio Quiroga to Nuria Beltrán: Distancia/.test(draft) && /Whose line it is[^\n]*\n[^\n]*Eladio Quiroga to Nuria Beltrán, formal «usted»/.test(draft) && !/: Nuria Beltrán to Eladio Quiroga, informal/.test(draft), `The brief is short:\n${draft.slice(0, 2500)}`);
  equal(checkBook(book, 'c1').get('c1')!.filter((f) => f.level === 'wrong').map((f) => `${f.kind}:${f.what}`), [], 'Nothing wrong after the passes');
  passed.push('a chapter goes through its passes: what the draft missed is asked for again, the comparison and the reading fix what is theirs, and each change keeps its reason');

  // ---- The second scene knows the first; the refrain comes back
  await runner.start({ translationId: made.id, writingIds: ['c3'] });
  await runner.settled();
  assert(calls.at(-4)!.user.length > 0 && calls.some((c) => c.step === 'draft' && c.user.includes('# The book has said this before') && c.user.includes('nobody loses twice')), 'The refrain was not shown to the translator');

  // ---- The original changes
  const c1 = (await db.writings.get('c1'))!;
  await db.writings.update('c1', { content: c1.content.replace('Una mandarina', 'Una mandarina').replace('comiéndose una mandarina', 'comiéndose una naranja'), updatedAt: 2 });
  book = await store.loadBook(made.id); chapter = book.chapters[0];
  equal(chapter.cells.filter((c) => c.state !== 'done').map((c) => [c.state, c.sentence?.plain.slice(0, 17)]), [['stale', 'En algunos tramos']], 'Only the touched sentence is old');
  runner.ask = async ({ user, system }) => { assert(system.includes('keep from the translation you are shown') && user.includes('And it read: In places it would take a finger'), 'The old translation is not shown'); const n = /⟦(\d+)⟧ TRANSLATE/.exec(user)![1]; return `<translation>⟦${n}⟧ ${english('En algunos tramos')!.replace('mandarin', 'orange')}</translation>`; };
  await runner.start({ translationId: made.id, writingIds: ['c1'], kind: 'refresh' });
  await runner.settled();
  chapter = (await store.loadBook(made.id)).chapters[0];
  const stale = segment('En algunos tramos');
  assert(stale.target.endsWith('mandarin.') && stale.offer?.text.endsWith('orange.') && stale.offer.from === 'source', 'The new version did not come as an offer');
  const kept = await store.editSegment(made.id, 'c1', stale.id, edit.keepOffer);
  chapter = (await store.loadBook(made.id)).chapters[0];
  equal([segment('En algunos tramos').target.endsWith('orange.'), chapter.cells.every((c) => c.state === 'done')], [true, true], 'Keeping it');
  await store.undoSegments(kept);
  chapter = (await store.loadBook(made.id)).chapters[0];
  equal(chapter.cells.filter((c) => c.state === 'stale').length, 1, 'Undo');
  await store.editSegment(made.id, 'c1', stale.id, edit.keepOffer);
  // A change that leaves the translation as good as it was: told, and one tap away from settled
  const again = (await db.writings.get('c1'))!, now = segment('En algunos tramos').offer!.text;
  await db.writings.update('c1', { content: again.content.replace('comiéndose una naranja', 'zampándose una naranja'), updatedAt: 3 });
  runner.ask = async ({ user }) => `<translation>⟦${/⟦(\d+)⟧ TRANSLATE/.exec(user)![1]}⟧ ${now}</translation>`;
  await runner.start({ translationId: made.id, writingIds: ['c1'], kind: 'refresh' });
  await runner.settled();
  chapter = (await store.loadBook(made.id)).chapters[0];
  const held = segment('En algunos tramos');
  equal([held.offer?.text === held.target, held.offer?.why], [true, 'El original cambió; la traducción sigue valiendo.'], 'The same version again');
  await store.editSegment(made.id, 'c1', held.id, edit.keepOffer);
  chapter = (await store.loadBook(made.id)).chapters[0];
  equal([chapter.cells.every((c) => c.state === 'done'), segment('En algunos tramos').past?.length], [true, held.past?.length], 'Settled without a new version in its past');
  passed.push('one word changed in the original offers a new version of that sentence alone, to keep, discard or undo');

  // ---- A word changes in the whole book
  const change = await store.setTerm(made.id, { source: 'Torre Partida', target: 'the Split Tower' }, { why: (a, b) => `«${a}» pasa a «${b}».` });
  book = await store.loadBook(made.id); chapter = book.chapters[0];
  const offers = book.chapters.flatMap((c) => c.cells.flatMap((x) => x.segment?.offer ? [x.segment.offer.text] : []));
  assert(change.offered === offers.length && offers.length >= 3 && offers.every((t) => t.includes('Split Tower')), `Offers: ${offers}`);
  assert(segment('La Torre Partida tenía').target.includes('Parted Tower'), 'It changed without asking');
  await store.editSegment(made.id, 'c1', segment('La Torre Partida tenía').id, edit.keepOffer);
  chapter = (await store.loadBook(made.id)).chapters[0];
  assert(segment('La Torre Partida tenía').target.startsWith('The Split Tower had'), 'Keeping one change');
  await store.editSegment(made.id, 'c1', segment('En la Torre Partida nadie').id, edit.dropOffer);
  const terms = checkBook(await store.loadBook(made.id), 'c1').get('c1')!.filter((f) => f.kind === 'term');
  equal(terms.map((f) => f.detail.term), ['Torre Partida'], 'The one that was refused is told');
  passed.push('a word changed on the list offers every sentence that uses it, and the ones left with the old one are told');

  // ---- The author writes; the machine does not touch it
  await store.editSegment(made.id, 'c1', segment('—¿Y eso qué es?').id, (s) => edit.write(s, { text: '“Meaning what?”', stage: 'author', by: 'author' }));
  await store.saveLines(made.id, 'c1', chapter.cells.filter((c) => c.sentence?.plain === '—¿Y eso qué es?').map((c) => ({ block: c.block, at: c.at, source: c.sentence!.text, text: '“What is that?”', stage: 'draft' as const })), 'model');
  chapter = (await store.loadBook(made.id)).chapters[0];
  equal(segment('—¿Y eso qué es?').target, '“Meaning what?”', 'The author\'s own sentence');
  // ---- Without a model
  const broken = (start: string, text: string) => store.editSegment(made.id, 'c1', segment(start).id, (s) => edit.write(s, { text, stage: 'author', by: 'author' }));
  await broken('Junto a cada montón', 'Junto a cada montón había una copa con un resto de anís.');
  await broken('—Porque no hay quien', '“Because nobody can put her out,” said Nuria.');
  await broken('—No toque las cartas', 'He told her not to touch them.');
  await broken('Nuria sacó el medidor', '«Nuria» took  out the measure ,');
  await broken('Restauración de la grieta', 'Repairs to the crack: here she wrote 48,000 euros.');
  const seen = new Set(checkBook(await store.loadBook(made.id), 'c1').get('c1')!.map((f) => `${f.kind}:${f.what}`));
  for (const kind of ['copied:same', 'speaker:other', 'dialogue:lost', 'quotes:guillemets', 'quotes:space', 'quotes:double-space', 'number:differs', 'length:short']) assert(seen.has(kind), `Not seen: ${kind} (${[...seen]})`);
  passed.push('what is copied, missing, given to somebody else, badly punctuated or out of length is seen without a model');
  assert(plainOf(segment('La Torre Partida tenía').target), 'end');
  return passed;
}
