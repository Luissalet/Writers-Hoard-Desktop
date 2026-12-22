// The readers beside the chapter being written: their notes at the margin of the
// real chapter page, level with the words, and the way to ask them.
import './fixtures/pretendModel';
import '@/index.css';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { db } from '@/db';
import { deleteProject } from '@/db/operations';
import { EnginePaneContext } from '@/engines/_shared/EnginePaneContext';
import { ToastHost } from '@/components/common/toast';
import WritingsView from '@/engines/writings/components/WritingsView';
import { BETA_READER_HANDLERS as tools } from '@/services/readers/bridge';
import { useLocaleStore } from '@/stores/localeStore';
import type { Writing } from '@/types';
import { novelHtml, readersNovel } from './fixtures/readersNovel';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const pause = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
let where = '';
function Where() { const { pathname, search } = useLocation(); where = pathname + search; return null; }

async function opened(P: string, chapter: number) {
  const now = Date.now(), host = document.getElementById('root');
  assert(host, 'Missing root');
  Object.assign(document.documentElement.style, { height: '100%' });
  Object.assign(document.body.style, { height: '100%', margin: '0' });
  Object.assign(host.style, { height: '100vh', overflowY: 'auto' });
  host.className = 'wh-pane-scroll';
  useLocaleStore.setState({ locale: 'es' });
  const engines = ['writings', 'beta-reading'];
  await db.projects.add({ id: P, title: 'Valdehielo', mode: 'novelist', type: 'standalone', color: '#000', description: '', genres: ['Mystery'], status: 'draft', enabledEngines: engines, engineOrder: engines, createdAt: now, updatedAt: now } as never);
  const rows: Writing[] = readersNovel.map((each, i) => ({ id: `${P}-${i + 1}`, projectId: P, title: each.title, status: 'draft', content: novelHtml(each), wordCount: 500, chapter: i + 1, tags: [], createdAt: now + i, updatedAt: now + i }));
  await db.writings.bulkAdd(rows);
  await tools.wh_beta_readers_propose({ projectId: P });
  await tools.wh_beta_read({ projectId: P });
  while ((await tools.wh_beta_read_status({ projectId: P })).state === 'reading') await pause(100);
  let root: Root | null = null;
  await act(async () => {
    root = createRoot(host);
    root.render(<StrictMode><MemoryRouter initialEntries={[`/project/${P}/writings?writing=${P}-${chapter}`]}><Where /><ToastHost /><EnginePaneContext.Provider value={{ instanceId: 'readers', projectId: P, visible: true } as never}><WritingsView projectId={P} writings={rows} onAdd={async () => undefined} onEdit={async (id: string, changes: Partial<Writing>) => { await db.writings.update(id, changes as never); }} onDelete={async () => undefined} /></EnginePaneContext.Provider></MemoryRouter></StrictMode>);
    await pause(400);
  });
  const until = async (what: string, test: () => boolean, ms = 60_000) => { const end = Date.now() + ms; while (Date.now() < end) { if (test()) return; await act(async () => { await pause(50); }); } throw new Error(`Timed out waiting for ${what}: ${document.body.innerText.slice(0, 500)}`); };
  const click = async (target: Element | null | undefined, label: string) => { assert(target, `Missing ${label}`); await act(async () => { target.dispatchEvent(new MouseEvent('click', { bubbles: true })); await pause(150); }); };
  await until('the chapter', () => Boolean(document.querySelector('.ProseMirror')?.textContent));
  return { until, click, end: async () => { await act(async () => { root?.unmount(); await pause(20); }); } };
}
const toggle = () => document.querySelector<HTMLElement>('[data-testid="chapter-readers"]');
const notes = () => [...document.querySelectorAll<HTMLElement>('[data-reader-note]')];
const marks = () => [...document.querySelectorAll<HTMLElement>('.ProseMirror .wh-reader-mark')];

/** The chapter with the notes beside it, left open to look at it. */
export async function openReadersChapter(): Promise<string[]> {
  localStorage.removeItem('writers-hoard:chapter:readers');
  const page = await opened('readers-chapter', 4);
  await page.until('the button', () => Boolean(toggle()));
  await page.click(toggle(), 'readers button');
  await page.until('the notes', () => notes().length > 3);
  return ['open'];
}

export async function testReadersChapter(): Promise<string[]> {
  const P = `chapter-${Date.now()}`, passed: string[] = [];
  localStorage.removeItem('writers-hoard:chapter:readers');
  const page = await opened(P, 4);
  try {
    await page.until('the button', () => Boolean(toggle()));
    assert(!notes().length && !marks().length, 'nothing until it is asked for');
    await page.click(toggle(), 'readers button');
    await page.until('the notes', () => notes().length > 3 && marks().length > 0);
    const lost = notes().filter((note) => /¿Qué niña\?/.test(note.textContent ?? ''));
    assert(lost.length === 5 && marks().some((mark) => mark.dataset.kind === 'lost' && mark.textContent === 'La niña no quería entrar en el agua'), 'the words where all of them get lost');
    // They slide to their places.
    await page.until('notes that do not overlap', () => { const boxes = notes().map((note) => note.getBoundingClientRect()).sort((a, b) => a.top - b.top); return boxes.every((box, i) => !i || box.top >= boxes[i - 1].bottom - 1); }, 5_000);
    passed.push('the chapter shows who gets lost and where, once it is asked for');

    const word = marks().find((mark) => mark.textContent === 'Marcos')!, box = word.getBoundingClientRect();
    await act(async () => { for (const type of ['mousedown', 'mouseup', 'click']) word.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, button: 0, detail: 1, view: window })); await pause(250); });
    await page.until('its note', () => notes().some((note) => note.dataset.active));
    const held = notes().find((note) => note.dataset.active)!;
    assert(/Marcos o Marcial/.test(held.textContent ?? '') && document.querySelector('.wh-reader-mark[data-on]'), held.textContent ?? '');
    passed.push('touching the words picks the note');

    // What a real person wrote about this chapter is there too, until it is solved.
    const now = Date.now(), quote = 'La niña no quería entrar en el agua';
    await db.betaComments.add({ id: `${P}-carmen`, projectId: P, responseId: 'r', packageId: 'k', packageVersion: 1, reader: 'Carmen', writingId: `${P}-4`, anchor: { quote, prefix: '', suffix: '', paragraph: 0 }, text: 'No sabía de quién hablabas.', createdAt: now, importedAt: now, updatedAt: now, anchorState: 'attached', matchParagraph: null, matchStart: null, matchEnd: null, evaluatedHash: '', resolved: false });
    const hers = () => notes().find((note) => note.dataset.kind === 'comment');
    await page.until('what she wrote', () => Boolean(hers()));
    assert(/Carmen comenta\. No sabía de quién hablabas\./.test(hers()!.textContent ?? '') && marks().some((mark) => mark.dataset.kind === 'comment' && mark.textContent === quote), hers()!.textContent ?? '');
    await page.click(hers()!.querySelector('button'), 'her note');
    await page.click(document.querySelector('[data-testid="readers-comment-solved"]'), 'solved');
    await page.until('her note away', () => !hers());
    assert((await db.betaComments.get(`${P}-carmen`))!.resolved, 'it is solved in People too');
    await page.click(document.querySelector('[data-testid="toast-action"]'), 'undo');
    await page.until('her note back', () => Boolean(hers()));
    passed.push('what a person wrote is beside the text until it is solved, and can come back');

    const only = document.querySelector<HTMLSelectElement>('.wh-readers-pick')!;
    assert([...only.options].at(-1)!.textContent === 'Carmen', 'she can be read on her own too');
    const julian = [...only.options].find((option) => option.textContent === 'Julián')!;
    await act(async () => { only.value = julian.value; only.dispatchEvent(new Event('change', { bubbles: true })); await pause(200); });
    await page.until('only one reader', () => notes().length > 0 && notes().every((note) => note.textContent?.startsWith('Julián')));
    await page.click(notes()[0].querySelector('button'), 'note');
    await page.click(notes()[0].querySelector('.wh-note-actions button'), 'ask them');
    assert(where.startsWith(`/project/${P}/beta-reading?scene=${encodeURIComponent(`${P}-4#0`)}&reader=`), where);
    passed.push('one reader on their own, and the way to ask them');

    assert((await db.writings.get(`${P}-4`))!.content === novelHtml(readersNovel[3]), 'the chapter is not touched');
    return passed;
  } finally { await page.end(); await deleteProject(P); }
}
