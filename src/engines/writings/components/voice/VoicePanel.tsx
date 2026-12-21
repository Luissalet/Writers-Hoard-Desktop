import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookUser, ChevronDown, ChevronRight, MessageSquareQuote } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { DialogueAnchor } from '@/engines/writings/voice/dialogue';
import type { VoiceReport } from '@/services/voice/report';
import { useVoiceReport } from '@/services/voice/useVoiceReport';
import AlikeVoices from '../reading/AlikeVoices';
import CastEditor from '../reading/CastEditor';
import ReadingProblem from '../reading/ReadingProblem';
import SpeakerLines, { type DoubtsElsewhere } from '../reading/SpeakerLines';
import { useChapterCast } from '../reading/useChapterCast';
import BlindTest from './BlindTest';
import VoiceOutliers from './VoiceOutliers';
import VoiceProfileCard from './VoiceProfileCard';
import { fillVoice, voiceButton } from './voiceUi';

/** Chapters other than the open one with lines nobody could be given to. */
function doubtsElsewhere(report: VoiceReport, writingId: string): DoubtsElsewhere[] {
  const chapters = new Map<string, DoubtsElsewhere>();
  for (const line of report.lines) {
    if (line.speakerId || line.unknownName || !line.writingId || line.writingId === writingId) continue;
    const row = chapters.get(line.writingId) ?? { writingId: line.writingId, title: report.sources[line.writingId] ?? '', count: 0, anchor: line.anchor };
    chapters.set(line.writingId, { ...row, count: row.count + 1 });
  }
  return [...chapters.values()];
}

const TABS = ['cast', 'lines', 'profiles', 'alike', 'outliers', 'blind'] as const;
type Tab = (typeof TABS)[number];

/**
 * Voice by character beside the manuscript: each character's profile from
 * their dialogue, the lines that leave it, and the blind test. Same report as
 * the Codex card and the AI bridge.
 */
export default function VoicePanel({ projectId, writingId, onOpenLine }: { projectId: string; writingId: string; onOpenLine: (writingId: string, anchor: DialogueAnchor) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { report, loading, error } = useVoiceReport(projectId, !open);
  const [tab, setTab] = useState<Tab>('profiles');
  const [pick, setPick] = useState('');
  const [all, setAll] = useState(false);
  const casting = useChapterCast(projectId, writingId, undefined, !open || (tab !== 'cast' && tab !== 'lines'));
  const alike = report?.similarity.pairs.filter((pair) => pair.alike).length ?? 0;
  const profiles = report?.profiles ?? [];
  const profile = profiles.find((p) => p.characterId === pick) ?? profiles[0];
  const outliers = (report?.outliers ?? []).filter((o) => all || report?.lines.find((l) => l.id === o.lineId)?.writingId === writingId);
  return (
    <section aria-label={t('charVoice.title')} data-testid="voice-panel" className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg shadow-black/10">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 border-b border-border px-3 py-2.5 text-left">
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        <MessageSquareQuote size={15} className="text-accent-gold" aria-hidden="true" />
        <h2 className="flex-1 text-xs font-bold text-text-primary">{t('charVoice.title')}</h2>
        {report && report.outliers.length + alike > 0 && <span className="rounded-full bg-amber-500/20 px-1.5 text-[10px] font-semibold text-amber-300">{report.outliers.length + alike}</span>}
      </button>
      {open && (
        <div className="space-y-3 p-3">
          <div role="tablist" className="grid grid-cols-3 gap-1 rounded-lg bg-deep p-1">
            {TABS.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} data-testid={`voice-tab-${id}`} onClick={() => setTab(id)}
                className={`rounded-md px-1.5 py-1.5 text-[10px] ${tab === id ? 'bg-elevated font-semibold text-accent-gold shadow-sm' : 'text-text-muted hover:text-text-primary'}`}>{t(`charVoice.tab.${id}`)}</button>
            ))}
          </div>
          {error && <p role="alert" className="text-[10px] text-red-300">{error}</p>}
          {!report ? <p className="text-[10px] text-text-dim">{t('charVoice.loading')}</p> : (
            <>
              <p className="text-[10px] text-text-dim" data-testid="voice-summary">{fillVoice(t('charVoice.summary'), { lines: report.lines.length, unattributed: report.unattributed })}{loading ? ` · ${t('charVoice.loading')}` : ''}</p>
              {tab === 'profiles' && (!profile ? <p className="text-[10px] text-text-dim">{t('charVoice.noProfiles')}</p> : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <select data-testid="voice-character" value={profile.characterId} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1 rounded-md border border-border bg-elevated px-2 py-1 text-xs text-text-primary">
                      {profiles.map((p) => <option key={p.characterId} value={p.characterId}>{report.titles[p.characterId] ?? p.characterId} ({p.lines})</option>)}
                    </select>
                    <button type="button" className={voiceButton} onClick={() => {
                      const search = new URLSearchParams({ entry: profile.characterId });
                      if (report.eraId) search.set('era', report.eraId);
                      navigate(`/project/${encodeURIComponent(projectId)}/codex?${search}`);
                    }}><BookUser size={11} aria-hidden="true" />{t('charVoice.openCard')}</button>
                  </div>
                  <VoiceProfileCard key={profile.characterId} report={report} profile={profile} projectId={projectId} />
                </div>
              ))}
              {tab === 'outliers' && (
                <div className="space-y-2" data-testid="voice-outliers">
                  <div className="flex gap-1 text-[10px]">
                    {[false, true].map((value) => <button key={String(value)} type="button" onClick={() => setAll(value)} className={`rounded px-2 py-0.5 ${all === value ? 'bg-elevated text-accent-gold' : 'text-text-muted'}`}>{t(value ? 'charVoice.allChapters' : 'charVoice.thisChapter')}</button>)}
                  </div>
                  <VoiceOutliers report={report} outliers={outliers} onOpen={onOpenLine} />
                </div>
              )}
              {tab === 'blind' && <BlindTest report={report} />}
              {tab === 'alike' && <AlikeVoices report={report} onOpenLine={onOpenLine} />}
              {tab === 'cast' && (casting.problem ? <ReadingProblem problem={casting.problem} onRetry={casting.retry} /> : <CastEditor projectId={projectId} writingId={writingId} state={casting} />)}
              {tab === 'lines' && <SpeakerLines projectId={projectId} writingId={writingId} state={casting} elsewhere={doubtsElsewhere(report, writingId)} onOpenLine={onOpenLine} />}
            </>
          )}
        </div>
      )}
    </section>
  );
}
