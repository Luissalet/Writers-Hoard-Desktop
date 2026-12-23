// The chapter itself: what is proposed for it, orders at its margin, its prose, what was cut from it and where it was left.
import { lazy } from 'react';
import { DeskAbove, DeskBelow, DeskPanels, DrawerButton, ProseButton } from './ChapterParts';
import type { WritingsExtra } from './types';

export const chapterExtras: readonly WritingsExtra[] = [
  { id: 'desk', Above: DeskAbove, Below: DeskBelow, Panel: DeskPanels, Actions: ProseButton },
  { id: 'cuts', ListActions: DrawerButton, pages: { drawer: lazy(() => import('../cuts/DrawerPage')) } },
];
