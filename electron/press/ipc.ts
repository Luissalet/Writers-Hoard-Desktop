import { createHash } from 'node:crypto';
import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { app, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import type { PressAnswer, PressRequest } from './protocol';
import { PressRuntime } from './runtime';

let runtime: PressRuntime | undefined;
/** The press of this app: templates from the shared book engine, worker from the build. */
export function pressRuntime(): PressRuntime {
  runtime ??= new PressRuntime(
    app.isPackaged ? path.join(process.resourcesPath, 'book') : path.join(app.getAppPath(), 'electron', 'vendor', 'hoard-book'),
    path.join(__dirname, 'press', 'worker.cjs').replace('app.asar', 'app.asar.unpacked'),
  );
  return runtime;
}
export function closePress(): void { runtime?.close(); runtime = undefined; }

const ACTIONS = new Set(['set', 'compose', 'cover']);
const badRequest: PressAnswer = { ok: false, code: 'failed', error: 'Ask for a book to be set, composed or covered.' };

export function registerPressIpc(assertSender: (event: IpcMainInvokeEvent, channel: string) => void): void {
  ipcMain.handle('press:run', async (event, request: unknown, channel: unknown): Promise<PressAnswer> => {
    assertSender(event, 'press:run');
    const action = (request as { action?: unknown } | null)?.action;
    if (typeof action !== 'string' || !ACTIONS.has(action) || typeof (request as { book?: unknown }).book !== 'object') return badRequest;
    return pressRuntime().request(request as PressRequest, typeof channel === 'string' ? channel : undefined);
  });
  // A finished file, in the downloads of whoever asked for it at the window or
  // kept where another app, or an agent, can read it.
  const written = new Set<string>();
  ipcMain.handle('press:keep', async (event, name: unknown, bytes: unknown, place: unknown): Promise<{ ok: true; path: string } | { ok: false; error: string }> => {
    assertSender(event, 'press:keep');
    if (typeof name !== 'string' || !(bytes instanceof Uint8Array)) return { ok: false, error: 'A name and the bytes of the file are needed.' };
    const data = Buffer.from(bytes), safe = path.basename(name).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').trim().slice(-140) || 'book.pdf'; // eslint-disable-line no-control-regex
    if (place === 'downloads') {
      const folder = app.getPath('downloads'), { name: stem, ext } = path.parse(safe);
      await fs.mkdir(folder, { recursive: true });
      let file = path.join(folder, safe);
      for (let n = 2; existsSync(file); n += 1) file = path.join(folder, `${stem} (${n})${ext}`);
      await fs.writeFile(file, data);
      written.add(file);
      return { ok: true, path: file };
    }
    const dir = path.join(app.getPath('userData'), 'books', createHash('sha256').update(data).digest('hex').slice(0, 12));
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, safe), data);
    return { ok: true, path: path.join(dir, safe) };
  });
  ipcMain.handle('press:show', (event, file: unknown): void => {
    assertSender(event, 'press:show');
    if (typeof file === 'string' && written.has(file)) shell.showItemInFolder(file);
  });
  app.once('before-quit', closePress);
}
