// What comes out of it: a game in its world and the book in another language.
import type { WritingsExtra } from './types';
import WorldsActions from './WorldsActions';

export const worldsExtras: readonly WritingsExtra[] = [{ id: 'worlds', Actions: WorldsActions }];
