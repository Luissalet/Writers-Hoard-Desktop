// The scene out loud: each line in its character's voice as it is played. The
// voices are the ones the characters read with in the rest of Writer.
import type { Beat, Setup } from '@/engines/writings/rehearsal/types';
import type { Delivery } from '@/engines/writings/voice/script';
import { fetchVoices, forgetLines, prepareLines, readingBytes, ReadingError, suggestCast, type SpokenLine } from '@/services/reading/boltagon';
import { castRow, pronunciations } from '@/services/reading/chapter';
import { STRANGER_VOICE, type ReadingEngine, type VoiceChoice } from '@/services/reading/types';
import type { CodexEntry } from '@/types';

export type VoicesByRole = Record<string, VoiceChoice>;

/** The voice on each card, and Boltagon's idea for whoever has none. */
export async function voicesFor(setup: Setup, codex: readonly CodexEntry[]): Promise<VoicesByRole> {
  const cards = setup.roles.map((role) => ({ role, entry: codex.find(({ id }) => id === role.characterId) }));
  const out: VoicesByRole = Object.fromEntries(cards.flatMap(({ role, entry }) => entry?.readingVoice ? [[role.id, entry.readingVoice]] : []));
  const missing = cards.filter(({ role }) => !out[role.id]);
  if (!missing.length) return out;
  const rows = cards.map(({ role, entry }) => entry ? { ...castRow(entry, 5, entry.readingVoice?.voice), id: role.id } : { id: role.id, name: role.name, lines: 5, about: `${role.self} ${role.speech.description}`.slice(0, 2000) });
  for (const { id, voice } of (await suggestCast(rows)).cast) out[id] ??= { voice };
  for (const { role } of missing) out[role.id] ??= { voice: STRANGER_VOICE };
  return out;
}

/** How a line is said, from what was going on: nobody has written a tag for it. */
export function deliveryFor(beat: Beat, tension: number): Delivery {
  const says = beat.says ?? '';
  if (beat.to?.length) return 'whisper';
  if (/^¡[^¡]*!$|^[^.?]+!$/.test(says.trim())) return tension >= 7 ? 'shout' : 'exclaim';
  if (beat.unsaid !== undefined && tension >= 5) return 'hurried';
  if (/^(?:humillar|echar|cortar|despreciar|humiliate|drive out|cut off)/.test(beat.inner?.move ?? '')) return 'cold';
  return 'neutral';
}

export function lineOf(beat: Beat, setup: Setup, voices: VoicesByRole, tension: number): SpokenLine | null {
  if (!beat.says || !beat.role) return null;
  const choice = voices[beat.role] ?? { voice: STRANGER_VOICE }, delivery = deliveryFor(beat, tension);
  return { text: beat.unsaid !== undefined ? `${beat.says}—` : beat.says, voice: choice.voice, lang: setup.lang === 'en' ? 'en-GB' : 'es-ES', ...(choice.speed ? { speed: choice.speed } : {}), ...(delivery !== 'neutral' ? { delivery } : {}), key: beat.id };
}

/** Speaks beats one after another. Asking for the next while one sounds leaves no gap between them. */
export class SceneSpeaker {
  private audio: HTMLAudioElement | null = null;
  private clips = new Map<string, Promise<string>>();
  private turn = 0;
  private readonly engine: ReadingEngine;
  private readonly dictionary?: Record<string, string>;
  constructor(engine: ReadingEngine, codex: readonly CodexEntry[]) { this.engine = engine; this.dictionary = pronunciations(codex); }

  /** Have a line made before it is needed. */
  ready(line: SpokenLine): Promise<string> {
    const key = JSON.stringify([line.voice, line.speed ?? 1, line.delivery ?? '', line.lang, line.text]), known = this.clips.get(key);
    if (known) return known;
    const made = (async () => {
      const { lines: [row] } = await prepareLines([line], { engine: this.engine, session: 'writer-rehearsal', urgent: 1, dictionary: this.dictionary, waitMs: 50_000 });
      if (!row?.clip) throw new ReadingError('tool_failed', row?.error?.message_es ?? row?.error?.message ?? 'The line could not be spoken.');
      const { bytes, type } = await readingBytes({ clip: row.clip, waitMs: 50_000 });
      return URL.createObjectURL(new Blob([bytes], { type }));
    })();
    this.clips.set(key, made);
    made.catch(() => this.clips.delete(key));
    return made;
  }

  /** Resolves when it has been heard to the end, or at once if somebody stops it. */
  async say(line: SpokenLine): Promise<boolean> {
    this.quiet();
    const mine = this.turn, url = await this.ready(line);
    if (mine !== this.turn) return false;
    const audio = this.audio = new Audio(url);
    return new Promise<boolean>((resolve, reject) => {
      const stop = () => resolve(false);
      audio.onpause = () => { if (!audio.ended) stop(); };
      audio.onended = () => resolve(true);
      audio.onerror = () => reject(new Error(audio.error?.message || 'audio'));
      audio.play().catch((error: unknown) => error instanceof DOMException && error.name === 'AbortError' ? stop() : reject(error instanceof Error ? error : new Error(String(error))));
    });
  }
  quiet(): void { this.turn++; this.audio?.pause(); this.audio = null; }
  close(): void {
    this.quiet();
    for (const clip of this.clips.values()) void clip.then((url) => URL.revokeObjectURL(url), () => undefined);
    this.clips.clear();
    void forgetLines('writer-rehearsal').catch(() => undefined);
  }
}

/** Which engine speaks: the one the book is read with, or the graphics card when it is there, as nobody waits less. */
export async function speakerFor(codex: readonly CodexEntry[], wanted?: ReadingEngine): Promise<SceneSpeaker> {
  const { engines } = await fetchVoices(), there = (id: ReadingEngine) => engines.some((engine) => engine.id === id && engine.available);
  return new SceneSpeaker(wanted && there(wanted) ? wanted : there('gpu') ? 'gpu' : 'cpu', codex);
}
