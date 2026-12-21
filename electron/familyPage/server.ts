// The family's part of the window's own address (http://127.0.0.1:5174):
//
//   /api/family/gestures.js, theme.css, fonts/*   the shared gestures and look
//   /api/family/gestures/info                     which app this page is
//   /api/family/things…, /api/family/material     this app's things, from its bridge
//   /api/family/hub/*                             the Hub's routes a page may use
//
// The window and the bridge listen on different ports, and the shared module
// only speaks to the address it was loaded from. Both renderer servers (the
// packaged one and the development one) put this in front of their files.

import { promises as fs } from 'node:fs';
import http from 'node:http';
// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import * as shared from '../vendor/hoard-commons/fam-gestures.js';
import { useTokenFile } from './link';

type Reply = http.ServerResponse & { status: (code: number) => Reply; json: (body: unknown) => void };
type Handler = (req: http.IncomingMessage, res: Reply) => unknown;

export interface FamilyPageOptions {
  /** The bridge's key, kept in the profile. */
  tokenFile: string;
  /** Where this app's bridge listens. */
  bridgeUrl: string;
  /** A folder at or below the one that has faustus-plugin.json. */
  root: string;
  /** The addresses the window uses for this server. */
  hosts: () => readonly string[];
}

const PREFIX = '/api/family/';
const THINGS = ['/api/family/things', '/api/family/things/preview', '/api/family/things/asset', '/api/family/material'];

function reply(res: http.ServerResponse): Reply {
  const out = res as Reply;
  out.status = code => { res.statusCode = code; return out; };
  out.json = body => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
  return out;
}

export function createFamilyPage(options: FamilyPageOptions): (req: http.IncomingMessage, res: http.ServerResponse) => Promise<boolean> {
  useTokenFile(options.tokenFile);
  const routes: Array<{ method: string; where: string | RegExp; handler: Handler }> = [];
  const stack: Array<{ route: { path: string | RegExp } }> = [];
  const add = (method: string) => (where: string | RegExp, handler: Handler) => { routes.push({ method, where, handler }); stack.push({ route: { path: where } }); };
  const app = { locals: {}, _router: { stack }, get: add('GET'), post: add('POST') };

  const fromBridge: Handler = async (req, res) => {
    const token = (await fs.readFile(options.tokenFile, 'utf8').catch(() => '')).trim();
    const upstream = http.request(new URL(req.url ?? '/', options.bridgeUrl), {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(req.headers.range ? { Range: req.headers.range } : {}) }, timeout: 60_000,
    }, answer => { res.writeHead(answer.statusCode ?? 502, answer.headers); answer.pipe(res); });
    upstream.on('timeout', () => upstream.destroy(new Error('timeout')));
    upstream.on('error', () => { if (res.headersSent) res.destroy(); else res.status(503).json({ ok: false, reason: 'app_unavailable' }); });
    upstream.end();
  };
  for (const where of THINGS) app.get(where, fromBridge);
  (shared as { installGestures: (target: unknown, given: { root: string; app: string }) => unknown }).installGestures(app, { root: options.root, app: 'writer' });

  return async (req, res) => {
    const where = (req.url ?? '/').split('?')[0];
    if (!where.startsWith(PREFIX)) return false;
    const hosts = options.hosts();
    const origin = req.headers.origin;
    if (!hosts.includes(req.headers.host ?? '') || (origin && !hosts.some(host => origin === `http://${host}`))) { res.writeHead(421).end(); return true; }
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    const route = routes.find(each => each.method === method && (typeof each.where === 'string' ? each.where === where : each.where.test(where)));
    if (!route) { reply(res).status(404).json({ ok: false, error: 'Not found.', code: 'not_found' }); return true; }
    await route.handler(req, reply(res));
    return true;
  };
}
