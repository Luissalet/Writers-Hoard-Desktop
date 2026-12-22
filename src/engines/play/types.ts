import type { Adventure, Page } from './core/types';
import type { Premise } from './core/prepare';

/** One adventure prepared from the project's world, and where its reader has got to. */
export interface PlayGame {
  id: string;
  projectId: string;
  title: string;
  adventure: Adventure;
  /** What had to be mended when it was prepared (audit.ts). */
  mended: string[];
  premise: Premise;
  /** Chapter after which it starts; null: before the first. */
  moment: string | null;
  momentLabel: string;
  seed: number;
  /** The page being read. The others stay: they are the other ways it went. */
  head: string | null;
  status: 'playing' | 'over';
  /** What has been proposed to the novel out of it, oldest first: the proposal and the pages it came from. */
  takes?: Array<{ id: string; title: string; pages: number[]; at: number }>;
  createdAt: number;
  updatedAt: number;
}

export interface PlayPage extends Page {
  projectId: string;
  gameId: string;
  /** Marked by the reader as worth keeping, with an optional note. */
  kept?: string;
  /** When it was last proposed to the novel. */
  taken?: number;
}
