import type { ProposalChange } from '@/services/proposals/protocol';
import { PROPOSAL_COPY } from '../proposals/copy';

type Locale = 'es' | 'en';
export const changeName = (change: ProposalChange, locale: Locale): string => change.path === 'title' ? PROPOSAL_COPY[locale].title : change.path === 'synopsis' ? PROPOSAL_COPY[locale].synopsis : change.path !== 'text' ? change.label : '';
export const changeReason = (change: ProposalChange, locale: Locale): string => { const copy = PROPOSAL_COPY[locale]; return change.status === 'stale' && change.stale_reason ? copy.stale[change.stale_reason] : change.reason || (change.op === 'call' ? copy.call : copy.noReason); };
