// ============================================================================
// AI bridge — the family's routes about this app's things (main process)
// ============================================================================
//
//   GET /api/family/things            what there is, most recent first
//   GET /api/family/things/preview    what one thing looks like
//   GET /api/family/things/asset      a picture of that view
//   GET /api/family/material          the thing in a format, for another app
//
// The routes, the filtering and the answers are the shared helper's; the data
// comes from the window. The bridge is a bare HTTP server, so `RouteTable` gives
// the helper the few Express methods it uses. Files (a portrait, a DOCX, a
// printed PDF) are kept by content in `<profile>/family-cache`, where the app
// that receives them can read them.

import { createHash } from 'node:crypto';
import { createReadStream, existsSync, promises as fs } from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import { app } from 'electron';
// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import * as shared from '../vendor/hoard-commons/materials.js';
import { htmlToPdf } from '../scriptPdf';
import { callRenderer } from './rpc';

type Handler = (req: RouteRequest, res: RouteResponse) => unknown;
export interface RouteRequest { method: string; path: string; query: Record<string, string>; headers: http.IncomingHttpHeaders; body: unknown; params: Record<string, string>; get: (name: string) => string | undefined }

/** The part of an Express response the shared helpers use, over a bare one. */
export class RouteResponse {
  private code = 200;
  constructor(private readonly res: http.ServerResponse, private readonly range?: string) {}
  get headersSent(): boolean { return this.res.headersSent; }
  set(name: string | Record<string, string>, value?: string): this {
    if (typeof name === 'string') this.res.setHeader(name, value ?? ''); else for (const [key, each] of Object.entries(name)) this.res.setHeader(key, each);
    return this;
  }
  status(code: number): this { this.code = code; return this; }
  type(mime: string): this { this.res.setHeader('Content-Type', /^text\/|json|javascript|svg/.test(mime) && !mime.includes('charset') ? `${mime}; charset=utf-8` : mime); return this; }
  json(body: unknown): void { this.type('application/json').send(Buffer.from(JSON.stringify(body), 'utf8')); }
  send(body: Buffer | string): void {
    const bytes = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
    this.res.setHeader('X-Content-Type-Options', 'nosniff');
    this.res.setHeader('Content-Length', bytes.length);
    this.res.writeHead(this.code);
    this.res.end(bytes);
  }
  sendFile(full: string): void {
    void fs.stat(full).then(info => {
      const asked = /^bytes=(\d*)-(\d*)$/.exec(this.range ?? '');
      let start = 0, end = info.size - 1;
      if (asked && (asked[1] || asked[2])) {
        start = asked[1] ? Number(asked[1]) : Math.max(0, info.size - Number(asked[2]));
        end = asked[1] && asked[2] ? Math.min(end, Number(asked[2])) : end;
        if (start > end) { this.res.setHeader('Content-Range', `bytes */${info.size}`); this.res.writeHead(416); this.res.end(); return; }
        this.res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
        this.code = 206;
      }
      this.res.setHeader('Accept-Ranges', 'bytes');
      this.res.setHeader('Content-Length', end - start + 1);
      this.res.writeHead(this.code);
      if (info.size) createReadStream(full, { start, end }).on('error', () => this.res.destroy()).pipe(this.res); else this.res.end();
    }).catch(() => { if (!this.res.headersSent) { this.res.writeHead(404); } this.res.end(); });
  }
}

/** Collects the routes the shared helpers install and serves them. `:name` matches one segment. */
export class RouteTable {
  private readonly routes: Array<{ method: string; pattern: RegExp; names: string[]; handler: Handler }> = [];
  private add(method: string, where: string, handlers: Handler[]): this {
    const names: string[] = [];
    const source = where.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:([A-Za-z_]+)/g, (_all, name: string) => { names.push(name); return '([^/]+)'; });
    this.routes.push({ method, pattern: new RegExp(`^${source}$`), names, handler: handlers[handlers.length - 1] });
    return this;
  }
  get(where: string, ...handlers: Handler[]): this { return this.add('GET', where, handlers); }
  post(where: string, ...handlers: Handler[]): this { return this.add('POST', where, handlers); }
  has(method: string, where: string): boolean { return this.routes.some(route => route.method === method && route.pattern.test(where)); }
  async handle(req: http.IncomingMessage, res: http.ServerResponse, body: unknown = {}): Promise<boolean> {
    const target = new URL(req.url ?? '/', 'http://127.0.0.1');
    for (const route of this.routes) {
      const match = route.method === req.method ? route.pattern.exec(target.pathname) : null;
      if (!match) continue;
      const params = Object.fromEntries(route.names.map((name, index) => [name, decodeURIComponent(match[index + 1])]));
      const request: RouteRequest = { method: req.method ?? 'GET', path: target.pathname, query: Object.fromEntries(target.searchParams), headers: req.headers, body, params, get: name => { const value = req.headers[name.toLowerCase()]; return Array.isArray(value) ? value[0] : value; } };
      await route.handler(request, new RouteResponse(res, typeof req.headers.range === 'string' ? req.headers.range : undefined));
      return true;
    }
    return false;
  }
}

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' };
const cacheDir = () => path.join(app.getPath('userData'), 'family-cache');
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
let swept = 0;

/** Keeps `bytes` in a file named by its content; old files leave once a day. */
async function keep(bytes: Buffer, extension: string, folder = ''): Promise<string> {
  const dir = path.join(cacheDir(), folder);
  await fs.mkdir(dir, { recursive: true });
  const full = path.join(dir, `${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.${extension}`);
  if (existsSync(full)) { const now = new Date(); await fs.utimes(full, now, now).catch(() => undefined); } else { await fs.writeFile(`${full}.tmp`, bytes); await fs.rename(`${full}.tmp`, full); }
  if (Date.now() - swept > 24 * 60 * 60 * 1000) {
    swept = Date.now();
    void fs.readdir(cacheDir(), { withFileTypes: true, recursive: true }).then(rows => Promise.all(rows.filter(row => row.isFile()).map(async row => { const file = path.join(row.parentPath, row.name); if (Date.now() - (await fs.stat(file)).mtimeMs > MAX_AGE_MS) await fs.rm(file, { force: true }); }))).catch(() => undefined);
  }
  return full;
}

async function ask<T>(tool: string, args: Record<string, unknown>, timeoutMs = 30_000): Promise<T> {
  const answer = await callRenderer(tool, args, timeoutMs);
  if (!answer.ok) throw new Error(answer.error ?? 'The window did not answer.');
  return answer.result as T;
}

/** `data:` pictures of a view as files the helper can serve. */
async function filed(node: unknown): Promise<unknown> {
  if (Array.isArray(node)) return Promise.all(node.map(filed));
  if (!node || typeof node !== 'object') return node;
  const { data, ...rest } = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rest)) out[key] = await filed(value);
  const picture = typeof data === 'string' ? /^data:([^;,]+);base64,(.*)$/s.exec(data) : null;
  if (picture) out.file = await keep(Buffer.from(picture[2], 'base64'), EXTENSION[picture[1]] ?? 'png');
  else if (data !== undefined) out.data = data;
  return out;
}

interface Ref { kind: string; id: string; locator?: string | null }
const own = (kind: string) => kind === 'chapter' ? 'writing' : kind;

export function installFamilyMaterials(table: RouteTable, manifest: string): void {
  (shared as { installMaterials: (app: RouteTable, options: Record<string, unknown>) => unknown }).installMaterials(table, {
    app: 'writer', manifest,
    things: async (q: { text?: string; since?: Date | null; limit?: number; kinds?: string[] | null; id?: string | null }) =>
      ask('__family_things', { text: q.text ?? '', since: q.since ? q.since.getTime() : null, limit: q.limit ?? 100, kinds: q.kinds ?? null, id: q.id ?? null }),
    preview: async (ref: Ref) => {
      const view = await ask<{ title: string; blocks: unknown[] } | null>('__family_preview', { kind: own(ref.kind), id: ref.id });
      return view && { ...view, blocks: await filed(view.blocks) };
    },
    material: async (ref: Ref, type: string) => {
      const got = await ask<{ text?: string; json?: unknown; base64?: string; print?: string; title?: string; revision?: string } | null>('__family_material', { kind: own(ref.kind), id: ref.id, type, locator: ref.locator ?? null }, 120_000);
      if (!got) return null;
      const more = { ...(got.title ? { title: got.title } : {}), ...(got.revision ? { revision: got.revision } : {}), type };
      if (got.text !== undefined) return { ...more, text: got.text };
      if (got.json !== undefined) {
        const json = got.json as Record<string, unknown>;
        if (type === 'character/json' || type === 'place/json') {
          const portrait = await ask<{ base64?: string } | null>('__family_material', { kind: own(ref.kind), id: ref.id, type: 'image/png' }).catch(() => null);
          if (portrait?.base64) json.portrait = await keep(Buffer.from(portrait.base64, 'base64'), 'png');
        }
        return { ...more, json };
      }
      const bytes = got.print !== undefined ? await htmlToPdf(got.print) : Buffer.from(got.base64 ?? '', 'base64');
      const extension = got.print !== undefined ? 'pdf' : type.split('/')[1];
      const stem = (got.title ?? ref.id).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'material'; // eslint-disable-line no-control-regex
      return { ...more, path: await keep(bytes, extension), name: `${stem}.${extension}` };
    },
  });
}
