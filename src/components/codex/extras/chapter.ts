// What is proposed for a card, beside the field it changes.
import type { CardExtra, UseCardFaces } from './types';

export const chapterCardExtras: readonly CardExtra[] = [];

const NONE: never[] = [];
/** Called on every render, with null when no card is open. */
export const useChapterCardFaces: UseCardFaces = () => NONE;
