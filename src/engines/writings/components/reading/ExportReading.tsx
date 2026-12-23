import { useEffect, useRef, useState } from 'react';
import { saveAs } from 'file-saver';
import { useTranslation } from '@/i18n/useTranslation';
import { cancelExport, readExport, readingBytes, startExport, type ExportView } from '@/services/reading/boltagon';
import { exportLines, pronunciations } from '@/services/reading/chapter';
import { actionButton, fill, smallButton, smallField } from './copy';
import type { ChapterCast } from './useChapterCast';

const RUNNING = new Set(['queued', 'speaking', 'joining']);

/** The chapter as an audio file, with subtitles and marks. */
export default function ExportReading({ state }: { state: ChapterCast }) {
  const { t, locale } = useTranslation();
  const { reading, cast, voices, codex, settings } = state;
  const [format, setFormat] = useState('mp3');
  const [job, setJob] = useState<ExportView | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!job || !RUNNING.has(job.state)) return;
    const timer = window.setTimeout(() => {
      readExport(job.export_id).then((next) => { if (alive.current) setJob(next); }, (error: unknown) => { if (alive.current) { setJob(null); setFailure(error instanceof Error ? error.message : String(error)); } });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [job]);
  if (!reading || !cast || !voices) return null;
  const formats = voices.formats, chosen = formats.includes(format) ? format : formats[0];
  const start = async () => {
    setFailure(null);
    try {
      setJob(await startExport({ title: reading.title.trim() || t('reading.title'), format: chosen, engine: settings.engine ?? 'cpu', dictionary: pronunciations(codex), lines: exportLines(reading, cast, (n) => fill(t('reading.scene'), { n })) }));
    } catch (error) { setFailure(error instanceof Error ? error.message : String(error)); }
  };
  const save = async (file: 'audio' | 'srt' | 'labels') => {
    const entry = job?.files?.find(({ kind }) => kind === file);
    if (!job || !entry) return;
    try { const { bytes, type } = await readingBytes({ exportId: job.export_id, file }); saveAs(new Blob([bytes], { type }), entry.name); }
    catch (error) { setFailure(error instanceof Error ? error.message : String(error)); }
  };
  const busy = job && RUNNING.has(job.state);
  return (
    <div data-testid="reading-export" className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
      {!busy && (
        <>
          <label className="flex items-center gap-1.5">{t('reading.format')}
            <select value={chosen} onChange={(event) => setFormat(event.target.value)} className={smallField}>{formats.map((id) => <option key={id} value={id}>{id.toUpperCase()}</option>)}</select>
          </label>
          <button type="button" data-testid="reading-export-start" className={actionButton} onClick={() => void start()}>{t('reading.export')}</button>
        </>
      )}
      {busy && (
        <>
          <span role="status">{job.state === 'joining' ? t('reading.joining') : fill(t('reading.exporting'), { done: job.done, total: job.total })}</span>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={job.done} className="h-1.5 w-28 overflow-hidden rounded-full bg-elevated"><div className="h-full bg-accent-gold transition-all" style={{ width: `${(job.done / Math.max(1, job.total)) * 100}%` }} /></div>
          <button type="button" className={smallButton} onClick={() => void cancelExport(job.export_id).then(setJob, () => undefined)}>{t('reading.cancel')}</button>
        </>
      )}
      {job?.state === 'done' && (
        <span data-testid="reading-export-done" className="flex flex-wrap items-center gap-1">
          <button type="button" className={smallButton} onClick={() => void save('audio')}>{t('reading.saveAudio')}</button>
          <button type="button" className={smallButton} onClick={() => void save('srt')}>{t('reading.saveSrt')}</button>
          <button type="button" className={smallButton} onClick={() => void save('labels')}>{t('reading.saveLabels')}</button>
        </span>
      )}
      {(failure ?? job?.error) && <span role="alert" className="text-red-300">{failure ?? (locale === 'es' ? job?.error?.message_es : job?.error?.message)}</span>}
    </div>
  );
}
