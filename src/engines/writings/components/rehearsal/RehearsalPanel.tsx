// The chapter's rehearsals, beside it: go back to one, or start another from the
// line the cursor is on.
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronRight, Drama } from 'lucide-react';
import { listRehearsals } from '@/services/rehearsal/store';
import { small } from '../ui';
import { listed } from './copy';
import { useCopy } from './useRehearsal';

export default function RehearsalPanel({ projectId, writingId, onOpen }: { projectId: string; writingId: string; onOpen: (id: string) => void }) {
  const { copy } = useCopy(), [open, setOpen] = useState(false), rows = useLiveQuery(() => listRehearsals(projectId, writingId), [projectId, writingId]) ?? [];
  if (!rows.length) return null;
  return (
    <section aria-label={copy.others} data-testid="rehearsal-list" className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg shadow-black/10">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 border-b border-border px-3 py-2.5 text-left">
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        <Drama size={15} className="text-accent-gold" aria-hidden="true" />
        <h2 className="flex-1 text-xs font-bold text-text-primary">{copy.others}</h2>
        <span className="rounded-full bg-elevated px-1.5 text-[10px] font-semibold text-text-muted">{rows.length}</span>
      </button>
      {open && (
        <div className="space-y-2 p-3">
          <ul className="max-h-60 space-y-0.5 overflow-y-auto">
            {rows.map((row) => <li key={row.id}><button type="button" className="flex w-full items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-text-primary hover:bg-elevated" onClick={() => onOpen(row.id)}><span className="truncate">{row.title || listed(row.cast, copy.and)}</span><small className="shrink-0 text-[10px] text-text-dim">{copy.turns(row.turns)}</small></button></li>)}
          </ul>
          <button type="button" className={small} onClick={() => onOpen('new')}><Drama size={12} aria-hidden="true" />{copy.from}</button>
        </div>
      )}
    </section>
  );
}
