import { useLiveQuery } from 'dexie-react-hooks';
import { Network } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { db } from '@/db';
import { useTranslation } from '@/i18n/useTranslation';
import FamilyLink from './FamilyLink';
import { fill, useFamilyRelated } from './useFamilyOpen';

interface FamilyRelatedProps {
  /** A title or a name: the whole query. */
  title: string | null | undefined;
  uri?: string;
  excludeApps?: readonly string[];
  className?: string;
}

/**
 * «Related across the family»: what the other apps hold about the thing on
 * screen. Only the title or the name given here is sent to the family's
 * memory; no body text of any kind is read by this component.
 */
export default function FamilyRelated({ title, uri, excludeApps, className }: FamilyRelatedProps) {
  const { t } = useTranslation();
  const { state, hits, query, retry } = useFamilyRelated({ title, uri, excludeApps });
  if (state === 'idle') return null;
  return (
    <details className={className ?? 'border-b border-border bg-surface px-4 py-1.5 text-xs lg:px-6'} data-testid="family-related" data-state={state}>
      <summary className="flex cursor-pointer list-none items-center gap-2 text-text-muted hover:text-text-primary">
        <Network size={13} aria-hidden="true" />
        <span className="wh-strip-label font-medium">{t('family.related.title')}</span>
        <span className="wh-strip-more truncate text-text-dim">{fill(t('family.related.for'), { title: query })}</span>
        <span className="ml-auto shrink-0 tabular-nums" role="status">
          {state === 'loading' ? t('family.related.loading') : state === 'ready' ? hits.length : state === 'empty' ? '0' : null}
        </span>
      </summary>
      <div className="space-y-1.5 pb-2 pt-2">
        {state === 'empty' && <p className="text-text-dim">{t('family.related.empty')}</p>}
        {(state === 'down' || state === 'unavailable') && (
          <p className="text-text-dim">
            {t(state === 'down' ? 'family.related.down' : 'family.related.unavailable')}{' '}
            <button type="button" className="underline hover:text-accent-gold" onClick={retry}>{t('family.related.retry')}</button>
          </p>
        )}
        {state === 'ready' && (
          <ul className="space-y-1.5">
            {hits.map(hit => (
              <li key={`${hit.uri}#${hit.locator ?? ''}`} className="min-w-0">
                <FamilyLink uri={hit.uri} locator={hit.locator} title={hit.title} appName={hit.appName} />
                {hit.snippet && <p className="mt-0.5 line-clamp-2 break-words text-text-dim">{hit.snippet}</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="text-[11px] text-text-dim">{t('family.related.sent')}</p>
      </div>
    </details>
  );
}

/**
 * The strip a project page carries: related items for what the address names.
 * A chapter (`?writing=`) or a codex entry such as a character or a place
 * (`?entry=`) gives its title; otherwise the project's title is used. Only that
 * one field is read.
 */
export function ProjectFamilyRelated({ projectId, projectTitle }: { projectId: string; projectTitle: string }) {
  const { tab } = useParams();
  const [params] = useSearchParams();
  const writingId = tab === 'writings' ? params.get('writing') : null;
  const entryId = tab === 'codex' ? params.get('entry') : null;
  const named = useLiveQuery(async () => {
    if (writingId) { const row = await db.writings.get(writingId); return row && row.projectId === projectId ? row.title : null; }
    if (entryId) { const row = await db.codexEntries.get(entryId); return row && row.projectId === projectId ? row.title : null; }
    return null;
  }, [writingId, entryId, projectId], undefined);
  // While the title of the chapter or entry is being read, nothing is asked.
  const title = writingId || entryId ? (named === undefined ? null : named || projectTitle) : projectTitle;
  return <FamilyRelated title={title} excludeApps={['writer']} className="wh-strip-fold wh-strip-end text-xs" />;
}
