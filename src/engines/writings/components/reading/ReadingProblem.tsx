import { useState } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import { startBoltagon } from '@/services/reading/boltagon';
import { smallButton } from './copy';
import type { ChapterCast } from './useChapterCast';

/** What to do when the voices cannot be reached. */
export default function ReadingProblem({ problem, onRetry, onSystem }: { problem: NonNullable<ChapterCast['problem']>; onRetry: () => void; onSystem?: () => void }) {
  const { t } = useTranslation();
  const [opening, setOpening] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const open = async () => {
    setOpening(true);
    setFailure(null);
    const answer = await startBoltagon();
    setOpening(false);
    if (answer.ok) onRetry(); else setFailure(answer.error);
  };
  return (
    <div role="alert" data-testid="reading-problem" className="flex flex-wrap items-center gap-2 text-[12px] text-text-primary">
      <span>{failure ?? (problem.closed ? t('reading.closed') : problem.message)}</span>
      {problem.closed && <button type="button" disabled={opening} className={smallButton} onClick={() => void open()}>{t(opening ? 'reading.opening' : 'reading.openApp')}</button>}
      <button type="button" className={smallButton} onClick={onRetry}>{t('reading.retry')}</button>
      {onSystem && <button type="button" className={smallButton} onClick={onSystem}>{t('reading.system')}</button>}
    </div>
  );
}
