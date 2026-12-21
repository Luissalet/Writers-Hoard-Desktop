import { useState } from 'react';
import { Square, Undo2, Volume2 } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { choiceFor, sentencesBySpeaker } from '@/services/reading/chapter';
import { setChapterNarrator, setReadingSettings, setReadingVoice, undoReadingSettings, undoReadingVoice } from '@/services/reading/ops';
import { FALLBACK_NARRATOR, type VoiceChoice } from '@/services/reading/types';
import { actionButton, fill, smallButton, smallField } from './copy';
import type { ChapterCast } from './useChapterCast';
import { useVoiceSample } from './useVoiceSample';
import { voiceLabel } from './voiceNames';

const PACES = [0.8, 0.9, 1, 1.1, 1.2, 1.3];
type Undo = () => Promise<void>;

/** Who reads each character of the chapter, with a voice to try and keep on their card. */
export default function CastEditor({ projectId, writingId, state }: { projectId: string; writingId: string; state: ChapterCast }) {
  const { t, locale } = useTranslation();
  const { reading, cast, codex, settings, voices, eraId } = state;
  const sample = useVoiceSample();
  const [undo, setUndo] = useState<{ label: string; run: Undo } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  if (!reading || !cast || !voices) return null;
  const engine = settings.engine ?? 'cpu';
  const counts = sentencesBySpeaker(reading.script);
  const people = codex.filter((entry) => counts.has(entry.id)).sort((a, b) => counts.get(b.id)! - counts.get(a.id)! || a.title.localeCompare(b.title));
  const run = async (label: string, action: () => Promise<Undo | void>) => {
    setFailure(null);
    try { const back = await action(); setUndo(back ? { label, run: back } : null); }
    catch (error) { setFailure(error instanceof Error ? error.message : String(error)); }
  };
  const lineOf = (id: string | null, choice: VoiceChoice) => {
    const own = reading.script.filter((segment) => id ? segment.speakerId === id : segment.kind === 'narration').sort((a, b) => Math.abs(a.text.length - 70) - Math.abs(b.text.length - 70))[0];
    return { text: own?.text ?? t('reading.sample'), voice: choice.voice, lang: reading.lang, ...(choice.speed ? { speed: choice.speed } : {}) };
  };
  const saveNarrator = (choice: VoiceChoice) => run(t('reading.narrator'), async () => {
    const receipt = await setReadingSettings(projectId, { narrator: choice });
    return () => undoReadingSettings(projectId, receipt);
  });
  const saveVoice = (id: string, name: string, choice: VoiceChoice) => run(name, async () => {
    const receipt = await setReadingVoice(projectId, id, choice, eraId);
    return () => undoReadingVoice(projectId, receipt);
  });
  const proposed = people.filter((entry) => cast.byId[entry.id]?.proposed);
  const keepAll = () => run(t('reading.kept'), async () => {
    const receipts: Awaited<ReturnType<typeof setReadingVoice>>[] = [];
    for (const entry of proposed) { const { voice, speed } = cast.byId[entry.id]; receipts.push(await setReadingVoice(projectId, entry.id, { voice, speed }, eraId)); }
    const narrator = cast.narratorProposed ? await setReadingSettings(projectId, { narrator: cast.narrator }) : null;
    return async () => {
      for (const receipt of receipts) await undoReadingVoice(projectId, receipt);
      if (narrator) await undoReadingSettings(projectId, narrator);
    };
  });
  const setting = (changes: Parameters<typeof setReadingSettings>[1]) => run(t('reading.cast'), async () => {
    const receipt = await setReadingSettings(projectId, changes);
    return () => undoReadingSettings(projectId, receipt);
  });
  const row = (id: string | null, name: string, choice: VoiceChoice, save: (choice: VoiceChoice) => void, note?: string, isProposed?: boolean) => (
    <li key={id ?? 'narrator'} data-testid="reading-cast-row" data-character={id ?? 'narrator'} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5">
      <p className="min-w-0 flex-[1_1_9rem] truncate text-[12px] text-text-primary">{name}{note && <span className="ml-1.5 text-[11px] text-text-dim">{note}</span>}{isProposed && <span className="ml-1.5 text-[11px] text-text-dim">{t('reading.proposed')}</span>}</p>
      <div className="flex min-w-0 max-w-full flex-[2_1_13rem] items-center gap-1">
        <select aria-label={fill(t('reading.voice'), { name })} value={choice.voice} onChange={(event) => save({ ...(choice.speed ? { speed: choice.speed } : {}), voice: event.target.value })} className={`${smallField} max-w-[22rem] flex-1`}>
          {voices.voices.map((voice) => <option key={voice.id} value={voice.id}>{voiceLabel(voice, t, locale)}</option>)}
        </select>
        <select aria-label={fill(t('reading.pace'), { name })} title={t('reading.speed')} value={choice.speed ?? 1} onChange={(event) => save({ voice: choice.voice, speed: Number(event.target.value) })} className={smallField}>
          {[...new Set([...PACES, choice.speed ?? 1])].sort().map((pace) => <option key={pace} value={pace}>{pace.toLocaleString(locale)}×</option>)}
        </select>
        <button type="button" aria-label={fill(t('reading.tryVoice'), { name })} className={smallButton} onClick={() => sample.play(id ?? 'narrator', lineOf(id, choice), engine)}>
          {sample.playing === (id ?? 'narrator') ? <Square size={12} aria-hidden="true" /> : <Volume2 size={12} aria-hidden="true" />}{t('reading.try')}
        </button>
      </div>
    </li>
  );
  return (
    <div data-testid="reading-cast" className="flex flex-wrap items-start gap-x-8 gap-y-2">
     <div className="min-w-0 flex-[3_1_24rem] space-y-2">
      <ul className="divide-y divide-border">
        {!reading.narratorId && row(null, t('reading.narrator'), cast.narrator ?? { voice: FALLBACK_NARRATOR }, (choice) => void saveNarrator(choice), undefined, cast.narratorProposed)}
        {people.map((entry) => row(entry.id, entry.title, choiceFor({ kind: 'speech', speakerId: entry.id }, cast), (choice) => void saveVoice(entry.id, entry.title, choice),
          fill(t('reading.sentences'), { n: counts.get(entry.id)! }), cast.byId[entry.id]?.proposed))}
      </ul>
      {!people.length && <p className="text-[11px] text-text-dim">{t('reading.noSpeakers')}</p>}
      {(proposed.length > 0 || cast.narratorProposed) && <button type="button" data-testid="reading-keep-cast" className={actionButton} onClick={() => void keepAll()}>{t('reading.keepCast')}</button>}
      {undo && <p className="flex items-center gap-2 text-[11px] text-text-muted"><span className="truncate">{undo.label}</span><button type="button" data-testid="reading-cast-undo" className={smallButton} onClick={() => void run('', async () => { await undo.run(); })}><Undo2 size={11} aria-hidden="true" />{t('reading.undo')}</button></p>}
      {(failure ?? sample.failure) && <p role="alert" className="text-[11px] text-red-300">{failure ?? sample.failure}</p>}
     </div>
      <div className="grid flex-[1_1_14rem] gap-1.5 py-1.5 text-[11px] text-text-muted">
        <label className="flex items-center justify-between gap-2">{t('reading.firstPerson')}
          <span className="flex min-w-0 items-center gap-1.5">
            <select value={reading.narratorId ?? ''} className={smallField} onChange={(event) => {
              const id = event.target.value || null;
              if (settings.narratorId) void setting({ narratorId: id ?? undefined });
              else void run(t('reading.firstPerson'), async () => { const before = reading.narratorId ?? null; await setChapterNarrator({ projectId, eraId }, writingId, id); return () => setChapterNarrator({ projectId, eraId }, writingId, before); });
            }}>
              <option value="">{t('reading.outside')}</option>
              {reading.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
            </select>
          </span>
        </label>
        {reading.narratorId && <label className="flex items-center gap-2"><input type="checkbox" checked={settings.narratorId === reading.narratorId} onChange={(event) => void setting({ narratorId: event.target.checked ? reading.narratorId : undefined })} />{t('reading.wholeBook')}</label>}
        {voices.engines.some(({ id, available }) => id === 'gpu' && available) && (
          <label className="flex items-center justify-between gap-2">{t('reading.engine')}
            <select value={engine} className={smallField} onChange={(event) => void setting({ engine: event.target.value === 'gpu' ? 'gpu' : undefined })}>
              {voices.engines.map(({ id, available }) => <option key={id} value={id} disabled={!available}>{t(`reading.engine.${id}`)}</option>)}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(settings.skipTags)} onChange={(event) => void setting({ skipTags: event.target.checked || undefined })} />{t('reading.skipTags')}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={settings.stopOnFindings !== false} onChange={(event) => void setting({ stopOnFindings: event.target.checked ? undefined : false })} />{t('reading.stop')}</label>
      </div>
    </div>
  );
}
