// What chapters lose, against a year of invented work on an invented novel:
//   node scripts/run-cuts-tests.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDirectory = path.join(projectRoot, 'node_modules', '.cache', 'writers-hoard-tests');
const output = path.join(cacheDirectory, `writers-hoard-cuts-${process.pid}.mjs`);
await fs.mkdir(cacheDirectory, { recursive: true });
try {
  await esbuild.build({
    absWorkingDir: projectRoot, entryPoints: [path.join(projectRoot, 'tests', 'cuts-logic.ts')], outfile: output, bundle: true, platform: 'node', format: 'esm',
    packages: 'external', target: 'node20', tsconfig: path.join(projectRoot, 'tsconfig.app.json'), sourcemap: 'inline',
  });
  const suite = await import(`${pathToFileURL(output).href}?run=${Date.now()}`);
  for (const label of await suite.testCuts()) console.log(`PASS ${label}`);
} finally { await fs.rm(output, { force: true }); }
