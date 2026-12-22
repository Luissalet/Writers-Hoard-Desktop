// The family's reader of prose, with types. It is pure code (no model, no
// network) and heavy with words, so nothing loads it until somebody asks.

export type ProseGrade = 'fault' | 'check' | 'note';
export interface ProseFinding {
  id: string; group: string; grade: ProseGrade; weight: number;
  start: number; end: number; line: number;
  quote: string; why: string; hint: string;
  fix?: { start: number; end: number; text: string };
  /** How many notes of the same kind there are, when that is what makes it worth a look. */
  piled?: number;
}
export interface ProseCheck {
  ok: boolean; lang: string; genre: string; words: number;
  verdict: 'clean' | 'mixed' | 'machine' | 'short'; score: number; reasons: string[];
  counts: Record<ProseGrade, number>; findings: ProseFinding[];
}
/** The voice of one writer, worked out from their own texts. A plain object: it travels as JSON. */
export interface WriterVoice {
  v: number; name: string; genre: string; lang: string; texts: number; words: number; pages: number; enough: boolean;
  [part: string]: unknown;
}
export interface VoiceTrait { id: string; theirs: number; here: number; off: number; /** In words, in the language of the voice. */ why: string }
export interface VoiceSite { id: string; start: number; end: number; quote: string; why: string }
export interface VoiceDistance {
  words: number;
  /** 0 a typical page of theirs, 1 the edge of what they write; null when there is no text. */
  total: number | null;
  verdict: 'near' | 'off' | 'far' | 'short'; traits: VoiceTrait[]; sites: VoiceSite[];
}

export interface ProseModule {
  check: (text: string, options: { genre?: string; lang?: string; voice?: WriterVoice; min?: ProseGrade }) => ProseCheck;
  advice: (check: ProseCheck) => string;
}
export interface VoiceModule {
  profile: (texts: ReadonlyArray<string | { text: string; title?: string; uri?: string }>, options: { name?: string; genre?: string; lang?: string }) => WriterVoice;
  distance: (text: string, voice: WriterVoice) => VoiceDistance;
  brief: (voice: WriterVoice, options?: { about?: string; lang?: string; examples?: number; max?: number }) => { text: string; examples: unknown[] };
}

// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
export const loadProse = (): Promise<ProseModule> => import('../../../electron/vendor/hoard-commons/prose.js') as Promise<ProseModule>;
// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
export const loadVoice = (): Promise<VoiceModule> => import('../../../electron/vendor/hoard-commons/prose-voice.js') as Promise<VoiceModule>;
