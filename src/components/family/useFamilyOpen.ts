import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/components/common/toast';
import { useTranslation } from '@/i18n/useTranslation';
import { familyRecall, openFamilyUri, recallQuery, type FamilyOpenOutcome } from '@/services/familyOpen/open';
import type { FamilyRecallHit } from '@/services/familyOpen/targets';

/** An app's id as a readable name, for a reference that carries no name of its own. */
export function familyAppName(app: string): string {
  return app.charAt(0).toUpperCase() + app.slice(1);
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_all, key: string) => values[key] ?? '');
}

/** Open a family URI and say so only when something is worth saying: a failure, or a home page instead of the item. */
export function useFamilyOpen(): (uri: string, locator?: string | null) => Promise<FamilyOpenOutcome> {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return useCallback(async (uri: string, locator?: string | null) => {
    const outcome = await openFamilyUri(uri, locator, to => navigate(to));
    if (!outcome.ok) toast.error(t(`family.open.error.${outcome.code}`));
    else if (outcome.where === 'hub' && !outcome.exact) toast.info(fill(t('family.open.home'), { app: outcome.appName ?? '' }));
    return outcome;
  }, [navigate, t]);
}

export type FamilyRelatedState = 'idle' | 'loading' | 'ready' | 'empty' | 'down' | 'unavailable';

export interface FamilyRelatedOptions {
  /** A title or a name. It is the whole query: no body text is ever added to it. */
  title: string | null | undefined;
  /** The item on screen, left out of its own list. */
  uri?: string;
  /** Apps whose items the view already shows. */
  excludeApps?: readonly string[];
  limit?: number;
}

/**
 * What the family's other apps hold about a title. Asks once the title has
 * been on screen for a moment, never retries on its own, and asks nothing for
 * an empty title.
 */
export function useFamilyRelated({ title, uri, excludeApps, limit = 6 }: FamilyRelatedOptions): { state: FamilyRelatedState; hits: FamilyRecallHit[]; query: string; retry: () => void } {
  const query = recallQuery(title);
  const excluded = (excludeApps ?? []).join(',');
  const question = JSON.stringify([query, uri ?? '', excluded, limit]);
  // Retry belongs to the question it was pressed for: a new question starts from the reused answers again.
  const [retried, setRetried] = useState<{ question: string; times: number }>({ question: '', times: 0 });
  const attempt = retried.question === question ? retried.times : 0;
  // The answer to one question, kept with the question it answers: anything else on screen is "loading".
  const asking = `${question}#${attempt}`;
  const [answer, setAnswer] = useState<{ asking: string; state: FamilyRelatedState; hits: FamilyRecallHit[] } | null>(null);
  useEffect(() => {
    if (!query) return;
    let active = true;
    const timer = setTimeout(() => {
      void familyRecall({ q: query, limit, passages: false, excludeApps: excluded ? excluded.split(',') : [], ...(uri ? { excludeUri: uri } : {}) }, { fresh: attempt > 0 }).then(reply => {
        if (!active) return;
        if (!reply.ok) setAnswer({ asking, state: 'unavailable', hits: [] });
        else if (reply.memory !== 'up') setAnswer({ asking, state: reply.memory === 'down' ? 'down' : 'unavailable', hits: [] });
        else setAnswer({ asking, state: reply.hits.length ? 'ready' : 'empty', hits: reply.hits });
      });
    }, 500);
    return () => { active = false; clearTimeout(timer); };
  }, [query, uri, excluded, limit, attempt, asking]);
  const retry = () => setRetried({ question, times: attempt + 1 });
  if (!query) return { state: 'idle', hits: [], query, retry };
  return answer?.asking === asking ? { state: answer.state, hits: answer.hits, query, retry } : { state: 'loading', hits: [], query, retry };
}
