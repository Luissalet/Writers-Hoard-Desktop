// Who waits for each call to the model, as the family client keeps it (`modelQueue` of
// hoard-link.js; docs/commons/model-queue.md of the Hub). The shared modules ask for it by that
// name and reach the same one through the symbol, whichever bundle they are in. Plain Node.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface Said { task?: string; need?: string; turn?: string; due?: string; work?: string; fresh?: boolean; title?: string; ticket?: string; where?: string; auto?: string }
interface Call { ticket: string; told?: boolean; stop: () => void; [key: string]: unknown }
interface ModelQueue {
  NEEDS: string[]; TURN: RegExp; store: AsyncLocalStorage<Said>; calls: Map<string, Call>;
  newTurn(how?: string, app?: string): string; said(more?: Said): Said; need(said?: Said): string;
  headers(more?: Said, app?: string): Record<string, string>; passing(): Record<string, string>;
  known(): boolean; waits(): Array<Record<string, unknown>>; cancel(ticket: string): boolean;
}

const given = <T extends object>(value: T): Partial<T> => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Partial<T>;
const plain = (value: unknown): string => String(value).replace(/[^\x20-\x7e]/g, '').slice(0, 200);
const named = (value: string, allowed: RegExp): string => value.toLowerCase().replace(allowed, '-');

function made(): ModelQueue {
  const queue: ModelQueue = {
    NEEDS: ['person', 'sight', 'due', 'back', 'night'], TURN: /^[a-z0-9-]{1,20}\.[a-z0-9._-]{1,60}\.\d{9,11}\.[A-Za-z0-9]{6,40}$/, store: new AsyncLocalStorage(), calls: new Map(),
    newTurn: (how = 'page', app = '') => `${named(how, /[^a-z0-9-]+/g).slice(0, 20) || 'page'}.${named(app || 'app', /[^a-z0-9_-]+/g)}.${Math.floor(Date.now() / 1000)}.${randomBytes(4).toString('hex')}`,
    said(more = {}) {
      const { where, auto, ...said } = { ...queue.store.getStore(), ...given(more) } as Said;
      return { ...said, ...(where && !said.task ? { task: where } : {}), ...(auto && !said.work ? { work: auto } : {}) };
    },
    need(said = queue.said()) {
      if (said.turn && (!said.need || said.need === 'person')) return Date.now() / 1000 - Number(said.turn.split('.')[2]) <= 900 ? 'person' : 'sight';
      return said.need === 'person' ? 'sight' : said.need || (said.due ? 'due' : 'back');
    },
    headers(more, app) {
      const said = queue.said(more);
      const all = { 'X-Hoard-App': app, 'X-Hoard-For': said.task, 'X-Hoard-Class': said.need, 'X-Hoard-Turn': said.turn, 'X-Hoard-Due': said.due, 'X-Hoard-Work': said.work, 'X-Hoard-Fresh': said.fresh ? '1' : '', 'X-Hoard-Ticket': said.ticket };
      return Object.fromEntries(Object.entries(given(all)).map(([key, value]) => [key, plain(value)]));
    },
    passing() {
      const said = queue.said(), need = said.need || said.turn ? queue.need(said) : '';
      return { ...(said.turn && ['person', 'sight'].includes(need) ? { 'X-Hoard-Turn': said.turn } : {}), ...(need ? { 'X-Hoard-Class': need } : {}), ...(said.work ? { 'X-Hoard-Work': said.work.slice(0, 200) } : {}) };
    },
    known() {
      try { return Boolean(JSON.parse(fs.readFileSync(path.join(process.env.HOARD_HOME || path.join(os.homedir(), '.hoard'), 'model-queue.json'), 'utf8')).base); } catch { return false; }
    },
    waits: () => [...queue.calls.values()].filter((row) => row.told).map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'stop' && key !== 'told'))),
    cancel(ticket) {
      const row = queue.calls.get(ticket);
      if (!row) return false;
      row.stop(); queue.calls.delete(ticket);
      return true;
    },
  };
  return queue;
}

const shared = globalThis as unknown as Record<symbol, ModelQueue | undefined>;
export const modelQueue: ModelQueue = (shared[Symbol.for('hoard.modelq')] ??= made());
