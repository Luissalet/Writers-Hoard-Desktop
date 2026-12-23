// The press end to end without a window: the real worker sets a real book.
//   node scripts/run-press-tests.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cache = path.join(root, 'node_modules', '.cache', `writers-hoard-press-${process.pid}`);
const common = { absWorkingDir: root, bundle: true, platform: 'node', target: 'node20', alias: { '@': path.join(root, 'src') }, sourcemap: 'inline', logLevel: 'error' };
await fs.mkdir(cache, { recursive: true });
try {
  await esbuild.build({ ...common, format: 'cjs', external: ['@myriaddreamin/typst-ts-node-compiler'], entryPoints: ['electron/press/worker.ts'], outfile: path.join(cache, 'worker.cjs') });
  await esbuild.build({ ...common, format: 'esm', packages: 'external', entryPoints: ['tests/press-logic.ts'], outfile: path.join(cache, 'press-logic.mjs') });
  const { runPressTests } = await import(pathToFileURL(path.join(cache, 'press-logic.mjs')).href);
  for (const label of await runPressTests({ templates: path.join(root, 'electron', 'vendor', 'hoard-book'), worker: path.join(cache, 'worker.cjs') })) console.log(`PASS ${label}`);
} finally {
  await fs.rm(cache, { recursive: true, force: true });
}
