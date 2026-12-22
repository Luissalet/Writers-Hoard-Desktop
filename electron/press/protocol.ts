import type { BlockAdjust, BookInfo, PressBook, ProofFinding } from '../../src/engines/writings/press/types';

export type PressRequest =
  | { action: 'set'; book: PressBook; proofs?: boolean }
  | { action: 'compose'; book: PressBook; rounds?: number }
  | { action: 'cover'; book: PressBook; pages: number };
export interface PressResult {
  pdf: Uint8Array;
  pages: number;
  info?: BookInfo;
  findings?: ProofFinding[];
  adjust?: Record<string, BlockAdjust>;
  /** How much a proofreader would have marked, before and after the compositor's pass. */
  before?: number;
  after?: number;
  cover?: { spine: number; width: number; height: number };
  tookMs: number;
}
export type PressAnswer = ({ ok: true } & PressResult) | { ok: false; code: 'unavailable' | 'failed' | 'superseded'; error: string };
