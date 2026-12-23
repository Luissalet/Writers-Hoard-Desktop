import { registerLocaleStrings } from '@/i18n/useTranslation';
import en from '../../locales/en';
import es from '../../locales/es';

registerLocaleStrings({ en, es });

export const fill = (text: string, values: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
/** What a mark is called, with its figure. */
export const nameOf = (t: (key: string) => string, mark: { kind: string; count?: number }): string => fill(t(mark.kind === 'short-page' && mark.count === 1 ? 'press.kind.short-page.one' : `press.kind.${mark.kind}`), { n: mark.count ?? '' });
export const field = 'w-full min-w-0 rounded-lg border border-border bg-elevated px-2.5 py-1.5 text-xs text-text-primary outline-none transition focus:border-accent-gold/60';
export const button = 'inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-text-muted transition hover:border-accent-gold/40 hover:text-accent-gold disabled:opacity-40';
export const primary = 'inline-flex items-center gap-1.5 rounded-lg bg-accent-gold px-3 py-1.5 text-xs font-semibold text-deep transition hover:bg-accent-amber disabled:opacity-60';
export const quiet = 'inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-text-muted transition hover:bg-elevated hover:text-text-primary disabled:opacity-40';
export const iconButton = 'rounded-lg border border-border p-1.5 text-text-muted transition hover:bg-elevated hover:text-text-primary disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-text-muted';
/** A mark over the paper: light enough to read the line under it. */
export const markOf = (weight: number): string => weight === 3 ? 'bg-red-600/20 hover:bg-red-600/30' : 'bg-amber-500/25 hover:bg-amber-500/40';
