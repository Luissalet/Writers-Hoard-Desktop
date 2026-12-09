// The two family routes of the AI bridge, over real HTTP against the real listener:
//   GET  /api/knowledge     the library's read status; must never start the worker
//   POST /api/family/open   a family URI to show; only a URI this app has a place for
// Runs under Electron with a throwaway profile and a synthetic worker. No window is
// created and no real library, hub or memory is contacted.
//   electron scripts/run-family-open-bridge-tests.cjs [results.json]
const { app } = require('electron');
const esbuild = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const http = require('node:http');

const root = path.resolve(__dirname, '..');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wh-family-open-'));
app.setPath('userData', path.join(directory, 'profile'));
const passed = [];

function assert(value, note) { if (!value) throw new Error(note); }
function freePort() {
  return new Promise(resolve => { const probe = net.createServer(); probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); }); });
}
function call(base, method, route, { token, body, origin } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}), ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}) };
    const req = http.request(base + route, { method, headers }, res => {
      let text = '';
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } resolve({ status: res.statusCode, json, text }); });
    });
    req.on('error', reject);
    req.end(payload || undefined);
  });
}

async function main() {
  process.env.WH_AIBRIDGE_PORT = String(await freePort());
  await esbuild.build({
    stdin: { contents: `export * from './electron/aibridge/server'; export * from './electron/aibridge/state'; export { configurePublishing, publishingService, closePublishing } from './electron/publishing/service';`, resolveDir: root },
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], alias: { '@': path.join(root, 'src') }, outfile: path.join(directory, 'native.cjs'), logLevel: 'warning',
  });
  await app.whenReady();
  const native = require(path.join(directory, 'native.cjs'));

  const peer = path.join(directory, 'peer.cjs');
  const workDir = path.join(directory, 'worker');
  fs.mkdirSync(workDir, { recursive: true });
  fs.writeFileSync(peer, `const fs=require('node:fs'),path=require('node:path');const dir=process.argv[2];
fs.appendFileSync(path.join(dir,'starts.log'),'start\\n');
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const m=JSON.parse(line), reply=result=>process.stdout.write(JSON.stringify({id:m.id,ok:true,result})+'\\n');
 if(m.op==='init')reply({pid:process.pid});
 else if(m.op==='set')reply({enabled:m.enabled});
 else if(m.op==='status')reply({modules:[]});
 else if(m.op==='shutdown'){reply({});process.exit(0);}
 else if(m.path==='/library/api/knowledge/settings')reply({status:200,type:'application/json',base64:Buffer.from(JSON.stringify({backend:'shadow',effective:'shadow',comparisons:4,mean_overlap:0.5,errors:0,last_error:'',mopple_reachable:true,dropped:0,title:'A Private Title'})).toString('base64')});
 else reply({status:200,type:'application/json',base64:Buffer.from('{}').toString('base64')});
});`);
  const starts = () => (fs.existsSync(path.join(workDir, 'starts.log')) ? fs.readFileSync(path.join(workDir, 'starts.log'), 'utf8').trim().split('\n').length : 0);
  // The library is ON in the saved configuration and its worker is not running: the state right after opening the app.
  const configFile = path.join(directory, 'profile', 'publishing', 'modules.json');
  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify({ enabled: ['library'], automatic: [] }));
  native.configurePublishing({ configFile, dataDir: path.join(directory, 'data'), command: process.execPath, args: [peer, workDir], cwd: root });
  // Under Electron, process.execPath is Electron itself: make the stand-in worker run as plain Node.
  process.env.ELECTRON_RUN_AS_NODE = '1';

  await native.setBridgeConfig({ enabled: true, writesEnabled: false });
  const token = await native.getBridgeToken();
  const deliveries = [];
  let windowUp = true;
  await native.startAiBridge({ version: 'family-open-qa', hasWindow: () => windowUp, openFamily: async delivery => { deliveries.push(delivery); return { opened: windowUp }; } });
  const base = native.AI_BRIDGE_URL;
  try {
    // ---- GET /api/knowledge ---------------------------------------------------
    assert((await call(base, 'GET', '/api/knowledge')).status === 401, 'knowledge without a token is 401');
    assert((await call(base, 'GET', '/api/knowledge', { token: 'wrong' })).status === 401, 'knowledge with a wrong token is 401');
    assert((await call(base, 'GET', '/api/knowledge', { token, origin: 'http://evil.example' })).status === 403, 'knowledge with an Origin is 403');
    passed.push('GET /api/knowledge: 401 without a valid token, 403 with an Origin');
    for (let i = 0; i < 20; i++) {
      const reply = await call(base, 'GET', '/api/knowledge', { token });
      assert(reply.status === 200 && reply.json.ok === true && !('knowledge' in reply.json), `probe ${i}: no block while the worker is not running`);
    }
    const before = await call(base, 'GET', '/api/publishing/modules', { token });
    assert(before.status === 200 && before.json.enabled.includes('library') && before.json.pid === null && before.json.running === false, 'after 20 probes the library is ON and its worker has no pid');
    assert(starts() === 0, 'no worker process was ever started by the probes');
    passed.push('GET /api/knowledge: library ON, worker not running, 20 probes: pid stays null and nothing starts');

    const health = await call(base, 'GET', '/api/health');
    assert(health.status === 200 && !('knowledge' in health.json), 'health still says nothing about the library');

    // Start the worker the way the app does (a real request for the module), then probe again.
    await native.publishingService().request('GET', '/library/api/health');
    assert(starts() === 1, 'the module request started the worker');
    const up = await call(base, 'GET', '/api/knowledge', { token });
    assert(up.status === 200 && up.json.knowledge && up.json.knowledge.backend === 'shadow' && up.json.knowledge.comparisons === 4 && up.json.knowledge.mopple_reachable === true, 'with the worker up the block is returned');
    assert(!JSON.stringify(up.json).includes('Private'), 'the block carries counters, never a title');
    assert(up.json.knowledge.last_error === null, 'an empty last error reads as null');
    passed.push('GET /api/knowledge: with the worker up, the reduced block (backend, effective, comparisons, overlap, errors, reachable, dropped)');

    // ---- POST /api/family/open ------------------------------------------------
    assert((await call(base, 'POST', '/api/family/open', { body: { uri: 'hoard://borges/document/41' } })).status === 401, 'open without a token is 401');
    assert((await call(base, 'POST', '/api/family/open', { token, origin: 'http://127.0.0.1:5174', body: { uri: 'hoard://borges/document/41' } })).status === 403, 'open with an Origin is 403');
    assert((await call(base, 'GET', '/api/family/open?uri=hoard://borges/document/41', { token })).status === 404, 'there is no GET that navigates');
    assert(deliveries.length === 0, 'nothing refused ever reaches the window');
    passed.push('POST /api/family/open: 401 without a token, 403 with an Origin, no GET variant');

    const opened = await call(base, 'POST', '/api/family/open', { token, body: { uri: 'hoard://borges/document/41', locator: 'unit/3/chunk/7', path: '/settings/ai', url: 'http://evil.example/' } });
    assert(opened.status === 200 && opened.json.ok === true && opened.json.opened === true && opened.json.exact === true, 'a library document is accepted');
    assert(JSON.stringify(deliveries[0]) === JSON.stringify({ focusOnly: false, uri: 'hoard://borges/document/41', locator: 'unit/3/chunk/7', exact: true }), 'the window gets the URI and the locator and nothing else');
    const project = await call(base, 'POST', '/api/family/open', { token, body: { uri: 'hoard://writer/project/abc-123' } });
    assert(project.status === 200 && project.json.exact === true && deliveries[1].uri === 'hoard://writer/project/abc-123', 'a project is accepted');
    const collection = await call(base, 'POST', '/api/family/open', { token, body: { uri: 'hoard://borges/collection/2' } });
    assert(collection.status === 200 && collection.json.exact === false, 'a collection opens the list and says it is not exact');
    const focus = await call(base, 'POST', '/api/family/open', { token, body: {} });
    assert(focus.status === 200 && focus.json.opened === true && deliveries[3].focusOnly === true, 'an empty request only brings the window forward');
    passed.push('POST /api/family/open: document with passage, project, collection (not exact) and focus-only are delivered to the window');

    const count = deliveries.length;
    for (const body of [{ uri: 'hoard://links/link/5' }, { uri: 'hoard://borges/document/abc' }, { uri: 'http://127.0.0.1:5174/#/project/x' }, { uri: '/project/x' }, { uri: '#/settings/ai' }, { uri: 'hoard://writer/project/..' }, { uri: 'hoard://writer/codex/c1' }, { locator: 'unit/1' }, { uri: 'hoard://borges/document/1', locator: 9 }]) {
      const reply = await call(base, 'POST', '/api/family/open', { token, body });
      assert(reply.status === 400 && reply.json.code === 'bad_uri', `should be 400: ${JSON.stringify(body)} -> ${reply.status}`);
    }
    assert(deliveries.length === count, 'a refused URI never reaches the window');
    passed.push('POST /api/family/open: another app\'s URI, a route, a URL, a bad id and a locator without a URI are 400 and reach nothing');

    windowUp = false;
    const none = await call(base, 'POST', '/api/family/open', { token, body: { uri: 'hoard://borges/document/41' } });
    assert(none.status === 503 && none.json.ok === false && none.json.code === 'no-window', 'no window to show it in is 503');
    windowUp = true;
    assert(starts() === 1, 'opening a URI never starts a worker');

    await native.setBridgeConfig({ enabled: false });
    assert((await call(base, 'GET', '/api/knowledge', { token })).status === 503, 'a bridge that is switched off answers 503 to knowledge');
    assert((await call(base, 'POST', '/api/family/open', { token, body: {} })).status === 503, 'and to open');
    passed.push('Both routes: 503 with no window to deliver to, and when the bridge is switched off');
  } finally {
    native.stopAiBridge();
    await native.closePublishing().catch(() => undefined);
  }
}

const out = process.argv.find(arg => arg.endsWith('.json'));
main().then(() => {
  for (const line of passed) console.log('PASS ' + line);
  if (out) fs.writeFileSync(out, JSON.stringify({ ok: true, passed }, null, 2));
  fs.rmSync(directory, { recursive: true, force: true });
  app.exit(0);
}).catch(error => {
  console.error(error);
  if (out) fs.writeFileSync(out, JSON.stringify({ ok: false, passed, error: String(error && error.stack || error) }, null, 2));
  app.exit(1);
});
