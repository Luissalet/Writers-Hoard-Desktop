import { useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { findFamilyUris, parseFamilyUri } from '@/services/familyOpen/targets';
import { familyAppName, fill, useFamilyOpen } from './useFamilyOpen';

interface FamilyLinkProps {
  uri: string;
  locator?: string | null;
  /** Shown after the app name. Without it the link reads «App · type id». */
  title?: string;
  appName?: string;
  className?: string;
}

/**
 * A `hoard://` reference as a link «App · title» that opens the exact place:
 * here when the item is this app's, in its own app (through the hub) otherwise.
 * Text that is not a family URI is rendered as it came.
 */
export default function FamilyLink({ uri, locator, title, appName, className }: FamilyLinkProps) {
  const { t } = useTranslation();
  const open = useFamilyOpen();
  const [busy, setBusy] = useState(false);
  const parsed = parseFamilyUri(uri, locator ?? undefined);
  if (!parsed) return <span className={className}>{uri}</span>;
  const app = appName || familyAppName(parsed.app);
  const label = title?.trim() || `${parsed.kind} ${parsed.id}`;
  return (
    <button
      type="button"
      disabled={busy}
      data-family-uri={parsed.uri}
      title={fill(t('family.link.open'), { app })}
      className={className ?? 'inline-flex max-w-full items-center gap-1 rounded border border-border px-1.5 py-0.5 text-left text-xs text-text-primary hover:border-accent-gold hover:text-accent-gold focus-visible:outline focus-visible:outline-accent-gold disabled:opacity-60'}
      onClick={() => { setBusy(true); void open(parsed.uri, parsed.locator).finally(() => setBusy(false)); }}
    >
      <ExternalLink size={11} aria-hidden="true" className="shrink-0" />
      <span className="truncate"><span className="text-text-dim">{app} · </span>{label}</span>
    </button>
  );
}

/**
 * Read-only text with every family URI in it turned into a link. Only for
 * text the app shows (citations, answers, results): never mount it on an
 * editable surface.
 */
export function FamilyText({ text, className }: { text: string; className?: string }) {
  const spans = findFamilyUris(text);
  if (!spans.length) return <span className={className}>{text}</span>;
  const parts: ReactNode[] = [];
  let at = 0;
  for (const span of spans) {
    if (span.start > at) parts.push(text.slice(at, span.start));
    parts.push(<FamilyLink key={`${span.start}:${span.uri}`} uri={span.uri} locator={span.locator} />);
    at = span.end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return <span className={className}>{parts}</span>;
}
