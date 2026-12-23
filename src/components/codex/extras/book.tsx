// A card by its traits at each chapter, and what the other apps have made of it.
import { useStoryFaces } from '../story/useStoryFaces';
import type { CardExtra, UseCardFaces } from './types';

export const bookCardExtras: readonly CardExtra[] = [];

/** Called on every render, with null when no card is open. */
export const useBookCardFaces: UseCardFaces = (card) => useStoryFaces(card?.projectId ?? '', card?.entry, card?.eraId);
