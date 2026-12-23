import { useState } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import type { ClearAs, KnowledgeReport, MarkedFinding } from '@/services/continuity/knowledgeReport';
import type { Opinion } from '@/services/reading/doubts';
import { actionButton, fill, quoted, smallButton, smallField } from './copy';

/** A line its speaker could not say, the passage that proves it, and the ways to settle it. */
export default function FindingCard({ report, finding, opinion, onLine, onSource, onClear, onUnmark, compact = false, children }: {
  report: Pick<KnowledgeReport, 'titles' | 'chapters'>;
  finding: MarkedFinding;
  opinion?: Opinion;
  onLine?: () => void;
  onSource: () => void;
  onClear: (as: ClearAs, note?: string) => void;
  onUnmark?: () => void;
  /** Under the text, where the line itself is in sight. */
  compact?: boolean;
  children?: React.ReactNode;
}) {
  const { t, locale } = useTranslation();
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState('');
  const name = (id: string) => report.titles[id] ?? id;
  const chapter = (id: string) => quoted(report.chapters[id] ?? '', locale);
  const { source } = finding;
  const places = (
    <span className="flex flex-wrap gap-0.5">
      {onLine && <button type="button" className={smallButton} onClick={onLine}>{t('knows.goLine')}</button>}
      <button type="button" className={smallButton} onClick={onSource}>{t('knows.goSource')}</button>
      {children}
    </span>
  );
  return (
    <div data-testid="knows-finding" data-certain={finding.certain} className="space-y-1.5 text-[12px] text-text-primary">
      <p><strong className="font-semibold">{fill(t('knows.finding'), { name: name(finding.characterId) })}</strong>{!finding.certain && <span className="ml-1.5 text-[11px] text-text-dim">{t('knows.maybe')}</span>}{compact && <span className="ml-1.5 text-text-muted">{finding.words.map((word) => quoted(word, locale)).join(', ')}</span>}</p>
      {!compact && <blockquote className="border-l border-border pl-2 font-serif text-text-primary">{finding.quote}</blockquote>}
      {!compact && <p className="text-[11px] text-text-muted">{fill(t('knows.words'), { words: finding.words.map((word) => quoted(word, locale)).join(', ') })}</p>}
      <p className="text-[11px] text-text-muted">{source.present.length ? fill(t('knows.source'), { chapter: chapter(source.writingId), people: source.present.map(name).join(', ') }) : fill(t('knows.sourceAlone'), { chapter: chapter(source.writingId) })}</p>
      <blockquote className="border-l border-border pl-2 font-serif text-text-muted">{source.quote}</blockquote>
      {finding.learnsIn && <p className="text-[11px] text-text-muted">{fill(t('knows.later'), { chapter: chapter(finding.learnsIn) })}</p>}
      {opinion && <p className="text-[11px] text-text-muted">{fill(t(opinion.givesAway ? 'knows.modelYes' : 'knows.modelNo'), { why: opinion.why })}</p>}
      {finding.intentional !== undefined ? (
        <p className="flex flex-wrap items-center gap-1 text-[11px] text-text-muted">{fill(t('knows.marked'), { note: finding.intentional })}{onUnmark && <button type="button" className={smallButton} onClick={onUnmark}>{t('knows.unmark')}</button>}</p>
      ) : noting ? (
        <form className="flex max-w-xl items-center gap-1" onSubmit={(event) => { event.preventDefault(); onClear('intended', note); setNoting(false); }}>
          <input autoFocus value={note} onChange={(event) => setNote(event.target.value)} placeholder={t('knows.note')} aria-label={t('knows.note')} className={`${smallField} flex-1`} />
          <button type="submit" className={actionButton}>{t('knows.intended')}</button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-1">
          {(['offpage', 'witnessed', 'deduced'] as const).map((as) => <button key={as} type="button" data-testid={`knows-${as}`} className={actionButton} onClick={() => onClear(as)}>{t(`knows.${as}`)}</button>)}
          <button type="button" data-testid="knows-intended" className={actionButton} onClick={() => setNoting(true)}>{t('knows.intended')}</button>
          {compact && places}
        </div>
      )}
      {!(compact && finding.intentional === undefined && !noting) && places}
    </div>
  );
}
