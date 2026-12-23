// What an agent proposes for a card, field by field: what it says now, what it
// would say and why.

import type { CodexEntry } from '@/types';
import { useTranslation } from '@/i18n/useTranslation';
import '@/components/editor/changeMarks.css';
import { PROPOSAL_COPY } from '@/components/editor/proposals/copy';
import { passageHunks } from '@/components/editor/proposals/ProposalMarks';
import type { Review } from '@/components/editor/proposals/useReview';
import { ProposalLine } from '@/components/editor/review/ReviewBar';
import { act, plain } from '@/components/editor/review/ui';
import { changeName, changeReason } from '@/components/editor/review/words';
import { readEmphasis } from '@/engines/writings/proposals/emphasis';
import type { ProposalChange } from '@/services/proposals/protocol';
import { FIELD_LABEL_KEYS } from './fieldLabels';

const fieldOf = (change: ProposalChange): string | null => change.path.startsWith('fields/') ? decodeURIComponent(change.path.slice(7)) : null;

/** The words that go struck through and the ones that come underlined, in their place. */
function Words({ change }: { change: ProposalChange }) {
  const before = readEmphasis(String(change.before ?? '')).text, after = readEmphasis(String(change.after ?? '')).text, pieces: React.ReactNode[] = [];
  let at = 0;
  for (const hunk of passageHunks(before, after)) {
    pieces.push(before.slice(at, hunk.start));
    if (hunk.end > hunk.start) pieces.push(<del key={`d${hunk.start}`} className="wh-prop-del">{before.slice(hunk.start, hunk.end)}</del>);
    if (hunk.text) pieces.push(<ins key={`i${hunk.start}`} className="wh-prop-ins">{hunk.text}</ins>);
    at = hunk.end;
  }
  pieces.push(before.slice(at));
  return <p className="whitespace-pre-wrap break-words text-sm text-text-primary">{pieces}</p>;
}

/** Everything that waits in the open card. */
export default function CardChanges({ entry, review, locale }: { entry: CodexEntry; review: Review; locale: 'es' | 'en' }) {
  const { t } = useTranslation(), copy = PROPOSAL_COPY[locale];
  const label = (change: ProposalChange) => {
    const key = fieldOf(change);
    if (key) return entry.propertyDefinitions?.find(item => item.key === key)?.label ?? (FIELD_LABEL_KEYS[key] ? t(FIELD_LABEL_KEYS[key]) : key);
    return change.path === 'title' ? t('codex.field.name') : change.path === 'aliases' ? t('codex.aliases') : change.path === 'text' ? t('codex.field.description') : changeName(change, locale);
  };
  return <div className="space-y-3" data-testid="card-proposals">
    <ProposalLine review={review} locale={locale} />
    {review.order.map(change => <div key={change.id} data-proposal-change={change.id} data-testid="card-change" className={`space-y-1.5 rounded-lg border bg-elevated p-3 ${review.active?.id === change.id ? 'border-accent-gold/40' : 'border-transparent'}`}>
      <p className="text-xs text-text-muted">{label(change)}</p>
      {change.op === 'set' && <Words change={change} />}
      <p className={`text-xs ${change.status === 'stale' ? 'text-accent-amber' : 'text-text-muted'}`}>{changeReason(change, locale)}</p>
      <div className="flex flex-wrap gap-1.5">
        {change.status !== 'stale' && <button type="button" className={act} disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}</button>}
        <button type="button" className={plain} disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}</button>
      </div>
    </div>)}
  </div>;
}
