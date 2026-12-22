// Rehearse the invented scenes with a real model and leave what comes out to be read:
//   node scripts/run-rehearsal-session.mjs --url http://127.0.0.1:8888/v1 --model NAME --out DIR
//        [--scene maleta,peaje] [--takes 2] [--turns 14] [--no-pages] [--baseline] [--drafts 2] [--no-pick] [--pretend]
//        [--compare one,few,ear] the same scenes worked several ways, held against each other
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const value = (name, fallback) => { const at = args.indexOf(`--${name}`); return at >= 0 ? args[at + 1] : fallback; };
const out = value('out');
if (!out || (!args.includes('--pretend') && (!value('url') || !value('model')))) {
  console.error('Usage: node scripts/run-rehearsal-session.mjs --url URL/v1 --model NAME --out DIR [--scene a,b] [--takes 2] [--turns N] [--no-pages] [--baseline] [--drafts 2] [--no-pick] [--compare one,few,ear] [--pretend]');
  process.exit(2);
}
const cache = path.join(root, 'node_modules', '.cache', 'writers-hoard-tests');
const bundle = path.join(cache, `rehearsal-session-${process.pid}.mjs`);
await fs.mkdir(cache, { recursive: true });
try {
  await esbuild.build({ absWorkingDir: root, stdin: { contents: "export * from './tests/rehearsal-session'; export { pretendActors } from './tests/fixtures/pretendActors';", resolveDir: root, loader: 'ts' }, outfile: bundle, bundle: true, platform: 'node', format: 'esm', packages: 'external', target: 'node20', tsconfig: path.join(root, 'tsconfig.app.json') });
  const session = await import(pathToFileURL(bundle).href);
  const run = value('compare') ? session.compareWays : session.runRehearsalSession;
  console.log(await run({
    url: value('url', ''), model: value('model', ''), out: path.resolve(out), scenes: value('scene')?.split(','), takes: Number(value('takes', 2)), turns: value('turns') ? Number(value('turns')) : undefined,
    pages: !args.includes('--no-pages'), baseline: args.includes('--baseline'), drafts: Number(value('drafts', 2)), pick: !args.includes('--no-pick'), variants: value('compare')?.split(','), ...(args.includes('--pretend') ? { ask: session.pretendActors({ cutAt: 14 }).ask } : {}),
  }));
} finally { await fs.rm(bundle, { force: true }); }
