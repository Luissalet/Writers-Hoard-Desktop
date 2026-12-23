// Who reads it: beta readers, rehearsals, reading aloud with a cast and who knows what.
import { lazy } from 'react';
import { ReadersActions, ReadersBelow, ReadersPanels } from '../readers/chapterSlots';
import type { WritingsExtra } from './types';

export const readersExtras: readonly WritingsExtra[] = [
  { id: 'readers', Actions: ReadersActions, Below: ReadersBelow, Panel: ReadersPanels, pages: { rehearsal: lazy(() => import('../rehearsal/RehearsalView')) } },
];
