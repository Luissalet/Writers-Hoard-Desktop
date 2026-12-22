// Bundles the Electron main + preload TypeScript to CommonJS (.cjs).
//
// We emit .cjs explicitly so the output is treated as CommonJS regardless of
// the project's `"type": "module"` in package.json — sidestepping the whole
// ESM/CJS friction with Electron's main process and sandboxed preload.
//
// `electron`, `electron-updater` and `ffmpeg-static` stay external: they are
// resolved at runtime from node_modules (electron-updater/ffmpeg-static are
// production deps; ffmpeg-static is also asar-unpacked for execution).

import { copyFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const common = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: true,
  logLevel: 'info',
  external: ['electron', 'electron-updater', 'ffmpeg-static', '@huggingface/transformers', '@myriaddreamin/typst-ts-node-compiler'],
  // The forge bundles renderer-side worldgen modules, which import shared code
  // through the same `@/` alias Vite and the test harness use.
  alias: { '@': path.join(ROOT, 'src') },
};

/**
 * The family's shared modules are ES modules that find their data beside
 * themselves and carry a command line. In the CommonJS bundle, "beside" is
 * dist-electron and the command line (a top-level await) has no place.
 * `link` is what stands for the family client those modules import.
 */
const sharedModules = link => ({
  define: { 'import.meta.url': '__whModuleUrl' },
  banner: { js: "const __whModuleUrl = require('node:url').pathToFileURL(__filename).href;" },
  plugins: [{
    name: 'shared-modules',
    setup(builder) {
      builder.onResolve({ filter: /^\.\.\/hoard-link\.js$/ }, () => ({ path: path.join(ROOT, link) }));
      builder.onLoad({ filter: /vendor[\\/]hoard-commons[\\/][^\\/]+\.js$/ }, async ({ path: file }) => ({
        loader: 'js',
        contents: (await readFile(file, 'utf8')).replace(/^if \(process\.argv\[1\] && import\.meta\.url [^\r\n]*$/m, ''),
      }));
    },
  }],
});

await Promise.all([
  build({ ...common, entryPoints: ['electron/press/worker.ts'], outfile: 'dist-electron/press/worker.cjs' }),
  build({ ...common, entryPoints: ['electron/entityDetection/worker.ts'], outfile: 'dist-electron/entityDetection/worker.cjs' }),
  build({ ...common, entryPoints: ['electron/visualSearch/worker.ts'], outfile: 'dist-electron/visualSearch/worker.cjs' }),
  build({ ...common, ...sharedModules('electron/aibridge/hoardLink.ts'), entryPoints: ['electron/main.ts'], outfile: 'dist-electron/main.cjs' }),
  build({ ...common, ...sharedModules('electron/familyPage/link.ts'), entryPoints: ['electron/familyPage/server.ts'], outfile: 'dist-electron/familyPage.cjs' }),
  build({ ...common, entryPoints: ['electron/preload.ts'], outfile: 'dist-electron/preload.cjs' }),
  build({ ...common, entryPoints: ['electron/migrationPreload.ts'], outfile: 'dist-electron/migrationPreload.cjs' }),
  // La Forja: the worldgen engine bundled for dedicated OS processes.
  // @napi-rs/canvas stays external (a native .node resolved from
  // node_modules and asar-unpacked in packaged builds).
  build({
    ...common,
    external: [...common.external, '@napi-rs/canvas'],
    entryPoints: ['src/engines/worldgen/forge/regionForge.ts'],
    outfile: 'dist-electron/forge/regionForge.cjs',
  }),
  build({
    ...common,
    external: [...common.external, '@napi-rs/canvas'],
    entryPoints: ['src/engines/worldgen/forge/worldgenForge.ts'],
    outfile: 'dist-electron/forge/worldgenForge.cjs',
  }),
  build({
    ...common,
    target: 'node22',
    external: [],
    entryPoints: ['electron/wikiHosting/readerCli.ts'],
    outfile: 'dist-electron/wikiHosting/writer-wiki-host.cjs',
  }),
  // AI bridge MCP adapter: a plain Node process an external client spawns.
  // `electron` is NOT external here — it must not be imported at all, since
  // there is no Electron runtime to resolve it. Keeping it out of the external
  // list turns an accidental import into a build error instead of a crash on
  // the user's machine.
  build({
    ...common,
    external: [],
    entryPoints: ['electron/aibridge/mcpStdio.ts'],
    outfile: 'dist-electron/aibridge/mcpStdio.cjs',
  }),
]);
// What the window's own address serves is read next to the bundle at run time: every shared file goes there, as its manifest lists them.
const COMMONS = path.join(ROOT, 'electron/vendor/hoard-commons');
const { files: shared } = JSON.parse(await readFile(path.join(COMMONS, 'manifest.json'), 'utf8'));
await mkdir(path.join(ROOT, 'dist-electron/fonts'), { recursive: true });
await Promise.all(Object.keys(shared).map(file => copyFile(path.join(COMMONS, file), path.join(ROOT, 'dist-electron', file))));

console.log('[electron] bundled main.cjs + preload.cjs + forge/*.cjs + aibridge/mcpStdio.cjs + wikiHosting/writer-wiki-host.cjs → dist-electron/');
