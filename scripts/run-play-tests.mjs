// The game engine without a window or a model server:
//   node scripts/run-play-tests.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cache = path.join(root, 'node_modules', '.cache', 'writers-hoard-tests');
const output = path.join(cache, `play-logic-${process.pid}.mjs`);
await fs.mkdir(cache, { recursive: true });
try {
  await esbuild.build({
    absWorkingDir: root, entryPoints: [path.join(root, 'tests', 'play-logic.ts')], outfile: output, bundle: true, platform: 'node', format: 'esm',
    packages: 'external', target: 'node20', tsconfig: path.join(root, 'tsconfig.app.json'), sourcemap: 'inline',
  });
  const { runPlayLogicTests } = await import(`${pathToFileURL(output).href}?run=${Date.now()}`);
  for await (const label of runPlayLogicTests()) console.log(`PASS ${label}`);
} finally { await fs.rm(output, { force: true }); }
