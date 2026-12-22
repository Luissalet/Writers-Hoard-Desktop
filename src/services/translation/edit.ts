// What can happen to one sentence. Each step returns a new row and leaves the
// one before it in the past, with the reason.
import type { Doubt, Hand, Offer, Segment, Stage } from './types';

const PAST = 8;
export interface Written { text: string; stage: Stage; by: Hand; /** Why the text before it was left. */ why?: string; source?: string; doubts?: Doubt[]; at?: number }

export function write(segment: Segment, next: Written): Segment {
  const at = next.at ?? Date.now(), text = next.text.trim(), changed = text !== segment.target;
  const past = changed && segment.target ? [...(segment.past ?? []), { text: segment.target, ...(segment.stage ? { stage: segment.stage } : {}), ...(next.why ? { why: next.why } : {}), at }].slice(-PAST) : segment.past;
  const { joined: _joined, offer: _offer, ...rest } = segment;
  void _joined; void _offer;
  const doubts = next.doubts ? [...(segment.doubts ?? []).filter((d) => d.settled), ...next.doubts] : segment.doubts;
  return { ...rest, target: text, stage: next.stage, by: next.by, ...(next.source !== undefined ? { source: next.source } : {}), ...(past?.length ? { past } : {}), ...(doubts?.length ? { doubts } : {}) };
}

export const join = (segment: Segment, to: string, stage: Stage, by: Hand, source?: string): Segment => {
  const { offer: _offer, ...rest } = segment;
  void _offer;
  return { ...rest, target: '', joined: to, stage, by, ...(source !== undefined ? { source } : {}) };
};

export function offer(segment: Segment, change: Omit<Offer, 'at'>, at = Date.now()): Segment {
  if (change.text.trim() === segment.target && !change.source) return segment;
  return { ...segment, offer: { ...change, text: change.text.trim(), at } };
}
export function keepOffer(segment: Segment): Segment {
  if (!segment.offer) return segment;
  const { text, why, source } = segment.offer;
  return write(segment, { text, stage: segment.stage === 'author' ? 'author' : segment.stage ?? 'checked', by: segment.by === 'author' ? 'author' : 'model', why, ...(source !== undefined ? { source } : {}) });
}
export function dropOffer(segment: Segment): Segment {
  const { offer: gone, ...rest } = segment;
  // Saying no to a change that answered the original leaves the translation right for it as it is.
  return gone?.source !== undefined ? { ...rest, source: gone.source } : rest;
}

/** One of the ways out of a doubt, or the current sentence when `option` is null. */
export function settle(segment: Segment, doubtId: string, option: number | null): Segment {
  const doubt = segment.doubts?.find((d) => d.id === doubtId);
  if (!doubt) return segment;
  const doubts = segment.doubts!.map((d) => d.id === doubtId ? { ...d, settled: true } : d);
  const chosen = option === null ? undefined : doubt.options[option];
  return chosen ? { ...write(segment, { text: chosen.text, stage: 'author', by: 'author', why: doubt.why }), doubts } : { ...segment, doubts };
}
export const reopen = (segment: Segment, doubtId: string): Segment => ({ ...segment, doubts: segment.doubts?.map((d) => d.id === doubtId ? { ...d, settled: undefined } : d) });
/** Other versions the author asked for, in place of the ones asked for before. */
export const ask = (segment: Segment, doubt: Doubt): Segment => ({ ...segment, doubts: [...(segment.doubts ?? []).filter((d) => d.kind !== 'other' || d.settled), doubt] });
export const allow = (segment: Segment, key: string): Segment => ({ ...segment, allowed: [...new Set([...(segment.allowed ?? []), key])] });
/** The translation is right for the original as it reads now. */
export const accept = (segment: Segment, source: string): Segment => ({ ...segment, source });
