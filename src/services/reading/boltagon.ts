// Boltagon's reading tools, typed. They travel through the hub; the audio comes
// through its own channel. Without the desktop app both say so.
import { callFamily } from '@/services/familyBridge/client';
import type { FamilyCallFailure, ReadingAudioRequest, ReadingAudioResponse, ReadingStartResponse } from '@/services/familyBridge/protocol';
import type { Delivery } from '@/engines/writings/voice/script';
import type { CastSuggestion, ReadingEngine, VoiceCatalogue } from './types';

export class ReadingError extends Error {
  readonly code: FamilyCallFailure;
  constructor(code: FamilyCallFailure, message: string) { super(message); this.code = code; }
  /** Nobody is there to speak: Boltagon or the hub are closed. */
  get closed(): boolean { return this.code === 'app_unavailable' || this.code === 'hub_unreachable' || this.code === 'desktop-only' || this.code === 'timeout'; }
}

type AudioTransport = (request: ReadingAudioRequest) => Promise<ReadingAudioResponse>;
let audioOverride: AudioTransport | null = null;
/** Tests only: replace what answers the audio. */
export function setReadingAudio(transport: AudioTransport | null): void { audioOverride = transport; }

/** The hub hands on what Boltagon refuses in English only. */
const IN_SPANISH: Readonly<Record<string, string>> = {
  'The local reading voices are not installed.': 'Las voces de lectura no están instaladas en Boltagon.',
  'The resident engine cannot read with this cast right now.': 'Las voces naturales no pueden leer con este reparto ahora mismo.',
  'That voice is not in the reading catalogue.': 'Esa voz ya no está en el catálogo de lectura.',
  'The phrase could not be spoken.': 'No se ha podido leer la frase.',
  'That audio format needs FFmpeg, which was not found.': 'Ese formato necesita FFmpeg y no se ha encontrado.',
};
const inWords = (error: string): string => (typeof document !== 'undefined' && !document.documentElement.lang.startsWith('en') ? IN_SPANISH[error] ?? error : error);

async function call<T>(tool: string, args: Record<string, unknown>, timeoutS = 30): Promise<T> {
  const answer = await callFamily('boltagon', tool, args, { timeoutS });
  if (!answer.ok) throw new ReadingError(answer.code, inWords(answer.error));
  return answer.result as T;
}

export interface SpokenLine { text: string; voice: string; lang: string; speed?: number; delivery?: Delivery; key?: string; speaker?: string; pause_ms?: number; mark?: string }
export interface PreparedLine { index: number; key: string; state: 'queued' | 'working' | 'ready' | 'error'; clip?: string; duration_ms?: number | null; error?: { code: string; message: string; message_es: string } }
export interface ExportView {
  export_id: string; title: string; format: string; state: 'queued' | 'speaking' | 'joining' | 'done' | 'error' | 'cancelled'; done: number; total: number;
  error: { message: string; message_es: string } | null; duration_ms?: number;
  files?: Array<{ kind: 'audio' | 'srt' | 'labels' | 'marks'; name: string; path: string; bytes: number }>;
}

let catalogue: Promise<VoiceCatalogue> | null = null;
/** The voices there are. They do not change while Boltagon is open; `fresh` asks again. */
export function fetchVoices(fresh = false): Promise<VoiceCatalogue> {
  if (fresh || !catalogue) {
    const asked = call<VoiceCatalogue>('reading_voices', {}, 15);
    catalogue = asked;
    asked.catch(() => { if (catalogue === asked) catalogue = null; });
  }
  return catalogue;
}
export const suggestCast = (characters: Array<Record<string, unknown>>, narrator?: string) =>
  call<{ narrator: string; cast: CastSuggestion[] }>('reading_cast_suggest', { characters, ...(narrator ? { narrator } : {}) }, 20);
export const prepareLines = (lines: SpokenLine[], options: { engine: ReadingEngine; session: string; urgent?: number; dictionary?: Record<string, string>; waitMs?: number }) =>
  call<{ lines: PreparedLine[] }>('reading_prepare', {
    lines, engine: options.engine, session: options.session, urgent: options.urgent ?? 1, ...(options.dictionary ? { dictionary: options.dictionary } : {}), ...(options.waitMs ? { wait_ms: options.waitMs } : {}),
  }, 60);
export const forgetLines = (session: string) => call<unknown>('reading_forget', { session }, 10);
export const startExport = (args: { title: string; lines: SpokenLine[]; format: string; engine: ReadingEngine; dictionary?: Record<string, string> }) => call<ExportView>('reading_export', args, 60);
export const readExport = (exportId: string) => call<ExportView>('reading_export_status', { export_id: exportId }, 15);
export const cancelExport = (exportId: string) => call<ExportView>('reading_export_cancel', { export_id: exportId }, 20);

export async function readingBytes(request: ReadingAudioRequest): Promise<Extract<ReadingAudioResponse, { ok: true }>> {
  const read = audioOverride ?? (typeof window === 'undefined' ? undefined : window.electronAPI?.family?.readingAudio);
  if (!read) throw new ReadingError('desktop-only', 'Reading with a cast needs the desktop app.');
  const answer = await read(request);
  if (answer.ok) return answer;
  throw new ReadingError(answer.code === 'app_unavailable' || answer.code === 'desktop-only' ? answer.code : 'tool_failed', answer.error);
}

export async function startBoltagon(): Promise<ReadingStartResponse> {
  const start = typeof window === 'undefined' ? undefined : window.electronAPI?.family?.readingStart;
  return start ? start() : { ok: false, error: 'Reading with a cast needs the desktop app.' };
}
