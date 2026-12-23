import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { DialogueAnchor } from '@/engines/writings/voice/dialogue';
import { proposeSpeakers } from '@/services/reading/doubts';
import { setSpeakers, undoSpeakers, type SpeakerChange } from '@/services/reading/ops';
import { fill, smallButton, smallField } from './copy';
import type { ChapterCast } from './useChapterCast';

export interface DoubtsElsewhere { writingId: string; title: string; count: number; anchor?: DialogueAnchor }

/** The lines of this chapter nobody is sure about, to give to somebody by hand or with the model. */
export default function SpeakerLines({ projectId, writingId, state, elsewhere = [], onOpenLine }: { projectId: string; writingId: string; state: ChapterCast; elsewhere?: DoubtsElsewhere[]; onOpenLine: (writingId: string, anchor: DialogueAnchor) => void }) {
  const { t } = useTranslation();
  const { reading, eraId } = state;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [undo, setUndo] = useState<(() => Promise<void>) | null>(null);
  if (!reading) return null;
  const rows = reading.lines.filter((line) => !line.speakerId || line.attribution === 'model');
  const doubtful = rows.filter((line) => !line.speakerId && !line.unknownName);
  const save = async (changes: SpeakerChange[]) => {
    setFailure(null);
    try { const receipt = await setSpeakers({ projectId, eraId }, writingId, changes); setUndo(() => () => undoSpeakers(projectId, receipt)); }
    catch (error) { setFailure(error instanceof Error ? error.message : String(error)); }
  };
  const ask = async () => {
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      const changes = await proposeSpeakers(reading);
      if (changes.length) await save(changes);
      setNotice(changes.length ? fill(t('reading.lines.proposed'), { n: changes.length }) : t('reading.lines.nothing'));
    } catch (error) { setFailure(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2" data-testid="reading-lines">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
        <span>{doubtful.length ? fill(t('reading.lines.count'), { n: doubtful.length, total: reading.lines.length }) : t('reading.lines.none')}</span>
        {rows.some((line) => !line.speakerId) && <button type="button" data-testid="reading-ask-model" disabled={busy} className={smallButton} onClick={() => void ask()}>{t(busy ? 'reading.lines.asking' : 'reading.lines.ask')}</button>}
        {undo && <button type="button" data-testid="reading-lines-undo" className={smallButton} onClick={() => { const back = undo; setUndo(null); setNotice(null); back().catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error))); }}><Undo2 size={11} aria-hidden="true" />{t('reading.undo')}</button>}
        {notice && <span role="status">{notice}</span>}
      </div>
      {failure && <p role="alert" className="text-[11px] text-red-300">{failure}</p>}
      <ul className="max-h-96 divide-y divide-border overflow-y-auto">
        {rows.map((line) => (
          <li key={line.id} data-testid="reading-line" className="space-y-1 py-1.5">
            <p className="line-clamp-2 font-serif text-[12px] text-text-primary">{line.text}</p>
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-text-dim">
              <select aria-label={t('reading.speaker')} value={line.speakerId ?? ''} className={smallField} onChange={(event) => void save([{ paragraph: line.paragraph, speakerId: event.target.value === 'narration' ? null : event.target.value }])}>
                <option value="" disabled>{line.unknownName ?? (line.guess ? fill(t('reading.lines.guess'), { name: reading.names[line.guess.id] }) : t('reading.nobody'))}</option>
                {reading.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
                <option value="narration">{t('reading.narration')}</option>
              </select>
              {line.attribution === 'model' && <><span>{t('reading.lines.byModel')}</span><button type="button" className={smallButton} onClick={() => void save([{ paragraph: line.paragraph, speakerId: line.speakerId }])}>{t('reading.lines.accept')}</button></>}
              {line.anchor && <button type="button" className={smallButton} onClick={() => onOpenLine(writingId, line.anchor!)}>{t('reading.lines.open')}</button>}
            </div>
          </li>
        ))}
      </ul>
      {elsewhere.length > 0 && (
        <div className="border-t border-border pt-2 text-[11px] text-text-muted">
          <p>{t('reading.lines.elsewhere')}</p>
          <ul>
            {elsewhere.map((chapter) => (
              <li key={chapter.writingId}>
                <button type="button" data-testid="reading-lines-elsewhere" disabled={!chapter.anchor} className="flex w-full items-center justify-between gap-3 rounded px-1.5 py-1 text-left hover:bg-elevated hover:text-text-primary" onClick={() => chapter.anchor && onOpenLine(chapter.writingId, chapter.anchor)}><span className="truncate">{chapter.title}</span><span>{chapter.count}</span></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
