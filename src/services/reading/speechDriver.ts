// The reading's audio, phrase by phrase: asks Boltagon for the next ones while
// one sounds, and plays each as it arrives. The same controller that drives the
// system voices drives this one.
import type { ReadAloudSegment, ReadAloudVoice, SpeechDriver, SpeechRequest } from '@/services/readAloud';
import { forgetLines, prepareLines, readingBytes, ReadingError, type SpokenLine } from './boltagon';
import type { ReadingEngine } from './types';

/** Phrases asked for at a time, and how few may be left before asking for more. */
const WINDOW = 24, MARGIN = 10, AHEAD = 3, KEEP = 48;
const CLIP_WAIT_MS = 55_000;

export interface SpeechPlan {
  engine: ReadingEngine;
  /** The phrase as Boltagon wants it, in its voice. */
  line: (segment: ReadAloudSegment) => SpokenLine;
  dictionary?: Record<string, string>;
  /** Changes when a voice, the engine or the pronunciations change. */
  stamp: string;
}

interface Ready { key: string; clip?: string; error?: string }

export class CastSpeechDriver implements SpeechDriver {
  readonly supported = true;
  readonly boundaryEvents = false;
  private readonly audio = new Audio();
  private readonly session: string;
  private plan: SpeechPlan | null = null;
  private asked = new Map<string, Promise<Ready>>();
  private urls = new Map<string, Promise<string>>();
  private edge = -1;
  private listFor: readonly ReadAloudSegment[] | null = null;
  private turn = 0;
  private rate = 1;
  private held = false;
  private readonly onWaiting?: (waiting: boolean) => void;

  /** `onWaiting` is told when a phrase is being waited for, and when it arrives. */
  constructor(session: string, onWaiting?: (waiting: boolean) => void) {
    this.session = session;
    this.onWaiting = onWaiting;
    this.audio.preservesPitch = true;
  }

  setPlan(plan: SpeechPlan): void {
    if (plan.stamp !== this.plan?.stamp) { this.edge = -1; this.listFor = null; }
    this.plan = plan;
  }

  private get now(): SpeechPlan {
    if (!this.plan) throw new Error('The reading has no voices yet.');
    return this.plan;
  }

  private keyOf(segment: ReadAloudSegment): string {
    const { line: say, engine } = this.now, line = say(segment);
    return JSON.stringify([engine, line.voice, line.speed ?? 1, line.delivery ?? '', line.lang, line.text]);
  }

  private ask(segments: readonly ReadAloudSegment[], from: number, count: number): void {
    const wanted = segments.slice(from, from + count);
    if (!wanted.length) return;
    const keys = wanted.map((segment) => this.keyOf(segment));
    const request = prepareLines(wanted.map((segment) => this.now.line(segment)), { engine: this.now.engine, session: this.session, urgent: 2, dictionary: this.now.dictionary });
    keys.forEach((key, index) => {
      const row = request.then(({ lines }): Ready => {
        const line = lines[index];
        return line?.clip ? { key, clip: line.clip } : { key, error: document.documentElement.lang.startsWith('en') ? line?.error?.message : line?.error?.message_es ?? line?.error?.message };
      });
      row.catch(() => { if (this.asked.get(key) === row) this.asked.delete(key); });
      this.asked.set(key, row);
    });
  }

  prepare(segments: readonly ReadAloudSegment[], from: number): void {
    const moved = this.listFor !== segments || from > this.edge || from < this.edge - WINDOW;
    if (moved || this.edge - from < MARGIN) {
      const last = Math.min(segments.length, from + WINDOW);
      if (moved || last > this.edge) this.ask(segments, from, WINDOW);
      this.edge = last;
      this.listFor = segments;
    }
    for (const segment of segments.slice(from, from + AHEAD)) void this.url(segment).catch(() => undefined);
  }

  private url(segment: ReadAloudSegment): Promise<string> {
    const key = this.keyOf(segment);
    const kept = this.urls.get(key);
    if (kept) return kept;
    if (!this.asked.has(key)) this.ask([segment], 0, 1);
    const made = this.asked.get(key)!.then(async ({ clip, error }) => {
      if (!clip) throw new ReadingError('tool_failed', error ?? 'The phrase could not be spoken.');
      const { bytes, type } = await readingBytes({ clip, waitMs: CLIP_WAIT_MS });
      return URL.createObjectURL(new Blob([bytes], { type }));
    });
    this.urls.set(key, made);
    made.catch(() => { if (this.urls.get(key) === made) this.urls.delete(key); this.asked.delete(key); });
    while (this.urls.size > KEEP) {
      const [oldest, url] = this.urls.entries().next().value!;
      this.urls.delete(oldest);
      void url.then((href) => { if (this.audio.src !== href) URL.revokeObjectURL(href); }, () => undefined);
    }
    return made;
  }

  speak(request: SpeechRequest): void {
    const turn = ++this.turn;
    this.rate = request.rate;
    this.held = false;
    const { segment } = request;
    if (!segment) { request.onError('missing-segment'); return; }
    let arrived = false;
    const slow = setTimeout(() => { if (!arrived && turn === this.turn) this.onWaiting?.(true); }, 250);
    const settle = () => { arrived = true; clearTimeout(slow); this.onWaiting?.(false); };
    this.url(segment).then(async (href) => {
      settle();
      if (turn !== this.turn) return;
      this.audio.onended = () => { if (turn === this.turn) request.onEnd(); };
      this.audio.onerror = () => { if (turn === this.turn) request.onError(this.audio.error?.message || 'audio'); };
      this.audio.src = href;
      this.audio.playbackRate = this.rate;
      if (this.held) return;
      await this.audio.play();
      if (turn === this.turn) request.onStart();
    }).catch((error: unknown) => {
      settle();
      if (turn === this.turn && !(error instanceof DOMException && error.name === 'AbortError')) request.onError(error instanceof Error ? error.message : String(error));
    });
  }

  cancel(): void {
    this.turn++;
    this.audio.onended = this.audio.onerror = null;
    this.audio.pause();
    this.onWaiting?.(false);
  }
  pause(): void { this.held = true; this.audio.pause(); }
  resume(): void { this.held = false; if (this.audio.src) void this.audio.play().catch(() => undefined); }
  setRate(rate: number): void { this.rate = rate; this.audio.playbackRate = rate; }
  getVoices(): ReadAloudVoice[] { return []; }

  /** Seconds of the phrase that is sounding, for checks. */
  get position(): number { return this.audio.currentTime; }

  close(): void {
    this.cancel();
    void forgetLines(this.session).catch(() => undefined);
    for (const url of this.urls.values()) void url.then((href) => URL.revokeObjectURL(href), () => undefined);
    this.urls.clear();
    this.asked.clear();
    this.edge = -1;
    this.listFor = null;
    this.audio.removeAttribute('src');
  }
}
