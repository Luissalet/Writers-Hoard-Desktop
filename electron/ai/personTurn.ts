// Whether somebody is waiting for what the window asks the family's model. The
// queue answers a person first, and takes a call as theirs when it carries a
// turn that a person opened (docs/commons/model-queue.md of the Hub).
import { powerMonitor, type WebContents } from 'electron';
import { modelQueue } from '../familyPage/modelQueue';

/** A turn is good for fifteen minutes; a little less here, for what takes long to start. */
const LIVES_MS = 14 * 60_000;
const HERE_S = 90;
/** The queue lets nobody open more than six a minute. */
const APART_MS = 20_000;
let turn = '', opened = 0;

/** The turn a call belongs to. Touching the computer with the window in front opens one, and what the window asks afterwards goes on in it while it lasts. */
export function personTurn(window: Pick<WebContents, 'isFocused' | 'isDestroyed'>, now = Date.now()): string | undefined {
  if (now - opened > APART_MS && !window.isDestroyed() && window.isFocused() && powerMonitor.getSystemIdleTime() < HERE_S) {
    turn = modelQueue.newTurn('page', 'writer');
    opened = now;
  }
  return turn && now - opened < LIVES_MS ? turn : undefined;
}
