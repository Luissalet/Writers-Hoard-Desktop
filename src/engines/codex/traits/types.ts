// A card by traits, and since when each one holds.
//
// What the author writes on the card is how the character (or the place, or the
// object) starts the story. A change says that from a chapter on, or from a
// paragraph of it, a trait is another one: the scar of chapter 3 is not there on
// page 40. No database, no window.

export const TRAIT_PARTS = ['look', 'clothes', 'age', 'voice', 'temper', 'role', 'mood', 'layout', 'other'] as const;
export type TraitPart = (typeof TRAIT_PARTS)[number];

export interface TraitChange {
  id: string;
  part: TraitPart;
  /** The trait as the author names it: «Cicatriz», «Ojos». */
  trait: string;
  /** What it is from here on. Empty: it is no longer there. */
  value: string;
  /** The chapter from which it holds. */
  writingId: string;
  /** The paragraph from which it holds; absent, since the chapter opens. */
  paragraph?: number;
  /** The words of the manuscript that say so. */
  quote?: string;
  note?: string;
  createdAt: number;
}

/** What a card keeps besides its fields. */
export interface CardTraits {
  changes?: TraitChange[];
  /** Findings in the text the author said no to, by id. */
  dismissed?: Record<string, number>;
  /** What the portrait of the card showed, and which chapter it is of. */
  portrait?: MadeMoment;
  /** The same of the voice that reads them aloud. */
  reading?: MadeMoment;
}
/** What something was made with: the traits it used, and the moment it stands for (absent, the latest). */
export interface MadeMoment { writingId?: string; used: TraitValues; at: number }
export type OwnResult = 'portrait' | 'reading';

export type TraitValues = Partial<Record<TraitPart, Record<string, string>>>;

/** A chapter as a point of the story. */
export interface StoryMoment { writingId: string; order: number; chapter: number | null; title: string; /** Days from the calendar's origin, when the chapter is dated. */ day?: number | null }
/** Where the story is: a chapter, and maybe a paragraph of it. Absent: the latest there is. */
export interface StoryPoint { writingId: string; paragraph?: number }

export const START = 'start';
export const TRAIT_MAX = 80;
export const TRAIT_VALUE_MAX = 400;
export const TRAIT_CHANGES_MAX = 400;
