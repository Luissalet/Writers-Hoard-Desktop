import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { createFamilyPage } from '../electron/familyPage/server';

/**
 * Serves the family's gestures, look and things from the window's own address
 * in development, as electron/rendererServer.ts does in the packaged app. The
 * handler comes from the bundle that `npm run electron:build` writes.
 */
export function familyPagePlugin(): Plugin {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return {
    name: 'writer-family-page',
    configureServer(server) {
      const bundle = path.join(root, 'dist-electron', 'familyPage.cjs');
      if (!existsSync(bundle)) return;
      const { createFamilyPage: create } = createRequire(import.meta.url)(bundle) as { createFamilyPage: typeof createFamilyPage };
      const appData = process.platform === 'win32' ? process.env.APPDATA :
        process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support') :
        process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
      const profile = process.env.WH_USER_DATA_DIR || path.join(appData || os.homedir(), 'writers-hoard');
      const page = create({
        tokenFile: path.join(profile, 'aibridge', 'token'), root,
        bridgeUrl: `http://127.0.0.1:${process.env.WH_AIBRIDGE_PORT || 8766}`,
        hosts: () => {
          const address = server.httpServer?.address();
          const port = address && typeof address === 'object' ? address.port : server.config.server.port ?? 5174;
          return [`127.0.0.1:${port}`, `localhost:${port}`];
        },
      });
      server.middlewares.use((req, res, next) => { void page(req, res).then(handled => { if (!handled) next(); }).catch(next); });
    },
  };
}
