// The window as it is served when the Hub opens Writer: built once, and again
// only when something it is made of has changed.
//   node scripts/build-renderer.mjs           builds it if it is out of date
//   node scripts/build-renderer.mjs --force   builds it anyway
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
// Nobody watches this folder: what is written here does not reload a window open from its sources.
const cache = path.join(root, 'node_modules', '.cache', 'writers-hoard'), next = path.join(cache, `window-${process.pid}`), old = path.join(cache, `before-${process.pid}`);
const receipt = path.join(cache, 'built.json');
/** What the window is made of, besides the modules it imports from other folders. */
const ALWAYS = ['src', 'public', 'index.html', 'quick-note.html', 'vite.config.ts', 'package-lock.json', 'tsconfig.app.json', 'scripts/build-renderer.mjs'];

const mark = (stat) => `${stat.size}:${Math.round(stat.mtimeMs)}`;
async function walk(name, into) {
  if (name.includes('.generated.')) return; // The build itself writes these.
  const full = path.join(root, name), stat = await fs.stat(full).catch(() => null);
  if (!stat) return;
  if (stat.isFile()) { into[name] = mark(stat); return; }
  await Promise.all((await fs.readdir(full)).map(entry => walk(`${name}/${entry}`, into)));
}
async function marks(others) {
  const into = {};
  await Promise.all([...ALWAYS, ...others].map(name => walk(name, into)));
  return into;
}
const same = (a, b) => { const names = Object.keys(a); return names.length === Object.keys(b).length && names.every(name => a[name] === b[name]); };

/** Whether what is built is what the sources say now. */
export async function rendererIsBuilt() {
  try {
    const saved = JSON.parse(await fs.readFile(receipt, 'utf8'));
    if (mark(await fs.stat(path.join(dist, 'index.html'))) !== saved.index) return false;
    return same(saved.files, await marks(saved.others));
  } catch { return false; }
}

/** Each build has its own folder, so opening the app twice does not mix two of them; what a stopped one left goes. */
async function clearAbandoned() {
  for (const name of await fs.readdir(cache)) {
    const pid = Number(/^(?:window|before)-?(\d*)$/.exec(name)?.[1] ?? NaN);
    if (Number.isNaN(pid)) continue;
    try { if (pid && pid !== process.pid) { process.kill(pid, 0); continue; } } catch (error) { if (error.code === 'EPERM') continue; }
    await fs.rm(path.join(cache, name), { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function buildRenderer() {
  process.env.NODE_ENV = 'production';
  const { build } = await import('vite');
  const seen = new Set(), before = await marks([]);
  await fs.mkdir(cache, { recursive: true });
  await clearAbandoned();
  await build({
    root, configFile: path.join(root, 'vite.config.ts'), base: './', logLevel: 'error',
    build: { outDir: next, emptyOutDir: true },
    plugins: [{ name: 'writer-made-of', moduleParsed({ id }) { seen.add(id.split('?')[0]); } }],
  });
  const others = [...seen].map(id => path.relative(root, id).replaceAll('\\', '/'))
    .filter(name => !name.startsWith('..') && !path.isAbsolute(name) && !name.includes('node_modules/') && !name.startsWith('src/') && !name.includes('\0') && !name.includes('.generated.') && !ALWAYS.includes(name));
  // Something changed while it was being built: it serves, and it is built again the next time.
  const files = await marks(others), whole = Object.keys(before).every(name => before[name] === files[name]);
  await fs.rm(old, { recursive: true, force: true });
  await fs.rename(dist, old).catch(error => { if (error.code !== 'ENOENT') throw error; });
  try { await fs.rename(next, dist); } catch (error) { await fs.rename(old, dist).catch(() => undefined); throw error; }
  await fs.rm(old, { recursive: true, force: true }).catch(() => undefined);
  if (whole) await fs.writeFile(receipt, JSON.stringify({ index: mark(await fs.stat(path.join(dist, 'index.html'))), others, files }));
  else await fs.rm(receipt, { force: true });
  return whole;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { os.setPriority(os.constants.priority.PRIORITY_LOW); } catch { /* it takes the priority it has */ }
  if (!process.argv.includes('--force') && await rendererIsBuilt()) console.log('[desktop] the window is already built');
  else { const started = Date.now(); const whole = await buildRenderer(); console.log(`[desktop] window built in ${Math.round((Date.now() - started) / 1000)} s${whole ? '' : '; its sources changed meanwhile'}`); }
}
