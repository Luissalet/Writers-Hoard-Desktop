// What an agent proposes for a card, in the place of what it would change: the
// name, a field or the text, with its reason beside it.

import type { CodexEntry } from '@/types';
import type { ProposalChange } from '@/services/proposals/protocol';
import { FieldProposal } from '@/components/editor/proposals/ProposalMargin';
import { PROPOSAL_COPY } from '@/components/editor/proposals/copy';
import { passageHunks } from '@/components/editor/proposals/ProposalMarks';
import { readEmphasis } from '@/engines/writings/proposals/emphasis';
import type { Review } from '@/components/editor/proposals/useReview';

type Lang = 'es' | 'en';

/** The name other apps call this card by. */
export const cardUri = (entry: Pick<CodexEntry, 'id' | 'type'>): string =>
  `hoard://writer/${entry.type === 'character' ? 'character' : entry.type === 'location' ? 'place' : 'codex'}/${encodeURIComponent(entry.id)}`;

const fieldOf = (change: ProposalChange): string | null => change.path.startsWith('fields/') ? decodeURIComponent(change.path.slice(7)) : null;

export function CardName({ entry, review, locale }: { entry: CodexEntry; review: Review; locale: Lang }) {
  return <>
    <h2 className="wh-card-name">{entry.title}</h2>
    <FieldProposal review={review} path="title" locale={locale} />
    <FieldProposal review={review} path="aliases" locale={locale} />
  </>;
}

export function CardFields({ rows, review, labelOf, locale }: { rows: Array<{ key: string; label: string; value: string }>; review: Review; labelOf: (key: string) => string; locale: Lang }) {
  const known = new Set(rows.map(row => row.key));
  const added = review.order.map(change => ({ change, key: fieldOf(change) })).filter((item): item is { change: ProposalChange; key: string } => !!item.key && !known.has(item.key));
  if (!rows.length && !added.length) return null;
  return <dl className="wh-card-fields">
    {rows.map(row => {
      const change = review.order.find(item => fieldOf(item) === row.key);
      return <div key={row.key} data-long={row.value.length > 90 || undefined}><dt>{row.label}</dt><dd>{change ? <del className="wh-prop-del">{row.value}</del> : row.value}{change && <FieldProposal review={review} path={change.path} locale={locale} />}</dd></div>;
    })}
    {added.map(({ change, key }) => <div key={change.id}><dt>{labelOf(key)}</dt><dd><FieldProposal review={review} path={change.path} locale={locale} /></dd></div>)}
  </dl>;
}

/** The passages of the card's text with a change waiting, as they would read. */
export function CardText({ review, locale }: { review: Review; locale: Lang }) {
  const changes = review.order.filter(change => change.path === 'text' && change.op === 'set'), copy = PROPOSAL_COPY[locale];
  if (!changes.length) return null;
  return <div className="wh-card-changes">{changes.map(change => {
    const before = readEmphasis(String(change.before ?? '')).text, after = readEmphasis(String(change.after ?? '')).text, pieces: React.ReactNode[] = [];
    let at = 0;
    for (const hunk of passageHunks(before, after)) {
      pieces.push(before.slice(at, hunk.start), <del key={`d${hunk.start}`} className="wh-prop-del">{before.slice(hunk.start, hunk.end)}</del>, <ins key={`i${hunk.start}`} className="wh-prop-ins">{hunk.text}</ins>);
      at = hunk.end;
    }
    pieces.push(before.slice(at));
    return <div key={change.id} className="wh-card-change" data-proposal-change={change.id} data-active={change.id === review.active?.id || undefined} onClick={() => review.select(change.id, false)}>
      <p>{pieces}</p>
      <span className="wh-field-reason">{change.status === 'stale' && change.stale_reason ? copy.stale[change.stale_reason] : change.reason || copy.noReason}</span>
      <span className="wh-note-actions">
        {change.status !== 'stale' && <button type="button" className="h-btn h-btn-s" disabled={review.busy} onClick={() => review.keep([change.id])}>{copy.keep}</button>}
        <button type="button" className="h-btn h-btn-s h-btn-0" disabled={review.busy} onClick={() => review.discard([change.id])}>{copy.discard}</button>
      </span>
    </div>;
  })}</div>;
}
