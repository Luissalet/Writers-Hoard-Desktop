// Readers who have not read the end, in the real screen: they are proposed, they
// read a novel with its faults put there on purpose, what happened to them shows
// on the text, one of them is asked, a scene changes and they read it again.
import { pretendModel } from './fixtures/pretendModel';
import { act, StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import { deleteProject } from '@/db/operations';
import BetaReadingEngine from '@/engines/beta-reading/components/BetaReadingEngine';
import { ToastHost } from '@/components/common/toast';
import { useReadersRun } from '@/services/readers/session';
import { useLocaleStore } from '@/stores/localeStore';
import { mendedAgua, novelHtml, readersNovel } from './fixtures/readersNovel';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const pause = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
const one = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];

async function mounted(P: string) {
  const host = document.getElementById('root');
  assert(host, 'Missing root');
  Object.assign(document.documentElement.style, { height: '100%' });
  Object.assign(document.body.style, { height: '100%', margin: '0' });
  host.style.height = '100vh';
  useLocaleStore.setState({ locale: 'es' });
  const now = Date.now(), engines = ['writings', 'beta-reading'];
  await db.projects.add({ id: P, title: 'Valdehielo', mode: 'novelist', type: 'standalone', color: '#000', description: '', genres: ['Mystery'], status: 'draft', enabledEngines: engines, engineOrder: engines, createdAt: now, updatedAt: now });
  await db.writings.bulkAdd(readersNovel.map((chapter, i) => ({ id: `${P}-${i + 1}`, projectId: P, title: chapter.title, status: 'draft' as const, content: novelHtml(chapter), wordCount: 500, chapter: i + 1, tags: [], createdAt: now + i, updatedAt: now + i })));
  let root: Root | null = null;
  const render = async (element: ReactNode) => { await act(async () => { root ??= createRoot(host); root.render(<StrictMode><MemoryRouter><ToastHost />{element}</MemoryRouter></StrictMode>); await pause(80); }); await act(async () => { await pause(150); }); };
  const click = async (target: Element | null | undefined, label: string) => { assert(target, `Missing ${label}`); await act(async () => { target.dispatchEvent(new MouseEvent('click', { bubbles: true })); await pause(120); }); };
  const until = async (what: string, test: () => boolean, ms = 90_000) => { const end = Date.now() + ms; while (Date.now() < end) { if (test()) return; await act(async () => { await pause(50); }); } throw new Error(`Timed out waiting for ${what}: ${document.body.innerText.slice(0, 600)} ${JSON.stringify(useReadersRun.getState().runs)} ${pretendModel.calls}`); };
  await render(<BetaReadingEngine projectId={P} />);
  await click(document.querySelector('[data-testid="beta-tab-reading"]'), 'reading tab');
  return { render, click, until, end: async () => { await act(async () => { root?.unmount(); await pause(20); }); } };
}
const type = async (input: HTMLInputElement, value: string) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); await pause(40); }); };

/** The room with the whole novel read, left open to look at it. */
export async function openReadersRoom(): Promise<string[]> {
  const page = await mounted('readers-room');
  await page.until('the empty room', () => Boolean(one('readers-propose')));
  await page.click(one('readers-propose'), 'propose');
  await page.until('five readers', () => all('readers-row').length === 5);
  await page.click(one('beta-tab-reading'), 'reading tab');
  await page.click(one('readers-start'), 'start');
  await page.until('the whole novel read', () => Boolean(one('readers-curve')) && !one('readers-progress') && all('readers-finding').length > 3);
  return ['open'];
}

export async function testReaders(): Promise<string[]> {
  const P = `readers-${Date.now()}`, passed: string[] = [];
  const page = await mounted(P);
  try {
    await page.until('the empty room', () => Boolean(one('readers-propose')));
    await page.click(one('readers-propose'), 'propose');
    await page.until('five readers', () => all('readers-row').length === 5);
    assert(all('readers-row').some((row) => row.textContent?.includes('Julián')), 'a mystery is read by somebody who follows clues');
    passed.push('five readers are proposed for the genre and can be edited');

    const memory = one('readers-memory') as HTMLInputElement;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(memory, '2'); memory.dispatchEvent(new Event('input', { bubbles: true })); await pause(150); });
    assert((await db.betaReaders.where({ projectId: P }).toArray()).some((reader) => reader.memory === 2 && reader.name === all('readers-row')[0].querySelector('b')!.textContent), 'the slider is saved');
    await page.click(one('readers-remove'), 'remove');
    await page.until('four readers', () => all('readers-row').length === 4);
    await page.click(one('readers-undo-remove'), 'undo');
    await page.until('five again', () => all('readers-row').length === 5);
    passed.push('a reader is edited, taken out and brought back');

    pretendModel.on = false;
    await page.click(one('beta-tab-reading'), 'reading tab');
    await page.click(one('readers-start'), 'start');
    await page.until('the model being off', () => Boolean(one('readers-no-model')));
    assert(!(await db.betaReadings.where({ projectId: P }).count()), 'nothing is written with the model off');
    pretendModel.on = true;
    pretendModel.calls = 0;
    await page.click(one('readers-no-model')!.querySelector('button:last-child'), 'carry on');
    await page.until('the whole novel read', () => Boolean(one('readers-curve')) && !one('readers-progress') && !one('readers-start'));
    assert((await db.betaReadings.where({ projectId: P }).count()) === 55 && pretendModel.calls === 55, 'eleven scenes by five readers, once each');
    passed.push('with the model off it says so and goes on later; the novel is read once by each');

    const kinds = all('readers-finding').map((row) => row.dataset.kind);
    for (const kind of ['lost', 'twist', 'open', 'mixed', 'skipped', 'split']) assert(kinds.includes(kind), `missing ${kind} in ${kinds.join()}`);
    const open = all('readers-finding').find((row) => row.dataset.kind === 'open')!;
    assert(/maleta azul/.test(open.textContent ?? ''), `the blue suitcase: ${open.textContent}`);
    await page.click(all('readers-finding').find((row) => row.dataset.kind === 'twist'), 'twist');
    assert(all('readers-clue').length >= 1 && /cajón/.test(all('readers-clue')[0].textContent ?? ''), 'the turn shows its clue');
    await page.click(all('readers-clue')[0], 'clue');
    await page.until('the clue on the page', () => [...document.querySelectorAll('[data-notes].decoration-accent-gold')].some((mark) => mark.textContent?.includes('Abrió el primer cajón')));
    passed.push('what happened to them is listed and leads to the exact words');

    await page.until('notes in the margin', () => all('readers-note').length > 3);
    const notes = all('readers-note').filter((note) => note.getClientRects().length).map((note) => note.getBoundingClientRect()).sort((a, b) => a.top - b.top);
    assert(notes.every((box, i) => i === 0 || box.top >= notes[i - 1].top), 'notes in order');
    const suspicious = all('readers-note').find((note) => /no es la señora de la casa/.test(note.textContent ?? ''));
    await page.click(suspicious, 'note');
    assert(one('readers-head'), 'the note opens its reader');
    await type(one('readers-question') as HTMLInputElement, '¿Por qué no te fías de quien abrió el cajón?');
    await page.click(one('readers-ask'), 'ask');
    await act(async () => { one('readers-question')!.closest('form')!.requestSubmit(); await pause(100); });
    await page.until('an answer', () => all('readers-talk').length > 0);
    const asked = pretendModel.requests.at(-1)!.messages.map(({ content }) => content).join('\n');
    assert(asked.includes('cajón') && !/camelia|1979|lunar/.test(asked), 'they are asked with what they had read and nothing else');
    passed.push('a reader is asked and answers from the page they were on');
    await page.click(one('readers-head')!.querySelector('header button'), 'close the reader');
    await page.until('the list again', () => Boolean(one('readers-findings')));

    const before = all('readers-finding').length;
    await page.click(all('readers-finding').find((row) => row.dataset.kind === 'open'), 'open finding');
    await page.click(one('readers-dismiss'), 'dismiss');
    await page.until('one less', () => all('readers-finding').length === before - 1);
    await page.click(one('readers-undo-dismiss'), 'undo dismiss');
    await page.until('back', () => all('readers-finding').length === before);
    passed.push('something left so on purpose is put away and can come back');

    pretendModel.calls = 0;
    const agua = `${P}-4`;
    await act(async () => { await db.writings.update(agua, { content: novelHtml({ title: '', scenes: [mendedAgua, readersNovel[3].scenes[1]] }), updatedAt: Date.now() }); await pause(300); });
    await page.until('the offer to read it again', () => Boolean(one('readers-reread')));
    const calls: Array<[string, unknown]> = [], realFetch = window.fetch;
    window.fetch = async (url, init) => {
      if (!String(url).startsWith('/api/family/hub/')) return realFetch(url, init);
      calls.push([String(url).slice('/api/family/hub'.length), init?.body ? JSON.parse(String(init.body)) : null]);
      return new Response(JSON.stringify(String(url).includes('/routes') ? { ok: true, routes: [{ id: 'writer/project>document/pdf' }, { id: 'writer/project>@>writer:beta-readers' }] } : { ok: true, mark: { id: 'm1' }, next: { start: '01:30' } }), { headers: { 'Content-Type': 'application/json' } });
    };
    try {
      await page.click(one('readers-tonight'), 'tonight');
      await page.until('left for the night', () => Boolean(one('readers-tonight-on')));
      const queued = calls.find(([url]) => url === '/api/night/queue')?.[1] as { uri?: string; convert?: { route?: string; args?: { manuscriptId?: string } } };
      assert(queued?.uri === `hoard://writer/project/${P}` && queued.convert?.route?.endsWith('writer:beta-readers') && queued.convert.args?.manuscriptId === 'main', JSON.stringify(queued));
      await page.click(one('readers-tonight'), 'not tonight');
      await page.until('taken back', () => !one('readers-tonight-on'));
      assert(calls.some(([url]) => url === '/api/night/queue/m1/remove'), 'the mark is taken off the Hub');
    } finally { window.fetch = realFetch; }
    passed.push('it is left for the night and taken back');
    await page.click(one('readers-reread'), 'reread');
    await page.until('the change', () => all('readers-change').length === 1 && !one('readers-progress'));
    assert(pretendModel.calls === 5, `five readings and not ${pretendModel.calls}`);
    assert(/ya no les para/.test(one('readers-change')!.textContent ?? ''), one('readers-change')!.textContent ?? '');
    assert(one('readers-before'), 'the line shows where it was');
    passed.push('a changed scene is read again by the same five, and shows what stopped happening');

    // Somebody real has also written about the first chapter.
    const now = Date.now(), quote = 'puso la maleta de pie';
    await db.betaComments.add({ id: `${P}-carmen`, projectId: P, responseId: 'r', packageId: 'k', packageVersion: 1, reader: 'Carmen', writingId: `${P}-1`, anchor: { quote, prefix: '', suffix: '', paragraph: 0 }, text: 'Aquí ya la veo.', createdAt: now, importedAt: now, updatedAt: now, anchorState: 'attached', matchParagraph: null, matchStart: null, matchEnd: null, evaluatedHash: '', resolved: false });
    const hers = () => all('readers-note').find((note) => note.dataset.kind === 'comment');
    await page.until('what she wrote', () => Boolean(hers()));
    assert(/Carmen comenta\. Aquí ya la veo\./.test(hers()!.textContent ?? ''), hers()!.textContent ?? '');
    await page.click(hers(), 'her note');
    assert(document.querySelector('[data-notes].decoration-accent-gold')?.textContent === quote && Boolean(one('readers-findings')), 'her words are lit and nobody made up is asked');
    await page.click(one('beta-tab-people'), 'people tab');
    await page.until('the people', () => Boolean(one('beta-reading')));
    passed.push('readers of flesh and blood keep their place, and what they wrote is beside the text too');
    return passed;
  } finally {
    await page.end();
    await deleteProject(P);
    const left = await Promise.all([db.betaReaders, db.betaReadings, db.betaTalks, db.betaReadingStates].map((table) => table.where({ projectId: P }).count()));
    if (left.some(Boolean)) throw new Error(`deleting the project left ${left.join()}`);
  }
}
