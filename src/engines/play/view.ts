import { create } from 'zustand';

/** What each project's Play screen has open: a game, the form for a new one, or the shelf. Kept while the app runs. */
export interface PlayView {
  game: string | null;
  making: boolean;
  /** Asked for from a card or a chapter. */
  hero?: string;
  after?: string;
}
export const usePlayView = create<{ byProject: Record<string, PlayView> }>(() => ({ byProject: {} }));
export const CLOSED: PlayView = { game: null, making: false };
export function showPlay(projectId: string, view: Partial<PlayView>): void {
  usePlayView.setState((state) => ({ byProject: { ...state.byProject, [projectId]: { ...CLOSED, ...view } } }));
}
