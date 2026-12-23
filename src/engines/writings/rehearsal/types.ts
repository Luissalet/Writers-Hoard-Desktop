// Scene rehearsal: what is kept of it. No database, no window.
//
// A rehearsal is a tree of beats. A take is a way through it, from the root to
// its head, and everything else (who is in the room, what each one wants now,
// what each one has seen and heard) is read off that way. Going back and trying
// again only grows another branch: nothing is overwritten.

export type Lang = 'es' | 'en';

/** Something a character lived before the page where the scene starts. */
export interface Memory {
  text: string;
  how: 'witnessed' | 'told' | 'said' | 'learnt';
  /** Who told them. */
  by?: string;
  /** Chapter label. */
  where?: string;
  /** Whose “I” it is, when somebody else tells it in the first person. */
  teller?: string;
}

export interface Speech {
  /** How they speak, in the author's words. */
  description: string;
  /** Lines of theirs from the manuscript, none after the page where the scene starts. */
  samples: string[];
  /** A stretch of the book in which they talk with somebody, for how they answer. Theirs have no name. */
  exchange?: Array<{ by?: string; text: string }>;
  /** Words per sentence, and the spread. */
  mean?: number;
  spread?: number;
  /** Words in each of their replies in the book, some dozens of them: how long they go on when they talk. */
  replies?: number[];
  address?: 'tú' | 'usted' | 'vos';
  /** What they tend to say. */
  habits: string[];
  /** Lines the author has mended, before and after: the best lesson there is. */
  corrected?: Array<{ from: string; to: string }>;
}

/** One character in the scene. Everything here is theirs alone: no other character's call ever carries it. */
export interface Role {
  id: string;
  name: string;
  characterId?: string;
  /** Who they are, as they know it themselves. */
  self: string;
  speech: Speech;
  memory: Memory[];
  /** How they see each of the others, by role id. */
  regards: Record<string, string>;
  /** What they are after in this scene. */
  wants: string;
  /** What they keep to themselves. */
  hides: string;
  /** What they have seen and heard of the opening. */
  saw: string;
  /** Where they stand and what is in their hands when it starts. */
  at?: string;
  /** Not in the room when it starts. */
  away?: boolean;
}

export interface Teller {
  /** Whose shoulder the narration sits on; absent, nobody's. */
  roleId?: string;
  person: 'first' | 'third';
  tense: 'past' | 'present';
}

export interface Setup {
  lang: Lang;
  /** The author's own words, up to where the improvisation starts. */
  opening: string;
  place: string;
  /** What is in the room, within reach. */
  things: string[];
  roles: Role[];
  teller: Teller;
  seed: number;
  /** Turns after which the director looks for the way out. */
  length: number;
  /** The opening has been read for what each one saw of it, and what is in the room. */
  read?: boolean;
}

export type BeatKind = 'turn' | 'event' | 'note' | 'goal' | 'enter' | 'exit' | 'cut';

/** What a character did not say aloud. Only the author reads it, and the character remembers it. */
export interface Inner {
  noticed?: string;
  kept?: string;
  /** What they were trying to do with the line, in a verb. */
  move?: string;
  /** How much they wanted to speak, 0 to 10. */
  urge?: number;
}

/** One thing the reader sent back, and why. */
export interface Returned { says: string; does: string; faults: Array<{ id: string; quote: string }> }

export interface Beat {
  id: string;
  parent: string | null;
  at: number;
  kind: BeatKind;
  /** Who acts, or who a note, a goal, an entrance or an exit is for. */
  role?: string;
  says?: string;
  does?: string;
  /** Said so that only these hear it. */
  to?: string[];
  inner?: Inner;
  /** What was left unsaid when somebody cut in. The others never know it. */
  unsaid?: string;
  /** What the rest thought and did while this one had the floor. */
  others?: Record<string, Inner & { does?: string }>;
  /** The nudge this turn was played with. */
  card?: string;
  /** The author wrote or mended it. */
  mended?: boolean;
  /** As it came, before the author mended it. */
  was?: { says?: string; does?: string };
  /** What the author asked for when it was played again. */
  asked?: string;
  /** It is a lie, and they know it: what is true, when the author says so. */
  lie?: string | true;
  returned?: Returned[];
  /** What a reader of the whole scene has against this turn. */
  remark?: string;
  /** Other good ways this moment came out, kept for whoever asks for them. */
  spare?: Array<{ says: string; does: string; inner: Inner; card?: string }>;
  /** What happens (event), or what the author tells one of them (note). */
  text?: string;
  /** Who takes in an event; absent, everybody there. */
  heard?: string[];
  wants?: string;
  hides?: string;
  /** The director's reading after this beat. */
  tension?: number;
  room?: Record<string, string>;
  /** Cards the director wants each one to play next. */
  push?: Record<string, string>;
  /** cut: the last beat that stays in the scene, and why there. */
  keep?: string;
  why?: string;
  /** Which model played it. */
  model?: string;
}

export interface Take {
  id: string;
  name: string;
  head: string | null;
  at: number;
  /** Beats of this take the author leaves out of the chapter. */
  out?: string[];
}

/** Somewhere in the chapter: the paragraph the scene goes after, found again by its words. */
export interface Spot { paragraph: number; quote: string }

export interface Rehearsal {
  id: string;
  projectId: string;
  writingId: string;
  eraId?: string;
  title: string;
  setup: Setup;
  takes: Take[];
  active: string;
  spot: Spot;
  /** Words the author does not want in this book. */
  banned?: string[];
  /** Lines the author has mended, by role. */
  corrections?: Record<string, Array<{ from: string; to: string }>>;
  /** Prose made from a take, kept until it goes to the chapter or is thrown away. */
  draft?: Draft;
  createdAt: number;
  updatedAt: number;
}

export interface DraftParagraph {
  text: string;
  /** Beats it tells. */
  beats?: string[];
  faults?: Array<{ id: string; quote: string; name?: string }>;
}
export interface Draft {
  takeId: string;
  /** How it was told: closer to the lines, or closer to the narrator. */
  manner: Manner;
  paragraphs: DraftParagraph[];
  /** How far from the author's own narration, 0 to 1, with the figures behind it. */
  distance?: number;
  /** Other versions made in the same go, the closest to the author first. */
  versions?: Array<{ manner: Manner; paragraphs: DraftParagraph[]; distance?: number }>;
  /** The turns it was told from, in short: when they change, the pages say so. */
  of?: string;
  at: number;
}
export const MANNERS = ['spoken', 'told', 'close'] as const;
export type Manner = (typeof MANNERS)[number];
