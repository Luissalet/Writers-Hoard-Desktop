import { useState } from 'react';
import type { TraitFinding } from '@/engines/codex/traits/detect';
import { useTranslation } from '@/i18n/useTranslation';
import { button, field, plain, say } from './copy';

/** Each thing the text says of somebody that the card does not, with its sentence and what to do with it. */
export default function Findings({ findings, chapterOf, nameOf, busy, onKeep, onDiscard, onOpen }: {
  findings: readonly TraitFinding[]; chapterOf: (writingId: string) => string; /** Given when the list is of a chapter, not of a card. */ nameOf?: (id: string) => string; busy: boolean;
  onKeep: (finding: TraitFinding, value: string) => void; onDiscard: (finding: TraitFinding) => void; onOpen: (finding: TraitFinding) => void;
}) {
  const { locale } = useTranslation();
  const [draft, setDraft] = useState<{ id: string; value: string } | null>(null);
  return (
    <ul className="divide-y divide-border" data-testid="trait-findings">
      {findings.map(finding => {
        const value = draft?.id === finding.id ? draft.value : finding.value;
        return (
          <li key={finding.id} data-testid="trait-finding" data-finding={finding.id} className="grid gap-1.5 py-2.5">
            <button type="button" onClick={() => onOpen(finding)} className="text-left font-serif text-sm leading-relaxed text-text-primary hover:underline">{finding.quote}</button>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-text-muted">
              <span className="text-text-dim">{chapterOf(finding.writingId)}</span>
              <label className="flex min-w-0 flex-1 basis-56 items-center gap-1.5">
                <span className="shrink-0 font-semibold text-text-primary">{nameOf ? `${nameOf(finding.characterId)}, ${finding.trait.toLowerCase()}` : finding.trait}</span>
                <input aria-label={say(locale, 'value')} placeholder={say(locale, 'gone')} value={value} onChange={event => setDraft({ id: finding.id, value: event.target.value })} className={`${field} flex-1`} />
              </label>
              <span className="ml-auto flex gap-1">
                <button type="button" disabled={busy} data-testid="trait-finding-keep" className={button} onClick={() => onKeep(finding, value)}>{say(locale, 'keep')}</button>
                <button type="button" disabled={busy} data-testid="trait-finding-discard" className={plain} onClick={() => onDiscard(finding)}>{say(locale, 'discard')}</button>
              </span>
            </div>
            {(finding.known || finding.before || finding.by) && <p className="text-xs text-text-dim">{finding.by ? `${say(locale, 'byModel')}${finding.known || finding.before ? '. ' : ''}` : ''}{finding.known ? `${say(locale, 'known')}: ${finding.known}` : ''}{finding.known && finding.before ? '. ' : ''}{finding.before ? say(locale, 'before') : ''}</p>}
          </li>
        );
      })}
    </ul>
  );
}
