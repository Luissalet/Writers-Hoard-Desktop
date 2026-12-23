// The book over the real database, bridge and screen. The press itself is a
// stand-in that draws plain pages; scripts/run-press-tests.mjs runs the real one.
import { act } from 'react';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { createRoot } from 'react-dom/client';
import { db } from '@/db';
import PressView from '@/engines/writings/components/press/PressView';
import { chapterOf, wordsOf } from '@/engines/writings/press/manuscript';
import type { BlockPlace, PressBook, ProofFinding } from '@/engines/writings/press/types';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { undoAuditEntry } from '@/services/aiBridge/undo';
import { buildBook, loadManuscript, picturesOf, wordingProofs } from '@/services/press/book';
import { pictureProofs } from '@/services/press/pictures';
import { correctHtml, savePress } from '@/services/press/ops';
import { normalizePress, wordsKey } from '@/services/press/settings';
import type { PressAnswer, PressRequest } from '../electron/press/protocol';
import { useLocaleStore } from '@/stores/localeStore';
import type { Project, Writing } from '@/types';

const P = 'press-check';
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const pause = (ms = 30) => new Promise(done => setTimeout(done, ms));
async function until(check: () => unknown, what: string, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { let ok: unknown; await act(async () => { ok = await check(); await pause(20); }); if (ok) return; }
  throw new Error(`Timed out: ${what}`);
}

const HTML = '<p>El faro llevaba <em>once años</em> apagado<sup data-footnote-id="n1" data-footnote="Desde 1963." class="wh-footnote-ref"></sup>.</p><p>- No lo sé —dijo Tomás.—</p><p></p><p>Llovía  sin ganas , y nadie salió.</p><p>***</p>'
  + '<blockquote><p>Relevo hecho.</p><p data-wh-attribution="true">Cuaderno de guardias</p></blockquote><p>Quien enciende la luz<br>no la navega,<br>quien la navega<br>no sabe quién</p>'
  + '<div data-wh-letter="true"><p data-wh-align="right">Cádiz, martes</p><p>Querida Inés:</p><p>Vuelvo pronto.</p><p data-wh-align="right">Tu padre</p></div><ul><li><p>Uno</p></li><li><p>Dos</p></li></ul>'
  + '<table><tbody><tr><th><p>Barco</p></th><th><p>Año</p></th></tr><tr><td><p>Santa Clara</p></td><td><p>1981</p></td></tr></tbody></table><p><img src="data:image/png;base64,iVBORw0KGgo=" alt="El plano" data-wh-width="60"></p><p>Fin.</p>';

const requests: PressRequest[] = [];
async function stand(request: PressRequest): Promise<PressAnswer> {
  requests.push(request);
  const book = request.book as PressBook, file = await PDFDocument.create(), font = await file.embedFont(StandardFonts.TimesRoman);
  const pages = request.action === 'cover' ? 1 : 6;
  for (let i = 0; i < pages; i += 1) { const page = file.addPage([382.7, 595.3]); page.drawText(`${i + 1}`, { x: 180, y: 40, size: 10, font }); }
  const pdf = await file.save(), geometry = { width: 382.7, height: 595.3, slug: 0, top: 54, inside: 48, measure: 275, lines: 33, leading: 14.2, size: 11.5, indent: 14 };
  if (request.action === 'cover') return { ok: true, pdf, pages: 1, cover: { spine: 14.2, width: 284.2, height: 210 }, tookMs: 1 };
  const places: BlockPlace[] = book.chapters.flatMap((chapter, c) => [[chapter.id, 'chapter', 2 + c, 48, 54] as BlockPlace, ...chapter.blocks.map((block, i): BlockPlace => [block.id!, block.t, 2 + c, 48, 200 + i * 20])]);
  const first = book.chapters.flatMap(chapter => chapter.blocks)[0].id!, loose: ProofFinding = { kind: 'loose', weight: 2, block: first, page: 2, from: { x: 48, y: 200 }, to: { x: 323, y: 200 }, text: 'El faro llevaba once años', count: 190 };
  const adjusted = request.action === 'compose' || Object.keys(book.adjust ?? {}).length > 0;
  return { ok: true, pdf, pages, info: { pages, geometry, places, ends: [] }, findings: adjusted ? [] : [loose], tookMs: 1, ...(request.action === 'compose' ? { adjust: { [first]: { tracking: -0.004 } }, before: 4, after: 0 } : {}) };
}

async function seed() {
  const project = { id: P, title: 'La luz', description: '', mode: 'custom', type: 'standalone', status: 'draft', color: '#000', enabledEngines: ['writings'], engineOrder: ['writings'], author: 'A. Prueba', blurb: 'Una farera.', createdAt: 1, updatedAt: 1 } as unknown as Project;
  await db.projects.put(project);
  const writing = (id: string, title: string, content: string, more: Partial<Writing> = {}): Writing => ({ id, projectId: P, title, status: 'draft', content, wordCount: 1, tags: [], createdAt: 1, updatedAt: 1, ...more });
  await db.writings.bulkPut([
    writing('p1', 'Primera parte: El sobre', '<p>Un lema.</p>', { kicker: 'Primera parte', chapter: 0 }), writing('c1', 'La llave', HTML, { chapter: 1 }), writing('c2', 'Capítulo 2', '<p>La torre olía a salitre, y nadie subía.</p>', { chapter: 2 }),
    writing('no', 'Ideas', '<p>Nada.</p>', { status: 'idea' }), writing('yet', 'Aún no', '<p>Ya veremos.</p>', { status: 'idea', chapter: 4 }), writing('held', 'Fuera', '<p>Fuera.</p>', { heldBack: true, chapter: 3 }),
  ]);
}

export async function testPress(): Promise<string[]> {
  const done: string[] = [];
  useLocaleStore.setState({ locale: 'es' });
  const kept: { name: string; bytes: Uint8Array }[] = [];
  const desktop = window as unknown as { electronAPI?: Record<string, unknown> };
  desktop.electronAPI = { ...desktop.electronAPI, press: { run: stand, keep: async (name: string, bytes: Uint8Array) => { kept.push({ name, bytes }); return { ok: true, path: `/books/${name}` }; } } };
  await seed();

  const chapter = chapterOf({ id: 'c1', title: 'La llave', number: 1, html: HTML });
  equal(chapter.blocks.map(b => b.t), ['p', 'p', 'break', 'p', 'break', 'quote', 'verse', 'letter', 'list', 'table', 'image', 'p'], 'the blocks of a chapter');
  equal(chapter.blocks[0].c, ['El faro llevaba ', { em: 'once años' }, ' apagado', { note: 'Desde 1963.' }, '.'], 'text keeps its styles and notes');
  equal([chapter.blocks[7].place, chapter.blocks[7].signature, chapter.blocks[5].source, chapter.blocks[9].head], ['Cádiz, martes', 'Tu padre', 'Cuaderno de guardias', ['Barco', 'Año']], 'letters, sources and tables');
  const manuscript = await loadManuscript({ projectId: P, manuscriptId: 'main' });
  equal(manuscript.rows.map(row => row.id), ['p1', 'c1', 'c2'], 'ideas and pieces held back stay out');
  equal(manuscript.ideas, ['Aún no'], 'the chapters left out for being ideas are said');
  const book = buildBook(manuscript);
  equal(book.chapters.map(c => [c.kind, c.label ?? c.number ?? null, c.title ?? null]), [['part', 'Primera parte', 'El sobre'], ['chapter', 1, 'La llave'], ['chapter', 2, null]], 'parts, numbers and titles');
  const [plan] = picturesOf(book);
  await db.worldMaps.put({ id: 'm1', projectId: P, title: 'La costa', backgroundImage: 'data:image/png;base64,iVBORw0KGgo=', createdAt: 1, updatedAt: 1 });
  await savePress(P, 'main', () => ({ pictures: { [plan.key]: 'spread' }, map: { id: 'm1', spread: true } }));
  const drawn = buildBook(await loadManuscript({ projectId: P, manuscriptId: 'main' }));
  equal([drawn.chapters[0].kind, drawn.chapters[0].spread, picturesOf(drawn).length, drawn.chapters[2].blocks.find(b => b.t === 'image')!.fit], ['map', true, 1, 'spread'], 'a map goes in front and a picture crosses two pages');
  const dots = (px: number) => { const canvas = document.createElement('canvas'); canvas.width = px; canvas.height = px / 2; return canvas.toDataURL('image/png'); };
  const sheet = { pages: 1, geometry: { width: 382.7, height: 595.3, slug: 0, top: 54, inside: 48, measure: 288, lines: 33, leading: 14.2, size: 11.5, indent: 14 }, places: [['a', 'image', 3, 0, 0]] as BlockPlace[], ends: [] };
  const seen = await pictureProofs({ ...drawn, chapters: [{ id: 'x', blocks: [{ t: 'image', id: 'a', src: dots(400) }, { t: 'image', id: 'b', src: dots(400), width: 0.4 }, { t: 'image', id: 'c', src: dots(640) }] }] }, sheet);
  equal(seen.map(f => [f.block, f.count, f.weight, f.page ?? null]), [['a', 100, 3, 3], ['c', 160, 2, null]], 'pictures say their points at the size they are printed');
  await db.projects.update(P, { press: undefined });
  const inOrder = buildBook({ ...manuscript, rows: [{ ...manuscript.rows[0], chapter: 1 }, { ...manuscript.rows[1], chapter: 2 }, { ...manuscript.rows[2], title: 'La torre', chapter: 3 }] });
  equal(inOrder.chapters.map(c => c.number ?? null), [null, 1, 2], 'a part does not take a number from the chapters after it');
  done.push('the manuscript reads as a book: parts, chapters, letters, verses, notes, tables, pictures and a map');

  const found = wordingProofs(manuscript.rows, 'es');
  equal(found.map(f => f.kind), ['dash-hyphen', 'dash-stop', 'double-space', 'space-before'], 'the marks in the text');
  const fixed = correctHtml(HTML, 'c1', found);
  equal(fixed.done.length, 4, 'all four are safe');
  assert(fixed.html.includes('<p>—No lo sé —dijo Tomás—.</p>') && fixed.html.includes('Llovía sin ganas, y nadie salió.') && fixed.html.includes('data-footnote="Desde 1963."'), 'only those signs change');
  equal(wordsOf(fixed.html, 'c1').length, wordsOf(HTML, 'c1').length, 'every paragraph is still there');
  done.push('the safe corrections touch only their signs');

  equal(normalizePress({ design: 'nada', trim: [10, 10], size: 99, imprint: { publisher: ' Casa ' }, adjust: { abcdef12: { tracking: 0.004 }, '../x': { tracking: 1 } } }), { design: 'aldina', imprint: { publisher: 'Casa' }, adjust: { abcdef12: { tracking: 0.004 } } }, 'settings from anywhere are made safe');
  let last: Record<string, unknown> | undefined;
  const call = async (tool: string, args: Record<string, unknown> = {}) => { const answer = await runBridgeTool(tool, { projectId: P, ...args }); assert(answer.ok, `${tool}: ${JSON.stringify(answer)}`); const result = answer.result as Record<string, never> & Record<string, unknown>; if (result.__audit) last = { ...(result.__audit as object), tool }; return result; };
  const undo = async () => { await undoAuditEntry({ entry: last }); };
  await call('wh_book_set', { settings: { design: 'meseta', imprint: { publisher: 'Ensenada' } } });
  equal((await db.projects.get(P))!.press, { main: { design: 'meseta', imprint: { publisher: 'Ensenada' } } }, 'the settings are kept with the project');
  await undo();
  equal((await db.projects.get(P))!.press, undefined, 'and undone');
  const proofs = await call('wh_book_proofs');
  equal([proofs.pages, proofs.total, proofs.correctable], [6, 5, 4], 'the marks of page and text together');
  await call('wh_book_compose');
  equal(Object.keys((await db.projects.get(P))!.press!.main.adjust!), [wordsKey('aldina', book.chapters[1].blocks[0])], 'a nudge is kept by the words of its paragraph');
  equal(((await call('wh_book_proofs')).marks as { kind: string }[]).some(m => m.kind === 'loose'), false, 'and used the next time');
  await undo();
  await call('wh_book_correct', { kinds: ['dash-hyphen', 'dash-stop'] });
  assert((await db.writings.get('c1'))!.content.includes('—No lo sé —dijo Tomás—.') && (await db.writings.get('c1'))!.content.includes('Llovía  sin'), 'only the kinds asked for');
  await undo();
  equal((await db.writings.get('c1'))!.content, HTML, 'the manuscript is back as it was');
  const files = (await call('wh_book_export', { outputs: ['pdf', 'print', 'cover', 'epub'] })).files as { output: string; path: string }[];
  equal(files.map(f => f.output), ['pdf', 'print', 'cover', 'epub'], 'four files');
  const printed = requests.filter(r => r.action === 'set').at(-1)!.book as PressBook;
  equal([printed.print, kept.length, new TextDecoder().decode(kept[3].bytes.slice(30, 58))], [{ bleed: 3, marks: true, black: 'k' }, 4, 'mimetypeapplication/epub+zip'], 'the printer gets bleed, marks and black ink; the EPUB starts as it must');
  done.push('six tools set, prove, compose, correct and export the book, and undo what they change');

  const host = document.createElement('div'); document.body.append(host); host.style.cssText = 'width:1400px;height:860px';
  const root = createRoot(host), opened: string[][] = [];
  await act(async () => { root.render(<PressView scope={{ projectId: P, manuscriptId: 'main' }} onClose={() => opened.push(['closed'])} onOpenPassage={(id, quote) => opened.push([id, quote])} />); });
  await until(() => host.querySelectorAll('[data-press-page]').length === 6, 'the pages are shown');
  await until(() => { const canvas = host.querySelector<HTMLCanvasElement>('[data-press-page="2"] canvas'); return canvas && canvas.width > 200; }, 'a page is drawn');
  assert(host.querySelector('[data-testid="press-status"]')!.textContent!.includes('6 páginas') && host.querySelector('[data-testid="press-status"]')!.textContent!.includes('5 marcas'), 'the foot of the window counts them');
  const page = host.querySelector<HTMLElement>('[data-press-page="3"]')!, { left, top } = page.querySelector('button')!.getBoundingClientRect(), high = page.getBoundingClientRect().height;
  await act(async () => { page.querySelector<HTMLButtonElement>('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: left + 80, clientY: top + high * (222 / 595.3) })); });
  equal(opened.at(-1), ['c1', '- No lo sé —dijo Tomás.—'], 'a click on the page goes to its paragraph');
  await act(async () => { host.querySelector<HTMLButtonElement>('[data-press-correct-all]')!.click(); });
  await until(async () => (await db.writings.get('c1'))!.content.includes('—dijo Tomás—.'), 'the safe corrections reach the manuscript');
  await until(() => host.querySelector('[data-testid="press-status"]')!.textContent!.includes('1 marca'), 'and leave the list');
  await act(async () => { host.querySelector<HTMLButtonElement>('[data-press-compose]')!.click(); });
  await until(() => host.querySelector('[data-testid="press-status"]')!.textContent!.includes('Sin marcas'), 'composing clears the page');
  await act(async () => { [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(tab => tab.textContent === 'Interior')!.click(); });
  await act(async () => { host.querySelector<HTMLButtonElement>('[data-press-design="ensayo"]')!.click(); });
  await until(async () => (await db.projects.get(P))!.press!.main.design === 'ensayo', 'the interior chosen is kept');
  await act(async () => { [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(tab => tab.textContent === 'Cubierta')!.click(); });
  await until(() => host.textContent!.includes('Lomo de 14,2 mm con 6 páginas'), 'the cover says its spine');
  await act(async () => { root.unmount(); }); host.remove();
  done.push('the window shows the pages, jumps to the manuscript, corrects, composes and changes the interior');
  return done;
}
