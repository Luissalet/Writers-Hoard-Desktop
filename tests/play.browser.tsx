// A game over the real database and screen, with a pretend model: an opening,
// a few pages by hand and by the bridge, going back, the end, and what goes
// back to the novel. `shotsPlay` leaves a picture of each step.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import { digestText } from '@/engines/play/core/digest';
import PlayEngine from '@/engines/play/components/PlayEngine';
import { Prose } from '@/engines/play/components/Prose';
import { isWriting, settled, usePlay, usePlayModel } from '@/engines/play/runner';
import { gamePages, trailTo } from '@/engines/play/store';
import { readWorld } from '@/engines/play/world';
import { learnVoice } from '@/services/prose/voice';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { setFamilyTransport } from '@/services/familyBridge/client';
import { familyMaterial } from '@/services/familyMaterials/material';
import { linesSaid } from '@/engines/play/aloud';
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
  const field = $<HTMLTextAreaElement>('[data-testid=play-game-open] form textarea'); assert(field, 'no field to write in');
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text); field.dispatchEvent(new Event('input', { bubbles: true })); await pause(); });
  await act(async () => { field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); await pause(); });
}
const game = async () => (await db.playGames.where('projectId').equals(PLAY_PROJECT).toArray()).sort((x, y) => y.updatedAt - x.updatedAt)[0];
const trail = async () => { const row = await game(); return trailTo(await gamePages(row.id), row.head); };
const ready = async (page: number) => until(async () => { const pages = await trail(); return pages.length === page && !isWriting((await game()).id) && !usePlay.getState().noting[(await game()).id]; }, `page ${page}`);

/** The world as it is by a chapter: what the story has changed of a card, and the voice its author has had worked out. */
export async function testPlayWorld(): Promise<string[]> {
  await db.delete(); await db.open();
  const ids = await seedValdehoz(), id = ids['Práxedes Olmo'];
  const plain = await readWorld(PLAY_PROJECT);
  await db.codexEntries.update(id, { traits: { changes: [{ id: 'limp', part: 'look', trait: 'Cojera', value: 'de la pierna izquierda', writingId: 'chapter-2', createdAt: 1 }] } });
  const look = async (moment?: string | null) => (await readWorld(PLAY_PROJECT, moment)).people.find((row) => row.id === id)!.look ?? '';
  assert(!(await look('chapter-1')).includes('ojera') && !(await look(null)).includes('ojera'), 'nobody limps before the chapter that tells it');
  assert((await look('chapter-2')).includes('ojera') && (await look()).includes('ojera'), 'and from then on they do');
  assert((await look()).length > 30, 'the rest of the card is still there');

  // Cards as authors fill them in: fields of their own making, somebody long dead, ideas that never became a chapter.
  const now = Date.now(), row = { projectId: PLAY_PROJECT, tags: [], createdAt: now, updatedAt: now };
  await db.codexEntries.bulkAdd([
    { ...row, id: 'keeper', type: 'character', title: 'Tomás Varela', fields: { Oficio: 'Antiguo farero', Estado: 'Muerto hace nueve años' }, content: '<p>Escribía las guardias con una g cerrada.</p>', relations: [] },
    { ...row, id: 'smith', type: 'character', title: 'Ruth Vega', fields: { occupation: 'Herrera', age: '41', backstory: 'Se fue de la capital con una deuda.', goals: 'Cobrar la reja', Oculta: 'Sabe quién la compró' }, content: '', relations: [] },
    { ...row, id: 'radio', type: 'item', title: 'La radio', fields: { Estado: 'Encendida' }, content: '<p>Alguien la ha limpiado.</p>', relations: [] },
  ] as never[]);
  await db.codexEntries.update(id, { 'fields.status': 'Muerta' });
  await db.writings.add({ ...row, id: 'loose', title: 'Ideas para el final', status: 'idea', content: '<p>El barco no se hundió: lo hundieron.</p>', wordCount: 7 } as never);
  const world = await readWorld(PLAY_PROJECT, 'chapter-2'), card = (key: string) => [...world.people, ...world.things].find((one) => one.id === key) as never as Record<string, unknown>;
  assert(card('keeper').dead === true && card('keeper').gist === 'Antiguo farero. Escribía las guardias con una g cerrada.', `the dead are dead: ${JSON.stringify(card('keeper'))}`);
  assert(card(id).dead === false && !card(id).condition, 'who still speaks in these chapters has not died yet');
  assert(card('smith').gist === 'Herrera' && card('smith').more === 'Edad: 41. Pasado: Se fue de la capital con una deuda.' && card('smith').drives === 'Quiere: Cobrar la reja' && String(card('smith').secrets) === 'Sabe quién la compró', `every field has its place: ${JSON.stringify(card('smith'))}`);
  assert(card('radio').gist === 'Alguien la ha limpiado.' && card('radio').more === 'Estado: Encendida', JSON.stringify(card('radio')));
  assert(world.asides?.[0] === 'Ideas para el final: El barco no se hundió: lo hundieron.' && digestText(world).includes('lo hundieron') && !world.chapters.some((one) => one.id === 'loose'), 'loose ideas are the author’s notes, not the novel');
  await db.codexEntries.bulkDelete(['keeper', 'smith', 'radio']); await db.writings.delete('loose'); await db.codexEntries.update(id, { 'fields.status': '' });
  await learnVoice(PLAY_PROJECT, ['chapter-1', 'chapter-2', 'chapter-3'], 'Valdehoz');
  const voiced = await readWorld(PLAY_PROJECT);
  assert(voiced.style.notes !== plain.style.notes && voiced.style.notes.length > 80 && voiced.style.sample === plain.style.sample, 'the voice worked out is the one told to the narrator');
  return [`The world is read as it is by each chapter`, `The author's own voice: ${voiced.style.notes.slice(0, 160)}`];
}

let root: Root | null = null;
export async function testPlay(): Promise<string[]> {
  const out = await testPlayWorld();
  document.documentElement.lang = 'es';
  useLocaleStore.setState({ locale: 'es' });
  await db.delete(); await db.open();
  const ids = await seedValdehoz();
  const asked = standIn();
  usePlayModel(asked);
  root = createRoot($('#root')!);
  await act(async () => { root!.render(<MemoryRouter initialEntries={[`/project/${PLAY_PROJECT}/play?hero=${ids['Nieves Cobo']}&after=chapter-3`]}><div style={{ position: 'fixed', inset: 0 }}><PlayEngine projectId={PLAY_PROJECT} /></div></MemoryRouter>); await pause(80); });

  await until(() => document.querySelectorAll('[data-testid=play-setup] select option').length > 8, 'who can be played');
  const [who, when] = [...document.querySelectorAll<HTMLSelectElement>('[data-testid=play-setup] select')].map((el) => el.value);
  assert(who === ids['Nieves Cobo'] && when === 'chapter-3', 'the address says who to be and from when');
  await press('Proponer tres comienzos');
  await until(() => document.querySelectorAll('[data-testid=play-opening]').length === 3, 'three openings');
  await press('Jugar este');
  await until(() => $('[data-testid=play-game-open]'), 'the game opens by itself');
  await ready(1);
  assert(document.querySelectorAll('[data-testid=play-choices] button').length === 3 && $('[data-testid=play-page] p'), 'a page and three ways on');
  out.push('An opening becomes a game that starts by itself');

  await write('Saco la pistola y disparo al cabo');
  await ready(2);
  assert($('[data-outcome="refused"]') && !(await trail())[1].state.things.pistola, 'what is not there cannot be used');
  await write('Voy a casa de Práxedes');
  await ready(3);
  assert($('[data-testid=play-place]')?.textContent === 'La casa de Práxedes' && $('aside')?.textContent?.includes('Práxedes Olmo'), 'the side follows where the lead is');
  // The choices on offer are thought out while the page is read.
  await until(() => { const now = asked.asked.map((row) => row.user); return trail().then((pages) => pages.at(-1)!.choices.every((choice) => now.some((user) => user.endsWith(`«${choice}»`)))); }, 'what each choice would mean is thought out beforehand');
  const before = asked.asked.filter((row) => row.name === 'play_read').length;
  await write('', '2');
  await ready(4);
  assert(asked.asked.filter((row) => row.name === 'play_read').length - before <= 3, 'and it is not thought out again when it is chosen');
  assert((await trail())[3].input === (await trail())[2].choices[1], 'a number takes that choice');
  out.push('Words and numbers play; what is not there is refused at the margin');

  // Read aloud: a voice for the narrator and another for whoever the game knows is speaking.
  const spoken: Array<{ text: string; voice: string }> = [];
  setFamilyTransport(async ({ app, tool, args = {} }) => {
    assert(app === 'boltagon', `only the voice app is asked: ${app}`);
    if (tool === 'reading_voices') return { ok: true, result: { voices: [{ id: 'narra' }, { id: 'vieja' }], engines: [{ id: 'cpu', available: true, reason: null }], formats: ['mp3'] } };
    if (tool === 'reading_cast_suggest') return { ok: true, result: { narrator: 'narra', cast: (args.characters as Array<{ id: string }>).map((row) => ({ id: row.id, voice: 'vieja', kept: false, reasons: {} })) } };
    if (tool === 'reading_prepare') { const lines = args.lines as Array<{ text: string; voice: string }>; spoken.push(...lines); return { ok: true, result: { lines: lines.map((_line, index) => ({ index, key: String(index), state: 'ready', clip: `clip-${index}` })) } }; }
    return { ok: true, result: {} };
  });
  const third = (await trail())[2];
  assert(third.act?.reactions[0]?.says && linesSaid(await game(), third)[0]?.speakerId === ids['Práxedes Olmo'], 'the game knows who says the line');
  await press('Leer en voz alta, cada uno con su voz');
  await until(() => spoken.length > 0, 'the page is sent to be spoken');
  assert(spoken.some((line) => line.voice === 'narra'), 'the narrator has a voice');
  await press('Leer en voz alta, cada uno con su voz');
  setFamilyTransport(null);
  const box = document.body.appendChild(document.createElement('div')), side = createRoot(box);
  box.style.cssText = 'position:fixed;inset:0 auto auto 0;width:300px;height:160px;overflow:auto';
  await act(async () => { side.render(<Prose text={Array.from({ length: 40 }, (_, index) => `Línea ${index}.`).join('\n')} sounding={30} />); });
  await until(() => { const [row, view] = [box.querySelector('[data-sounding]')!.getBoundingClientRect(), box.getBoundingClientRect()]; return row.top >= view.top && row.bottom <= view.bottom; }, 'what sounds is in sight');
  await act(async () => { side.unmount(); }); box.remove();
  out.push('A page is read aloud, each line by whoever says it');

  await press('Camino');
  const first = [...document.querySelectorAll<HTMLButtonElement>('[data-testid=play-path] button')][1];
  await act(async () => { first.click(); await pause(80); });
  await until(async () => (await trail()).length === 2, 'back on page two');
  const all = await gamePages((await game()).id);
  assert(all.length === 4, 'going back throws nothing away');
  const answer = await runBridgeTool('wh_play_act', { gameId: (await game()).id, does: 'Voy a la plaza' }) as { result?: { pages: number; elsewhere: unknown[]; place: { name: string } } };
  assert(answer.result?.pages === 3 && answer.result.elsewhere.length === 2 && answer.result.place.name === 'La plaza', `the bridge plays the same game: ${JSON.stringify(answer).slice(0, 200)}`);
  await until(() => $('[data-testid=play-place]')?.textContent === undefined || document.querySelectorAll('[data-testid=play-page][data-current]').length === 1, 'the screen follows');
  const spoiled = await runBridgeTool('wh_play_read', { gameId: (await game()).id }) as { result?: Record<string, unknown> };
  assert(!('author' in (spoiled.result ?? {})) && !JSON.stringify(spoiled.result).includes('escondido en el molino'), 'the player is not told what is hidden');
  out.push('Pages branch, and the bridge and the screen share the game');

  for (let page = 4; page < 60 && !(await trail()).at(-1)!.state.over; page += 1) { await act(async () => { await runBridgeTool('wh_play_act', { gameId: (await game()).id, does: 'Espero sin hacer ruido' }); await pause(5); }); }
  const row = await game();
  await act(async () => { await settled(row.id); await pause(60); });
  assert(row.status === 'over' && $('[data-testid=play-over]') && $('[data-testid=play-last] h4'), 'it ends, and says what became of them');
  out.push(`It ends (${(await trail()).length} pages)`);

  await press('Llevar a la novela');
  await until(() => $('[data-testid=play-take] article'), 'the pages chosen, on paper');
  await press('Proponer');
  // Without the desktop shell nothing can wait: it is done at once.
  await until(async () => (await trail()).some((page) => page.taken), 'everything is in its place');
  const chapter = (await db.writings.where('projectId').equals(PLAY_PROJECT).toArray()).find((item) => item.title === 'La silla caliente');
  const praxedes = await db.codexEntries.get(ids['Práxedes Olmo']), idea = (await db.notes.toArray()).find((item) => item.kind === 'idea');
  assert(chapter?.content.includes('siete rayas') && praxedes?.content.includes('botas de hombre') && idea, 'the scene, the card and the idea are in the book');
  out.push('What was played goes back to the novel');

  const text = await familyMaterial('play', row.id, 'text/markdown');
  assert(text?.text?.startsWith('# Falta una en la lista') && text.text.includes('*Voy a la plaza*'), 'the family can ask for the story');
  await act(async () => { root!.unmount(); });
  usePlayModel(null);
  return out;
}
