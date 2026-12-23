// What a feature adds to a Codex card without touching its list.
import type { ComponentType, ReactNode } from 'react';
import type { CodexEntry } from '@/types';

/** Another tab of the card, between «Ficha» and «Notas». `badge` is a count that asks for something. */
export interface ExtraFace { id: string; label: string; badge?: number; content: ReactNode }
export interface CardContext { projectId: string; eraId?: string; entry: CodexEntry }

/** A hook that gives the tabs a feature adds to the open card. */
export type UseCardFaces = (card: CardContext | null) => ExtraFace[];

export interface CardExtra {
  id: string;
  /** At the end of the first tab, under «Voz por personaje». */
  Section?: ComponentType<CardContext>;
  /** Buttons at the end of the card's own row of buttons. */
  Actions?: ComponentType<CardContext>;
}
