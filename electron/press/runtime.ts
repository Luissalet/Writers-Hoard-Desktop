import { fork, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { PressAnswer, PressRequest } from './protocol';

interface Job { id: number; request: PressRequest; channel?: string; resolve: (answer: PressAnswer) => void }

/** One press, started when a book is first set and let go after three minutes without work. */
export class PressRuntime {
  private child?: ChildProcess;
  private sequence = 0;
  private running?: Job;
  private queue: Job[] = [];
  private idle?: ReturnType<typeof setTimeout>;
  constructor(private readonly templates: string, private readonly worker: string) {}

  available(): boolean { return existsSync(path.join(this.templates, 'libro.typ')) && existsSync(this.worker); }

  /** Set a book. Of the requests waiting on one `channel` only the last is worth setting. */
  request(request: PressRequest, channel?: string): Promise<PressAnswer> {
    if (!this.available()) return Promise.resolve({ ok: false, code: 'unavailable', error: 'The book templates are not in this copy of the app.' });
    return new Promise(resolve => {
      if (channel) this.queue = this.queue.filter(job => { if (job.channel !== channel) return true; job.resolve({ ok: false, code: 'superseded', error: 'A newer version was asked for.' }); return false; });
      this.queue.push({ id: ++this.sequence, request, channel, resolve });
      this.next();
    });
  }

  private next(): void {
    clearTimeout(this.idle);
    if (this.running) return;
    const job = this.queue.shift();
    if (!job) { this.idle = setTimeout(() => this.close(), 180_000); this.idle.unref?.(); return; }
    this.running = job;
    const child = this.child ?? this.start();
    child.send({ id: job.id, request: job.request }, error => { if (error) this.finish(job.id, { ok: false, code: 'failed', error: error.message }); });
  }

  private start(): ChildProcess {
    const child = fork(this.worker, [], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', WH_PRESS_BOOK: this.templates }, serialization: 'advanced', silent: true, windowsHide: true } as Parameters<typeof fork>[2]);
    let said = '';
    child.stderr?.on('data', (chunk: Buffer) => { said = `${said}${chunk.toString('utf8')}`.slice(-2000); });
    child.on('message', (message: PressAnswer & { id: number }) => { const { id, ...answer } = message; this.finish(id, answer as PressAnswer); });
    child.on('exit', code => {
      if (this.child === child) this.child = undefined;
      const job = this.running;
      if (job) this.finish(job.id, { ok: false, code: /typst-ts-node-compiler/.test(said) && /Cannot find|ERR_/.test(said) ? 'unavailable' : 'failed', error: said.trim().split('\n').filter(Boolean).slice(-1)[0] ?? `The press stopped (${code}).` });
    });
    child.on('error', error => { const job = this.running; if (job) this.finish(job.id, { ok: false, code: 'failed', error: error.message }); });
    this.child = child;
    return child;
  }

  private finish(id: number, answer: PressAnswer): void {
    const job = this.running;
    if (!job || job.id !== id) return;
    this.running = undefined;
    job.resolve(answer);
    this.next();
  }

  close(): void {
    clearTimeout(this.idle);
    const child = this.child;
    this.child = undefined;
    for (const job of [this.running, ...this.queue]) job?.resolve({ ok: false, code: 'failed', error: 'The press was closed.' });
    this.running = undefined; this.queue = [];
    child?.kill();
  }
}
