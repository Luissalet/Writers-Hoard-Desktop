// What is proposed for a card, beside the field it changes.
import { useRef } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import { PROPOSAL_COPY } from '@/components/editor/proposals/copy';
import { useReview } from '@/components/editor/proposals/useReview';
import CardChanges from '../CardProposals';
import { cardUri } from '../cardUri';
import type { CardExtra, UseCardFaces } from './types';

export const chapterCardExtras: readonly CardExtra[] = [];

/** Called on every render, with null when no card is open. The tab is there only while something waits. */
export const useChapterCardFaces: UseCardFaces = (card) => {
  const { locale } = useTranslation(), lang = locale === 'es' ? 'es' : 'en', surface = useRef<HTMLElement>(null);
  const review = useReview(card && !card.eraId ? cardUri(card.entry) : undefined, null, surface);
  if (!card || (!review.waiting && !review.canUndo)) return [];
  return [{ id: 'proposals', label: PROPOSAL_COPY[lang].tab, badge: review.waiting, content: <CardChanges entry={card.entry} review={review} locale={lang} /> }];
};
