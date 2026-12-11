// electron scripts/run-focused-browser-tests.cjs tests/reading-list.browser.tsx testReadingList 180000
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import ResearchEvidencePanel from '@/components/project/ResearchEvidencePanel';
import { setFamilyTransport } from '@/services/familyBridge/client';

export async function testReadingList() {
  const host = document.getElementById('root')!;
  const root = createRoot(host);
  const pause = () => new Promise(resolve => setTimeout(resolve, 40));
  const interact = async (fn: () => void) => act(async () => { fn(); await pause(); });
  const until = async (test: () => boolean) => {
    for (let i = 0; i < 125; i++) { if (test()) return; await act(pause); }
    throw new Error('Timed out: ' + host.textContent?.slice(0, 400));
  };
  const id = 'a'.repeat(64), ref = 'hoard://mopple/reading-list/' + id;
  const projectId = crypto.randomUUID(), now = Date.now();
  await db.projects.add({ id: projectId, title: 'Notas', mode: 'custom', type: 'standalone', color: '#888', description: '', status: 'draft', enabledEngines: ['writings'], engineOrder: ['writings'], createdAt: now, updatedAt: now });
  const result = {
    pack: { ref, title: 'Costa', sources: [{ id: 'a', title: 'Faro', uri: 'hoard://demo/document/map', revision: 'r3' }],
      claims: ['p1', 'p2'].map(locator => ({ id: locator, sourceId: 'a', kind: 'attribution', text: 'Faros', quote: '  Luz de costa  ', locator })) },
    skipped: [{ title: 'Borrador', id: 'old', reason: 'revision' }],
  };
  let requests = 0;
  setFamilyTransport(async ({ app, tool, args }) => {
    requests++;
    return { ok: true, app, tool, result: args.action === 'list' ? { lists: [{ id, name: 'Costa', count: 3 }] } : result };
  });
  const panel = () => host.querySelector<HTMLElement>('[data-testid="reading-import"]')!;
  const boxes = () => panel().querySelectorAll<HTMLInputElement>('input[type=checkbox]');
  try {
    await interact(() => root.render(<MemoryRouter><ResearchEvidencePanel projectId={projectId} /></MemoryRouter>));
    await until(() => !!panel());
    if (requests) throw Error('Mount read Mopple before the user asked');
    await interact(() => panel().querySelector('button')!.click());
    await until(() => !!panel().querySelector('option[value="' + id + '"]'));
    const select = panel().querySelector('select')!;
    select.value = id;
    await interact(() => select.dispatchEvent(new Event('change', { bubbles: true })));
    await until(() => boxes().length === 3);
    if (!panel().textContent?.includes('Borrador')) throw Error('Omitted reference missing');
    await interact(() => boxes()[1].click());
    const submit = () => interact(() => Array.from(panel().querySelectorAll('button')).at(-1)!.click());
    await submit();
    await until(() => host.querySelectorAll('blockquote').length === 1);
    const saved = () => db.citations.where('projectId').equals(projectId).toArray();
    const first = (await saved())[0];
    if (first.familySource?.revision !== 'r3' || first.researchEvidence?.[0].locator !== 'p2') throw Error('Filed an unselected passage');
    if (first.researchEvidence[0].readingList?.uri !== ref || !host.querySelector('li details')?.textContent?.includes('r3')) throw Error('Missing reading list or revision');
    await submit();
    await until(() => !!panel().querySelector('[role=status]')?.textContent?.includes('· 0.'));
    const area = panel().querySelector('textarea')!;
    area.closest('details')!.open = true;
    area.value = JSON.stringify(result);
    await interact(() => area.form!.requestSubmit());
    await until(() => boxes()[1]?.checked);
    await submit();
    await until(() => host.querySelectorAll('blockquote').length === 2);
    if ((await saved()).length !== 1 || Number(requests) !== 2) throw Error('Unexpected duplicate source or network call');
    return ['Reading list opens on demand, reports omissions, files the selection, retries and appends pasted evidence offline'];
  } finally {
    await act(async () => root.unmount());
    setFamilyTransport(null);
    await db.citations.where('projectId').equals(projectId).delete();
    await db.projects.delete(projectId);
  }
}
