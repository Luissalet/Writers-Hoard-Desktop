// The readers with a real model, on the invented novel of the tests:
//   node scripts/readers-live.mjs --url http://<server>:8888/v1 [--model id] [--lanes 6] [--readers 5] [--shape json|schema|none] [--out notes.json]
//   node scripts/readers-live.mjs --pretend        the same without a model
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({ options: { url: { type: 'string' }, model: { type: 'string' }, lanes: { type: 'string' }, readers: { type: 'string' }, shape: { type: 'string' }, temperature: { type: 'string' }, out: { type: 'string' }, pretend: { type: 'boolean' } } });
const output = path.join(root, 'node_modules', '.cache', 'writers-hoard-tests', `readers-live-${process.pid}.mjs`);
await fs.mkdir(path.dirname(output), { recursive: true });
try {
  await esbuild.build({ absWorkingDir: root, entryPoints: [path.join(root, 'tests', 'readers-live.ts')], outfile: output, bundle: true, platform: 'node', format: 'esm', packages: 'external', target: 'node20', tsconfig: path.join(root, 'tsconfig.app.json'), define: { 'process.env.NODE_ENV': '"test"' } });
  const { readersLive } = await import(pathToFileURL(output).href);
  const number = (value) => (value === undefined ? undefined : Number(value));
  process.exitCode = await readersLive({ ...values, lanes: number(values.lanes), readers: number(values.readers), temperature: number(values.temperature), out: values.out && path.resolve(values.out) }) ? 0 : 1;
} finally { await fs.rm(output, { force: true }); }
