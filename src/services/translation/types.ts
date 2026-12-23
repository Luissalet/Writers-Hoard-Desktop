// What a translation keeps. No database and no window: the runner, the bridge,
// the tests and the screen read the same shapes.

export type Stage = 'draft' | 'checked' | 'read' | 'author';
export type Hand = 'model' | 'author' | 'agent' | 'import';
export type Role = 'title' | 'kicker' | 'text' | 'note';

export const DOUBT_KINDS = ['pun', 'proverb', 'ambiguity', 'culture', 'register', 'other'] as const;
export type DoubtKind = (typeof DOUBT_KINDS)[number];
/** Something with more than one good way out, each with its reason. */
export interface Doubt {
  id: string;
  kind: DoubtKind;
  /** The words of the original it is about. */
  about: string;
  why: string;
  /** Whole sentences, ready to take the place of the current one. */
  options: Array<{ text: string; note?: string }>;
  settled?: boolean;
}

export type OfferFrom = 'term' | 'source' | 'reader' | 'agent' | 'check';
/** A change waiting for the author, on one sentence. */
export interface Offer {
  text: string;
  why: string;
  from: OfferFrom;
  at: number;
  /** The new original it answers to, when the original changed. */
  source?: string;
}

/** One sentence of the original and what it became. */
export interface Segment {
  id: string;
  role: Role;
  /** The footnote it belongs to. */
  note?: string;
  /** The original it was made from, with its light marks: *italic*, **bold**, <g1>…</g1>, <x1/>, <br/>. */
  source: string;
  /** Empty while there is none. */
  target: string;
  /** The sentence that also carries this one, when two became one. */
  joined?: string;
  stage?: Stage;
  by?: Hand;
  /** Earlier versions, oldest first, each with why it was left. */
  past?: Array<{ text: string; stage?: Stage; why?: string; at: number }>;
  doubts?: Doubt[];
  offer?: Offer;
  /** Findings the author has looked at and let be. */
  allowed?: string[];
}

export const TERM_KINDS = ['person', 'nickname', 'place', 'group', 'object', 'culture', 'phrase', 'other'] as const;
export type TermKind = (typeof TERM_KINDS)[number];
export const TERM_RULES = ['keep', 'translate', 'adapt'] as const;
export type TermRule = (typeof TERM_RULES)[number];
export type Decider = 'proposal' | 'model' | 'author';

export interface Term {
  id: string;
  source: string;
  /** Other ways it shows up in the original. */
  forms?: string[];
  /** Empty while undecided. */
  target: string;
  /** Other renderings that are right too. */
  accepts?: string[];
  kind: TermKind;
  rule: TermRule;
  why?: string;
  alternatives?: string[];
  by: Decider;
  codexId?: string;
}

export const ADDRESS_FORMS = ['tu', 'usted', 'vos'] as const;
export type AddressForm = (typeof ADDRESS_FORMS)[number];
/** How one character addresses another, scene by scene, and what the translation does with it. */
export interface Address {
  /** `<from>><to>`, both character cards. */
  id: string;
  from: string;
  to: string;
  stages: Array<{ form: AddressForm; writingId: string; paragraph: number; quote: string; count: number }>;
  target: string;
  by: Decider;
}

export interface VoiceNote { characterId: string; source: string; target: string; by: Decider }

export const DIALOGUE_STYLES = ['double', 'single', 'dash', 'guillemets', 'low', 'corner'] as const;
export type DialogueStyle = (typeof DIALOGUE_STYLES)[number];

/** The letter every page is translated under. The author's word is final in all of it. */
export interface Charter {
  narrator: string;
  tense: string;
  units: string;
  keep: string;
  notes: string;
  dialogue: DialogueStyle;
  address: Address[];
  voices: VoiceNote[];
  /** Which of the prose fields the author has written. */
  own?: string[];
}
export const CHARTER_TEXTS = ['narrator', 'tense', 'units', 'keep', 'notes'] as const;
export type CharterText = (typeof CHARTER_TEXTS)[number];

export interface Translation {
  id: string;
  projectId: string;
  /** Language tags: «es», «en-GB». */
  source: string;
  target: string;
  /** The book's title in the other language. */
  title: string;
  blurb?: string;
  /** Chapters left out of it; everything else of the manuscript goes in. */
  skip?: string[];
  charter: Charter;
  terms: Term[];
  createdAt: number;
  updatedAt: number;
}

export interface TranslatedChapter {
  /** `<translation>:<writing>` */
  id: string;
  projectId: string;
  translationId: string;
  writingId: string;
  segments: Segment[];
  updatedAt: number;
}

export const chapterRowId = (translationId: string, writingId: string): string => `${translationId}:${writingId}`;
export const isDone = (segment: Pick<Segment, 'target' | 'joined'> | null | undefined): boolean => Boolean(segment && (segment.target || segment.joined));
