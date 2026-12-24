// The same chapter open in two panels, and the address of a chapter its author has walked away from.
import '@/engines';
import { act, useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { db } from '@/db';
import { EnginePaneContext } from '@/engines/_shared/EnginePaneContext';
import WritingsView from '@/engines/writings/components/WritingsView';
import { useLocaleStore } from '@/stores/localeStore';
import type { Writing } from '@/types';
import '@/index.css';

const P = 'panels', at = (id: string) => `/project/${P}/writings?writing=${id}`;
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function until(check: () => unknown, what: string, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { let ok: unknown; await act(async () => { ok = await check(); await new Promise((done) => setTimeout(done, 25)); }); if (ok) return; }
  throw new Error(`Timed out: ${what}. On screen: ${document.body.innerText.slice(0, 500)}`);
}
const page = (name: string) => document.querySelector<HTMLElement>(`[data-side="${name}"] .tiptap`);
const says = (name: string, text: string) => Boolean(page(name)?.innerText.includes(text));
const button = (name: string, side: string) => [...document.querySelectorAll<HTMLButtonElement>(`[data-side="${side}"] button`)].find((el) => el.textContent?.trim() === name || el.getAttribute('aria-label') === name);
async function write(name: string, text: string) {
  const editor = page(name)!;
  await act(async () => { editor.focus(); getSelection()!.selectAllChildren(editor.lastElementChild!); getSelection()!.collapseToEnd(); await new Promise((done) => setTimeout(done, 30)); document.execCommand('insertText', false, text); });
}
const addresses: Record<string, string> = {}, travel: Record<string, (to: string) => void> = {};

function Side({ name }: { name: string }) {
  const [rows, setRows] = useState<Writing[]>([]), location = useLocation(), go = useNavigate();
  const refresh = useCallback(async () => setRows(await db.writings.where('projectId').equals(P).sortBy('chapter')), []);
  const [asked, setAsked] = useState(false);
  if (!asked) { setAsked(true); void refresh(); }
  addresses[name] = location.search;
  travel[name] = (to) => { void go(to); };
  return <EnginePaneContext.Provider value={{ instanceId: name, projectId: P, width: 640, visible: true, navigate: (to) => { void go(to); } }}><section data-side={name} style={{ width: 640 }}>
    <WritingsView projectId={P} writings={rows} onAdd={async () => {}} onEdit={async () => {}} onDelete={async () => {}} onRefresh={refresh} />
  </section></EnginePaneContext.Provider>;
}

export async function testWritingPanels(): Promise<string[]> {
  const out: string[] = [];
  useLocaleStore.setState({ locale: 'es', loaded: true });
  await db.delete();
  await db.open();
  await db.projects.put({ id: P, title: 'Dos paneles', description: '', mode: 'custom', type: 'standalone', status: 'draft', color: '#777777', enabledEngines: ['writings'], engineOrder: [], createdAt: 1, updatedAt: 1 });
  await db.writings.bulkPut([1, 2].map((n): Writing => ({ id: `ch-${n}`, projectId: P, title: `Capítulo ${n}`, content: `<p>Principio ${n}.</p>`, wordCount: 2, status: 'draft', tags: [], synopsis: '', chapter: n, createdAt: n, updatedAt: n })));
  const root = createRoot(document.getElementById('root')!);
  try {
    await act(async () => { root.render(<div style={{ display: 'flex' }}>{['left', 'right'].map((name) => <MemoryRouter key={name} initialEntries={[at('ch-1')]}><Side name={name} /></MemoryRouter>)}</div>); });
    await until(() => says('left', 'Principio 1') && says('right', 'Principio 1'), 'the chapter in both panels');

    await write('left', ' Desde la izquierda.');
    await until(() => says('right', 'Desde la izquierda.'), 'the other panel takes in what was saved');
    await write('right', ' Desde la derecha.');
    await until(() => says('left', 'Desde la derecha.'), 'and the other way round');
    const saved = (await db.writings.get('ch-1'))!.content;
    assert(saved.includes('Desde la izquierda.') && saved.includes('Desde la derecha.'), saved);
    assert(!document.body.innerText.includes('cambió en otro sitio'), 'nobody is asked which one wins');
    out.push('a chapter open twice keeps both in step');

    await act(async () => { button('Atrás', 'left')!.click(); });
    await until(() => !page('left') && !addresses.left.includes('writing='), 'the address lets go of a chapter that was left');
    await act(async () => { travel.left(at('ch-1')); });
    await until(() => says('left', 'Principio 1'), 'and going to it again opens it');
    await act(async () => { travel.left(at('ch-2')); });
    await until(() => says('left', 'Principio 2'), 'a link to another one');
    assert((await db.writings.get('ch-1'))!.content === saved && (await db.writings.get('ch-2'))!.content === '<p>Principio 2.</p>', 'walking between them writes nothing');
    out.push('a chapter that was left opens again from the same link');
  } finally { await act(async () => { root.unmount(); }); }
  return out;
}
