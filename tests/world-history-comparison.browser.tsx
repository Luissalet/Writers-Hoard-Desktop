import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import { EnginePaneContext } from '@/engines/_shared/EnginePaneContext';
import WorldView from '@/engines/worldgen/components/WorldView';
import { generateWorld } from '@/engines/worldgen/core/pipeline';
import { normalizeParams } from '@/engines/worldgen/core/types';
import { saveSnapshot } from '@/engines/worldgen/snapshots';
import { paramsKey } from '@/engines/worldgen/useWorldGeneration';
import { useLocaleStore } from '@/stores/localeStore';

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
function check(ok: unknown, message: string): asserts ok { if (!ok) throw Error(message); }

export async function testWorldHistoryComparison(): Promise<string[]> {
  const projectId = crypto.randomUUID(), id = crypto.randomUUID();
  const host = document.createElement('div');
  host.style.cssText = 'height:920px;width:1440px;position:relative;';
  document.body.appendChild(host);
  const root = createRoot(host);
  const el = (test: string) => host.querySelector<HTMLElement>(`[data-testid="${test}"]`);
  const until = async (test: () => unknown, message: string) => {
    const end = performance.now() + 45000;
    while (!test()) {
      check(performance.now() < end, message + ' ' + host.textContent?.slice(-500));
      await act(async () => { await pause(80); });
    }
  };
  const button = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Historia');
  const locale = useLocaleStore.getState().locale;
  try {
    useLocaleStore.setState({ locale: 'es' });
    await db.projects.put({ id: projectId, title: 'History test', mode: 'custom', type: 'standalone', color: '#888', description: '',
      status: 'draft', enabledEngines: ['worldgen'], engineOrder: ['worldgen'], createdAt: 1, updatedAt: 1 });
    const params = normalizeParams({ seed: 'bridge-history', width: 512 });
    const row = { id, projectId, title: 'Atlas', params, createdAt: 1, updatedAt: 1 };
    await db.generatedWorlds.put(row);
    await saveSnapshot(id, paramsKey(params), generateWorld(params));
    await act(async () => { root.render(<MemoryRouter><EnginePaneContext.Provider value={{ instanceId: projectId, projectId, visible: true, primary: true }}>
      <WorldView projectId={projectId} world={row} focusWaypoint={null} onRefreshWorld={async () => {}}
        onSaveEdits={async () => {}} onSaveRegions={async () => {}} onThumbnail={async () => {}} onCreateAlternative={async () => {}} />
    </EnginePaneContext.Provider></MemoryRouter>); });
    await until(button, 'Missing History tab');
    act(() => button()!.click());
    await until(() => el('history-compare'), 'Comparison unavailable');
    act(() => el('history-compare')!.click());
    await until(() => el('history-changes')?.querySelector('details'), 'No changed sites or events');
    const before = el('history-differences')!.textContent;
    const years = () => Array.from(host.querySelectorAll<HTMLInputElement>('[data-testid="history-comparison"] input[type="number"]')).map(i => i.value);
    const [start, end] = years();
    check(start !== end && host.querySelector('canvas'), 'Two distinct dates on an actual map');
    act(() => el('history-swap')!.click());
    await until(() => years()[0] === end && years()[1] === start, 'Swap did not reverse the dates');
    check(el('history-differences')!.textContent === before, 'Changed counts must be symmetric');
    const move = (n: string) => {
      const field = el('history-reference')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, n);
      act(() => { field.dispatchEvent(new Event('input', { bubbles: true })); });
    };
    move(start);
    await until(() => !el('history-changes') && el('history-differences')?.textContent?.includes('Sin diferencias'), 'Equal years');
    move(end);
    await until(() => el('history-changes')?.querySelector('details'), 'No changes after moving the slider');
    const details = el('history-changes')!.querySelector('details')!;
    const canvas = host.querySelector<HTMLCanvasElement>('canvas[tabindex="0"]')!;
    await act(async () => { await pause(450); });
    const pixels = canvas.toDataURL();
    act(() => details.parentElement!.querySelector('button')!.click());
    await until(() => canvas.toDataURL() !== pixels, 'Focusing a change must move the map');
    details.querySelector('summary')!.click();
    const event = details.querySelector('button')!;
    const date = event.textContent!.split(' · ')[0];
    act(() => event.click());
    await until(() => el('history-year-label')?.textContent === date && el('history-events')?.querySelector('li.rounded'), 'Event was not reached');
    act(() => el('history-compare')!.click());
    await until(() => !el('history-comparison'), 'Close comparison');
    check(!(await db.generatedWorlds.get(id))?.history, 'Comparing must not write history');
    return [String(before), 'Swapped dates, equal and reverse dates, place focus, link to event and close on a generated map'];
  } finally {
    act(() => root.unmount());
    host.remove();
    useLocaleStore.setState({ locale });
    await db.worldSnapshots.delete(id);
    await db.generatedWorlds.delete(id);
    await db.projects.delete(projectId);
  }
}
