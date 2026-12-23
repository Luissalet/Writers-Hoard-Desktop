// A card by its traits at each chapter, and what the other apps have made of it.
import type { CardExtra, UseCardFaces } from './types';

export const bookCardExtras: readonly CardExtra[] = [];

const NONE: never[] = [];
/** Called on every render, with null when no card is open. */
export const useBookCardFaces: UseCardFaces = () => NONE;
