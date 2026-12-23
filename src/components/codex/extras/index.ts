import { bookCardExtras, useBookCardFaces } from './book';
import { chapterCardExtras, useChapterCardFaces } from './chapter';
import { readersCardExtras, useReadersCardFaces } from './readers';
import type { CardExtra, UseCardFaces } from './types';
import { useWorldsCardFaces, worldsCardExtras } from './worlds';

/** In the order they are drawn. Each feature adds itself in its own file. */
export const cardExtras: readonly CardExtra[] = [...chapterCardExtras, ...readersCardExtras, ...worldsCardExtras, ...bookCardExtras];

export const useCardFaces: UseCardFaces = (card) => [...useChapterCardFaces(card), ...useReadersCardFaces(card), ...useWorldsCardFaces(card), ...useBookCardFaces(card)];
