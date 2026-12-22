// Byte-for-byte upstream copies. Never edit electron/vendor/hoard-commons by hand.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const sourceFlag = args.indexOf('--source');
// The upstream folder is called Hoard Hub now; HoardLink is its old name.
const defaultSource = ['Hoard Hub', 'HoardLink'].map(name => path.join(root, '..', name)).find(candidate => existsSync(path.join(candidate, 'js', 'hoard-commons'))) ?? path.join(root, '..', 'HoardLink');
const source = path.resolve(sourceFlag >= 0 ? args[sourceFlag + 1] : defaultSource);
const destination = path.join(root, 'electron', 'vendor', 'hoard-commons');
const files = ['compare-film.js', 'compare-mesh.js', 'compare-pages.js', 'compare-slides.js', 'compare-solid.js', 'compare-sound.js', 'compare-view.js', 'compare-wave.js', 'compare.js', 'embed.js', 'fam-faults.js', 'fam-gestures.js', 'fam-modelq.js', 'fam-proposals.js', 'fam-taste.js', 'fam-undo.js', 'family-materials.json', 'fast.js', 'faults-watch.js', 'faults.js', 'fonts/OFL.txt', 'fonts/literata-italic.woff2', 'fonts/literata.woff2', 'fonts/radio-canada.woff2', 'gestures.js', 'hoard-theme.css', 'materials.js', 'media.js', 'modelq.js', 'motion.js', 'offline.js', 'place.js', 'player.js', 'proposal-tools.json', 'proposals.js', 'prose-data.js', 'prose-voice.js', 'prose-words.js', 'prose.js', 'server.js', 'text.js', 'voice-mic.js', 'voice.js', 'web.js', 'world.js'];
const contents = await Promise.all(files.map(file => readFile(path.join(source, 'js', 'hoard-commons', file))));
const license = await readFile(path.join(source, 'LICENSE'));
const pyproject = await readFile(path.join(source, 'pyproject.toml'), 'utf8');
const version = /^version\s*=\s*"([^"]+)"/m.exec(pyproject)?.[1];
if (!version) throw new Error('Cannot read upstream HoardLink version');
const manifest = Buffer.from(JSON.stringify({
  upstream: 'https://github.com/Luissalet/HoardLink', version,
  files: Object.fromEntries(files.map((file, i) => [file, createHash('sha256').update(contents[i]).digest('hex')])),
  license: createHash('sha256').update(license).digest('hex'),
}, null, 2) + '\n');
const entries = [...files.map((file, i) => [file, contents[i]]), ['LICENSE', license], ['manifest.json', manifest]];
if (!check) await mkdir(path.join(destination, 'fonts'), { recursive: true });
let drift = false;
for (const [file, bytes] of entries) {
  const target = path.join(destination, file);
  if (check) {
    const existing = await readFile(target).catch(() => Buffer.alloc(0));
    if (!existing.equals(bytes)) { console.error(`Upstream drift: ${file}`); drift = true; }
  } else {
    await writeFile(target, bytes);
  }
}
// The book engine: templates and fonts, the same files every app of the family sets its books with.
const bookSource = path.join(source, 'hoard_link', 'book'), bookTarget = path.join(root, 'electron', 'vendor', 'hoard-book');
const bookFiles = (await readdir(bookSource, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).map(entry => path.relative(bookSource, path.join(entry.parentPath, entry.name)));
for (const file of bookFiles) {
  const bytes = await readFile(path.join(bookSource, file)), target = path.join(bookTarget, file);
  if ((await readFile(target).catch(() => Buffer.alloc(0))).equals(bytes)) continue;
  if (check) { console.error(`Upstream drift: hoard-book/${file.split(path.sep).join('/')}`); drift = true; } else { await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, bytes); }
}
if (drift) process.exitCode = 1;
else console.log(`HoardLink ${version}: ${files.length} commons modules ${check ? 'verified' : 'synced'}`);
