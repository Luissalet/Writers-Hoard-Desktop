// The chapter's rehearsals, beside it: go back to one, or start from the line
// the cursor is on.
import { useLiveQuery } from 'dexie-react-hooks';
import { Drama } from 'lucide-react';
import { listRehearsals } from '@/services/rehearsal/store';
import { listed } from './copy';
import { useCopy } from './useRehearsal';
import './rehearsal.css';

export default function RehearsalList({ projectId, writingId, onOpen }: { projectId: string; writingId: string; onOpen: (id: string) => void }) {
  const { copy } = useCopy(), rows = useLiveQuery(() => listRehearsals(projectId, writingId), [projectId, writingId]) ?? [];
  return (
    <section className="wh-reh-list" aria-label={copy.others} data-testid="rehearsal-list">
      {rows.slice(0, 6).map((row) => <button key={row.id} type="button" className="h-fila" onClick={() => onOpen(row.id)}><Drama size={14} aria-hidden="true" /><span className="h-crece">{row.title || listed(row.cast, copy.and)}</span><small>{copy.turns(row.turns)}</small></button>)}
      <button type="button" className="h-btn" onClick={() => onOpen('new')}><Drama size={14} aria-hidden="true" />{copy.from}</button>
    </section>
  );
}
