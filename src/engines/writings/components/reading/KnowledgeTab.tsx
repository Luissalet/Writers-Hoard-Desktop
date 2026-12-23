import { useMemo, useState } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import type { PassageRef } from '@/engines/writings/continuity/knowledge';
import { characterKnowledge, clearFinding, type ClearAs, type MarkedFinding } from '@/services/continuity/knowledgeReport';
import { setIntentional, type ContinuityReceipt } from '@/services/continuity/ledgerOps';
import { reviewFindings, type Opinion } from '@/services/reading/doubts';
import { fill, smallButton, smallField } from './copy';
import FindingCard from './FindingCard';
import { useKnowledge } from './useKnowledge';

type Run = (label: string, action: () => Promise<(() => Promise<void>) | void>) => Promise<void>;

/** What each character knows up to here, with the passage that shows it, and the lines nobody could say. */
export default function KnowledgeTab({ projectId, writingId, eraId, cursor, run, receiptUndo, onOpen }: {
  projectId: string; writingId: string; eraId?: string;
  /** The paragraph the caret is in, when there is an editor. */
  cursor?: () => number | undefined;
  run: Run; receiptUndo: (receipt: ContinuityReceipt) => () => Promise<void>; onOpen: (writingId: string, quote: string) => void;
}) {
  const { t } = useTranslation();
  const { report, error } = useKnowledge(projectId);
  const [pick, setPick] = useState('');
  const [upTo, setUpTo] = useState<'end' | number>('end');
  const [side, setSide] = useState<'knows' | 'cannot'>('knows');
  const [opinions, setOpinions] = useState<Record<string, Opinion>>({});
  const [reviewing, setReviewing] = useState(false);
  const [showMaybe, setShowMaybe] = useState(false);
  const characterId = report?.characters.some(({ id }) => id === pick) ? pick : report?.characters[0]?.id;
  const view = useMemo(() => (report && characterId ? characterKnowledge(report, characterId, { writingId, ...(upTo === 'end' ? {} : { paragraph: upTo }) }) : null), [report, characterId, writingId, upTo]);
  if (error && !report) return <p role="alert" className="text-[11px] text-red-300">{error}</p>;
  if (!report || !view || !characterId) return <p className="text-[11px] text-text-dim">{t(report ? 'continuity.noCharacters' : 'knows.loading')}</p>;
  const mine = report.findings.filter((f) => f.writingId === writingId);
  const certain = mine.filter((f) => f.certain || f.intentional !== undefined), maybe = mine.filter((f) => !f.certain && f.intentional === undefined);
  const name = (id: string) => report.titles[id] ?? id;
  const clear = (finding: MarkedFinding, as: ClearAs, note?: string) => void run(t(`knows.${as}`), async () => receiptUndo(await clearFinding(projectId, finding, as, note, eraId)));
  const card = (finding: MarkedFinding) => (
    <li key={finding.id} className="py-2">
      <FindingCard report={report} finding={finding} opinion={opinions[finding.id]} onLine={() => onOpen(finding.writingId, finding.anchor.quote)} onSource={() => onOpen(finding.source.writingId, finding.source.quote)}
        onClear={(as, note) => clear(finding, as, note)} onUnmark={() => void run(t('knows.unmark'), async () => receiptUndo(await setIntentional(projectId, finding.characterId, finding.id, null, eraId)))} />
    </li>
  );
  const passage = (row: PassageRef, label: string, index: number) => (
    <li key={`${row.writingId}:${row.paragraph}:${row.column}:${index}`} data-testid="knows-passage" className="py-1.5">
      <button type="button" disabled={row.paragraph < 0} className="block w-full text-left font-serif text-[12px] text-text-primary hover:underline disabled:no-underline" onClick={() => onOpen(row.writingId, row.quote)}><span className="line-clamp-2">{row.quote}</span></button>
      <p className="flex justify-between gap-3 text-[11px] text-text-dim"><span>{label}</span><span className="truncate">{report.chapters[row.writingId] ?? ''}</span></p>
    </li>
  );
  return (
    <div className="space-y-3" data-testid="knows-tab">
      <div>
        {!certain.length && !maybe.length && <p className="text-[11px] text-text-dim">{t('knows.none')}</p>}
        <ul className="divide-y divide-border">{certain.map(card)}</ul>
        {maybe.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-[11px] text-text-muted">
            <button type="button" aria-expanded={showMaybe} data-testid="knows-maybe" className={smallButton} onClick={() => setShowMaybe((value) => !value)}>{fill(t('knows.maybeCount'), { n: maybe.length })}</button>
            <button type="button" disabled={reviewing} className={smallButton} onClick={() => void run(t('knows.review'), async () => {
              setReviewing(true);
              setShowMaybe(true);
              try { setOpinions(await reviewFindings(maybe, report.titles)); } finally { setReviewing(false); }
            })}>{t(reviewing ? 'knows.reviewing' : 'knows.review')}</button>
          </div>
        )}
        {showMaybe && <ul className="divide-y divide-border">{maybe.map(card)}</ul>}
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-border pt-2">
        <label className="grid gap-0.5 text-[11px] text-text-dim">{t('continuity.character')}
          <select data-testid="knows-character" value={characterId} onChange={(event) => setPick(event.target.value)} className={smallField}>{report.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
        <label className="grid gap-0.5 text-[11px] text-text-dim">{t('knows.upTo')}
          <select data-testid="knows-until" value={upTo === 'end' ? 'end' : 'here'} onChange={(event) => setUpTo(event.target.value === 'end' ? 'end' : cursor?.() ?? 0)} className={smallField}>
            <option value="end">{t('knows.chapterEnd')}</option>
            {cursor && <option value="here">{t('knows.here')}</option>}
          </select>
        </label>
      </div>
      <div role="tablist" className="flex gap-1 text-[11px]">
        {(['knows', 'cannot'] as const).map((id) => <button key={id} type="button" role="tab" aria-selected={side === id} data-testid={`knows-side-${id}`} onClick={() => setSide(id)} className={`rounded px-2 py-0.5 ${side === id ? 'bg-elevated font-semibold text-text-primary' : 'text-text-muted'}`}>{fill(t(`knows.${id}`), { n: id === 'knows' ? view.total.knows : view.total.cannotKnow })}</button>)}
      </div>
      <ul className="max-h-80 divide-y divide-border overflow-y-auto">
        {side === 'knows' ? view.knows.map((row, index) => passage(row, row.how === 'told' ? fill(t('knows.how.told'), { name: row.by ? name(row.by) : '?' }) : t(`knows.how.${row.how}`), index))
          : view.cannotKnow.map((row, index) => passage(row, row.present.map(name).join(', '), index))}
      </ul>
      {!(side === 'knows' ? view.knows : view.cannotKnow).length && <p className="text-[11px] text-text-dim">{t('knows.empty')}</p>}
    </div>
  );
}
