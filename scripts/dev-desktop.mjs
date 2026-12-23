import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { rendererIsBuilt } from './build-renderer.mjs';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const require = createRequire(import.meta.url);
const electronExecutable = require('electron');
const args = process.argv.slice(2);
const hubLaunch = args.includes('--hub');
const bridgePortIndex = args.indexOf('--bridge-port');
const bridgePort = bridgePortIndex === -1 ? undefined : Number(args[bridgePortIndex + 1]);

let devServer;
let electronProcess;
let shutdownPromise;

function resolvedDevUrl(server) {
  const urls = server.resolvedUrls?.local ?? [];
  const url = urls.find(candidate => candidate.includes('127.0.0.1')) ?? urls[0];
  if (!url) throw new Error('Vite did not expose a local development URL.');
  return url.replace(/\/$/, '');
}

function terminateElectronTree() {
  if (!electronProcess?.pid || electronProcess.exitCode !== null) {
    return Promise.resolve();
  }

  if (process.platform !== 'win32') {
    electronProcess.kill('SIGTERM');
    return Promise.resolve();
  }

  return new Promise(resolve => {
    const killer = spawn(
      'taskkill',
      ['/pid', String(electronProcess.pid), '/T', '/F'],
      { stdio: 'ignore', windowsHide: true },
    );
    killer.once('error', () => resolve());
    killer.once('exit', () => resolve());
  });
}

function shutdown(exitCode, terminateElectron) {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    if (terminateElectron) await terminateElectronTree();
    if (devServer) await devServer.close();
    process.exitCode = exitCode;
  })();
  return shutdownPromise;
}

async function main() {
  if (bridgePortIndex !== -1 && (!Number.isInteger(bridgePort) || bridgePort < 1024 || bridgePort > 65535)) {
    throw new Error('Choose a bridge port between 1024 and 65535.');
  }
  // Prepare the owned document executable before any renderer can use it. Without a Rust toolchain
  // (another machine, a travel copy) Writer still opens: only what needs that executable is missing.
  await new Promise(resolve => {
    const skipped = reason => {
      console.warn(`[desktop] document engine not rebuilt (${reason}); continuing with what is there`);
      resolve();
    };
    const builder = spawn(process.execPath, [path.join(scriptDirectory, 'build-document-engine.mjs')], {
      cwd: projectRoot,
      stdio: 'inherit',
      windowsHide: true,
    });
    builder.once('error', error => skipped(error.message));
    builder.once('close', code => code === 0 ? resolve() : skipped(`exit ${code}`));
  });
  // Bundle main + preload before starting the renderer. Importing the build
  // module is equivalent to `npm run electron:build` but keeps one process tree.
  await import('../electron/build.mjs');

  // The renderer's server forwards this app's things to the bridge.
  if (bridgePort) process.env.WH_AIBRIDGE_PORT = String(bridgePort);
  // From the Hub nobody is editing this program: the built window opens at once and does not reload under
  // what is being written when a source changes. Out of date, it opens as before and is built meanwhile.
  const built = hubLaunch && await rendererIsBuilt();
  const rendererUrl = built ? `http://127.0.0.1:${process.env.WH_RENDERER_PORT || 5174}` : await serveSources();
  console.log(`[desktop] renderer ${built ? 'built, at' : 'ready at'} ${rendererUrl}`);
  startElectron(rendererUrl, built);
  if (hubLaunch && !built) {
    const builder = spawn(process.execPath, [path.join(scriptDirectory, 'build-renderer.mjs')], { cwd: projectRoot, stdio: 'inherit', windowsHide: true });
    builder.once('error', error => console.warn(`[desktop] window not built (${error.message})`));
  }
}

async function serveSources() {
  const { createServer } = await import('vite');
  devServer = await createServer({
    root: projectRoot,
    configFile: path.join(projectRoot, 'vite.config.ts'),
    server: {
      host: '127.0.0.1',
      ...(process.env.WH_RENDERER_PORT ? { port: Number(process.env.WH_RENDERER_PORT) } : {}),
      // The renderer's origin is where its IndexedDB lives. A silently bumped
      // port (5175 because 5174 was busy) is a new origin with an empty
      // library, so fail loudly instead of opening the app on the wrong one.
      strictPort: true,
    },
  });
  try {
    await devServer.listen();
  } catch (error) {
    if (error?.code === 'EADDRINUSE' || /already in use/i.test(String(error?.message))) {
      console.error(
        `[desktop] port ${devServer.config.server.port} is taken. The library is stored per origin, ` +
          'so the app will not start on another port. Close whatever uses it (another dev session?) and retry.',
      );
    }
    throw error;
  }

  // strictPort keeps the configured port; still pass the URL Vite reports
  // rather than assuming it.
  return resolvedDevUrl(devServer);
}

function startElectron(rendererUrl, built) {
  // Extra Electron switches for a development session, e.g.
  //   WH_ELECTRON_ARGS=--remote-debugging-port=9222 node scripts/dev-desktop.mjs
  // so the renderer can be driven from a devtools-protocol client while it runs.
  // Unset in a normal run, so the default behaviour is unchanged.
  const extraArgs = (process.env.WH_ELECTRON_ARGS ?? '').split(' ').filter(Boolean);

  electronProcess = spawn(electronExecutable, ['.', ...extraArgs], {
    cwd: projectRoot,
    env: {
      ...process.env,
      ...(hubLaunch ? { WH_HUB_LAUNCH: '1' } : {}),
      ...(bridgePort ? { WH_AIBRIDGE_PORT: String(bridgePort) } : {}),
      ...(built ? { WH_SERVE_BUILT: '1' } : { NODE_ENV: 'development' }),
      ELECTRON_RENDERER_URL: rendererUrl,
    },
    stdio: 'inherit',
    windowsHide: false,
  });

  electronProcess.once('error', error => {
    console.error('[desktop] failed to start Electron', error);
    void shutdown(1, false);
  });
  electronProcess.once('exit', (code, signal) => {
    const exitCode = typeof code === 'number' ? code : signal ? 1 : 0;
    void shutdown(exitCode, false);
  });
}

process.once('SIGINT', () => void shutdown(130, true));
process.once('SIGTERM', () => void shutdown(143, true));

main().catch(error => {
  console.error('[desktop] startup failed', error);
  void shutdown(1, true);
});
