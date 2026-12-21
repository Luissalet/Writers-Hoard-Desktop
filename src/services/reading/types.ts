// What the reading with a cast keeps and exchanges. No database, no window.
import type { SpeakerMark } from '@/engines/writings/voice/dialogue';

/** A voice of Boltagon's catalogue and the pace this character speaks at. */
export interface VoiceChoice { voice: string; speed?: number }
export type ReadingEngine = 'cpu' | 'gpu';
export interface ReadingSettings {
  narrator?: VoiceChoice;
  /** The character who tells the book in the first person; the narration is read in their voice. */
  narratorId?: string;
  engine?: ReadingEngine;
  /** Leave out «dijo Ana» when it says nothing else. */
  skipTags?: boolean;
  /** Stop before a line its speaker could not say. On unless turned off. */
  stopOnFindings?: boolean;
}

export interface ReadingVoice {
  id: string;
  name: string;
  gender: 'female' | 'male' | 'neutral';
  age: 'child' | 'young' | 'adult' | 'mature' | 'elder';
  traits: string[];
  traits_es: string[];
}
export interface ReadingEngineState { id: ReadingEngine; available: boolean; reason: string | null }
export interface VoiceCatalogue { voices: ReadingVoice[]; engines: ReadingEngineState[]; formats: string[] }
export interface CastSuggestion { id: string; voice: string; kept: boolean; reasons: { gender?: string | null; age?: string | null; traits?: string[]; shared_with?: string[] } }

/** Who reads what in this chapter. `proposed` voices are not on the card yet. */
export interface ReadingCast {
  narrator: VoiceChoice;
  narratorProposed: boolean;
  byId: Record<string, VoiceChoice & { proposed?: boolean; reasons?: CastSuggestion['reasons'] }>;
}

/** Voice for a line nobody could be found for. */
export const STRANGER_VOICE = 'ariel';
export const FALLBACK_NARRATOR = 'clara';

export interface SpeakerReceipt { writingId: string; before: SpeakerMark[] | undefined; after: SpeakerMark[] | undefined; eraId?: string }
export interface VoiceChoiceReceipt { characterId: string; before: VoiceChoice | undefined; after: VoiceChoice | undefined; eraId?: string }
