// Playing as a card.
import type { CardExtra, UseCardFaces } from './types';
import WorldsActions from './WorldsActions';

export const worldsCardExtras: readonly CardExtra[] = [{ id: 'worlds', Actions: WorldsActions }];

const NONE: never[] = [];
/** Called on every render, with null when no card is open. */
export const useWorldsCardFaces: UseCardFaces = () => NONE;
