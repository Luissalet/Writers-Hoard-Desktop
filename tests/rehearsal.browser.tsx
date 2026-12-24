// Rehearsing a scene over the real database and screen, with pretend actors:
// setting it up, playing it, directing it, its takes, and the way to the
// chapter.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import RehearsalView from '@/engines/writings/components/rehearsal/RehearsalView';
import { figuresOf } from '@/engines/writings/rehearsal/measure';
import { actorFile } from '@/engines/writings/rehearsal/prompts';
import { keptBeats, pathTo, turnsOf } from '@/engines/writings/rehearsal/tree';
import type { Beat } from '@/engines/writings/rehearsal/types';
import { chapterPlainText } from '@/engines/writings/proposals/chapterText';
import { getAllBackupStrategies } from '@/engines/_shared/backupRegistry';
import '@/engines/writings';
import { familyThings } from '@/services/familyMaterials';
import { familyMaterial } from '@/services/familyMaterials/material';
import { familyPreview } from '@/services/familyMaterials/preview';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { undoAuditEntry } from '@/services/aiBridge/undo';
import { duplicateProject, previewProjectDuplicate } from '@/services/projectDuplicate/service';
import { draftSetup, presentIn, readBrief } from '@/services/rehearsal/brief';
import { RehearsalModelError, setRehearsalModel } from '@/services/rehearsal/model';
import { sessionFor } from '@/services/rehearsal/session';
import { beatsOf, getRehearsal, listRehearsals, readTake, removeRehearsal, restoreRehearsal } from '@/services/rehearsal/store';
import { useLocaleStore } from '@/stores/localeStore';
import { pretendActors, SCENE_PROJECT, sceneCards, sceneChapters, sceneProject, type PretendActors } from './fixtures/pretendActors';
import '@/index.css';


function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const pause = (ms = 30) => new Promise((done) => setTimeout(done, ms));
async function until(check: () => unknown, what: string, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { let ok: unknown; await act(async () => { ok = await check(); await pause(20); }); if (ok) return; }
  throw new Error(`Timed out: ${what}. On screen: ${document.body.innerText.slice(0, 600)}`);
}
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const button = (name: string, within: ParentNode = document) => [...within.querySelectorAll<HTMLButtonElement>('button')].find((el) => el.textContent?.trim() === name || el.getAttribute('aria-label') === name);
async function press(name: string, within?: ParentNode) { const found = button(name, within); assert(found, `no button «${name}» in ${[...document.querySelectorAll('button')].map((el) => el.textContent?.trim() || el.getAttribute('aria-label')).join(' | ')}`); assert(!found.disabled, `«${name}» is off`); await act(async () => { found.click(); await pause(); }); }
async function type(field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null, value: string) {
  assert(field, `no field for «${value}»`);
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!;
  await act(async () => { set.call(field, value); field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })); await pause(); });
}

let root: Root | null = null;
const closed: string[] = [];
interface RehearsalStart { writingId: string; id: string }
function Screen({ first }: { first: RehearsalStart }) {
  const [start, setStart] = useState(first);
  return <MemoryRouter><div className="wh-pane-scroll" style={{ position: 'fixed', inset: 0, overflow: 'auto' }}><RehearsalView projectId={SCENE_PROJECT} manuscriptId="main" writings={[]} value={start.id} params={new URLSearchParams()} writingId={start.writingId} onGo={(next) => setStart({ writingId: next.writing ?? start.writingId, id: next.rehearsal })} onOpenPassage={() => undefined} onClose={(id) => closed.push(id ?? '')} /></div></MemoryRouter>;
}
async function show(start: RehearsalStart) {
  await act(async () => { root?.unmount(); await pause(); });
  const host = $('#root')!;
  root = createRoot(host);
  await act(async () => { root!.render(<Screen first={start} />); await pause(60); });
}
async function seed(actors: PretendActors) {
  document.documentElement.lang = 'es';
  useLocaleStore.setState({ locale: 'es' });
  await db.delete();
  await db.open();
  await db.projects.add(sceneProject());
  await db.codexEntries.bulkAdd(sceneCards());
  await db.writings.bulkAdd(sceneChapters());
  setRehearsalModel(async () => ({ ask: actors.ask, name: 'actores de mentira' }));
}
const current = async () => { const [row] = await listRehearsals(SCENE_PROJECT); return readTake(row.id); };

export async function testRehearsal(): Promise<string[]> {
  const out: string[] = [], actors = pretendActors({ cutAt: 12, tired: 'Julio' });
  await seed(actors);

  // Who is there and who is only talked about.
  const cards = sceneCards(), there = (text: string) => presentIn(text, cards).map(({ entry, away }) => `${entry.title.split(' ')[0]}${away ? '?' : ''}`).sort().join(' ');
  equal([
    there('Marta dejó el bolso en la silla.\n—¿Y Teo? —dijo Julio.\n—Teo está en el mercado.'), there('—Teo, baja de ahí —dijo Marta.\n—¿Y Julio?'), there('—¿Has cenado? —dijo Marta.\n—Teo no llama nunca.'), there('Marta miró a Julio. Teo cerró la puerta.'),
  ], ['Julio Marta', 'Marta Teo', 'Marta Teo?', 'Julio Marta Teo'], 'a name in the talk is not somebody in the room');
  const gone = sceneCards().map((card) => card.title.startsWith('Teo') ? { ...card, fields: { ...card.fields, Estado: 'Muerto' } } : card), chapters = sceneChapters(), open = { ...await readBrief(SCENE_PROJECT), codex: gone, writings: [chapters[0], { ...chapters[1], content: '<p>Teo se murió en marzo. Marta colgó el abrigo. Julio no se levantó.</p>' }] };
  equal(draftSetup(open, 'wr-2', {}).setup.roles.map(({ name }) => name).sort(), ['Julio', 'Marta'], 'nor somebody who has died, unless they are asked for');
  equal(draftSetup(open, 'wr-2', { characterIds: gone.map(({ id }) => id) }).setup.roles.length, gone.length, 'and then they are');

  // A book told by one of them: nobody names them in the narration, and they have been on every page.
  const html = (text: string) => text.split('\n').map((row) => `<p>${row}</p>`).join('');
  await db.writings.bulkPut([
    { ...chapters[0], content: html('El lunes arreglé el montacargas del mercado y me quedé a desayunar. Marta me esperaba en la puerta con los recibos.\n—¿Te quedas, Julio? —dijo Marta.\n—Ya veremos, que el jueves está muy lejos —dije.\nLe di a Marta las llaves del almacén. Pensé en el dinero que le debía a mi primo de Orense y no dije nada.\n—Julio, las otras también —dijo Marta.\n—Las otras las tiene el de los hielos, que no las suelta ni muerto —dije.') },
    { ...chapters[1], content: html('Metí la maleta debajo de la mesa. Marta entró en la cocina sin encender la luz.\n—¿Has cenado, Julio? —dijo Marta.\n—Algo he picado por ahí —dije.\nPensé en que Ana me había echado de casa y me quedé sentado.') },
  ]);
  const mine = await readBrief(SCENE_PROJECT), told = draftSetup(mine, 'wr-2', {}).setup, [julioFile, martaFile] = ['Julio', 'Marta'].map((name) => { const row = told.roles.find((role) => role.name === name); assert(row, `${name} is in the scene`); return { row, text: actorFile(told, row.id) }; });
  equal([mine.tellers['wr-1'], told.teller.person, told.teller.roleId], [julioFile.row.id, 'first', julioFile.row.id], 'it is known who says «I»');
  assert(julioFile.row.speech.samples.some((line) => line.includes('Ya veremos')) && julioFile.text.includes('montacargas') && julioFile.text.includes('primo de Orense') && !julioFile.text.includes('quien dice «yo»'), 'with their lines and what they have lived, thoughts included');
  assert(julioFile.row.saw.includes('Ana me había echado') && !martaFile.row.saw.includes('Ana') && martaFile.row.saw.includes('Lo cuenta Julio') && martaFile.row.saw.includes('Algo he picado por ahí'), `the rest see what they do and hear what they say: ${martaFile.row.saw}`);
  assert(martaFile.text.includes('quien cuenta y dice «yo» es Julio, no tú.') && martaFile.text.includes('las llaves del almacén.') && !martaFile.text.includes('primo de Orense') && !martaFile.text.includes('Se te pegan'), `and remember it as theirs: ${martaFile.text.slice(0, 1500)}`);
  equal(draftSetup(await readBrief(SCENE_PROJECT, undefined, { narrator: { writingId: 'wr-2', id: martaFile.row.id } }), 'wr-2', {}).setup.teller.roleId, martaFile.row.id, 'and the author has the last word');
  await db.writings.bulkPut(sceneChapters());
  out.push('told in the first person: who says «I» is found out, has lived every page and keeps their thoughts');

  // Setting it up: who is named in the opening is there already, with what each one knows.
  await show({ writingId: 'wr-2', id: 'new' });
  await until(() => $('[data-testid="rehearsal-new"] form'), 'the form');
  equal([...document.querySelectorAll('[data-testid="rehearsal-who"] header b')].map((el) => el.textContent), ['Marta', 'Julio'], 'whoever is named in the scene is there');
  assert($('[data-testid="rehearsal-new"] form > section:first-child > div')!.innerText.startsWith('Marta entró en la cocina') && !$('[data-testid="rehearsal-new"] form > section:first-child > div')!.innerText.includes('montacargas'), 'it starts at the last change of scene');
  assert(($('select[aria-label="Añadir a alguien"]') as HTMLSelectElement).innerText.includes('Teo'), 'the rest can be added');
  await press('Proponer');
  await until(() => document.querySelectorAll('[data-testid="rehearsal-who"] button[aria-pressed]').length === 6, 'three pairs each');
  await act(async () => { document.querySelectorAll<HTMLButtonElement>('[data-testid="rehearsal-who"] button[aria-pressed]')[0].click(); document.querySelectorAll<HTMLButtonElement>('[data-testid="rehearsal-who"] button[aria-pressed]')[3].click(); await pause(); });
  equal([...document.querySelectorAll<HTMLTextAreaElement>('[data-testid="rehearsal-who"] textarea')].map((el) => el.value), ['Que firme la venta esta noche', 'Que ya ha cobrado la señal', 'Quedarse a dormir sin decir por qué', 'Que Ana lo ha echado'], 'a pair fills both lines');
  out.push('setup: the cast, the opening and the place come from the book; what each one wants is offered and chosen');

  await press('Empezar');
  await until(async () => (await listRehearsals(SCENE_PROJECT)).length === 1, 'the rehearsal is kept');
  await until(async () => (await current()).path.some(({ kind }) => kind === 'cut') && sessionFor((await current()).rehearsal.id).get().phase === 'idle', 'the scene runs to its cut', 30000);
  let scene = await current();
  const turns = turnsOf(scene.path), julio = scene.rehearsal.setup.roles.find(({ name }) => name === 'Julio')!, marta = scene.rehearsal.setup.roles.find(({ name }) => name === 'Marta')!;
  assert(turns.length >= 10, `turns: ${turns.length}`);
  assert(turns.some(({ returned }) => returned?.length) && !turns.some(({ says }) => /entiendas/.test(says ?? '')), 'the counselling line went back');
  // The wall, on what was really sent.
  for (const { who, text } of actors.calls.filter(({ kind }) => kind === 'actor')) {
    const hidden = who === 'Marta' ? ['Ana lo ha echado', 'duerme en el coche', 'sin decir por qué', 'como me pregunte por Ana'] : ['cobrado la señal', 'cuatro mil euros de señal', 'esta noche. Calla', 'como no firme hoy'];
    for (const secret of hidden) assert(!text.includes(secret), `${who}'s call carries «${secret}»`);
  }
  assert(!marta.self.includes('No sabe') && !marta.self.includes('sola') && !marta.saw.includes('coche'), 'what a card says about what they do not know, or how it ends, is not theirs');
  assert(julio.self.includes('Barba: de tres días') && julio.self.includes('Técnico de ascensores') && !julio.self.includes('en el paro'), 'the card is the one of this page: what changed before is in it, what changes later is not');
  assert(marta.memory.some(({ text }) => /Cuatro mil/.test(text)) && !julio.memory.some(({ text }) => /Cuatro mil|cifra en el sobre/.test(text)), 'each one remembers what they were there for');
  equal([marta.speech.samples.includes('Son tres —dijo—. No dos.') || marta.speech.samples.some((line) => /Son tres/.test(line)), julio.speech.samples.some((line) => /Orense/.test(line))], [true, true], 'they speak as in the book');
  assert(julio.speech.exchange?.some(({ by, text }) => by === 'Teo' && /Y Ana/.test(text)) && actors.calls.some(({ who, text }) => who === 'Julio' && text.includes('Teo: «¿Y Ana?»')) && !actors.calls.some(({ who, text }) => who === 'Marta' && text.includes('Teo: «')), 'how he answers is shown to him with a talk of his own from the book');
  const figures = figuresOf(scene.rehearsal.setup, scene.path);
  equal(figures.leaks, [], 'nobody knows too much');
  assert($('article ol > li:last-child')?.innerText.includes('Corte') && button('Contarla'), 'the cut is on the page');
  out.push(`played: ${turns.length} turns on its own to the cut, ${actors.calls.filter(({ kind }) => kind === 'actor').length} calls with one file each, ${figures.returned} lines sent back`);

  // Read whole: what does not stand is said beside its turn, and nothing changes.
  await press('Tomas');
  const remarks = () => [...document.querySelectorAll<HTMLButtonElement>('[data-testid="rehearsal-takes"] button')].filter((el) => /^\d+\. /.test(el.textContent ?? ''));
  await press('Repasar la escena');
  await until(() => remarks().length === 2, 'two remarks');
  equal(turnsOf((await current()).path).map(({ says, remark }) => remark ? says : null).filter(Boolean).length, 2, 'kept with their turns');
  await act(async () => { remarks()[0].click(); await pause(); });
  assert($('[data-testid="rehearsal-turn"]')?.innerText.includes('contesta demasiado bien'), 'and it is there with the turn in hand');
  await act(async () => { $('[data-chosen] button[aria-expanded]')!.click(); await pause(); });
  out.push('reader: goes over the whole scene and points at the turns that do not stand');

  // One turn in hand: its inside, other ways, and the take following the one chosen.
  const fourth = turns[3];
  await act(async () => { $(`[data-beat="${fourth.id}"] button[aria-expanded]`)!.click(); await pause(); });
  assert($('[data-testid="rehearsal-turn"]')?.innerText.includes(fourth.inner!.kept!), 'what they kept is beside the turn');
  await press('Otras maneras');
  await until(() => $(`[data-beat="${fourth.id}"]`)?.innerText.includes('1 de 4'), 'three more ways');
  await press('La manera siguiente', $(`[data-beat="${fourth.id}"]`)!);
  await until(async () => (await getRehearsal(scene.rehearsal.id)).takes.length === 2, 'leaving the rest behind opens a take');
  scene = await current();
  equal([scene.take.name, turnsOf(scene.path).length], ['Toma 2', 4], 'the new take starts where they part');
  assert(turnsOf(pathTo(await beatsOf(scene.rehearsal.id), scene.rehearsal.takes[0].head)).length === turns.length, 'the first take is whole');
  await until(() => $('[data-testid="rehearsal-takes"]')?.innerText.includes('Se separa de Toma 1 en el turno 4'), 'where they part is said');
  out.push('takes: other ways of one turn, and going another way leaves the first take whole');

  // Directing: something happens, somebody is told something, a goal changes.
  const composer = $('[data-testid="rehearsal-composer"]')!, mode = composer.querySelector('select')!, field = composer.querySelector('input')!;
  await type(field, 'suena el telefonillo');
  await press('Meterlo');
  await type(mode, 'note');
  await type(composer.querySelectorAll('select')[1], julio.id);
  await type(field, 'se te nota que mientes');
  await press('Meterlo');
  await type(mode, 'goal');
  await type(composer.querySelectorAll('select')[1], marta.id);
  await type(field, 'que se vaya antes de las doce');
  await press('Meterlo');
  await until(async () => (await current()).path.slice(-3).map(({ kind }) => kind).join() === 'event,note,goal', 'three things thrown in');
  const before = actors.calls.length;
  await press('Un turno');
  await until(async () => turnsOf((await current()).path).length === 5, 'one more turn');
  await until(() => !button('Pausa'), 'it stops after one');
  const sent = actors.calls.slice(before).filter(({ kind }) => kind === 'actor');
  assert(sent.length >= 1 && sent.every(({ text }) => text.includes('Suena el telefonillo.')), 'everybody hears the buzzer');
  assert(sent.every(({ who, text }) => text.includes('se te nota que mientes') === (who === 'Julio') && text.includes('antes de las doce') === (who === 'Marta')), 'an ear is one ear');
  await press('Quién está');
  assert($('[data-testid^="rehearsal-role-"]')?.innerText.includes('que se vaya antes de las doce'), 'the cast says what she wants now');
  // The author plays one of them for a turn, and the other answers what was said.
  await type(mode, 'turn');
  await type(composer.querySelectorAll('select')[1], julio.id);
  await type(field, 'Que las llaves las tiene Pura (señala el patio)');
  const quiet = actors.calls.length;
  await press('Meterlo');
  await until(async () => (await current()).path.at(-1)?.says === 'Que las llaves las tiene Pura', 'a turn by hand');
  equal([(await current()).path.at(-1)?.does, (await current()).path.at(-1)?.role, actors.calls.length - quiet], ['señala el patio', julio.id, 0], 'what goes in brackets is done, and no model is asked');
  await press('Un turno');
  await until(() => !button('Pausa') && actors.calls.length > quiet, 'the other one answers');
  assert(actors.calls.slice(quiet).filter(({ kind }) => kind === 'actor').every(({ who, text }) => who === 'Marta' && text.includes('Julio: «Que las llaves las tiene Pura»')), 'she heard it');
  // What is said to everybody is heard by everybody.
  await type(mode, 'note');
  await type(composer.querySelectorAll('select')[1], '');
  await type(field, 'todo más deprisa');
  await press('Meterlo');
  await until(() => $('article ol')?.innerText.includes('A todos todo más deprisa'), 'it is on the page');
  const all = actors.calls.length;
  await act(async () => { await sessionFor(scene.rehearsal.id).play({ turns: 2 }); });
  equal([...new Set(actors.calls.slice(all).filter(({ kind, text }) => kind === 'actor' && text.includes('El autor te pide') && text.includes('Todo más deprisa.') || text.includes('todo más deprisa')).map(({ who }) => who).filter(Boolean))].sort(), ['Julio', 'Marta'], 'both of them');
  out.push('directing: an event reaches everybody, a note one ear or all of them, a new goal its owner, and the author can play a turn');

  // Mending a line teaches how that character talks; a lie is known to whoever told it.
  scene = await current();
  const last = turnsOf(scene.path).at(-1)!, session = sessionFor(scene.rehearsal.id);
  await act(async () => { await session.mend(last.id, { says: 'Que no, coño.' }); await session.lie(last.id, 'sí que la llamó'); await pause(); });
  const mark = actors.calls.length;
  await act(async () => { await session.play({ turns: 1, order: { roleId: last.role } }); });
  const own = actors.calls.slice(mark).find(({ kind }) => kind === 'actor')!;
  assert(own.text.includes('Así: «Que no, coño.»') && own.text.includes('La verdad: sí que la llamó.'), 'the correction and the lie go to their owner');
  assert(!(await (async () => { const from = actors.calls.length; await act(async () => { await session.play({ turns: 1 }); }); return actors.calls.slice(from).some(({ who, text }) => who !== own.who && /sí que la llamó/.test(text)); })()), 'and to nobody else');
  const later = draftSetup(await readBrief(SCENE_PROJECT), 'wr-2', {}).setup.roles, taught = later.find(({ id }) => id === last.role)!.speech.corrected ?? [];
  assert(taught.some(({ to }) => to === 'Que no, coño.') && later.every(({ id, speech }) => id === last.role || !speech.corrected?.some(({ to }) => to === 'Que no, coño.')), 'and it is known in the next rehearsal of this page');
  assert(!draftSetup(await readBrief(SCENE_PROJECT), 'wr-1', { characterIds: [last.role!] }).setup.roles[0].speech.corrected, 'but not in one of an earlier page');
  await act(async () => { await session.unmend(last.id); });
  equal((await beatsOf(scene.rehearsal.id)).find(({ id }) => id === last.id)?.says, last.says, 'a mended line goes back to what it was');
  out.push('mending: a corrected line is a lesson for its character alone, in this rehearsal and the next, and can be undone');

  // The best of several takes: a turn of the first one, put after one of this one.
  scene = await current();
  const wanted = turns[8], spot = turnsOf(scene.path)[4], length = scene.path.length, first = async () => pathTo(await beatsOf(scene.rehearsal.id), scene.rehearsal.takes[0].head).map(({ id }) => id).join();
  await press('Tomas');
  const whole = await first(), row = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[data-testid="rehearsal-takes"] li button[aria-pressed]')].find((el) => el.textContent?.startsWith(name))!;
  await act(async () => { row('Toma 1').click(); await pause(); });
  await until(() => $(`[data-beat="${wanted.id}"]`), 'the first take');
  await act(async () => { $(`[data-beat="${wanted.id}"] button[aria-expanded]`)!.click(); await pause(); });
  await press('Coger');
  assert($(`[data-beat="${wanted.id}"]`)?.innerText.includes('Cogida') && !button('Poner aquí detrás'), 'in hand, and not after itself');
  await act(async () => { row('Toma 2').click(); await pause(); });
  await until(() => $(`[data-beat="${spot.id}"]`), 'back at the second');
  await act(async () => { $(`[data-beat="${spot.id}"] button[aria-expanded]`)!.click(); await pause(); });
  await press('Poner aquí detrás');
  await until(async () => (await current()).path.length === length + 1, 'one turn more');
  const mixed = await current(), places = mixed.path.map(({ says, does }) => `${says}${does}`), at = scene.path.findIndex(({ id }) => id === spot.id);
  equal(places, [...scene.path.slice(0, at + 1), wanted, ...scene.path.slice(at + 1)].map(({ says, does }) => `${says}${does}`), 'right there, with the rest behind it');
  equal(await first(), whole, 'and the first take keeps it');
  // Side by side: what they share is said once, and a turn can be picked up from either.
  await press('Leer al lado: Toma 1');
  await until(() => document.querySelectorAll('[data-testid="rehearsal-compare"] section').length === 2, 'both takes');
  const two = $('[data-testid="rehearsal-compare"]')!, columns = [...two.querySelectorAll('section')].map((el) => el.querySelectorAll('li').length), keptOf = (path: Beat[], take: { out?: string[] }) => keptBeats(path, take).length, now = await current(), firstTake = now.rehearsal.takes[0];
  equal(two.querySelector('p')?.textContent, '3 turnos iguales en las dos', 'they part at the fourth');
  equal(columns, [keptOf(now.path, now.take) - 3, keptOf(pathTo(now.beats, firstTake.head), firstTake) - 3], 'the rest of each');
  await act(async () => { two.querySelectorAll<HTMLButtonElement>('section:nth-of-type(2) li button')[1].click(); await pause(); });
  assert(two.querySelector('section:nth-of-type(2) [aria-pressed=true]')?.textContent?.includes('Cogida'), 'one in hand');
  await act(async () => { two.querySelector<HTMLButtonElement>('section:nth-of-type(2) [aria-pressed=true]')!.click(); await pause(); });
  await press('Quedarme con esta', two.querySelector('section')!);
  await until(() => !$('[data-testid="rehearsal-compare"]') && $('article ol'), 'back to the scene');
  equal((await current()).take.name, 'Toma 2', 'with the one chosen');
  out.push('montage: a turn of one take goes into another, which goes on behind it, and two takes are read side by side');

  // Pages, and to the chapter.
  await press('Contarla');
  await until(() => document.querySelectorAll('[data-testid="rehearsal-paragraph"]').length >= 3, 'the pages', 20000);
  assert(document.querySelectorAll('[data-testid="rehearsal"] [role=group] button').length === 3, 'told three ways');
  const paragraphs = document.querySelectorAll('[data-testid="rehearsal-paragraph"]').length;
  await act(async () => { $('[data-testid="rehearsal-paragraph"] button')!.click(); await pause(); });
  await press('Dejar fuera');
  const asked: Array<Record<string, unknown>> = [];
  const electron = window as unknown as { electronAPI?: unknown }, real = electron.electronAPI;
  electron.electronAPI = { proposals: { call: async (request: Record<string, unknown>) => { asked.push(request); return request.op === 'open' ? { ok: true, proposal: 'p1' } : { ok: true, proposals: [] }; }, onChanged: () => () => undefined } };
  await press('Llevar al capítulo');
  await until(() => closed.length === 1, 'back at the chapter');
  electron.electronAPI = real;
  const proposal = Object.assign({}, ...asked.filter(({ op }) => op === 'open' || op === 'add')) as { uri: string; agent: string; id: string; changes: Array<{ path: string; after: string; anchor: { start: number; prefix: string } }> };
  const chapter = chapterPlainText((await db.writings.get('wr-2'))!.content);
  assert(asked.at(-1)?.op !== 'withdraw' && asked.some(({ op, id }) => op === 'ready' && id === 'p1') && proposal.uri === 'hoard://writer/writing/wr-2' && proposal.changes.length === 1 && proposal.changes[0].path === 'text', 'one proposal on the chapter');
  assert(proposal.changes[0].anchor.start === chapter.length && proposal.changes[0].after.startsWith('\n\n') && proposal.changes[0].after.trim().split('\n\n').length === paragraphs - 1, 'after the last paragraph, without the one left out');
  equal((await db.writings.get('wr-2'))!.content, sceneChapters()[1].content, 'the chapter is as it was');
  assert(!$('[data-testid="rehearsal"]')?.innerText.includes('ha cambiado'), 'the pages are those of the take');
  const kept = turnsOf((await current()).path)[1];
  await act(async () => { await session.mend(kept.id, { says: 'Otra cosa.' }); await pause(); });
  await until(() => $('[data-testid="rehearsal"]')?.innerText.includes('La toma ha cambiado desde que se contó'), 'and say so when it changes');
  await act(async () => { await session.unmend(kept.id); await pause(); });
  out.push('chapter: the pages arrive as one proposal in their place, and the text is not touched');

  const bundle = await removeRehearsal(scene.rehearsal.id);
  assert(!(await listRehearsals(SCENE_PROJECT)).length && !(await db.rehearsalBeats.count()), 'gone, beats and all');
  await restoreRehearsal(bundle);
  assert((await listRehearsals(SCENE_PROJECT)).length === 1 && (await beatsOf(scene.rehearsal.id)).length === bundle.beats.length, 'and back');

  // Somebody without a card is there with a name and a line about them.
  await show({ writingId: 'wr-2', id: 'new' });
  await until(() => $('[data-testid="rehearsal-new"] form'), 'the form');
  await type($<HTMLSelectElement>('select[aria-label="Añadir a alguien"]'), '+');
  await type($<HTMLInputElement>('[data-testid="rehearsal-who"] header input:not([type=checkbox])'), 'El camarero');
  await type([...document.querySelectorAll<HTMLTextAreaElement>('[data-testid="rehearsal-who"]')].at(-1)!.querySelector('textarea'), 'Quiere cerrar. Llama de usted a todo el mundo');
  await press('Un párrafo antes');
  assert($<HTMLInputElement>('[data-testid="rehearsal-who"] header input:not([type=checkbox])')?.value === 'El camarero', 'still there with another paragraph');
  await press('Empezar');
  await until(async () => (await current()).rehearsal.setup.roles.length === 3 && turnsOf((await current()).path).length > 0, 'it starts with the three of them');
  const guest = (await current()).rehearsal.setup;
  assert(actorFile(guest, guest.roles[2].id).startsWith('Eres el camarero. No actúas') && guest.roles[2].saw.includes('encender la luz') && !guest.roles[2].saw.includes('cuatro mil'), 'and they have seen what there was to see');
  await sessionFor((await current()).rehearsal.id).stop();
  await removeRehearsal((await current()).rehearsal.id);
  out.push('somebody without a card can be in the scene');

  // With nobody to play it, it is set up and begun by hand; the opening is read whenever there is somebody.
  await removeRehearsal(scene.rehearsal.id);
  let asleep = true;
  setRehearsalModel(async () => ({ ask: async (...call) => { if (asleep) throw new RehearsalModelError('unavailable', 'nobody'); return actors.ask(...call); }, name: 'actores de mentira' }));
  await show({ writingId: 'wr-2', id: 'new' });
  await until(() => $('[data-testid="rehearsal-new"] form'), 'the form');
  await press('Empezar');
  await until(() => $('[role="alert"]')?.innerText.includes('El modelo no contesta'), 'it says so');
  scene = await current();
  assert(!scene.rehearsal.setup.read && scene.rehearsal.setup.roles.every(({ name, saw }) => saw && (name === 'Marta' || !saw.includes('cuatro mil'))), 'nobody is told what somebody else thought');
  await sessionFor(scene.rehearsal.id).interject({ kind: 'turn', role: 'marta', says: 'Firma aquí.', does: '' });
  asleep = false;
  await act(async () => { await sessionFor(scene.rehearsal.id).play({ turns: 2 }); });
  scene = await current();
  assert(scene.rehearsal.setup.read && scene.rehearsal.setup.place && scene.rehearsal.setup.things.length > 5 && turnsOf(scene.path).length === 3 && turnsOf(scene.path)[0].says === 'Firma aquí.', 'read on the first turn there is somebody for');
  assert(scene.rehearsal.setup.roles.every(({ wants }) => wants), 'and nobody is left without something to want');
  out.push('nobody to play it: it is kept, written by hand, and read when there is');

  for (const writingId of ['', 'wr-gone']) {
    await show({ writingId, id: 'new' });
    await until(() => $('[data-testid="rehearsal-new"]')?.innerText.includes('Abre el capítulo donde pasa la escena') && $('[data-testid="rehearsal-back"]'), `it asks for a chapter («${writingId}»)`);
  }
  out.push('without a chapter it asks for one');
  await act(async () => { root?.unmount(); });
  setRehearsalModel(null);
  return out;
}

/** The same through the bridge, as an agent would: every write goes back with its receipt. */
export async function testRehearsalBridge(): Promise<string[]> {
  const out: string[] = [], actors = pretendActors({ cutAt: 10 });
  await seed(actors);
  type Reply = Record<string, unknown> & { __audit?: object };
  const run = async (tool: string, args: Record<string, unknown> = {}) => { const reply = await runBridgeTool(tool, { projectId: SCENE_PROJECT, ...args }); assert(reply.ok, `${tool}: ${reply.error}`); return reply.result as Reply; };
  const refused = async (tool: string, args: Record<string, unknown>) => { const reply = await runBridgeTool(tool, { projectId: SCENE_PROJECT, ...args }); assert(!reply.ok, `${tool} should have been refused`); return String(reply.error); };
  const undo = (tool: string, reply: Reply) => undoAuditEntry({ entry: { ...reply.__audit, tool } });

  const made = await run('wh_rehearsal_create', { writingId: 'wr-2', characters: [{ character: 'marta', wants: 'que firme', hides: 'la señal' }, { character: 'Julio' }, { character: 'Teo', away: true }] }) as Reply & { id: string; cast: Array<{ name: string; wants: string; linesFromTheBook: number; memories: number; heldBackFromCard: number }> };
  equal(made.cast.map(({ name, wants }) => [name, wants]), [['Marta', 'que firme'], ['Julio', ''], ['Teo', '']], 'the cast asked for');
  assert(made.cast[0].linesFromTheBook >= 2 && made.cast[0].memories >= 1 && made.cast[0].heldBackFromCard >= 2, 'with their lines, their memories and what is not theirs held back');
  assert((await refused('wh_rehearsal_create', { writingId: 'wr-2', characters: [{ character: 'Nadie' }] })).includes('Marta'), 'a wrong name says who there is');
  const guests = await run('wh_rehearsal_create', { writingId: 'wr-2', characters: [{ character: 'Marta' }, { character: 'El camarero', who: 'Quiere cerrar.', wants: 'que paguen' }] }) as Reply & { id: string; cast: Array<{ name: string; wants: string }> };
  equal(guests.cast.map(({ name, wants }) => [name, wants]), [['Marta', ''], ['El camarero', 'que paguen']], 'unless it says who they are');
  await run('wh_rehearsal_remove', { id: guests.id });
  const id = made.id, first = await run('wh_rehearsal_play', { id, turns: 4 }) as Reply & { played: number; turns: Array<{ id: string; who: string; says?: string }> };
  equal([first.played, new Set(first.turns.map(({ who }) => who)).has('Teo')], [4, false], 'four turns, and whoever is away does not speak');
  await run('wh_rehearsal_direct', { id, kind: 'enter', role: 'Teo', text: 'Teo abre con su llave' });
  const teo = await run('wh_rehearsal_play', { id, role: 'teo' }) as typeof first;
  equal(teo.turns.map(({ who }) => who), ['Teo'], 'the floor goes to whoever is told to speak');
  const file = await run('wh_rehearsal_get', { id, what: 'file', role: 'Julio' }) as Reply & { file: string };
  assert(file.file.includes('Orense') && !file.file.includes('señal'), 'the file is exactly what is sent, and nobody else\'s');
  await run('wh_rehearsal_direct', { id, kind: 'turn', role: 'Marta', says: 'Pura ya no vive ahí.' });
  assert(((await run('wh_rehearsal_get', { id })) as Reply & { turns: Array<{ who: string; says?: string }> }).turns.at(-1)?.says === 'Pura ya no vive ahí.', 'a turn by hand');
  const ways = await run('wh_rehearsal_retry', { id, turn: first.turns[2].id, count: 2 }) as Reply & { ways: Array<{ id: string; says?: string }> };
  equal(ways.ways.length, 2, 'two other ways');
  const moved = await run('wh_rehearsal_go', { id, turn: ways.ways[0].id }) as Reply & { take: string; turns: number };
  equal([moved.take, moved.turns], ['Toma 2', 3], 'choosing one of them opens a take');
  equal((await undo('wh_rehearsal_go', moved)).undone, true, 'and it goes back');
  let scene = await run('wh_rehearsal_get', { id, inner: true }) as Reply & { takes: unknown[]; turns: Array<{ id: string; kept?: string }>; figures: { leaks: unknown[] } };
  equal([scene.takes.length, scene.figures.leaks.length], [1, 0], 'one take again, and nobody knows too much');
  assert(scene.turns.some(({ kept }) => kept), 'thoughts are there for whoever asks');
  const long = (await run('wh_rehearsal_get', { id }) as Reply & { turns: unknown[] }).turns.length, mixed = await run('wh_rehearsal_mend', { id, turn: first.turns[0].id, bring: [ways.ways[1].id] });
  equal((await run('wh_rehearsal_get', { id }) as Reply & { turns: Array<{ says?: string }> }).turns.map(({ says }) => says).indexOf(ways.ways[1].says), 1, 'a way that was not chosen goes in after the first turn');
  equal((await undo('wh_rehearsal_mend', mixed)).undone, true, 'and out');
  equal((await run('wh_rehearsal_get', { id }) as Reply & { turns: unknown[] }).turns.length, long, 'as it was');
  await run('wh_rehearsal_play', { id });
  const over = await run('wh_rehearsal_play', { id, reread: true }) as Reply & { doNotStand: Array<{ doesNotStand: string }> };
  equal([over.played, over.doNotStand[0].doesNotStand], [0, 'contesta demasiado bien'], 'the whole scene read');
  const told = await run('wh_rehearsal_tell', { id, manners: ['told'] }) as Reply & { versions: Array<{ manner: string; paragraphs: Array<{ n: number; text: string }> }> };
  equal([told.versions.length, told.versions[0].manner], [1, 'told'], 'told one way');
  const sent = await run('wh_rehearsal_to_chapter', { id, paragraphs: [0, 1] }) as Reply & { revisionIds: string[] };
  const chapter = (await db.writings.get('wr-2'))!;
  assert(sent.revisionIds.length === 2 && sent.revisionIds.every((revision) => chapter.content.includes(revision)) && chapter.content.includes(told.versions[0].paragraphs[1].text.slice(0, 20)), 'without the desktop they are tracked insertions, one per paragraph');
  equal((await undo('wh_rehearsal_to_chapter', sent)).undone, true, 'they go back too');
  equal((await db.writings.get('wr-2'))!.content, sceneChapters()[1].content, 'and the chapter is as it was');
  out.push('bridge: set up, play, direct, retry, choose, tell and propose, each with its way back');

  // The rest of the family finds it, and reads what can be seen and heard and nothing else.
  const [thing] = await familyThings({ kinds: ['rehearsal'] }), look = await familyPreview('rehearsal', id), text = (await familyMaterial('rehearsal', id, 'text/markdown'))?.text ?? '', inside = turnsOf((await current()).path).flatMap(({ inner }) => inner?.kept ?? []);
  assert(thing.id === id && thing.project?.title === 'La casa de Baiona' && /^\d+ turnos/.test(thing.summary) && (await familyThings({ id }))[0]?.id === id, `it is one more thing of this app: ${thing.summary}`);
  assert(look && JSON.stringify(look.blocks).includes('La maleta') && text.includes('Marta entró en la cocina') && turnsOf((await current()).path).filter(({ says, unsaid }) => says && unsaid === undefined).slice(0, 5).every(({ says }) => text.includes(`—${says}`)) && look.title === 'Marta, Julio y Teo' && inside.length > 3 && inside.every((kept) => !text.includes(kept)), 'without anybody\'s thoughts');

  // It travels with the project.
  const zip = new (await import('jszip')).default(), strategy = getAllBackupStrategies().find(({ engineId }) => engineId === 'writings')!;
  await strategy.exportProject({ zip, projectId: SCENE_PROJECT, projectDir: 'p' } as never);
  const beats = await db.rehearsalBeats.count();
  await db.rehearsals.clear(); await db.rehearsalBeats.clear(); await db.writings.clear();
  await strategy.importProject({ zip, projectId: SCENE_PROJECT, projectDir: 'p' } as never);
  equal([(await listRehearsals(SCENE_PROJECT)).length, await db.rehearsalBeats.count()], [1, beats], 'the backup brings the rehearsal back whole');
  const preview = await previewProjectDuplicate({ projectId: SCENE_PROJECT }), copy = await duplicateProject({ projectId: SCENE_PROJECT, title: 'Copia', operationId: crypto.randomUUID(), expectedSourceVersion: preview.sourceVersion });
  const [twin] = await listRehearsals(copy.projectId), other = await readTake(twin.id), mine = await current();
  equal(other.path.map(({ says }) => says), mine.path.map(({ says }) => says), 'a copy of the book plays the same scene');
  assert(other.path.every((beat, k) => beat.id !== mine.path[k].id) && (await db.writings.get(other.rehearsal.writingId))?.projectId === copy.projectId && (await db.codexEntries.get(other.rehearsal.setup.roles[0].characterId!))?.projectId === copy.projectId, 'with its own turns, chapter and cards');
  out.push('project: it goes with the backup and with a copy of the book');

  const gone = await run('wh_rehearsal_remove', { id });
  assert(!(await listRehearsals(SCENE_PROJECT)).length, 'removed');
  await undo('wh_rehearsal_remove', gone);
  scene = await run('wh_rehearsal_get', { id }) as typeof scene;
  assert(scene.turns.length > 5, 'and restored');
  setRehearsalModel(null);
  return out;
}
