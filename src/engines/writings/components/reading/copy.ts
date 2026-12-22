import { registerLocaleStrings } from '@/i18n/useTranslation';
import en from '../../locales/en';
import es from '../../locales/es';

registerLocaleStrings({ en, es });

export const fill = (text: string, values: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
/** «así» en español, “so” in English. */
export const quoted = (text: string, locale: string): string => (locale === 'es' ? `«${text}»` : `“${text}”`);
export const smallButton = 'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-text-muted hover:bg-elevated hover:text-text-primary disabled:opacity-50';
export const actionButton = 'inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-text-primary hover:border-accent-gold disabled:opacity-50';
export const smallField = 'min-w-0 rounded-md border border-border bg-elevated px-1.5 py-1 text-[11px] text-text-primary outline-none focus:border-accent-gold';
