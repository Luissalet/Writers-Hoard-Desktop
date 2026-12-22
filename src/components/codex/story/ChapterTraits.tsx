// Beside the manuscript: what this chapter says of the characters that their cards do not.
import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { momentLabel } from '@/engines/codex/traits/model';
import { askTraits, discardFinding, keepFinding } from '@/services/cardTraits/findings';
import { button, plain, say } from './copy';
import Findings from './Findings';
import { useActs, useFindings, useTraitContext } from './useCardStory';

export default function ChapterTraits({ projectId, eraId, writingId, stamp, titles, onOpen }: { projectId: string; eraId?: string; writingId: string; stamp?: unknown; titles: Record<string, string>; onOpen: (writingId: string, quote: string) => void }) {
  const { locale } = useTranslation(), scope = { projectId, eraId };
  const context = useTraitContext(scope), findings = useFindings(scope, { writingId }, stamp), acts = useActs(projectId);
  const [asking, setAsking] = useState(false), [heard, setHeard] = useState<{ writingId: string; found: number } | null>(null);
  const ask = async () => {
    setAsking(true); setHeard(null);
    await acts.run('', async () => { setHeard({ writingId, found: await askTraits(scope, writingId) }); });
    setAsking(false);
  };
  return (
    <div className="space-y-2" data-testid="chapter-traits">
      {(acts.undo || acts.error) && <p role={acts.error ? 'alert' : 'status'} className="flex items-center justify-between gap-2 text-[11px] text-text-muted"><span className="truncate">{acts.error ?? acts.undo?.label}</span>{!acts.error && <button type="button" className={plain} onClick={() => void acts.undo?.run()}>{say(locale, 'undo')}</button>}</p>}
      {findings === null || !context ? <p className="text-[11px] text-text-dim">{say(locale, 'reading')}</p> : !findings.length ? <p className="text-[11px] text-text-dim">{say(locale, 'noFindings')}</p>
        : <Findings findings={findings} busy={acts.busy} nameOf={id => titles[id] ?? id} chapterOf={id => id === writingId ? '' : momentLabel(context.moments.find(row => row.writingId === id) ?? null, locale === 'en' ? 'en' : 'es')} onOpen={finding => onOpen(finding.writingId, finding.quote)}
          onKeep={(finding, value) => void acts.run(`${finding.trait}: ${value || say(locale, 'gone')}`, () => keepFinding(scope, finding, value))} onDiscard={finding => void acts.run(finding.trait, () => discardFinding(scope, finding))} />}
      {findings !== null && context && <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-dim">
        <button type="button" data-testid="traits-ask-model" disabled={asking} className={button} onClick={() => void ask()}>{asking && <LoaderCircle size={12} className="animate-spin" aria-hidden="true" />}{say(locale, 'askModel')}</button>
        <span role="status">{asking ? say(locale, 'asking') : heard?.writingId === writingId && !heard.found ? say(locale, 'modelNothing') : ''}</span>
      </div>}
    </div>
  );
}
