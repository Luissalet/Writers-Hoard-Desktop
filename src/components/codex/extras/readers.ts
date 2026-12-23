// How a card sounds when the book is read aloud.
import type { CardExtra, UseCardFaces } from './types';

export const readersCardExtras: readonly CardExtra[] = [];

const NONE: never[] = [];
/** Called on every render, with null when no card is open. */
export const useReadersCardFaces: UseCardFaces = () => NONE;
