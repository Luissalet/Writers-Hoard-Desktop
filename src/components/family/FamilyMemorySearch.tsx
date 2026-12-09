/* eslint-disable react-refresh/only-export-components --
   the opener lives beside the host it opens, like the shortcuts panel's. */
import { useEffect, useRef, useState } from 'react';
import { Network, Search } from 'lucide-react';
import Modal from '@/components/common/Modal';
import { FAMILY_MEMORY_SHORTCUT, matchesShortcut } from '@/components/common/shortcuts';
import { useTranslation } from '@/i18n/useTranslation';
import { familyRecall, recallQuery } from '@/services/familyOpen/open';
import type { FamilyRecallHit } from '@/services/familyOpen/targets';
import { useFamilyOpen } from './useFamilyOpen';

let panelOpen = false;
const listeners = new Set<(open: boolean) => void>();
function setPanelOpen(open: boolean) {
  panelOpen = open;
  for (const listener of listeners) listener(open);
}

/** Open the family memory search from anywhere (the top bar's button, the key). */
export function openFamilyMemorySearch(): void {
  setPanelOpen(true);
}

type Phase = 'idle' | 'loading' | 'ready' | 'down' | 'unavailable';

/**
 * Search the family's central memory from any view. Only what is typed in the
 * box is sent; the dialog reads nothing from the page behind it. Mount exactly
 * once (MainLayout): the key that opens it is bound to the window.
 */
export default function FamilyMemorySearch() {
  const { t } = useTranslation();
  const open = useFamilyOpen();
  const [shown, setShown] = useState(panelOpen);
  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [hits, setHits] = useState<FamilyRecallHit[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const asked = useRef(0);

  useEffect(() => {
    listeners.add(setShown);
    return () => { listeners.delete(setShown); };
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.repeat || !matchesShortcut(event, FAMILY_MEMORY_SHORTCUT)) return;
      event.preventDefault();
      setPanelOpen(!panelOpen);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  async function search() {
    const q = recallQuery(query);
    if (!q) return;
    const turn = ++asked.current;
    setPhase('loading');
    const reply = await familyRecall({ q, limit: 12, passages: true }, { fresh: true });
    if (turn !== asked.current) return;
    if (!reply.ok) { setHits([]); setPhase('unavailable'); return; }
    if (reply.memory !== 'up') { setHits([]); setPhase(reply.memory === 'down' ? 'down' : 'unavailable'); return; }
    setHits(reply.hits);
    setPhase('ready');
  }

  async function choose(hit: FamilyRecallHit) {
    const outcome = await open(hit.uri, hit.locator);
    if (outcome.ok) setPanelOpen(false);
  }

  return (
    <Modal open={shown} onClose={() => setPanelOpen(false)} title={t('family.memory.title')} wide initialFocusRef={input}>
      <div className="space-y-3" data-testid="family-memory-search">
        <form className="flex items-center gap-2" onSubmit={event => { event.preventDefault(); void search(); }}>
          <input
            ref={input}
            value={query}
            maxLength={200}
            onChange={event => setQuery(event.target.value)}
            placeholder={t('family.memory.placeholder')}
            aria-label={t('family.memory.title')}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary outline-none focus:border-accent-gold"
          />
          <button type="submit" disabled={!query.trim() || phase === 'loading'} className="inline-flex items-center gap-1.5 rounded-lg bg-accent-gold px-3 py-2 text-sm font-medium text-background hover:brightness-110 disabled:opacity-50">
            <Search size={14} aria-hidden="true" /> {t('family.memory.search')}
          </button>
        </form>
        <p className="text-xs text-text-dim">{t('family.memory.hint')}</p>
        <div role="status" aria-live="polite" className="text-sm text-text-dim">
          {phase === 'loading' && t('family.related.loading')}
          {phase === 'down' && t('family.related.down')}
          {phase === 'unavailable' && t('family.related.unavailable')}
          {phase === 'ready' && hits.length === 0 && t('family.memory.empty')}
        </div>
        {phase === 'ready' && hits.length > 0 && (
          <ul className="max-h-[55vh] space-y-2 overflow-auto" data-testid="family-memory-results">
            {hits.map(hit => (
              <li key={`${hit.uri}#${hit.locator ?? ''}`}>
                <button type="button" data-family-uri={hit.uri} onClick={() => void choose(hit)} className="w-full rounded-lg border border-border p-3 text-left hover:border-accent-gold focus-visible:outline focus-visible:outline-accent-gold">
                  <span className="flex items-center gap-2 text-sm font-medium text-text-primary">
                    <Network size={13} aria-hidden="true" className="shrink-0 text-text-dim" />
                    <span className="truncate">{hit.title || `${hit.kind} ${hit.uri.split('/').pop() ?? ''}`}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-text-dim">
                    {hit.appName}{hit.date ? ` · ${hit.date.slice(0, 10)}` : ''} · {t(hit.exact ? 'family.link.exact' : 'family.link.home')}
                  </span>
                  {hit.snippet && <span className="mt-1 line-clamp-2 block break-words text-xs text-text-muted">{hit.snippet}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
