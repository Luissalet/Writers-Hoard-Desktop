// The passes over a scene, a chapter or the whole book, one piece after
// another, while the app is open. It can stop at any moment and go on later:
// what is done is in the database. The same failure three times stops it.
import { useLocaleStore } from '@/stores/localeStore';
import type { Book } from './book';
import { modelFor } from './model';
import { refreshUnit, StoppedError, translateUnit, type Ask, type Step } from './pipeline';
import { unitsOf } from './source';
import { learnTerms, loadBook, offerLines, saveLines } from './store';

export interface RunJob { translationId: string; writingId: string; unit: number; kind: 'translate' | 'refresh' }
export interface RunState {
  running: boolean;
  translationId?: string;
  writingId?: string;
  unit?: number;
  step?: Step;
  kind?: RunJob['kind'];
  done: number;
  total: number;
  startedAt?: number;
  /** Stopped by itself, and why. */
  error?: string;
  /** Sentences each pass changed, in this run. */
  contrast: number;
  reading: number;
}
export interface RunRequest { translationId: string; writingIds?: readonly string[]; units?: readonly number[]; kind?: RunJob['kind']; draftOnly?: boolean; }

const IDLE: RunState = { running: false, done: 0, total: 0, contrast: 0, reading: 0, error: undefined, step: undefined };
const TRIES = 3, WAIT_MS = [1500, 6000];

export class TranslationRunner {
  private state: RunState = IDLE;
  private readonly listeners = new Set<() => void>();
  private stopper: AbortController | null = null;
  private last: RunRequest | null = null;
  private work: Promise<void> = Promise.resolve();
  /** Replaced by the tests. */
  ask: Ask | null = null;
  wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

  snapshot = (): RunState => this.state;
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private set(patch: Partial<RunState>) { this.state = { ...this.state, ...patch }; for (const listener of [...this.listeners]) listener(); }

  /** What there is to do, in the order of the book. */
  static jobs(book: Book, request: RunRequest): RunJob[] {
    const kind = request.kind ?? 'translate', wanted = kind === 'refresh' ? 'stale' : 'empty';
    return book.chapters.filter((c) => !request.writingIds || request.writingIds.includes(c.writing.id)).flatMap((chapter) => {
      const pending = new Set(chapter.cells.filter((c) => c.state === wanted && !(kind === 'refresh' && c.segment?.offer?.source !== undefined)).map((c) => c.block));
      return unitsOf(chapter.blocks).filter((u) => (!request.units || request.units.includes(u.n)) && u.blocks.some((b) => pending.has(b.index))).map((u) => ({ translationId: request.translationId, writingId: chapter.writing.id, unit: u.n, kind }));
    });
  }

  async start(request: RunRequest): Promise<RunState> {
    if (this.state.running) return this.state;
    const jobs = TranslationRunner.jobs(await loadBook(request.translationId), request);
    if (!jobs.length) return this.state;
    this.last = request;
    const stopper = this.stopper = new AbortController();
    this.set({ ...IDLE, running: true, translationId: request.translationId, total: jobs.length, startedAt: Date.now(), kind: request.kind ?? 'translate', writingId: jobs[0].writingId, unit: jobs[0].unit });
    this.work = this.run(jobs, request, stopper.signal).finally(() => { if (this.stopper === stopper) { this.stopper = null; this.set({ running: false, step: undefined }); } });
    return this.state;
  }
  stop(): void { this.stopper?.abort(); this.stopper = null; if (this.state.running) this.set({ running: false, step: undefined }); }
  resume(): Promise<RunState> { return this.last ? this.start(this.last) : Promise.resolve(this.state); }
  /** Until the current run ends. */
  settled(): Promise<void> { return this.work; }

  private async run(jobs: readonly RunJob[], request: RunRequest, signal: AbortSignal): Promise<void> {
    const locale = useLocaleStore.getState().locale === 'en' ? 'en' as const : 'es' as const;
    for (const job of jobs) {
      for (let attempt = 1; ; attempt++) {
        if (signal.aborted) return;
        this.set({ writingId: job.writingId, unit: job.unit });
        try {
          // Read again each time: the author goes on writing while this runs.
          const book = await loadBook(job.translationId), hooks = { ask: this.ask ?? modelFor(book.project.id), locale, signal, onStep: (step: Step) => { if (!signal.aborted) this.set({ step }); } };
          if (job.kind === 'refresh') {
            const lines = await refreshUnit(book, job.writingId, job.unit, hooks);
            const still = locale === 'es' ? 'El original cambió; la traducción sigue valiendo.' : 'The original changed; the translation still holds.';
            if (lines.length) await offerLines(job.translationId, job.writingId, lines.map(({ same, ...line }) => same ? { ...line, why: still } : line), 'source', locale === 'es' ? 'El original cambió.' : 'The original changed.');
          } else {
            const result = await translateUnit(book, job.writingId, job.unit, {
              ...hooks, draftOnly: request.draftOnly,
              save: async (saved, terms) => { if (signal.aborted) throw new StoppedError(); await saveLines(job.translationId, job.writingId, saved, 'model'); await learnTerms(job.translationId, terms); },
            });
            if (result && !signal.aborted) this.set({ contrast: this.state.contrast + result.changed.contrast, reading: this.state.reading + result.changed.reading });
          }
          break;
        } catch (error) {
          if (signal.aborted || error instanceof StoppedError) return;
          if (attempt >= TRIES) { this.set({ error: error instanceof Error ? error.message : String(error) }); return; }
          await this.wait(WAIT_MS[attempt - 1]);
        }
      }
      if (!signal.aborted) this.set({ done: this.state.done + 1 });
    }
  }
}
export const runner = new TranslationRunner();
