// Family integration, the parts that need no window:
//   1. the main-process rules for family URIs (tests/family-open-main.ts);
//   2. the publishing service's status block for the family's panel: it must never
//      start the worker, and a profile's first-run defaults.
// The worker is a synthetic stand-in; no real library, hub or memory is contacted.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = await mkdtemp(path.join(os.tmpdir(), 'writer-family-open-'));
const require = createRequire(import.meta.url);
const instances = [];
try {
  const bundle = path.join(temp, 'bundle.cjs');
  await build({ stdin: { contents: `export { runFamilyOpenMainTests } from './tests/family-open-main'; export { PublishingService, knowledgeSummary } from './electron/publishing/service';`, resolveDir: root },
    outfile: bundle, bundle: true, platform: 'node', format: 'cjs', external: ['electron'], alias: { '@': path.join(root, 'src') }, logLevel: 'warning' });
  const { runFamilyOpenMainTests, PublishingService, knowledgeSummary } = require(bundle);

  for (const line of await runFamilyOpenMainTests()) console.log('PASS ' + line);

  // ---- the status block ------------------------------------------------------
  const summary = knowledgeSummary({ backend: 'shadow', effective: 'shadow', comparisons: 3, mean_overlap: 0.5, errors: 1, mopple_reachable: false, dropped: 0,
    last_error: 'timeout after 5.0s asking http://127.0.0.1:8810 for "a private query"', note: 'free text', title: 'A Private Title', path: 'C:/private/file.pdf' });
  assert.deepEqual(summary, { backend: 'shadow', effective: 'shadow', comparisons: 3, mean_overlap: 0.5, errors: 1, mopple_reachable: false, dropped: 0, last_error: 'timeout' });
  assert.equal(knowledgeSummary({ backend: 'local', last_error: '¡fallo raro!' }).last_error, 'error');
  assert.equal(knowledgeSummary({ backend: 'local', last_error: '' }).last_error, null);
  for (const bad of [null, [], 'shadow', { comparisons: 3 }]) assert.equal(knowledgeSummary(bad), null);
  console.log('PASS Knowledge block: counters only; no titles, paths, queries or raw error text');

  // A stand-in worker: answers the protocol, counts its starts and its knowledge requests, and
  // behaves as the `mode` file says (ok | slow | error | http500).
  const peer = path.join(temp, 'peer.cjs');
  await writeFile(peer, `const fs=require('node:fs'),path=require('node:path');const dir=process.argv[2];
fs.appendFileSync(path.join(dir,'starts.log'),'start '+(process.env.WRITER_KNOWLEDGE_DEFAULT||'unset')+'\\n');
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const m=JSON.parse(line), reply=result=>process.stdout.write(JSON.stringify({id:m.id,ok:true,result})+'\\n');
 if(m.op==='init')reply({pid:process.pid});
 else if(m.op==='set')reply({enabled:m.enabled});
 else if(m.op==='status')reply({modules:[]});
 else if(m.op==='shutdown'){reply({});process.exit(0);}
 else if(m.path==='/library/api/knowledge/settings'){
  fs.appendFileSync(path.join(dir,'asked.log'),'asked\\n');
  let mode='ok';try{mode=fs.readFileSync(path.join(dir,'mode'),'utf8').trim();}catch{}
  const body=status=>reply({status,type:'application/json',base64:Buffer.from(JSON.stringify({backend:'shadow',effective:'shadow',comparisons:2,mean_overlap:0.75,errors:0,last_error:'',mopple_reachable:true,dropped:0,secret_title:'A Private Title'})).toString('base64')});
  if(mode==='ok')body(200);else if(mode==='http500')body(500);
  else if(mode==='error')process.stdout.write(JSON.stringify({id:m.id,ok:false,error:'boom'})+'\\n');
 }
 else reply({status:200,type:'application/json',base64:Buffer.from('{}').toString('base64')});
});`);
  const lines = async (dir, name) => existsSync(path.join(dir, name)) ? (await readFile(path.join(dir, name), 'utf8')).trim().split('\n').length : 0;
  function make(name, extra = {}) {
    const dir = path.join(temp, name);
    const instance = new PublishingService({ configFile: path.join(dir, 'modules.json'), dataDir: path.join(dir, 'data'), command: process.execPath, args: [peer, dir], cwd: root, ...extra });
    instances.push(instance);
    return { dir, instance };
  }
  const { mkdir } = await import('node:fs/promises');

  // 1. Everything off: nothing is started, nothing is reported.
  { const { dir, instance } = make('off'); await mkdir(dir, { recursive: true });
    for (let i = 0; i < 20; i++) assert.equal(await instance.knowledgeBlock(), null);
    assert.equal(instance.running, false); assert.equal((await instance.status()).pid, null); assert.equal(await lines(dir, 'starts.log'), 0); }
  console.log('PASS Knowledge status: with every module off, 20 probes start nothing and report nothing');

  // 2. The library is ON in the saved configuration but its worker has not been started (the normal state
  //    after opening the app): probing must not wake it.
  { const { dir, instance } = make('on-not-started'); await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'modules.json'), JSON.stringify({ enabled: ['library'], automatic: [] }));
    for (let i = 0; i < 20; i++) assert.equal(await instance.knowledgeBlock(), null);
    const status = await instance.status();
    assert.deepEqual(status.enabled, ['library']); assert.equal(status.running, false); assert.equal(status.pid, null);
    assert.equal(instance.running, false); assert.equal(await lines(dir, 'starts.log'), 0); }
  console.log('PASS Knowledge status: library ON with a worker that is not running, 20 probes, pid stays null (no start)');

  // 3. Worker up: the block, reduced; reused for 10 s; gone the moment the module goes off or the service closes.
  { const { dir, instance } = make('ready', { knowledgeDefault: 'shadow' }); await mkdir(dir, { recursive: true });
    await instance.setModule('library', true);
    const block = await instance.knowledgeBlock();
    assert.deepEqual(block, { backend: 'shadow', effective: 'shadow', comparisons: 2, mean_overlap: 0.75, errors: 0, mopple_reachable: true, dropped: 0, last_error: null });
    for (let i = 0; i < 20; i++) assert.deepEqual(await instance.knowledgeBlock(), block);
    assert.equal(await lines(dir, 'asked.log'), 1, 'the answer is reused, the worker is asked once');
    assert.deepEqual(await instance.knowledgeBlock(Date.now() + 11_000), block);
    assert.equal(await lines(dir, 'asked.log'), 2, 'after 10 s the worker is asked again');
    assert.equal((await readFile(path.join(dir, 'starts.log'), 'utf8')).trim(), 'start shadow', 'the host default reaches the worker');
    await instance.setModule('paperwork', true);
    await instance.setModule('library', false);
    assert.equal(instance.running, true);
    assert.equal(await instance.knowledgeBlock(), null, 'a module that is off reports nothing even with the worker up');
    await instance.close();
    assert.equal(await instance.knowledgeBlock(), null); assert.equal(instance.running, false);
    assert.equal(await lines(dir, 'starts.log'), 1); }
  console.log('PASS Knowledge status: worker up gives the reduced block, cached 10 s; module off or service closed gives nothing');

  // 4. A worker that does not answer, answers an error or a failure status: no block, quickly, and nothing queues up.
  for (const mode of ['slow', 'error', 'http500']) {
    const { dir, instance } = make(mode); await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'mode'), mode);
    await instance.setModule('library', true);
    const started = Date.now();
    const answers = await Promise.all(Array.from({ length: 10 }, () => instance.knowledgeBlock()));
    assert.ok(answers.every(value => value === null)); assert.ok(Date.now() - started < 3000, 'a silent worker is given up on in under a second');
    assert.equal(await instance.knowledgeBlock(), null);
    assert.equal(await lines(dir, 'asked.log'), 1, 'concurrent and repeated probes share one question');
    assert.equal((await instance.status()).running, true, 'the service is still usable');
    await instance.setModule('library', false);
    assert.equal(instance.running, false);
  }
  console.log('PASS Knowledge status: silent, failing and HTTP-500 workers give no block within the limit; probes do not pile up');

  // 5. First-run defaults: only when there is no configuration file at all.
  { const { dir, instance } = make('fresh', { defaultEnabled: ['library', 'nonsense'] });
    const status = await instance.status();
    assert.deepEqual(status.enabled, ['library']); assert.equal(status.running, false); assert.equal(instance.running, false);
    assert.deepEqual(JSON.parse(await readFile(path.join(dir, 'modules.json'), 'utf8')).enabled, ['library'], 'the choice is written once');
    assert.equal(await lines(dir, 'starts.log'), 0, 'a default never starts the worker'); }
  { const { dir, instance } = make('existing', { defaultEnabled: ['library'] }); await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'modules.json'), JSON.stringify({ enabled: [], automatic: [] }));
    assert.deepEqual((await instance.status()).enabled, [], 'an existing profile keeps what it had'); }
  { const { dir, instance } = make('corrupt', { defaultEnabled: ['library'] }); await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'modules.json'), '{ not json');
    assert.deepEqual((await instance.status()).enabled, []);
    assert.equal(await readFile(path.join(dir, 'modules.json'), 'utf8'), '{ not json', 'an unreadable file is not replaced'); }
  { const { instance } = make('no-defaults');
    assert.deepEqual((await instance.status()).enabled, [], 'without defaults the first run stays off'); }
  console.log('PASS Publishing defaults: applied and saved only when no configuration exists; an existing or unreadable file wins; nothing is started');
} finally {
  await Promise.all(instances.map(instance => instance.close().catch(() => undefined)));
  const resolved = path.resolve(temp);
  if (resolved.startsWith(path.resolve(os.tmpdir()) + path.sep)) await rm(resolved, { recursive: true, force: true }).catch(() => undefined);
}
