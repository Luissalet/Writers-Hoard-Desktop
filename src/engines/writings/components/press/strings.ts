import { registerLocaleStrings } from '@/i18n/useTranslation';
import en from '../../locales/en';
import es from '../../locales/es';

registerLocaleStrings({ en, es });

export const fill = (text: string, values: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
export const field = 'h-campo';
export const button = 'h-btn';
export const primary = 'h-btn h-btn-1';
export const quiet = 'h-btn h-btn-0';
