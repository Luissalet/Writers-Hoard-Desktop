import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import JSZip from 'jszip';
import { db } from '@/db';
import { createWriting, deleteWriting, getWriting, updateWritingAtVersion } from '@/engines/writings/operations';
import { listParallelDraftMeta } from '@/engines/writings/parallelDrafts';
import { chapterPlainText } from '@/engines/writings/proposals/chapterText';
import { ensureSnapshot } from '@/engines/writings/snapshots';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { getAllBackupStrategies, preloadArchive } from '@/engines/_shared/backupRegistry';
import '@/services/cuts/backup';
import { cutsWorker, stopCutsWorker } from '@/services/cuts/client';
import { collectPast, pastOfBook } from '@/services/cuts/collect';
import { Keeper } from '@/services/cuts/keeper';
import { chapterWithScene, readDrawer, textWithCut } from '@/services/cuts/ops';
import { CutsDB, cutsDb, forgetProject, ownerOf, sizeOf } from '@/services/cuts/store';
import { settleNow, watchCuts } from '@/services/cuts/watch';
import Drawer from '@/engines/writings/components/cuts/Drawer';
import type { CodexEntry, Project, Writing } from '@/types';
import { htmlOf, novel, seeded, wordsIn, year } from './cuts-novel';

const assert: (value: unknown, message: string) => asserts value = (value, message) => { if (!value) throw new Error(message); };
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function until<T>(read: () => Promise<T | undefined | null | false> | T | undefined | null | false, what: string, ms = 15_000): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end;) { const value = await read(); if (value) return value; await wait(60); }
  throw new Error(`Never happened: ${what}`);
}
const p = (...lines: string[]) => lines.map(line => line === '***' ? '<hr>' : `<p>${line}</p>`).join('');
const PROJECT = 'cuts-project';
const LAMP = 'La farera contaba los barcos por las noches para no contar a los muertos, y siempre le salía uno de más.', CUP = 'Inés dejó la taza junto a la ventana y no dijo nada.', DOOR = 'Cerró la puerta con dos vueltas de llave.', RAIN = 'La lluvia llevaba tres días hablando sola en los canalones.', DOG = 'El perro de los Salvat ladró hasta que alguien le tiró una bota.';
const chapter = (id: string, content: string, title = 'La marea'): Writing => ({ id, projectId: PROJECT, title, status: 'draft', content, wordCount: 10, tags: [], createdAt: 1, updatedAt: Date.now() });
/** Until the last thing written has been looked at. */
const looked = (id: string) => until(async () => { const row = await getWriting(id); return (await cutsDb().seen.get(ownerOf(PROJECT, id)))?.version === row?.updatedAt; }, `${id} is looked at`);
const save = async (id: string, content: string) => { const row = (await getWriting(id))!; return updateWritingAtVersion(id, { content, title: row.title, wordCount: 1 }, row.updatedAt); };
const call = async <T,>(tool: string, args: Record<string, unknown>): Promise<T> => { const answer = await runBridgeTool(tool, { projectId: PROJECT, ...args }); assert(answer.ok, `${tool}: ${answer.error}`); return answer.result as T; };
const newProject = () => db.projects.add({ id: PROJECT, title: 'Marea', mode: 'novelist', type: 'standalone', status: 'draft', enabledEngines: ['writings', 'codex'], engineOrder: ['writings', 'codex'], createdAt: 1, updatedAt: 1, children: [] } as unknown as Project);

export async function testCutsBrowser(): Promise<string[]> {
  const done: string[] = [];
  await db.delete(); await db.open(); await cutsDb().delete(); await cutsDb().open();
  await newProject();
  await db.codexEntries.bulkAdd([{ id: 'ines', projectId: PROJECT, type: 'character', title: 'Inés Valverde', fields: { Alias: 'la farera' }, tags: [], content: '', createdAt: 1, updatedAt: 1 }, { id: 'faro', projectId: PROJECT, type: 'location', title: 'El dique', fields: {}, tags: [], content: '', createdAt: 1, updatedAt: 1 }] as unknown as CodexEntry[]);

  const base = p(`${CUP} ${DOOR}`, LAMP, DOG, '***', RAIN);
  await createWriting(chapter('w1', base)); await createWriting(chapter('w2', p('Otro capítulo, con otra gente dentro.'), 'El notario'));
  await watchCuts();
  await until(async () => (await cutsDb().seen.count()) === 2, 'every chapter is known before anything is cut');

  await save('w1', p(`${CUP} ${DOOR}`, `${LAMP} Y una errta.`, DOG, '***', RAIN)); await wait(120);
  await save('w1', p(`${CUP} ${DOOR}`, `${LAMP} Y una errata.`, DOG, '***', RAIN)); await wait(120);
  await save('w1', p(`${CUP} ${DOOR}`, DOG, '***', RAIN)); await settleNow(PROJECT);
  let { leaves } = await readDrawer(PROJECT);
  assert(leaves.length === 1 && leaves[0].text === `${LAMP} Y una errata.` && leaves[0].kind === 'paragraph' && leaves[0].by === 'author', `one passage, whole: ${JSON.stringify(leaves.map(leaf => [leaf.kind, leaf.text]))}`);
  assert(leaves[0].before.endsWith(DOOR) && leaves[0].after.startsWith(DOG) && leaves[0].people.join() === 'ines' && leaves[0].chapter === 'La marea', `its place: ${JSON.stringify(leaves[0])}`);
  done.push('a paragraph taken out of a chapter is kept by itself, with its place and who is in it');

  await save('w2', p('Otro capítulo, con otra gente dentro.', `${LAMP} Y una errata.`)); await looked('w2'); await settleNow(PROJECT);
  ({ leaves } = await readDrawer(PROJECT));
  assert(leaves[0].returned?.writingId === 'w2', 'pasted in another chapter it is back in the book');
  await save('w1', p(`${CUP} ${DOOR}`, DOG)); await wait(200); await save('w2', p('Otro capítulo, con otra gente dentro.', `${LAMP} Y una errata.`, RAIN)); await looked('w2'); await settleNow(PROJECT);
  assert((await cutsDb().cuts.count()) === 1, 'moved from one chapter to another is not a cut');
  done.push('what comes back is known to be back, and what moves is not a cut');

  await save('w1', p(CUP, DOG)); await looked('w1');
  await call('wh_update_writing', { id: 'w1', content: CUP });
  await looked('w1'); await settleNow(PROJECT);
  ({ leaves } = await readDrawer(PROJECT));
  const dog = leaves.find(leaf => leaf.text === DOG), door = leaves.find(leaf => leaf.text === DOOR);
  assert(dog && door && dog.by === 'agent' && dog.tool === 'wh_update_writing' && door.by === 'author', `who took it out: ${JSON.stringify(leaves.map(leaf => [leaf.text, leaf.by, leaf.tool]))}`);
  done.push('it says when an agent took it out');

  // --- Agents ---------------------------------------------------------------
  const listed = await call<{ cuts: Array<{ id: string; text: string }>; total: number }>('wh_cuts_list', { person: 'farera' });
  assert(listed.cuts.some(cut => cut.text.startsWith('La farera')) && listed.cuts.some(cut => cut.text === DOOR), `found by a character, named in it or beside it: ${JSON.stringify(listed)}`);
  assert((await call<{ cuts: Array<{ text: string }> }>('wh_cuts_list', { q: 'una bota y un perro que ladraba' })).cuts[0].text === DOG, 'found by its words');
  await call('wh_cuts_update', { id: dog.id, star: true, note: 'Para el velatorio' });
  assert((await call<{ starred: boolean; note: string }>('wh_cuts_get', { id: dog.id })).note === 'Para el velatorio', 'marked and noted');
  const offered = await call<{ as: string; id: string; name: string }>('wh_cuts_bring_back', { id: door.id });
  const [draft] = await listParallelDraftMeta(PROJECT, 'w1');
  assert(offered.as === 'draft' && draft.id === offered.id && chapterPlainText((await db.writingSnapshots.get(draft.id))!.content) === `${CUP} ${DOOR}` && chapterPlainText((await getWriting('w1'))!.content) === CUP, 'brought back beside its neighbour, without touching the chapter');
  const begun = await call<{ id: string; title: string }>('wh_cuts_begin', { ids: [dog.id] });
  assert((await getWriting(begun.id))?.status === 'idea' && chapterPlainText((await getWriting(begun.id))!.content) === DOG && begun.title.startsWith('El perro de los Salvat'), 'something new begins with it');
  done.push('agents browse, search, mark, bring back as an offer and begin something new');
  assert(textWithCut(`${CUP}\n\n${RAIN}`, { ...door, kind: 'paragraph' }) === `${CUP}\n\n${DOOR}\n\n${RAIN}`, 'a paragraph goes back as a paragraph');
  assert(textWithCut(`${CUP}\n\n${RAIN}`, { ...door, kind: 'sentence', own: 1 }) === `${CUP}\n\n${DOOR}\n\n${RAIN}`, 'a paragraph of one short sentence goes back as a paragraph');

  // --- Drafts ---------------------------------------------------------------
  const random = seeded(77), [book] = novel(random, 1800, 1), start = Date.UTC(2026, 1, 1), DAY = 86_400_000;
  book.splice(1);
  await createWriting({ ...chapter('w3', htmlOf(book), 'El velatorio'), updatedAt: start });
  await cutsWorker.look({ projectId: PROJECT, writingId: 'w3', title: 'El velatorio', html: htmlOf(book), at: start, version: start });
  const line = book[0][5][0], changed = line.replace(/^\S+ \S+/, 'Nadie más');
  const steps: Array<() => void> = [() => book[0].splice(0, 2), () => { const own = book[0].find(lines => lines[0] === line)!; own[0] = changed; }, () => book[0].splice(-3, 3, ['Y así acabó todo, con el agua por las rodillas y la llave en el bolsillo.']), () => { book[0].push(['Una línea más al final, que no cambia nada de lo dicho.']); }];
  let at = start; for (const step of steps) { step(); at += 9 * DAY; await cutsWorker.look({ projectId: PROJECT, writingId: 'w3', title: 'El velatorio', html: htmlOf(book), at, version: at }); }
  await db.writings.update('w3', { content: htmlOf(book), updatedAt: at + DAY }); await looked('w3');
  const drafts = await call<{ drafts: Array<{ draft: string; changedFromTheOneBefore?: { es: string } }> }>('wh_scene_drafts', { writingId: 'w3' });
  assert(drafts.drafts.length === 3 && drafts.drafts[0].draft === 'now' && drafts.drafts.every((row, index) => index === 2 || !!row.changedFromTheOneBefore?.es), `only the drafts that matter: ${JSON.stringify(drafts.drafts)}`);
  const first = drafts.drafts[2].draft, compared = await call<{ changes: Array<{ id: string; op: string }>; summary: { es: string } }>('wh_scene_draft_get', { writingId: 'w3', draft: first, against: 'now' });
  assert(compared.changes.length >= 3, `what changed: ${compared.summary.es}`);
  const history = await call<{ readings: Array<{ text: string }> }>('wh_sentence_history', { writingId: 'w3', sentence: changed });
  assert(history.readings.length === 2 && history.readings[1].text === line, `how a sentence got here: ${JSON.stringify(history.readings)}`);
  const last = compared.changes[compared.changes.length - 1].id, mix = await call<{ as: string; id: string }>('wh_scene_mix', { writingId: 'w3', first, second: 'now', from: last });
  const mixed = chapterPlainText((await db.writingSnapshots.get(mix.id))!.content), opening = (await call<{ text: string }>('wh_scene_draft_get', { writingId: 'w3', draft: first })).text.split('\n\n')[0];
  assert(mixed.startsWith(opening) && !chapterPlainText(htmlOf(book)).startsWith(opening) && mixed.includes('Una línea más al final'), 'the opening of one and the ending of the other');
  done.push('the drafts of a scene: the ones that matter, compared, traced and mixed');
  const two = p('Uno de la primera.', '***', 'Una <em>cursiva</em> de la segunda.', 'Dos de la segunda.', '***', 'Tres.'), swapped = chapterWithScene(two, 1, ['Una cursiva de la segunda.', 'Cambiada.'])!;
  assert(swapped.html.includes('<em>cursiva</em>') && swapped.text === 'Uno de la primera.\n\nUna cursiva de la segunda.\n\nCambiada.\n\nTres.' && (swapped.html.match(/<hr/g) ?? []).length === 2, `a scene changes and the rest stays: ${swapped.html}`);

  // --- Before the drawer ------------------------------------------------------
  await createWriting(chapter('w4', p(CUP), 'Lo de antes'));
  await db.writingSnapshots.clear();
  await db.documentHistory.where('projectId').equals(PROJECT).delete();
  const old = 'Nadie supo nunca de quién era el violín que apareció en la playa el día de la boda.';
  for (const [content, when] of [[p(CUP, old), 1], [p(CUP, old, RAIN), 2], [p(CUP, `${old} Ni falta que hacía.`, RAIN), 3]] as const) { const kept = await ensureSnapshot({ id: 'w4', projectId: PROJECT, title: 'Lo de antes', content }, 'manual'); assert(kept.status === 'created', 'a version'); await db.writingSnapshots.update(kept.snapshotId, { createdAt: start + when * DAY }); }
  const before = await cutsDb().cuts.count(), past = await pastOfBook(PROJECT);
  assert(past.versions >= 3 && past.chapters.some(row => row.writingId === 'w4'), `what there is to read: ${JSON.stringify(past)}`);
  assert((await cutsDb().cuts.count()) === before, 'counting it reads nothing into the drawer');
  await collectPast(PROJECT);
  const rescued = (await readDrawer(PROJECT)).leaves.filter(leaf => leaf.origin === 'history');
  assert(rescued.some(leaf => leaf.text === `${old} Ni falta que hacía.`) && !rescued.some(leaf => leaf.text === RAIN), `rescued from the versions; what is in another chapter today is not: ${JSON.stringify(rescued.map(leaf => leaf.text))}`);
  const size = await cutsDb().cuts.count(); await collectPast(PROJECT); assert((await cutsDb().cuts.count()) === size, 'reading them again adds nothing');
  done.push('what was cut before the drawer existed is rescued from saved versions');

  // --- Backups --------------------------------------------------------------
  const zip = new JSZip(), strategy = getAllBackupStrategies().find(row => row.engineId === 'cuts')!;
  await strategy.exportProject({ zip, projectId: PROJECT, projectDir: 'projects/x' });
  const counts = async () => [await cutsDb().cuts.count(), await cutsDb().turns.count(), await cutsDb().drafts.count(), await cutsDb().bodies.count()].join();
  const whole = await counts(); await forgetProject(cutsDb(), PROJECT); assert((await counts()) === '0,0,0,0', 'forgotten');
  const archive = await JSZip.loadAsync(await zip.generateAsync({ type: 'arraybuffer' })); await preloadArchive(archive);
  await db.transaction('rw', db.tables, async () => { await strategy.importProject({ zip: archive, projectId: PROJECT, projectDir: 'projects/x' }); });
  await until(async () => (await counts()) === whole, 'the drawer is back with its book'); await cutsWorker.forget();
  done.push('the drawer goes into the backup of its book and comes back with it');

  // --- On screen --------------------------------------------------------------
  const host = document.createElement('div'); document.body.append(host); const root: Root = createRoot(host);
  const show = (node: React.ReactNode) => act(async () => { root.render(<MemoryRouter>{node}</MemoryRouter>); await wait(50); });
  const press = (element: Element | null | undefined) => act(async () => { assert(element, 'the button is there'); (element as HTMLElement).click(); await wait(80); });
  let opened = '';
  await show(<Drawer projectId={PROJECT} onOpen={id => { opened = id; }} />);
  const see = <T,>(read: () => T | null | undefined | false, what: string) => until(async () => { let value: T | null | undefined | false; await act(async () => { await wait(20); value = read(); }); return value; }, what);
  const drawer = await see(() => host.querySelector('[data-testid="cut-leaf"]')?.closest('section'), 'the drawer shows its passages');
  const button = (text: string) => [...document.querySelectorAll('button')].find(item => item.textContent?.trim().startsWith(text)), many = () => drawer.querySelectorAll('[data-testid="cut-leaf"]').length;
  const people = [...drawer.querySelectorAll('select')].find(select => /Inés Valverde/.test(select.textContent ?? ''))!, all = many();
  const choose = (value: string) => act(async () => { people.value = value; people.dispatchEvent(new Event('change', { bubbles: true })); await wait(80); });
  await choose([...people.options].find(option => option.text.startsWith('Inés Valverde'))!.value); assert(many() >= 1 && many() < all, 'by character');
  await choose(''); await press(drawer.querySelector(`[data-cut="${dog.id}"] button`)); await press(button('Empezar algo') ?? button('Start something'));
  await see(() => opened, 'it opens what has just begun');
  await act(async () => { root.unmount(); }); host.remove();
  done.push('the drawer works with what is there');

  // --- Deleted chapter, and a drawer that breaks -------------------------------
  await deleteWriting('w4');
  await cutsWorker.look({ projectId: PROJECT, writingId: 'w4', title: '', html: '', at: Date.now(), version: 0, deleted: true });
  assert((await cutsDb().watches.get(ownerOf(PROJECT, 'w4'))) === undefined, 'a deleted chapter is no longer watched');
  stopCutsWorker(); const real = globalThis.Worker; globalThis.Worker = class { constructor() { throw new Error('no thread today'); } } as unknown as typeof Worker;
  for (let i = 0; i < 8; i++) { await save('w1', p(CUP, `Línea ${i}.`)); await wait(120); }
  await wait(1500); assert((await getWriting('w1'))!.content.includes('Línea 7.'), 'with the drawer broken the chapter is saved just the same');
  globalThis.Worker = real;
  done.push('writing goes on when the drawer fails');
  return done;
}

/** What it costs: a novel of thirty thousand words and a year of work on it. Run by hand. */
export async function measureCuts(): Promise<string[]> {
  const out: string[] = [], store = new CutsDB('WriterCutsYear'); await store.delete(); await store.open();
  const keeper = new Keeper(store), random = seeded(2112), book = novel(random, 30_000, 12);
  const first = wordsIn(book); let saves = 0; const began = performance.now();
  await year(random, book, 240, async ({ chapter: n, html, at, by }) => { saves++; await keeper.look({ projectId: 'y', writingId: `c${n}`, title: `Capítulo ${n + 1}`, html, at, version: at, by }); });
  await keeper.settleBook('y', Date.UTC(2027, 3, 1)); keeper.forget();
  const spent = performance.now() - began, sizes = await sizeOf(store, 'y'), total = Object.values(sizes).reduce((sum, row) => sum + row.bytes, 0);
  out.push(`${first} words at first, ${wordsIn(book)} at the end; ${saves} saves, ${(spent / saves).toFixed(1)} ms each in the drawer's thread`);
  out.push(`it takes ${(total / 1024).toFixed(0)} KB: ${Object.entries(sizes).filter(([, row]) => row.rows).map(([name, row]) => `${name} ${row.rows} in ${(row.bytes / 1024).toFixed(0)} KB`).join(', ')}`);

  // Does a save notice? The same saves, with nobody watching and with the drawer at work.
  await db.delete(); await db.open(); await cutsDb().delete(); await cutsDb().open(); await newProject();
  const long = [novel(seeded(5), 6000, 1)[0].flat()]; await createWriting(chapter('w', htmlOf(long)));
  let worst = 0, alive = true; const beat = () => { const then = performance.now(); setTimeout(() => { worst = Math.max(worst, performance.now() - then - 16); if (alive) beat(); }, 16); };
  const run = async (label: string) => {
    const times: number[] = []; worst = 0; alive = true; beat();
    for (let i = 0; i < 60; i++) { const n = i % long[0].length; if (i % 7 === 3) long[0].splice(n, 1); else long[0][n] = [...long[0][n], `Y otra frase más, la número ${i}, que nadie había pedido.`]; const then = performance.now(); await save('w', htmlOf(long)); times.push(performance.now() - then); await wait(150); }
    alive = false; await wait(40); times.sort((a, b) => a - b);
    out.push(`${label}: a save takes ${times[30].toFixed(1)} ms (95 %: ${times[56].toFixed(1)}), the window was never held more than ${worst.toFixed(0)} ms`);
  };
  await run('nobody watching'); await watchCuts(); await wait(1500); await run('with the drawer'); await wait(2500); await settleNow(PROJECT);
  out.push(`${await cutsDb().cuts.count()} passages kept meanwhile; the history of the same chapter took ${await db.documentHistory.count()} copies of it`);
  return out;
}
