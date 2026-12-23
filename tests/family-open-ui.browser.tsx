// Family links, «Related across the family», the family memory search and the "show this" receiver,
// in the real components. The hub and the memory are stand-ins: nothing leaves the test window.
//
//   electron scripts/run-focused-browser-tests.cjs tests/family-open-ui.browser.tsx testFamilyOpenUi 120000
import { act, StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { db } from '@/db';
import { ToastHost } from '@/components/common/toast';
import FamilyLink, { FamilyText } from '@/components/family/FamilyLink';
import FamilyMemorySearch from '@/components/family/FamilyMemorySearch';
import FamilyOpenReceiver, { FamilyOpenRoute } from '@/components/family/FamilyOpenReceiver';
import FamilyRelatedProbe, { ProjectFamilyRelated } from '@/components/family/FamilyRelated';
import { takePublishingOpen } from '@/engines/publishing/openRequest';
import Documento from '@/engines/publishing/native/library/pages/Documento.jsx';
import type { FamilyOpenDelivery, FamilyOpenRequest, FamilyOpenResponse, FamilyRecallHit, FamilyRecallRequest, FamilyRecallResponse } from '@/services/familyOpen/targets';

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
const pause = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
const SECRET = 'zebraquark-manuscript-text';

function Where() {
  const location = useLocation();
  return <output data-testid="where">{location.pathname + location.search}</output>;
}

export async function testFamilyOpenUi(): Promise<string[]> {
  const host = document.getElementById('root');
  assert(host, 'Missing root');
  const P = `family-open-${Date.now()}`;
  const now = Date.now();
  const passed: string[] = [];
  let root: Root | null = null;
  const render = async (element: ReactNode) => {
    await act(async () => { root ??= createRoot(host); root.render(<StrictMode>{element}</StrictMode>); await pause(60); });
  };
  const unmount = async () => { await act(async () => { root?.unmount(); root = null; await pause(); }); };
  const waitFor = async (what: string, test: () => boolean, ms = 5000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (test()) return;
      await act(async () => { await pause(40); });
    }
    throw new Error(`Timed out waiting for ${what}. Page: ${document.body.textContent?.slice(0, 400)}`);
  };
  const where = () => document.querySelector('[data-testid="where"]')?.textContent ?? '';
  const click = async (target: Element | null | undefined, label: string) => {
    assert(target instanceof HTMLElement, `Missing ${label}`);
    await act(async () => { target.click(); await pause(80); });
  };

  // ---- stand-ins for main --------------------------------------------------
  const recalls: FamilyRecallRequest[] = [];
  const opens: FamilyOpenRequest[] = [];
  const hit = (uri: string, title: string, appName: string, extra: Partial<FamilyRecallHit> = {}): FamilyRecallHit => ({ uri, title, appName, app: uri.split('/')[2], kind: 'document', snippet: '', locator: null, date: '', exact: true, ...extra });
  let recallAnswer: FamilyRecallResponse = { ok: true, memory: 'up', hits: [hit('hoard://links/link/12', 'A saved page about canals', 'Links', { snippet: 'A preview' }), hit('hoard://borges/document/7', 'A reference book', 'Library', { locator: 'unit/2/chunk/0' })] };
  let openAnswer: FamilyOpenResponse = { ok: true, opened: true, exact: true, app: 'links', appName: 'Links', started: false };
  let listener: ((delivery: FamilyOpenDelivery) => void) | null = null;
  let pending: FamilyOpenDelivery | null = null;
  const published: Array<{ method: string; path: string }> = [];
  const outline = [{ id: 501, ordinal: 0, kind: 'section', number: 1, title: 'One', chars: 10 }, { id: 502, ordinal: 1, kind: 'section', number: 2, title: 'Two', chars: 10 }, { id: 503, ordinal: 2, kind: 'section', number: 3, title: 'Three', chars: 10 }];
  const reply = (value: unknown) => ({ status: 200, type: 'application/json', base64: btoa(JSON.stringify(value)), headers: {} });
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    family: {
      recall: async (request: FamilyRecallRequest) => { recalls.push(request); return recallAnswer; },
      open: async (request: FamilyOpenRequest) => { opens.push(request); return openAnswer; },
      onOpen: (callback: (delivery: FamilyOpenDelivery) => void) => { listener = callback; return () => { listener = null; }; },
      takePendingOpen: async () => { const value = pending; pending = null; return value; },
    },
    publishing: {
      request: async (method: string, path: string) => {
        published.push({ method, path });
        if (path.startsWith('/library/api/documents/41/text')) {
          const unit = Number(new URL(path, 'http://x').searchParams.get('unit'));
          const row = outline.find(item => item.id === unit)!;
          return reply({ id: row.id, document_id: 41, ordinal: row.ordinal, kind: 'section', number: row.number, title: row.title, total: 3, text: `${SECRET} unit ${row.ordinal}`, prev: null, next: null });
        }
        if (path.startsWith('/library/api/documents/41')) return reply({ id: 41, title: 'The Suez Canal, a history', filename: 'suez.pdf', path: 'C:/books/suez.pdf', kind: 'md', size: 10, pages: 0, units: 3, chunks: 3, indexed_at: now, outline, structure: [], structure_source: 'none' });
        return reply({});
      },
    },
  };

  try {
    await db.projects.add({ id: P, title: 'Mi novela del canal', mode: 'novelist', type: 'standalone', color: '#000', description: SECRET, status: 'draft', enabledEngines: ['writings', 'codex'], engineOrder: ['writings', 'codex'], createdAt: now, updatedAt: now } as never);
    await db.writings.add({ id: `${P}-w`, projectId: P, title: 'La esclusa', content: `<p>${SECRET}</p>`, createdAt: now, updatedAt: now } as never);
    await db.codexEntries.add({ id: `${P}-ana`, projectId: P, type: 'character', title: 'Ana Ruiz', fields: { bio: SECRET }, content: SECRET, tags: [], relations: [], createdAt: now, updatedAt: now } as never);
    await db.codexEntries.add({ id: `${P}-faro`, projectId: P, type: 'location', title: 'El Faro', fields: {}, content: SECRET, tags: [], relations: [], createdAt: now, updatedAt: now } as never);

    // ---- Related on project / chapter / character / place: the title or the name, nothing else ----------
    const related = (at: string) => (
      <MemoryRouter key={at} initialEntries={[at]}>
        <ToastHost /><Where />
        <Routes>
          <Route path="/project/:id/:tab" element={<ProjectFamilyRelated projectId={P} projectTitle="Mi novela del canal" />} />
          <Route path="*" element={<p>elsewhere</p>} />
        </Routes>
      </MemoryRouter>
    );
    for (const [at, expected] of [
      [`/project/${P}/overview`, 'Mi novela del canal'],
      [`/project/${P}/writings?writing=${P}-w`, 'La esclusa'],
      [`/project/${P}/codex?entry=${P}-ana`, 'Ana Ruiz'],
      [`/project/${P}/codex?entry=${P}-faro`, 'El Faro'],
    ] as const) {
      const before = recalls.length;
      await render(related(at));
      await waitFor(`related list for ${expected}`, () => document.querySelector('[data-testid="family-related"]')?.getAttribute('data-state') === 'ready');
      assert(recalls.length === before + 1, `one question for ${expected}, got ${recalls.length - before}`);
      const asked = recalls[recalls.length - 1];
      assert(asked.q === expected, `the query is exactly the title or name: ${asked.q}`);
      assert(JSON.stringify(asked.excludeApps) === '["writer"]' && asked.passages === false, 'this app\'s own items are left out');
      assert(!JSON.stringify(asked).includes(SECRET), 'no manuscript, codex or description text is sent');
      await unmount();
    }
    assert(!JSON.stringify(recalls).includes(SECRET), 'nothing but titles and names ever left');
    passed.push('Related: project, chapter, character and place each send exactly their title or name (one question each), never their text');

    await render(related(`/project/${P}/overview`));
    await waitFor('cached related list', () => document.querySelector('[data-testid="family-related"]')?.getAttribute('data-state') === 'ready');
    assert(recalls.filter(item => item.q === 'Mi novela del canal').length === 1, 'coming back to a view does not ask again (answers are reused)');
    await click(document.querySelector('[data-family-uri="hoard://links/link/12"]'), 'the link to another app');
    await waitFor('the hub open', () => opens.length === 1);
    assert(JSON.stringify(opens[0]) === JSON.stringify({ uri: 'hoard://links/link/12', locator: null }), 'another app\'s item is opened through main with its URI only');
    await click(document.querySelector('[data-family-uri="hoard://borges/document/7"]'), 'the link to the library');
    await waitFor('navigation to the library', () => where() === '/publishing');
    assert(opens.length === 1, 'this app\'s own item does not go round through the hub');
    assert(JSON.stringify(takePublishingOpen()) === JSON.stringify({ module: 'library', hash: '#/biblioteca/7?ordinal=2' }), 'the library is told which document and unit to show');
    await unmount();
    passed.push('Family links: another app\'s item opens through the hub by IPC; a library item navigates inside the app to the document and its unit');

    // ---- failures are said once, never retried --------------------------------------------
    recallAnswer = { ok: true, memory: 'down', hits: [] };
    await render(related(`/project/${P}/codex?entry=${P}-ana`));
    // Reused answer (asked above while the memory was up): still the list, no new question.
    await waitFor('reused list', () => document.querySelector('[data-testid="family-related"]')?.getAttribute('data-state') === 'ready');
    await unmount();
    const downAt = recalls.length;
    await render(<MemoryRouter><FamilyRelatedProbe title="Un título nuevo" /></MemoryRouter>);
    await waitFor('memory down', () => document.querySelector('[data-testid="family-related"]')?.getAttribute('data-state') === 'down');
    await act(async () => { await pause(1500); });
    assert(recalls.length === downAt + 1, 'a memory that is down is asked once, not in a loop');
    await unmount();
    recallAnswer = { ok: true, memory: 'up', hits: [hit('hoard://links/link/12', 'A saved page about canals', 'Links')] };
    passed.push('Related: answers are reused; a memory that is not running is said once and not asked again on its own');

    // ---- free text ---------------------------------------------------------------
    await render(<MemoryRouter><FamilyText text="See hoard://kafka/document/3, and hoard://borges/document/9#unit/1." /><FamilyLink uri="not a uri" /></MemoryRouter>);
    assert(document.querySelectorAll('[data-family-uri]').length === 2 && document.querySelector('[data-family-uri="hoard://kafka/document/3"]')?.textContent?.includes('Kafka'), 'every URI in the text is a link named after its app');
    assert(host.textContent?.includes('not a uri') && host.textContent.includes('See ') && host.textContent.includes(', and '), 'the rest of the text is left as it was');
    await unmount();
    passed.push('Family links: URIs inside read-only text become links; anything else stays text');

    // ---- the memory search, from any view -------------------------------------------------
    const searchAt = recalls.length;
    await render(<MemoryRouter initialEntries={[`/project/${P}/writings?writing=${P}-w`]}><ToastHost /><Where /><FamilyMemorySearch /></MemoryRouter>);
    assert(!document.querySelector('[data-testid="family-memory-search"]'), 'the dialog is closed until asked for');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'M', code: 'KeyM', ctrlKey: true, shiftKey: true, bubbles: true })); await pause(120); });
    await waitFor('the memory dialog', () => Boolean(document.querySelector('[data-testid="family-memory-search"] input')));
    assert(recalls.length === searchAt, 'opening the dialog asks nothing');
    const box = document.querySelector<HTMLInputElement>('[data-testid="family-memory-search"] input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, '  canal   de Suez ');
      box.dispatchEvent(new Event('input', { bubbles: true }));
      await pause(40);
    });
    await act(async () => { box.form!.requestSubmit(); await pause(120); });
    await waitFor('memory results', () => Boolean(document.querySelector('[data-testid="family-memory-results"]')));
    const typed = recalls[recalls.length - 1];
    assert(recalls.length === searchAt + 1 && typed.q === 'canal de Suez' && typed.passages === true && !typed.excludeApps, 'only what was typed is sent, once');
    await click(document.querySelector('[data-testid="family-memory-results"] [data-family-uri="hoard://links/link/12"]'), 'a memory result');
    await waitFor('the result opened', () => opens.length === 2);
    await waitFor('the dialog closed', () => !document.querySelector('[data-testid="family-memory-results"]'));
    await unmount();
    passed.push('Family memory: Ctrl+Shift+M opens the search from a writing view; only the typed query is sent; a result opens in its app');

    // ---- "show this" from the hub ------------------------------------------------------
    pending = { seq: 1, uri: `hoard://writer/project/${P}`, locator: null };
    await render(<MemoryRouter initialEntries={['/notes']}><ToastHost /><Where /><FamilyOpenReceiver /></MemoryRouter>);
    await waitFor('the pending delivery', () => where() === `/project/${P}`);
    assert(pending === null, 'the pending delivery is taken once');
    await act(async () => { listener?.({ seq: 2, uri: 'hoard://borges/document/41', locator: 'unit/1/chunk/0' }); await pause(120); });
    await waitFor('navigation from inside a project', () => where() === '/publishing');
    assert(JSON.stringify(takePublishingOpen()) === JSON.stringify({ module: 'library', hash: '#/biblioteca/41?ordinal=1' }), 'the delivery names the document and the unit');
    await act(async () => { listener?.({ seq: 2, uri: `hoard://writer/project/${P}`, locator: null }); await pause(120); });
    assert(where() === '/publishing', 'a delivery already shown is not shown twice');
    await act(async () => { listener?.({ seq: 3, uri: 'hoard://writer/project/does-not-exist', locator: null }); await pause(200); });
    assert(where() === '/publishing', 'a project that is not in this library does not navigate');
    await waitFor('the notice', () => [...document.querySelectorAll('[role="status"], [role="alert"]')].some(node => /proyecto|project/i.test(node.textContent ?? '')));
    await act(async () => { listener?.({ seq: 4, uri: `hoard://writer/project/${P}`, locator: 'engine/beta-reading' }); await pause(200); });
    await waitFor('the engine the address names', () => where() === `/project/${P}/beta-reading`);
    assert((await db.projects.get(P))?.enabledEngines.join() === 'writings,codex,beta-reading', 'an engine the project had off is turned on, after its own');
    await act(async () => { listener?.({ seq: 5, uri: 'hoard://borges/document/41', locator: null }); await pause(120); });
    await waitFor('back to the library', () => where() === '/publishing');
    takePublishingOpen();
    await act(async () => { listener?.({ seq: 6, uri: 'hoard://links/link/1', locator: null } as FamilyOpenDelivery); await pause(120); });
    assert(where() === '/publishing' && opens.length === 2, 'a delivery for another app\'s URI neither navigates nor is passed on');
    await unmount();
    passed.push('Open from the hub: a pending or live delivery navigates at once (also from inside a project); repeats, unknown projects and foreign URIs do not');

    for (const [at, landed, hash] of [
      ['/open?uri=hoard%3A%2F%2Fborges%2Fdocument%2F41&locator=unit%2F3%2Fchunk%2F7', '/publishing', '#/biblioteca/41?ordinal=3'],
      [`/open?uri=hoard%3A%2F%2Fwriter%2Fproject%2F${P}`, `/project/${P}`, null],
      ['/open?uri=http%3A%2F%2Fevil.example%2F', '/', null],
      ['/open?uri=hoard%3A%2F%2Flinks%2Flink%2F1', '/', null],
      ['/open?path=%2Fsettings%2Fai', '/', null],
    ] as const) {
      takePublishingOpen();
      await render(<MemoryRouter key={at} initialEntries={[at]}><Where /><Routes><Route path="/open" element={<FamilyOpenRoute />} /><Route path="*" element={<p>page</p>} /></Routes></MemoryRouter>);
      await waitFor(`${at} to land`, () => where() === landed);
      assert(JSON.stringify(takePublishingOpen()) === JSON.stringify(hash ? { module: 'library', hash } : null), `the library request for ${at}`);
      await unmount();
    }
    passed.push('Route /open: a URI of this app lands on its place; a URL, another app\'s URI or a path lands on the home page');

    // ---- the library document: the unit by ordinal, and Related with the title only ---------
    const docAt = recalls.length;
    await render(<MemoryRouter><ToastHost /><Where /><Documento param="41" query={new URLSearchParams('ordinal=1')} /></MemoryRouter>);
    await waitFor('the document', () => host.textContent?.includes(`${SECRET} unit 1`) ?? false);
    assert(published.some(item => item.path.includes('/library/api/documents/41/text') && item.path.includes('unit=502')), 'the unit at ordinal 1 is the one loaded');
    await waitFor('the related panel', () => document.querySelector('[data-family-related]')?.getAttribute('data-family-related') === 'ready');
    const forDoc = recalls[recalls.length - 1];
    assert(recalls.length === docAt + 1 && forDoc.q === 'The Suez Canal, a history', 'the document asks once, with its title');
    assert(forDoc.excludeUri === 'hoard://borges/document/41' && JSON.stringify(forDoc.excludeApps) === '["borges"]', 'itself and the library\'s own documents are left out');
    assert(!JSON.stringify(forDoc).includes(SECRET) && !JSON.stringify(forDoc).includes('suez.pdf') && !JSON.stringify(forDoc).includes('C:/books'), 'no text, file name or path of the document is sent');
    await unmount();
    passed.push('Library document: `?ordinal=` selects the unit; Related asks once with the title only, leaving out the document and its own app');
  } finally {
    await unmount().catch(() => undefined);
    await db.codexEntries.where('projectId').equals(P).delete();
    await db.writings.where('projectId').equals(P).delete();
    await db.projects.delete(P);
    delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  }
  return passed;
}
