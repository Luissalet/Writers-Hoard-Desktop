import { RehearsalError } from '@/engines/writings/rehearsal/engine';
import { RehearsalModelError } from '@/services/rehearsal/model';
import { ToChapterError } from '@/services/rehearsal/chapter';
import type { RehearsalCopy } from './copy';

/** Something that did not work, and how to try it again. */
export interface Problem { error: unknown; retry?: () => void }

export function troubleText(error: unknown, copy: RehearsalCopy): { text: string; remote?: boolean } {
  if (error instanceof RehearsalModelError) {
    if (error.code === 'remote') return { text: copy.trouble.remote(error.message), remote: true };
    if (error.code === 'no-route') return { text: copy.trouble['no-route'] };
    return { text: error.code === 'unavailable' ? copy.trouble.unavailable : `${copy.trouble.failed}: ${error.message}` };
  }
  if (error instanceof RehearsalError) return { text: error.code === 'leak' ? copy.trouble.leak : error.code === 'nobody' ? copy.trouble.nobody : error.message };
  if (error instanceof ToChapterError) return { text: error.code === 'gone' ? copy.chapterGone : error.code === 'moved' ? copy.chapterMoved : error.message };
  return { text: `${copy.trouble.failed}: ${error instanceof Error ? error.message : String(error)}` };
}
