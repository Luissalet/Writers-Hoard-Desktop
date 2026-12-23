import { bookExtras } from './book';
import { chapterExtras } from './chapter';
import { readersExtras } from './readers';
import type { WritingsExtra } from './types';
import { worldsExtras } from './worlds';

/** In the order they are drawn. Each feature adds itself in its own file. */
export const writingsExtras: readonly WritingsExtra[] = [...chapterExtras, ...readersExtras, ...worldsExtras, ...bookExtras];

/** The page the address asks for, if any. */
export function writingsPage(params: URLSearchParams) {
  for (const extra of writingsExtras) for (const [param, Page] of Object.entries(extra.pages ?? {})) {
    const value = params.get(param);
    if (value) return { param, value, Page };
  }
  return null;
}
