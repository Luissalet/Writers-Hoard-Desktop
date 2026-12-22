// A game over the real database and screen, with a pretend model: an opening,
// a few pages by hand and by the bridge, going back, the end, and what goes
// back to the novel. `shotsPlay` leaves a picture of each step.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import PlayEngine from '@/engines/play/components/PlayEngine';
import { isWriting, settled, usePlay, usePlayModel } from '@/engines/play/runner';
import { gamePages, trailTo } from '@/engines/play/store';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { familyMaterial } from '@/services/familyMaterials/material';
import { useLocaleStore } from '@/stores/localeStore';
import { standIn } from './fixtures/play/standIn';
import { PLAY_PROJECT, seedValdehoz } from './fixtures/play/valdehozSeed';
import '@/index.css';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const pause = (ms = 30) => new Promise((done) => setTimeout(done, ms));
async function until(check: () => unknown, what: string, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { let ok: unknown; await act(async () => { ok = await check(); await pause(20); }); if (ok) return; }
  throw new Error(`Timed out: ${what}. On screen: ${document.body.innerText.slice(0, 500)}`);
}
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const button = (name: string, within: ParentNode = document) => [...within.querySelectorAll<HTMLButtonElement>('button')].find((el) => el.textContent?.trim() === name || el.getAttribute('aria-label') === name);
async function press(name: string, within?: ParentNode) { const found = button(name, within); assert(found, `no button «${name}»`); await act(async () => { found.click(); await pause(); }); }
async function write(text: string, key = 'Enter') {
  const field = $<HTMLTextAreaElement>('.wp-line textarea'); assert(field, 'no field to write in');
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text); field.dispatchEvent(new Event('input', { bubbles: true })); await pause(); });
  await act(async () => { field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); await pause(); });
}
const game = async () => (await db.playGames.where('projectId').equals(PLAY_PROJECT).toArray()).sort((x, y) => y.updatedAt - x.updatedAt)[0];
const trail = async () => { const row = await game(); return trailTo(await gamePages(row.id), row.head); };
const ready = async (page: number) => until(async () => { const pages = await trail(); return pages.length === page && !isWriting((await game()).id) && !usePlay.getState().noting[(await game()).id]; }, `page ${page}`);

let root: Root | null = null;
export async function testPlay(): Promise<string[]> {
  const out: string[] = [];
  document.documentElement.lang = 'es'; document.documentElement.dataset.hoardApp = 'writer'; document.body.classList.add('h');
  useLocaleStore.setState({ locale: 'es' });
  await db.delete(); await db.open();
  const ids = await seedValdehoz();
  usePlayModel(standIn());
  root = createRoot($('#root')!);
  await act(async () => { root!.render(<MemoryRouter initialEntries={[`/project/${PLAY_PROJECT}/play?hero=${ids['Nieves Cobo']}&after=chapter-3`]}><div style={{ position: 'fixed', inset: 0 }}><PlayEngine projectId={PLAY_PROJECT} /></div></MemoryRouter>); await pause(80); });

  await until(() => document.querySelectorAll('.wp-form select option').length > 8, 'who can be played');
  const [who, when] = [...document.querySelectorAll<HTMLSelectElement>('.wp-form select')].map((el) => el.value);
  assert(who === ids['Nieves Cobo'] && when === 'chapter-3', 'the address says who to be and from when');
  await press('Proponer tres comienzos');
  await until(() => document.querySelectorAll('.wp-opening').length === 3, 'three openings');
  await press('Jugar este');
  await until(() => $('.wp-game'), 'the game opens by itself');
  await ready(1);
  assert(document.querySelectorAll('.wp-choices .h-fila').length === 3 && $('.wp-text p'), 'a page and three ways on');
  out.push('An opening becomes a game that starts by itself');

  await write('Saco la pistola y disparo al cabo');
  await ready(2);
  assert($('.wp-outcome[data-outcome="refused"]') && !(await trail())[1].state.things.pistola, 'what is not there cannot be used');
  await write('Voy a casa de Práxedes');
  await ready(3);
  assert($('.wp-place')?.textContent === 'La casa de Práxedes' && $('.wp-side')?.textContent?.includes('Práxedes Olmo'), 'the side follows where the lead is');
  await write('', '2');
  await ready(4);
  assert((await trail())[3].input === (await trail())[2].choices[1], 'a number takes that choice');
  out.push('Words and numbers play; what is not there is refused at the margin');

  await press('Camino');
  const first = [...document.querySelectorAll<HTMLButtonElement>('.wp-path .h-fila')][1];
  await act(async () => { first.click(); await pause(80); });
  await until(async () => (await trail()).length === 2, 'back on page two');
  const all = await gamePages((await game()).id);
  assert(all.length === 4, 'going back throws nothing away');
  const answer = await runBridgeTool('wh_play_act', { gameId: (await game()).id, does: 'Voy a la plaza' }) as { result?: { pages: number; elsewhere: unknown[]; place: { name: string } } };
  assert(answer.result?.pages === 3 && answer.result.elsewhere.length === 2 && answer.result.place.name === 'La plaza', `the bridge plays the same game: ${JSON.stringify(answer).slice(0, 200)}`);
  await until(() => $('.wp-place')?.textContent === undefined || document.querySelectorAll('.wp-row[data-current]').length === 1, 'the screen follows');
  const spoiled = await runBridgeTool('wh_play_read', { gameId: (await game()).id }) as { result?: Record<string, unknown> };
  assert(!('author' in (spoiled.result ?? {})) && !JSON.stringify(spoiled.result).includes('escondido en el molino'), 'the player is not told what is hidden');
  out.push('Pages branch, and the bridge and the screen share the game');

  for (let page = 4; page < 60 && !(await trail()).at(-1)!.state.over; page += 1) { await act(async () => { await runBridgeTool('wh_play_act', { gameId: (await game()).id, does: 'Espero sin hacer ruido' }); await pause(5); }); }
  const row = await game();
  await act(async () => { await settled(row.id); await pause(60); });
  assert(row.status === 'over' && $('.wp-over') && $('.wp-last dl, .wp-last h3'), 'it ends, and says what became of them');
  out.push(`It ends (${(await trail()).length} pages)`);

  await press('Llevar a la novela', $('.wp-over')!);
  await until(() => $('.wp-take .wp-paper'), 'the pages chosen, on paper');
  await press('Proponer');
  // Without the desktop shell nothing can wait: it is done at once.
  await until(async () => (await db.writings.where('projectId').equals(PLAY_PROJECT).count()) === 4, 'a chapter of its own');
  const chapter = (await db.writings.where('projectId').equals(PLAY_PROJECT).toArray()).find((item) => item.title === 'La silla caliente');
  const praxedes = await db.codexEntries.get(ids['Práxedes Olmo']), idea = (await db.notes.toArray()).find((item) => item.kind === 'idea');
  assert(chapter?.content.includes('siete rayas') && praxedes?.content.includes('botas de hombre') && idea, 'the scene, the card and the idea are in the book');
  assert((await trail()).some((page) => page.taken), 'the pages remember it');
  out.push('What was played goes back to the novel');

  const text = await familyMaterial('play', row.id, 'text/markdown');
  assert(text?.text?.startsWith('# Falta una en la lista') && text.text.includes('*Voy a la plaza*'), 'the family can ask for the story');
  await act(async () => { root!.unmount(); });
  usePlayModel(null);
  return out;
}
