// Shapes of the family's proposals contract, as this app uses them
// (docs/commons/proposals.md in the Hub). Pure types: shared by the window, the
// preload and the main process.

export interface ProposalAnchor { quote: string; prefix: string; suffix: string; start: number }
export type ChangeStatus = 'pending' | 'kept' | 'discarded' | 'stale';
export interface ProposalChange {
  id: string; n: number; uri: string; op: 'set' | 'insert' | 'delete' | 'call'; path: string; label: string;
  anchor: ProposalAnchor | null; before: unknown; after: unknown; reason: string; depends_on: string[];
  status: ChangeStatus; stale_reason: 'changed' | 'gone' | 'ambiguous' | 'already' | 'dependency' | null; current: unknown;
  tool?: string | null; undoable: boolean;
}
export interface Proposal {
  id: string; app: string; uri: string; title: string; request: string; summary: string; agent: string;
  status: 'open' | 'ready' | 'closed' | 'withdrawn'; counts: { total: number; pending: number; kept: number; discarded: number; stale: number };
  created_at: string; updated_at: string; changes: ProposalChange[];
}
export type ProposalRequest =
  | { op: 'list'; uri?: string; full?: boolean }
  | { op: 'get'; id: string }
  | { op: 'decide'; id: string; keep?: string[] | 'all'; discard?: string[] | 'all' }
  | { op: 'undo'; id: string; changes?: string[] }
  | { op: 'withdraw'; id: string }
  | { op: 'open'; uri: string; title?: string; request: string; agent?: string }
  | { op: 'add'; id: string; changes: Array<Record<string, unknown>> }
  | { op: 'ready'; id: string; summary?: string };
export interface DecideAnswer {
  ok: boolean; error?: string; code?: string; kept?: string[]; also_kept?: string[]; discarded?: string[]; also_discarded?: string[];
  stale?: Array<{ id: string; stale_reason: string }>; failed?: Array<{ id: string; error: string; code: string }>;
  undone?: string[]; also_undone?: string[]; conflicts?: Array<{ id: string; error: string }>;
}
