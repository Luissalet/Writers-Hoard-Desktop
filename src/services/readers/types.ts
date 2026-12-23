// Readers who have not read the end. What each one is, what they write in the
// margin after a scene, and what is kept of a reading. No database, no window.

export type Level = 1 | 2 | 3 | 4 | 5;
export type ReadingLocale = 'es' | 'en';

/** A reader the author invents or takes from the catalogue. */
export interface ReaderTraits {
  name: string;
  /** Who they are and how they read, in the author's words. */
  about: string;
  likes: string;
  dislikes: string;
  /** How much dense prose they bear before their eyes slide, and how many dull scenes before they leave. */
  patience: Level;
  /** How long things stay with them. */
  memory: Level;
  /** How much they look for what the book hides. */
  suspicion: Level;
  /** How much they have read of this kind. */
  experience: Level;
  /** Two names alike are one name to them. */
  mixesNames: boolean;
  /** Notes they left in other books: how they sound. */
  voice: string[];
}
export interface Reader extends ReaderTraits {
  id: string;
  projectId: string;
  manuscriptId: string;
  /** The model behind them in the catalogue, when they come from it. */
  kind?: string;
  /** Out of the group for now: what they read is kept. */
  resting?: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export const PULLS = ['stop', 'drags', 'goes', 'wants', 'hooked'] as const;
/** What the scene leaves them wanting to do. */
export type Pull = typeof PULLS[number];
export const TONES = ['laugh', 'tense', 'moved', 'afraid', 'angry', 'surprised', 'tender', 'liked', 'uneasy', 'bored', 'annoyed'] as const;
export type Tone = typeof TONES[number];
/** The tones of somebody who would rather be elsewhere. */
export const COLD: ReadonlySet<Tone> = new Set(['bored', 'annoyed']);

/** Some words of a paragraph, as written. */
export interface Spot { paragraph: number; quote: string }
export interface Felt extends Spot { id: string; tone: Tone; text: string }
export interface Lost extends Spot { id: string; text: string }
export interface Doubt extends Spot { id: string; who: string; text: string }
export interface Guess extends Spot { id: string; text: string; sure: 1 | 2 | 3 }
export interface Question extends Spot { id: string; text: string }
/** Something they had in mind and this scene settles. */
export interface Settled extends Spot { ref: string; how: 'right' | 'wrong' | 'answered' }
export interface Skipped { from: number; to: number; text: string; /** Their eyes slid over it, or they say they jumped it. */ by: 'eye' | 'taste' }
export interface Kept { text: string; about?: string; weight: 1 | 2 | 3 }

export interface SceneNote {
  /** What has happened, told to a friend. */
  happened: string;
  people: Array<{ name: string; does: string }>;
  felt: Felt[];
  lost: Lost[];
  doubts: Doubt[];
  guesses: Guess[];
  questions: Question[];
  settled: Settled[];
  skipped: Skipped[];
  kept: Kept[];
  pull: Pull;
  why: string;
}

/** What a reader had in mind on the first line of a scene: all the model is told of what came before. */
export interface Recall {
  people: Array<{ name: string; text: string; hazy?: true }>;
  /** Two people they cannot tell apart any more. */
  mixed: Array<{ names: [string, string]; texts: string[] }>;
  events: Array<{ text: string; hazy?: true }>;
  questions: Array<{ id: string; text: string }>;
  guesses: Array<{ id: string; text: string; sure: 1 | 2 | 3 }>;
  distrusts: string[];
  /** Named in this scene, met before, and nothing left of them but the name. */
  forgotten: string[];
}

/** One scene read by one reader. */
export interface ReadingEntry {
  id: string;
  projectId: string;
  manuscriptId: string;
  readerId: string;
  writingId: string;
  /** The scene as it was numbered then. */
  sceneId: string;
  sceneHash: string;
  /** Place in the book then. */
  order: number;
  /** Its paragraph numbers then. */
  at: number[];
  words: number;
  /** People of the story named in it, as the text names them. */
  names: string[];
  recall: Recall;
  note: SceneNote;
  /** The reader as they were; editing them makes the reading old. */
  readerHash: string;
  model: string;
  readAt: number;
  /** The entry of the same scene before the author changed it. */
  before?: string;
  /** Set when a later reading of the scene took its place. */
  replacedAt?: number;
}

/** A question to a reader, and what they answered from where they were. */
export interface ReaderTalk {
  id: string;
  projectId: string;
  manuscriptId: string;
  readerId: string;
  /** They had read up to here, included. */
  writingId: string;
  sceneId: string;
  sceneHash: string;
  question: string;
  answer: string;
  quotes: Array<Spot & { writingId: string }>;
  createdAt: number;
}

export interface ReadersState {
  /** `<projectId>:<manuscriptId>` */
  id: string;
  projectId: string;
  manuscriptId: string;
  /** Findings the author has put away, with why when they said it. */
  dismissed: Record<string, string>;
  /** Left for the night. */
  tonight?: { at: number; mark?: string };
  /** When somebody last read, and what there is of it. */
  read?: { at: number; readers: number; scenes: number };
  updatedAt: number;
}
