const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const ts = require('typescript');

function load(relative, dependencies) {
  const source = fs.readFileSync(path.resolve(__dirname, '..', relative), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const module = { exports: {} };
  function dependency(name) {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`);
    return dependencies[name];
  }
  new Function('require', 'module', 'exports', outputText)(dependency, module, module.exports);
  return module.exports;
}

test('the real bridge handles only the authenticated probe without audit or key writes', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'writer-link-health-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const token = 'd'.repeat(64);
  const tokenFile = path.join(dir, 'token');
  const keysFile = path.join(dir, 'keys.json');
  fs.writeFileSync(tokenFile, token);
  const { createKeyStore } = load('electron/aibridge/keys.ts', {
    'node:crypto': crypto, 'node:fs': fs, 'node:path': path,
  });
  const bridgeKeys = createKeyStore({ dir: () => dir, now: () => 100_000 });
  let handler;
  let config = { enabled: true, writesEnabled: false };
  const events = [];
  const unexpected = () => assert.fail('Probe accessed a renderer, engine or audit store');
  const standardTool = { name: 'existing', description: 'Existing tool' };
  const server = load('electron/aibridge/server.ts', {
    'node:http': {
      createServer(callback) {
        handler = callback;
        return {
          on() {},
          listen(_port, host, ready) {
            assert.equal(host, '127.0.0.1');
            ready();
          },
          close() {},
        };
      },
    },
    '@/services/aiBridge/manifest': {
      BRIDGE_TOOLS: [standardTool], BRIDGE_INSTRUCTIONS: 'Existing instructions',
      getBridgeTool: name => {
        assert.notEqual(name, 'writer_link_health');
        return undefined;
      },
      selectTools: () => [standardTool],
    },
    './rpc': { callRenderer: unexpected, pendingCallCount: unexpected },
    './executor': { executeTool: unexpected },
    '../fiction/service': { fictionService: unexpected },
    '../publishing/service': { publishingService: unexpected },
    '../publishing/compat': {
      callPublishingCompat: unexpected, publishingCompatModule: unexpected, publishingCompatTools: unexpected,
    },
    '../familyOpen': { parseOpenDelivery: unexpected },
    './family': {
      emitFamilyEvent: (type, payload) => events.push({ type, payload }), familyHealthBlock: unexpected,
    },
    './state': {
      appendAudit: unexpected, getAuditRecord: unexpected,
      getBridgeConfig: async () => config, bridgeKeys, readAudit: unexpected, undoneIndices: unexpected,
    },
  });
  await server.startAiBridge({ version: 'test', hasWindow: unexpected });
  t.after(server.stopAiBridge);

  const request = (method, url, body, headers = {}) => new Promise((resolve, reject) => {
    const stream = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
    Object.assign(stream, { method, url, headers, socket: { remoteAddress: '127.0.0.1' } });
    let status;
    handler(stream, {
      writeHead(value) { status = value; },
      end(raw) { resolve({ status, body: JSON.parse(raw) }); },
      destroy() { reject(Error('Response was destroyed')); },
    });
  });

  const catalogue = await request('GET', '/api/agent/tools');
  assert.equal(catalogue.status, 200);
  const [probe, existing] = catalogue.body.tools;
  assert.equal(probe.name, 'writer_link_health');
  assert.equal(probe.annotations.readOnlyHint, true);
  assert.deepEqual(probe.inputSchema.required ?? [], []);
  assert.deepEqual(existing, standardTool);
  const body = { name: probe.name };
  const auth = { authorization: 'Bearer ' + token };
  const response = { ok: true, app: 'writer', status: 'ready' };
  assert.equal((await request('POST', '/api/agent/call', body)).status, 401);
  assert.equal((await request('POST', '/api/agent/call', body, { ...auth, origin: 'http://studio.invalid' })).status, 403);
  assert.deepEqual(await request('POST', '/api/agent/call', body, auth), { status: 200, body: response });
  assert.equal(fs.existsSync(keysFile), false, 'The legacy key must work before migration');
  assert.equal(fs.readFileSync(tokenFile, 'utf8'), token);
  const makeKey = (id, secret, revokedAt) => ({
    id, label: id, createdAt: 1, tokenHash: crypto.createHash('sha256').update(secret).digest('hex'),
    ...(revokedAt === undefined ? {} : { revokedAt }),
  });
  const file = JSON.stringify({ version: 1, keys: [makeKey('agent', 'active-key'), makeKey('disabled', 'revoked-key', 2)] });
  fs.writeFileSync(keysFile, file);
  assert.deepEqual(await request('POST', '/api/agent/call?query=1', { tool: probe.name, args: {} },
    { authorization: 'Bearer active-key' }), { status: 200, body: response });
  assert.equal((await request('POST', '/api/agent/call', body, { authorization: 'Bearer revoked-key' })).body.code, 'revoked-token');
  assert.deepEqual(await request('POST', '/api/call', { tool: probe.name }, auth),
    { status: 200, body: { ok: true, tool: probe.name, result: response } });
  assert.equal((await request('POST', '/api/agent/call', { ...body, arguments: [] }, auth)).status, 400);
  assert.equal((await request('POST', '/api/agent/call', { ...body, arguments: { extra: 1 } }, auth)).status, 400);
  for (const route of ['/api/agent/call/', '/api/agent/CALL', '/api/agent/CALL/', '/api/CALL/', '/api/agent/call//']) {
    assert.equal((await request('POST', route, body, auth)).status, 404);
  }
  config = { enabled: false, writesEnabled: false };
  assert.equal((await request('POST', '/api/agent/call', body, auth)).status, 503);
  config = { enabled: true, writesEnabled: false };
  assert.deepEqual(events, []);
  assert.equal(fs.readFileSync(keysFile, 'utf8'), file);
  assert.equal(fs.readFileSync(tokenFile, 'utf8'), token);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['keys.json', 'token']);

  const regular = await request('POST', '/api/agent/call', { name: 'ordinary-unknown' }, auth);
  assert.equal(regular.status, 404);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'agent.call');
  assert.equal((await bridgeKeys.list()).find(key => key.id === 'default').lastUsedAt, 100_000);
  // Wait for the asynchronous write triggered by the control call before removing the profile.
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (fs.readFileSync(keysFile, 'utf8').includes('"lastUsedAt": 100000')) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail('The ordinary call did not persist key usage');
});
