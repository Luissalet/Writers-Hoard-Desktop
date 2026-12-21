// Where an anchored passage is now. The rules are the family's: this only gives
// types to the shared module (electron/vendor/hoard-commons/proposals.js).

// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import { locate as shared } from '../../../electron/vendor/hoard-commons/proposals.js';
import type { ProposalAnchor } from './protocol';

export const locate = shared as (text: string, anchor: ProposalAnchor) => { start: number; end: number } | { why: 'changed' | 'ambiguous' };
