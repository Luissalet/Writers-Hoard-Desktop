// The proposals a backup takes along, with the real store at both ends:
//   node scripts/run-proposal-copies-tests.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDirectory = path.join(projectRoot, 'node_modules', '.cache', 'writers-hoard-tests');
const output = path.join(cacheDirectory, `writers-hoard-proposal-copies-${process.pid}.mjs`);
await fs.mkdir(cacheDirectory, { recursive: true });
try {
  await esbuild.build({
    absWorkingDir: projectRoot, entryPoints: [path.join(projectRoot, 'tests', 'proposal-copies-main.ts')], outfile: output, bundle: true, platform: 'node', format: 'esm', define: { 'import.meta.url': JSON.stringify(pathToFileURL(path.join(projectRoot, 'electron', 'vendor', 'hoard-commons', 'fam-proposals.js')).href) },
    packages: 'external', plugins: [{ name: 'quiet-family', setup(builder) {
      builder.onResolve({ filter: /^\.\.\/hoard-link\.js$/ }, () => ({ path: 'hoard-link', namespace: 'quiet' }));
      builder.onLoad({ filter: /.*/, namespace: 'quiet' }, () => ({ contents: "export const emit = () => {}, status = () => ({}), muted = work => work(), modelQueue = { said: () => ({}) }; export class Muted extends Error {}" }));
    } }], target: 'node22', tsconfig: path.join(projectRoot, 'tsconfig.app.json'), sourcemap: 'inline',
  });
  const suite = await import(`${pathToFileURL(output).href}?run=${Date.now()}`);
  for (const label of await suite.testProposalCopies()) console.log(`PASS ${label}`);
} finally { await fs.rm(output, { force: true }); }
