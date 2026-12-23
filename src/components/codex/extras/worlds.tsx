// Playing as a card, and what it is called in another language.
import type { CardExtra, UseCardFaces } from './types';

export const worldsCardExtras: readonly CardExtra[] = [];

const NONE: never[] = [];
/** Called on every render, with null when no card is open. */
export const useWorldsCardFaces: UseCardFaces = () => NONE;
