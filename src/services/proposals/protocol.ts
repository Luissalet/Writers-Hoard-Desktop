// Shapes of the family's proposals contract, as this app uses them
// (docs/commons/proposals.md in the Hub). Pure types: shared by the window, the
// preload and the main process.

export interface ProposalAnchor { quote: string; prefix: string; suffix: string; start: number }
export type ChangeStatus = 'pending' | 'kept' | 'discarded' | 'stale';
export interface ProposalChange {
  id: string; n: number; uri: string; op: 'set' | 'insert' | 'delete' | 'call'; path: string; label: string;
  anchor: ProposalAnchor | null; before: unknown; after: unknown; reason: string; depends_on: string[];
  status: ChangeStatus; stale_reason: 'changed' | 'gone' | 'ambiguous' | 'already' | 'dependency' | null; current: unknown;
  tool?: string | null; arguments?: Record<string, unknown> | null; undoable: boolean;
}
export interface Proposal {
  id: string; app: string; uri: string; title: string; request: string; summary: string; agent: string;
  status: 'open' | 'ready' | 'closed' | 'withdrawn'; counts: { total: number; pending: number; kept: number; discarded: number; stale: number };
  created_at: string; updated_at: string; changes: ProposalChange[];
}
/** One part of a proposal made in the window: a new value for a place, or a whole call of this app's tools, run when it is kept. */
export type ProposalItem =
  | { uri: string; path: string; after: string; anchor?: ProposalAnchor; label?: string; reason: string; split?: boolean }
  | { tool: string; arguments: Record<string, unknown>; reason: string };
/** A proposal still to be decided, as the rows of its store: what a backup carries. */
export interface ProposalCopy { proposal: Record<string, unknown>; changes: Array<Record<string, unknown>> }
export type ProposalRequest =
  | { op: 'make'; uri: string; request: string; summary?: string; title?: string; agent?: string; items: ProposalItem[] }
  | { op: 'list'; uri?: string; full?: boolean }
  | { op: 'get'; id: string }
  | { op: 'decide'; id: string; keep?: string[] | 'all'; discard?: string[] | 'all' }
  | { op: 'undo'; id: string; changes?: string[] }
  | { op: 'withdraw'; id: string }
  | { op: 'copy' }
  | { op: 'bring'; copies: ProposalCopy[] }
  | { op: 'open'; uri: string; title?: string; request: string; agent?: string }
  | { op: 'add'; id: string; changes: Array<Record<string, unknown>> }
  | { op: 'ready'; id: string; summary?: string };
export interface DecideAnswer {
  ok: boolean; error?: string; code?: string; kept?: string[]; also_kept?: string[]; discarded?: string[]; also_discarded?: string[];
  stale?: Array<{ id: string; stale_reason: string }>; failed?: Array<{ id: string; error: string; code: string }>;
  undone?: string[]; also_undone?: string[]; conflicts?: Array<{ id: string; error: string }>;
}
