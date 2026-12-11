export interface EntityLink {
  id: string;
  projectId: string;
  sourceEngineId: string;
  sourceEntityType: string;
  sourceEntityId: string;
  sourceTitle: string;
  targetEngineId: string;
  targetEntityType: string;
  targetEntityId: string;
  targetTitle: string;
  relation: string;
  notes?: string;
  provenance: 'manual' | 'conversion' | 'migration';
  createdAt: number;
  updatedAt: number;
}

/** A table handed over by a data station (Nightingale), kept as it came so its figures are never retyped. */
export interface CitationDataTable {
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  /** Where it comes from (hoard://nightingale/chart/<id> or …/dataset/<name>), with the version and print of its rows. */
  ref: string;
  version?: number;
  fingerprint?: string;
  query?: string;
}

export interface Citation {
  id: string;
  projectId: string;
  title: string;
  authors: string[];
  publisher?: string;
  publishedAt?: string;
  accessedAt: string;
  url?: string;
  notes?: string;
  snapshotId?: string;
  writingIds: string[];
  tags: string[];
  /** Author-maintained evidence, never an automatic truth certification. */
  researchEvidence?: ResearchEvidence[];
  /** The table a data station handed over with this source (wh_import_evidence nightingale). */
  dataTable?: CitationDataTable;
  /** Original document in family memory. Each evidence row keeps its own locator. */
  familySource?: { uri: string; revision?: string };
  /**
   * Two-axis source grading (A–F reliability of the source, 1–6 credibility of
   * this information), shown as "B2". Missing on every citation written before
   * grading existed: those read as "ungraded", never as a default grade.
   */
  reliability?: SourceReliability;
  credibility?: SourceCredibility;
  /**
   * Publisher or host used to judge whether two sources are independent. When
   * missing it is derived from the URL host (see services/sourceGrading.ts).
   */
  origin?: string;
  /** The source was withdrawn (corrected, discredited). It stays on file. */
  retractedAt?: number;
  retractReason?: string;
  createdAt: number;
  updatedAt: number;
}

export type SourceReliability = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type SourceCredibility = 1 | 2 | 3 | 4 | 5 | 6;

export interface ResearchEvidence {
  id: string;
  /** Stable reading-list entry, independent of the author's editable statement. */
  readingList?: { entryId: string; uri: string; title?: string };
  statement: string;
  kind: 'fact' | 'attribution' | 'interpretation';
  quote: string;
  locator: string;
  status: 'pending' | 'reviewed' | 'disputed';
  notes: string;
  reviewedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type PublishingFormat = 'manuscript' | 'screenplay' | 'research' | 'biography' | 'video';
export type PublishingSelectionMode = 'all' | 'selected';

export interface PublishingProfile {
  writingScope?: import('@/engines/writings/manuscripts').WritingSelection;
  id: string;
  projectId: string;
  name: string;
  format: PublishingFormat;
  includeTitlePage: boolean;
  /** Captured front jacket before the book. Missing: off; independent of Reader.showAtStart. */
  includeCover?: boolean;
  /** A list of the chapters before the first one. Missing on older profiles: off. */
  includeToc?: boolean;
  /** A copyright page after the title page. Missing on older profiles: off. */
  includeCopyright?: boolean;
  /** The project's back-cover text as the last page. Missing: off. */
  includeBlurb?: boolean;
  /** How the whole book is set at compile time; missing: as written. */
  bookStyle?: import('@/engines/writings/bookStyle').BookStyle;
  /** Physical page margins; absent keeps the trim's legacy defaults. Applies to fixed-page output. */
  marginsMm?: { top: number; bottom: number; inside: number; outside: number };
  /** First printed body-page number. Absent preserves the format's default. */
  initialPageNumber?: number;
  /** Each chapter's header image from its Reader presentation, in every format. Missing: off. */
  includeChapterImages?: boolean;
  /** The manuscript's own pictures in DOCX and ePub too (stored ones only). Missing: off, as before. */
  includeInlineImages?: boolean;
  includeSynopsis: boolean;
  includeBibliography: boolean;
  citationStyle: 'apa' | 'mla' | 'chicago';
  /**
   * Missing on profiles created before reusable compilation. Legacy profiles
   * keep their old meaning: a non-empty selection means `selected`, otherwise
   * `all`.
   */
  selectionMode?: PublishingSelectionMode;
  selectedWritingIds: string[];
  /** Explicit manuscript order. Missing means the legacy chapter/date order. */
  writingOrder?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ConversionReceipt {
  id: string;
  projectId: string;
  sourceEngineId: string;
  sourceEntityId: string;
  targetEngineId: string;
  targetEntityId: string;
  targetTable: string;
  preview: string;
  undoPayload: Record<string, unknown>;
  /**
   * Receipt contract written by the safe conversion flow. Missing means the
   * row predates target guards and therefore may never authorise a delete.
   */
  receiptVersion?: 2;
  /** Monotonic writing version captured in the same transaction as creation. */
  targetVersion?: number;
  /** Semantic signature of the writing exactly as the conversion created it. */
  targetFingerprint?: string;
  /** The provenance edge created with the target; older receipts omit it. */
  conversionLinkId?: string;
  createdAt: number;
  undoneAt?: number;
  /** What undo actually did. Kept on the receipt as a durable audit trail. */
  undoDisposition?: 'removed-intact' | 'detached-preserved' | 'target-missing';
  /** Why a target was preserved instead of physically removed. */
  undoReason?: 'changed' | 'referenced' | 'legacy' | 'scope-mismatch';
}
