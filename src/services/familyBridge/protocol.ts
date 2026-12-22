// ============================================================================
// Family bridge — what the renderer and the main process agree on (pure)
// ============================================================================
//
// Writers Hoard can hand a character or a storyboard to Prospero's Hoard and
// move a story world to and from Scheherazade's Hoard. The renderer owns the
// data (Dexie), the main process owns the hub token, so a call crosses IPC as
// `family:call` and main builds the one request that is allowed:
//
//   - the app and the tool must be on ALLOWED_CALLS,
//   - the arguments are bounded (size, depth of nothing but JSON),
//   - pictures never travel as paths from the renderer: they travel as base64
//     `files`, main writes them to a private temporary folder, substitutes the
//     `@file:<id>` placeholders in the arguments with those paths, and removes
//     the folder when the call is over.
//
// This module is imported by both sides, so it touches neither `window` nor
// Electron nor Dexie.

/** Who may be called, and with what. Anything else is refused before the network. */
export const ALLOWED_CALLS: Readonly<Record<string, readonly string[]>> = {
  prospero: ['cast_import_character', 'production_from_storyboard', 'production_receive_dossier', 'production_discard_dossier'],
  scheherazade: ['world_export', 'world_import'],
  // Read only: a dossier report whose claims and quotes Writer files as cited research evidence.
  coase: ['coase_report'],
  // `embed_texts`: the family's text encoder, for finding a passage by its sense.
  mopple: ['mopple_reading_lists', 'embed_texts'],
  // Read only: a chart or table with its provenance, filed as a cited data table.
  nightingale: ['data_handoff'],
  // Figures received and renditions sent travel through the shared project's files. The bytes of a download come back
  // in the answer as `base64`, fetched and measured by main.
  atlas: ['atlas_projects', 'atlas_file_download', 'atlas_file_upload', 'register_work_file'],
  cicero: ['deck_from_sections', 'family_delivery_get'],
  kafka: ['kafka_dossier_status', 'kafka_dossier_prepare', 'archive_revision', 'family_delivery_get'],
  // Reading a chapter aloud with a voice per character. The audio itself comes through `family:readingAudio`.
  boltagon: ['reading_voices', 'reading_cast_suggest', 'reading_prepare', 'reading_status', 'reading_forget', 'reading_export', 'reading_export_status', 'reading_export_cancel'],
};

export type FamilyCallApp = 'prospero' | 'scheherazade' | 'coase' | 'nightingale' | 'mopple' | 'atlas' | 'cicero' | 'kafka' | 'boltagon';

/** Audio Boltagon has ready: one spoken phrase, or a file of a finished export. */
export type ReadingAudioRequest = { clip: string; waitMs?: number } | { exportId: string; file: 'audio' | 'srt' | 'labels' | 'marks' };
export type ReadingAudioResponse =
  | { ok: true; bytes: ArrayBuffer; type: string; name?: string }
  | { ok: false; code: 'bad-request' | 'desktop-only' | 'pending' | 'app_unavailable' | 'failed'; error: string };
/** Ask the hub to start Boltagon when it is closed. */
export type ReadingStartResponse = { ok: true } | { ok: false; error: string };

/** The hub's own link store: "this record here came from / went to that record there". */
export const REF_RELATIONS = ['sent_to', 'imported_from', 'derived_from'] as const;
export type RefRelation = typeof REF_RELATIONS[number];

export const MAX_ARGS_BYTES = 8 * 1024 * 1024;
export const MAX_FILES = 40;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_TOTAL_FILE_BYTES = 48 * 1024 * 1024;
export const FILE_PLACEHOLDER = '@file:';

/** `hoard://app/kind/id` — the shape every cross-app reference has. */
export const HOARD_REF = /^hoard:\/\/[a-z0-9_-]{1,40}\/[a-z0-9_-]{1,40}\/[^\s]{1,200}$/i;

export interface FamilyCallFile {
  /** Matches an `@file:<id>` string somewhere in the arguments. */
  id: string;
  /** A PNG, base64 encoded (no data-URL prefix). */
  base64: string;
}

export interface FamilyCallRequest {
  app: FamilyCallApp;
  tool: string;
  args: Record<string, unknown>;
  files?: FamilyCallFile[];
  /** Seconds the hub may wait for the app. Default 60, at most 300. */
  timeoutS?: number;
}

export interface FamilyRefsRequest {
  from: string;
  to: string;
  rel: RefRelation;
  fromLabel?: string;
  toLabel?: string;
}

export type FamilyCallFailure =
  | 'bad-request' | 'desktop-only' | 'hub_unreachable' | 'unauthorized' | 'app_unavailable' | 'tool_failed' | 'timeout' | 'too-large' | 'bad_response';

export type FamilyCallResponse =
  | { ok: true; app: string; tool: string; result: unknown }
  | { ok: false; code: FamilyCallFailure; error: string; app?: string; tool?: string };

/** Human labels for toasts and tool results. */
export const APP_LABEL: Readonly<Record<FamilyCallApp, string>> = { prospero: 'Prospero', scheherazade: 'Scheherazade', coase: 'Coase', nightingale: 'Nightingale', mopple: 'Mopple', atlas: 'Atlas', cicero: 'Cicero', kafka: 'Kafka', boltagon: 'Boltagon' };

export function isFamilyCallApp(value: unknown): value is FamilyCallApp {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ALLOWED_CALLS, value);
}

export function isAllowedCall(app: unknown, tool: unknown): boolean {
  return isFamilyCallApp(app) && typeof tool === 'string' && ALLOWED_CALLS[app].includes(tool);
}

/** Long work of this app, for the hub's list of what is going on (electron/familyJob.ts). */
export interface FamilyJob {
  id: string;
  title: string;
  state: 'started' | 'progress' | 'paused' | 'done' | 'failed' | 'cancelled';
  kind?: string;
  /** 0 to 1. */
  progress?: number;
  etaS?: number;
  /** What it is about, or what came out of it. */
  uri?: string;
  error?: string;
}
