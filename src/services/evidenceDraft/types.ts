// ============================================================================
// Evidence drafts — sections received from another app, kept as editable blocks
// ============================================================================
//
// A research, data or client station hands over sections (heading, text,
// verbatim quotes with their address, figures). They land in a chapter as
// ordinary prose, and this sidecar remembers what was delivered: which
// paragraph, figure and citation belongs to which section, and the words as
// they arrived. That is what lets a later revision renew what nobody touched,
// leave the author's edits alone and keep every citation tied to its source,
// wherever the paragraphs have been moved since.

export interface FamilyRef { uri: string; locator?: string; revision?: string }
export interface FamilyQuote { source: FamilyRef; excerpt: string }
export interface FamilyAsset { file: FamilyRef; mime: string; sha256: string; size_bytes: number }
export interface EvidenceSection { key: string; heading: string; body: string; citations: FamilyQuote[]; figures: FamilyAsset[] }

export interface DeliveryScope { sphere?: string; project?: string; world?: string }

/** The family's delivery envelope (version 1) around `draft_from_evidence`. */
export interface EvidenceDelivery {
  v: 1;
  request_id: string;
  flow_id: string;
  origin: FamilyRef;
  scope: DeliveryScope;
  /** The shared project both apps work in. */
  project: FamilyRef;
  payload: { project: FamilyRef; sections: EvidenceSection[]; title?: string };
}

export interface EvidencePart {
  /** Stable inside its block; the paragraph carries `<block>/<part>` as an attribute. */
  id: string;
  kind: 'text' | 'figure';
  /** The words as delivered, single-spaced and without citations: anything else in the chapter is the author's edit. */
  text?: string;
  /** A newer wording that arrived after the author had edited this paragraph. */
  pending?: { html: string; text: string; requestId: string };
  file?: FamilyRef;
  sha256?: string;
  mime?: string;
  sizeBytes?: number;
}

export interface EvidenceBlockCitation {
  /** The citation node in the chapter. */
  id: string;
  label: string;
  source: FamilyRef;
  excerpt: string;
  /** Where it is filed in the project's research. */
  sourceId: string;
  evidenceId: string;
}

export interface EvidenceBlock {
  id: string;
  key: string;
  heading: string;
  origin: FamilyRef;
  project: FamilyRef;
  scope: DeliveryScope;
  flowId: string;
  requestId: string;
  parts: EvidencePart[];
  citations: EvidenceBlockCitation[];
  nextPart: number;
  /** The chapter was made for this section alone and carries its heading as title. */
  asTitle?: boolean;
  receivedAt: number;
}

export interface EvidenceReceipt {
  requestId: string;
  fingerprint: string;
  at: number;
  sections: Array<{ key: string; block: string; status: SectionStatus; parts: PartReport[] }>;
  created: boolean;
  revision: string;
}

export interface EvidenceDraft { v: 1; blocks: EvidenceBlock[]; receipts: EvidenceReceipt[] }

export type SectionStatus = 'inserted' | 'updated' | 'unchanged' | 'kept';
export interface PartReport { part: string; change: 'inserted' | 'updated' | 'unchanged' | 'kept' | 'removed' }

/** What this chapter was sent to, and the answer each destination gave. */
export interface FamilySent {
  requestId: string;
  destination: 'cicero' | 'kafka';
  at: number;
  /** Fingerprint of what was sent: the same chapter is not sent twice. */
  content: string;
  status: 'done' | 'pending' | 'failed';
  result?: FamilyRef;
  target?: FamilyRef;
  code?: string;
  title?: string;
}

export type DeliveryReply =
  | { status: 'done'; request_id: string; result: FamilyRef; outputs: FamilyRef[]; details: Record<string, unknown> }
  | { status: 'pending'; request_id: string; job_id: string }
  | { status: 'missing'; request_id: string }
  | { status: 'failed'; request_id: string; code: string; retryable: boolean };

export class DeliveryProblem extends Error {
  readonly code: string;
  readonly retryable: boolean;
  constructor(code: string, retryable = false) {
    super(code);
    this.name = 'DeliveryProblem';
    this.code = code;
    this.retryable = retryable;
  }
}
