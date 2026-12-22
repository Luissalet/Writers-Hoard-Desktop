// The front page of a book: figures that lead to their place, the last page
// written, the chapters laid flat in reading order, and what was touched last.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import ProjectCockpit from '@/components/project/ProjectCockpit';
import { ago } from '@/components/project/front/words';
import { db } from '@/db';
import { severalKinds } from '@/services/projectIntelligence';
import { useLocaleStore } from '@/stores/localeStore';
import type { Project, Writing } from '@/types';

const P = 'project-front-qa', now = Date.now(), minute = 60_000;
const assert: (value: unknown, message: string) => asserts value = (value, message) => { if (!value) throw new Error(message); };
const pause = (ms = 40) => new Promise(resolve => setTimeout(resolve, ms));
async function until(check: () => unknown, label: string) {
  for (let i = 0; i < 120; i++) { if (check()) return; await act(() => pause()); }
  throw new Error(`Front page: ${label}`);
}
function Where() { const { pathname, search } = useLocation(); return <output data-testid="where">{pathname}{search}</output>; }

const chapter = (id: string, title: string, number: number | undefined, words: number, status: Writing['status'], age: number): Writing => ({
  id: `${P}-${id}`, projectId: P, title, chapter: number, status, wordCount: words, tags: [], createdAt: now - 90 * minute, updatedAt: now - age * minute,
  content: words ? `<p>Primera línea de ${title}.</p><p>Última línea de ${title}.</p>` : '',
});

export async function testProjectFront(): Promise<string[]> {
  const out: string[] = [], host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host), locale = useLocaleStore.getState().locale;
  useLocaleStore.setState({ locale: 'es' });
  const project = { id: P, title: 'El molino de abajo', description: '', mode: 'custom', type: 'standalone', status: 'draft', color: '#999999', enabledEngines: ['writings', 'notes', 'codex', 'outline'], engineOrder: [], createdAt: now, updatedAt: now } as unknown as Project;
  let managed = 0;
  try {
    await db.projects.put(project);
    await db.writings.bulkPut([
      chapter('c', 'La crecida', 3, 0, 'idea', 80), chapter('a', 'La llave', 1, 900, 'finished', 60),
      chapter('b', 'Harina', 2, 300, 'draft', 5), chapter('d', 'Papeles sueltos', undefined, 60, 'draft', 70),
    ]);
    await db.notes.put({ id: `${P}-n`, projectId: P, text: 'El río suena distinto de noche', kind: 'idea', createdAt: now, updatedAt: now - 2 * minute } as never);
    await act(async () => { root.render(<MemoryRouter initialEntries={[`/project/${P}/overview`]}><ProjectCockpit projectId={P} onManageEngines={() => { managed++; }} onEditProject={() => {}} /><Where /></MemoryRouter>); await pause(); });
    await until(() => host.querySelector('[data-testid=book-strip]') && host.querySelector('[data-testid=last-page]'), 'did not load');

    const facts = host.querySelector('.wh-front-facts')!.textContent!;
    assert(/1260 palabras|1\.260 palabras/.test(facts) && facts.includes('4 escritos') && facts.includes('1 nota') && !/\b0 /.test(facts), `figures in one line, without zeros: ${facts}`);
    assert(host.querySelector('[data-testid=last-page]')!.textContent!.includes('Última línea de Harina'), 'the last page is the chapter edited last');
    out.push('Figures read as words with their plural and leave out what there is none of; the last page is the chapter edited last');

    const pieces = [...host.querySelectorAll<HTMLButtonElement>('[data-testid=book-strip] li button')];
    assert(pieces.map(piece => piece.textContent).join('|') === '1. La llave|2. Harina|3. La crecida|Papeles sueltos', `reading order: ${pieces.map(piece => piece.textContent).join('|')}`);
    const wide = (index: number) => Number(getComputedStyle(pieces[index].parentElement!).flexGrow);
    assert(wide(0) === 900 && wide(1) === 300 && wide(2) > 0 && wide(2) < 30, 'a piece is as wide as its chapter, and an empty one still shows');
    assert(pieces[1].getAttribute('aria-current') === 'true' && pieces.filter(piece => piece.tabIndex === 0).length === 1, 'one stop for the keyboard, on the chapter in hand');
    pieces[1].focus();
    await act(async () => { pieces[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); });
    assert(document.activeElement === pieces[0], 'the arrows walk the book');
    out.push('Chapters lie in reading order at their real length; one tab stop and the arrows walk them');

    const rows = [...host.querySelectorAll('.wh-front-row')].map(row => row.textContent!);
    assert(rows[0].includes('El río suena distinto de noche') && rows[0].includes('hace 2 min'), `what was touched last comes first: ${rows[0]}`);
    const many = [...Array.from({ length: 12 }, (_, index) => ({ engineId: 'outline', updatedAt: 100 - index })), { engineId: 'writings', updatedAt: 50 }];
    const kinds = severalKinds(many, 12).map(item => item.engineId);
    assert(kinds.length === 12 && kinds.filter(kind => kind === 'writings').length === 1 && severalKinds(many.slice(0, 12), 12).length === 12, 'one tool alone does not push the rest out of what was touched last');
    assert(ago(now - 30_000, 'es', now) === 'ahora' && ago(now - 26 * 3_600_000, 'es', now) === 'ayer', 'times in the words of the language');
    await act(async () => { pieces[0].click(); await pause(); });
    await until(() => host.querySelector('[data-testid=where]')!.textContent!.startsWith(`/project/${P}/writings`), 'a chapter did not open');
    out.push('Recent work names how long ago it was; a piece opens its chapter');

    await act(async () => { root.render(<MemoryRouter key="again" initialEntries={[`/project/${P}/overview`]}><ProjectCockpit projectId={P} onManageEngines={() => { managed++; }} onEditProject={() => {}} /><Where /></MemoryRouter>); await pause(); });
    await until(() => host.querySelector('.wh-front-list'), 'did not load again');
    const button = (text: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(node => node.textContent?.trim() === text)!;
    await act(async () => { button('Conectar ideas').click(); await pause(); });
    assert(managed === 1, 'a tool that is switched off leads to where it is switched on');
    const pick = host.querySelector<HTMLSelectElement>('#cockpit-view-select')!;
    assert(pick.querySelectorAll('optgroup').length === 4 && pick.options.length === 12, 'on a phone one list holds the twelve views in their four groups');
    await act(async () => { button('Organizar el proyecto').click(); await pause(); });
    await until(() => host.querySelector('.wh-entity:not(.is-head)'), 'the things of the project did not load');
    const things = [...host.querySelectorAll('.wh-entity:not(.is-head)')].map(row => row.textContent!).join('|');
    assert(things.includes('Idea') && !/finished|draft/.test(things), `kinds in the words of the interface: ${things}`);
    out.push('Tools that are off lead to where they are switched on; the twelve views stay within reach and speak the interface language');
  } finally {
    await act(async () => root.unmount()); host.remove(); useLocaleStore.setState({ locale });
    for (const table of [db.writings, db.notes]) await table.where('projectId').equals(P).delete();
    await db.projects.delete(P);
  }
  return out;
}
