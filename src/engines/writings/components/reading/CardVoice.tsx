import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Square, Undo2, Volume2 } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { fetchVoices, ReadingError, suggestCast } from '@/services/reading/boltagon';
import { castRow } from '@/services/reading/chapter';
import { setReadingVoice, undoReadingVoice } from '@/services/reading/ops';
import type { VoiceCatalogue, VoiceChoice, VoiceChoiceReceipt } from '@/services/reading/types';
import { readVoiceCard } from '@/services/voice/ops';
import { fill, smallButton, smallField } from './copy';
import ReadingProblem from './ReadingProblem';
import { useVoiceSample } from './useVoiceSample';
import { voiceLabel } from './voiceNames';

/** Who reads this character aloud, on their card. `line` is something they say, to try the voice with. */
export default function CardVoice({ projectId, characterId, eraId, line, lines }: { projectId: string; characterId: string; eraId?: string; line?: string; lines: number }) {
  const { t, locale } = useTranslation();
  const card = useLiveQuery(() => readVoiceCard(projectId, characterId, eraId), [projectId, characterId, eraId]);
  const [voices, setVoices] = useState<VoiceCatalogue | null>(null);
  const [proposal, setProposal] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ closed: boolean; message: string } | null>(null);
  const [undo, setUndo] = useState<VoiceChoiceReceipt | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const sample = useVoiceSample();
  const needs = card && !card.readingVoice;
  useEffect(() => {
    let alive = true;
    const fail = (error: unknown) => { if (alive) setProblem({ closed: error instanceof ReadingError && error.closed, message: error instanceof Error ? error.message : String(error) }); };
    fetchVoices().then((found) => { if (alive) { setVoices(found); setProblem(null); } }, fail);
    if (needs) suggestCast([castRow(card, lines)]).then((answer) => { if (alive) setProposal(answer.cast[0]?.voice ?? null); }, fail);
    return () => { alive = false; };
    // The card is read when the section opens or its voice goes away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, needs, characterId]);
  if (problem) return <ReadingProblem problem={problem} onRetry={() => { setProblem(null); setAttempt((n) => n + 1); }} />;
  if (!card || !voices) return null;
  const choice: VoiceChoice | undefined = card.readingVoice ?? (proposal ? { voice: proposal } : undefined);
  const save = (next: VoiceChoice | null) => { setFailure(null); setReadingVoice(projectId, characterId, next, eraId).then(setUndo, (error: unknown) => setFailure(error instanceof Error ? error.message : String(error))); };
  return (
    <div data-testid="codex-reading-voice" className="space-y-1">
      <p className="text-[11px] text-text-dim">{t('reading.cardVoice')}{!card.readingVoice && proposal && <span className="ml-1.5">{t('reading.proposed')}</span>}</p>
      <div className="flex flex-wrap items-center gap-1">
        <select aria-label={fill(t('reading.voice'), { name: card.title })} value={choice?.voice ?? ''} className={smallField} onChange={(event) => save({ ...(choice?.speed ? { speed: choice.speed } : {}), voice: event.target.value })}>
          <option value="" disabled>{t('reading.noVoice')}</option>
          {voices.voices.map((voice) => <option key={voice.id} value={voice.id}>{voiceLabel(voice, t, locale)}</option>)}
        </select>
        <button type="button" disabled={!choice} aria-label={fill(t('reading.tryVoice'), { name: card.title })} className={smallButton} onClick={() => choice && sample.play('card', { text: line ?? t('reading.sample'), voice: choice.voice, lang: locale === 'en' && !line ? 'en-GB' : 'es-ES', ...(choice.speed ? { speed: choice.speed } : {}) }, 'cpu')}>
          {sample.playing ? <Square size={12} aria-hidden="true" /> : <Volume2 size={12} aria-hidden="true" />}{t('reading.try')}
        </button>
        {!card.readingVoice && choice && <button type="button" className={smallButton} onClick={() => save(choice)}>{t('charVoice.save')}</button>}
        {undo && <button type="button" className={smallButton} onClick={() => { const receipt = undo; setUndo(null); undoReadingVoice(projectId, receipt).catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error))); }}><Undo2 size={11} aria-hidden="true" />{t('reading.undo')}</button>}
      </div>
      {(failure ?? sample.failure) && <p role="alert" className="text-[11px] text-red-300">{failure ?? sample.failure}</p>}
    </div>
  );
}
