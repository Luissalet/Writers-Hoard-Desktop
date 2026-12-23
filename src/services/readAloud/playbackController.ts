import type {
  ReadAloudSegment,
  ReadAloudSnapshot,
  SpeechDriver,
} from './types';
import { voicePreferenceKey } from './adapters';

const MIN_RATE = 0.5;
const MAX_RATE = 2;

/** The Web Speech rates the controller accepts; anything else is pulled into range. */
export function clampReadAloudRate(rate: number): number {
  return Math.min(MAX_RATE, Math.max(MIN_RATE, Number.isFinite(rate) ? rate : 1));
}

export interface ReadAloudControllerOptions {
  driver: SpeechDriver;
  segments?: readonly ReadAloudSegment[];
  locale?: 'es' | 'en';
  rate?: number;
  voicePreferences?: Readonly<Record<string, string | undefined>>;
  /** True to stop before a segment; asked once each time the reading reaches it. */
  holdBefore?: (segment: ReadAloudSegment) => boolean;
}

/**
 * A small state machine around Web Speech. Only one segment is queued at a
 * time, which keeps pause/skip/jump deterministic and lets stale browser
 * callbacks be ignored after cancel.
 */
export class ReadAloudController {
  private readonly driver: SpeechDriver;
  private segments: readonly ReadAloudSegment[];
  private locale: 'es' | 'en';
  private voicePreferences: Readonly<Record<string, string | undefined>>;
  private listeners = new Set<() => void>();
  private completed = new Set<number>();
  private generation = 0;
  private holdBefore?: (segment: ReadAloudSegment) => boolean;
  private gap?: ReturnType<typeof setTimeout>;

  private snapshot: ReadAloudSnapshot;

  constructor(options: ReadAloudControllerOptions) {
    this.driver = options.driver;
    this.segments = options.segments ?? [];
    this.locale = options.locale ?? 'es';
    this.voicePreferences = options.voicePreferences ?? {};
    this.holdBefore = options.holdBefore;
    this.snapshot = {
      status: this.driver.supported ? 'idle' : 'unsupported',
      activeIndex: this.segments.length > 0 ? 0 : -1,
      completedIndexes: [],
      activeCharIndex: 0,
      rate: clampReadAloudRate(options.rate ?? 1),
      supported: this.driver.supported,
      boundaryEvents: this.driver.boundaryEvents,
    };
  }

  getSnapshot = (): ReadAloudSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private publish(changes: Partial<ReadAloudSnapshot>): void {
    this.snapshot = {
      ...this.snapshot,
      ...changes,
      completedIndexes: [...this.completed].sort((left, right) => left - right),
    };
    for (const listener of this.listeners) listener();
  }

  setSegments(segments: readonly ReadAloudSegment[]): void {
    this.stopInternal(false);
    this.segments = segments;
    this.completed.clear();
    this.publish({
      status: this.driver.supported ? 'idle' : 'unsupported',
      activeIndex: segments.length > 0 ? 0 : -1,
      activeCharIndex: 0,
      error: undefined,
    });
  }

  /**
   * The text changed under the reading. When the sentence that is sounding is
   * still there it goes on, from its new place; otherwise the reading waits where
   * it was. `sameAs` says which of the new segments is the active one.
   */
  replaceSegments(segments: readonly ReadAloudSegment[], sameAs: (segment: ReadAloudSegment) => number): void {
    const active = this.segments[this.snapshot.activeIndex];
    const index = active ? sameAs(active) : -1;
    if (index < 0) {
      const at = Math.min(segments.length - 1, Math.max(0, this.snapshot.activeIndex));
      const playing = this.snapshot.status === 'playing';
      this.stopInternal(false);
      this.segments = segments;
      this.completed.clear();
      this.publish({ status: !this.driver.supported ? 'unsupported' : playing ? 'paused' : 'idle', held: playing, activeIndex: at, activeCharIndex: 0, error: undefined });
      return;
    }
    this.segments = segments;
    this.completed = new Set([...this.completed].filter((n) => n < index));
    this.publish({ activeIndex: index });
  }

  setHold(holdBefore: ((segment: ReadAloudSegment) => boolean) | undefined): void {
    this.holdBefore = holdBefore;
  }

  setLocale(locale: 'es' | 'en'): void {
    this.locale = locale;
  }

  setVoicePreferences(preferences: Readonly<Record<string, string | undefined>>): void {
    this.voicePreferences = preferences;
  }

  setRate(rate: number): void {
    const next = clampReadAloudRate(rate);
    this.driver.setRate?.(next);
    if (next !== this.snapshot.rate) this.publish({ rate: next });
  }

  play(index?: number): void {
    if (!this.driver.supported || this.segments.length === 0) return;
    const target = index ?? (this.snapshot.status === 'finished'
      ? 0
      : this.snapshot.activeIndex < 0 ? 0 : this.snapshot.activeIndex);
    if (this.snapshot.status === 'finished') this.completed.clear();
    this.startAt(target);
  }

  pause(): void {
    if (this.snapshot.status !== 'playing') return;
    this.driver.pause();
    this.publish({ status: 'paused' });
  }

  resume(): void {
    if (this.snapshot.status !== 'paused') return;
    if (this.snapshot.held) {
      this.startAt(this.snapshot.activeIndex, false, true);
      return;
    }
    if (this.waiting) {
      this.startAt(this.snapshot.activeIndex + 1, false);
      return;
    }
    this.driver.resume();
    this.publish({ status: 'playing' });
  }

  toggle(): void {
    if (this.snapshot.status === 'playing') this.pause();
    else if (this.snapshot.status === 'paused') this.resume();
    else this.play();
  }

  /** Say the active segment again. */
  repeat(): void {
    if (this.driver.supported && this.segments.length > 0) this.startAt(Math.max(0, this.snapshot.activeIndex), true, true);
  }

  stop(): void {
    this.stopInternal(true);
  }

  /** Between two segments, in the silence of the first. */
  private get waiting(): boolean {
    return this.gap !== undefined;
  }

  private clearGap(): void {
    clearTimeout(this.gap);
    this.gap = undefined;
  }

  private stopInternal(publish: boolean): void {
    this.generation += 1;
    this.clearGap();
    this.driver.cancel();
    if (publish) {
      this.publish({
        status: this.driver.supported ? 'idle' : 'unsupported',
        activeCharIndex: 0,
        held: undefined,
        error: undefined,
      });
    }
  }

  skip(delta = 1): void {
    if (this.segments.length === 0) return;
    const origin = this.snapshot.activeIndex < 0 ? 0 : this.snapshot.activeIndex;
    this.jumpTo(origin + delta);
  }

  jumpTo(index: number): void {
    if (this.segments.length === 0) return;
    const target = Math.min(this.segments.length - 1, Math.max(0, index));
    const wasActive = this.snapshot.status === 'playing' || this.snapshot.status === 'paused';
    this.generation += 1;
    this.clearGap();
    this.driver.cancel();
    this.publish({
      activeIndex: target,
      activeCharIndex: 0,
      status: wasActive && this.driver.supported ? 'playing' : this.snapshot.status,
      held: undefined,
      error: undefined,
    });
    if (wasActive && this.driver.supported) this.startAt(target, false);
  }

  private startAt(index: number, cancelFirst = true, letThrough = false): void {
    this.clearGap();
    const target = Math.min(this.segments.length - 1, Math.max(0, index));
    if (cancelFirst) {
      this.generation += 1;
      this.driver.cancel();
    }
    const token = ++this.generation;
    const segment = this.segments[target];
    if (!segment) return;
    const preferenceKey = voicePreferenceKey(segment);
    this.driver.prepare?.(this.segments, target);
    if (!letThrough && this.holdBefore?.(segment)) {
      this.publish({ status: 'paused', held: true, activeIndex: target, activeCharIndex: 0, error: undefined });
      return;
    }
    this.publish({
      status: 'playing',
      activeIndex: target,
      activeCharIndex: 0,
      held: undefined,
      error: undefined,
    });

    this.driver.speak({
      text: segment.text,
      segment,
      lang: this.locale === 'es' ? 'es-ES' : 'en-US',
      rate: this.snapshot.rate,
      voiceURI: preferenceKey ? this.voicePreferences[preferenceKey] : undefined,
      onStart: () => {
        if (token !== this.generation || this.snapshot.status === 'paused') return;
        this.publish({ status: 'playing' });
      },
      onBoundary: ({ charIndex }) => {
        if (token !== this.generation) return;
        this.publish({ activeCharIndex: Math.max(0, charIndex) });
      },
      onEnd: () => {
        if (token !== this.generation) return;
        // The text may have moved this segment while it sounded.
        const at = this.snapshot.activeIndex;
        this.completed.add(at);
        if (at >= this.segments.length - 1) {
          this.publish({
            status: 'finished',
            activeIndex: at,
            activeCharIndex: segment.text.length,
          });
          return;
        }
        const silence = segment.pauseMs ? segment.pauseMs / this.snapshot.rate : 0;
        if (silence <= 0) { this.startAt(at + 1, false); return; }
        this.gap = setTimeout(() => {
          if (token !== this.generation || this.snapshot.status === 'paused') return;
          this.startAt(this.snapshot.activeIndex + 1, false);
        }, silence);
      },
      onError: (error) => {
        if (token !== this.generation) return;
        this.publish({ status: 'error', error, activeCharIndex: 0 });
      },
    });
  }

  /**
   * Silence the reading, void its pending callbacks and let go of every
   * subscriber. Not a one-way door: StrictMode — or any host that tears an
   * effect down and sets it up again — hands the same controller back to a
   * view that subscribes again, and a controller that refused to play after
   * this would stay mute for good (tasks/lessons #19). Safe to call twice.
   */
  destroy(): void {
    this.listeners.clear();
    this.stopInternal(true);
  }
}
