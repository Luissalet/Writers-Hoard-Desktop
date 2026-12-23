// Another name for a document: from its row, and asked for by an agent.
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Clock } from 'lucide-react';
import { db } from '@/db';
import CollectionDashboard from '@/engines/_shared/components/CollectionDashboard';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { RENAMABLE } from '@/services/aiBridge/tools/rename';
import { useLocaleStore } from '@/stores/localeStore';
import type { Project } from '@/types';

const assert: (value: unknown, message: string) => asserts value = (value, message) => { if (!value) throw new Error(message); };
const pause = () => new Promise(resolve => setTimeout(resolve, 20));

export async function testDocumentRenameRow(): Promise<string[]> {
  useLocaleStore.setState({ locale: 'es' });
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host), asked: string[] = [];
  function Row() {
    const [items, setItems] = useState([{ id: 'a', title: 'La trama', createdAt: 1 }]);
    return <CollectionDashboard icon={Clock} title="Tus líneas" itemNoun="Línea" items={items} activeId="a" onSelect={() => undefined} onCreate={() => undefined} onDelete={async () => undefined}
      onRename={(id, title) => { asked.push(`${id}:${title}`); setItems(rows => rows.map(row => row.id === id ? { ...row, title } : row)); }} />;
  }
  const field = () => host.querySelector<HTMLInputElement>('input');
  const write = (value: string) => act(async () => { const input = field()!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); await pause(); });
  const press = (key: string) => act(async () => { field()!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); await pause(); });
  const name = () => [...host.querySelectorAll('.wh-docs-row span')].map(node => node.textContent).join();
  const twice = () => act(async () => { host.querySelector('.wh-docs-row button')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await pause(); });
  try {
    await act(async () => { root.render(<Row />); await pause(); });
    const menu = [...host.querySelectorAll<HTMLButtonElement>('.wh-menu-body button')];
    assert(menu.length === 1 && menu[0].textContent === 'Cambiar el nombre', `The only document can be renamed and not deleted: ${menu.map(node => node.textContent)}`);
    await act(async () => { menu[0].click(); await pause(); });
    assert(field()?.value === 'La trama' && field()?.getAttribute('aria-label') === 'Cambiar el nombre', 'The name is there to be changed');
    await write('  La trama de verdad '); await press('Enter');
    assert(asked.join() === 'a:La trama de verdad' && name() === 'La trama de verdad' && !field(), `Enter keeps it, tidied: ${asked}`);
    await twice(); await write('Otra cosa'); await press('Escape');
    assert(asked.length === 1 && name() === 'La trama de verdad', 'Escape leaves it as it was');
    await twice(); await press('Enter');
    assert(asked.length === 1 && !field(), 'The same name is not a change');
  } finally { await act(async () => root.unmount()); host.remove(); }
  return ['A document is renamed in its own row, from the menu or pressing its name twice; Escape leaves it alone'];
}

export async function testDocumentRenameBridge(): Promise<string[]> {
  const P = `rename-${Date.now()}`, id = (type: string) => `${P}-${type}`;
  try {
    await db.projects.put({ id: P, title: 'Nombres', description: '', mode: 'custom', type: 'standalone', color: '#888888', status: 'draft', enabledEngines: Object.values(RENAMABLE).map(kind => kind.engine) as Project['enabledEngines'], createdAt: 1, updatedAt: 1 } satisfies Project);
    for (const [type, { table, field = 'title' }] of Object.entries(RENAMABLE)) await db.table(table).put({ id: id(type), projectId: P, [field]: 'Antes', createdAt: 1, updatedAt: 1 });
    for (const [type, { table, field = 'title' }] of Object.entries(RENAMABLE)) {
      const name = async () => (await db.table(table).get(id(type)))?.[field], reply = await runBridgeTool('wh_rename', { projectId: P, type, id: id(type), title: ' Después ' });
      assert(reply.ok && await name() === 'Después', `${type}: ${JSON.stringify(reply).slice(0, 200)}`);
      const { __audit: receipt } = reply.result as { __audit: { entityId: string; summary: string; before: unknown } };
      const undone = await runBridgeTool('__undo', { entry: { tool: 'wh_rename', kind: 'update', entityId: receipt.entityId, projectId: P, before: receipt.before, summary: receipt.summary } });
      assert(undone.ok && await name() === 'Antes', `${type} gets its name back: ${JSON.stringify(undone).slice(0, 200)}`);
    }
    const wrong = await runBridgeTool('wh_rename', { projectId: P, type: 'writing', id: 'x', title: 'y' }), gone = await runBridgeTool('wh_rename', { projectId: P, type: 'map', id: 'x', title: 'y' });
    assert(!wrong.ok && !gone.ok && /No map/.test(gone.error ?? ''), 'It says what it cannot rename');
  } finally { for (const [type, { table }] of Object.entries(RENAMABLE)) await db.table(table).delete(id(type)); await db.projects.delete(P); }
  return ['An agent renames any of those documents, and the name comes back when it is undone'];
}
