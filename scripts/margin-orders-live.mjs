// Orders at the margin with a real model, on an invented chapter:
//   node scripts/margin-orders-live.mjs --url http://<server>:8888/v1 [--model id] [--times 2] [--temperature 0.7] [--out answers.md]
//   node scripts/margin-orders-live.mjs --pretend        the same without a model
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({ options: { url: { type: 'string' }, model: { type: 'string' }, times: { type: 'string' }, temperature: { type: 'string' }, out: { type: 'string' }, pretend: { type: 'boolean' } } });
const output = path.join(root, 'node_modules', '.cache', 'writers-hoard-tests', `margin-orders-live-${process.pid}.mjs`);
await fs.mkdir(path.dirname(output), { recursive: true });
try {
  await esbuild.build({ absWorkingDir: root, entryPoints: [path.join(root, 'tests', 'margin-orders-live.ts')], outfile: output, bundle: true, platform: 'node', format: 'esm', packages: 'external', target: 'node20', tsconfig: path.join(root, 'tsconfig.app.json'), logLevel: 'silent' });
  const { marginOrdersLive } = await import(pathToFileURL(output).href);
  const number = (value) => (value === undefined ? undefined : Number(value));
  process.exitCode = await marginOrdersLive({ ...values, times: number(values.times), temperature: number(values.temperature), out: values.out && path.resolve(values.out) });
} finally { await fs.rm(output, { force: true }); }
