// The window's side of the press (electron/press).
import type { PressAnswer, PressRequest } from '../../../electron/press/protocol';

export type { PressAnswer, PressResult } from '../../../electron/press/protocol';
export const pressReady = (): boolean => typeof window !== 'undefined' && !!window.electronAPI?.press;

export async function runPress(request: PressRequest, channel?: string): Promise<PressAnswer> {
  if (!pressReady()) return { ok: false, code: 'unavailable', error: 'Books are set in the desktop app.' };
  return window.electronAPI!.press!.run(request, channel);
}
/** Like `runPress`, but a book that cannot be set is an error. */
export async function mustPress(request: PressRequest): Promise<Extract<PressAnswer, { ok: true }>> {
  const answer = await runPress(request);
  if (!answer.ok) throw Error(answer.error);
  return answer;
}
