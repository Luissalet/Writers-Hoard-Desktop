// What the shared page module asks of the family client: who this app is, where
// its key is kept and where the Hub listens. Plain Node on purpose: the
// development server loads it too, and it has no Electron.

export { modelQueue } from './modelQueue';

let tokenFile = '';

export function useTokenFile(file: string): void { tokenFile = file; }

export function status(): { app: string; tokenFile: string; hub: string } {
  return { app: 'writer', tokenFile, hub: (process.env.HOARD_HUB_URL || 'http://127.0.0.1:8810').replace(/\/+$/, '') };
}
