import type { ReadingVoice } from '@/services/reading/types';

/** «Remedios · anciana · reposada, cálida». */
export function voiceLabel(voice: ReadingVoice, t: (key: string) => string, locale: string): string {
  return `${voice.name} · ${t(`reading.who.${voice.gender}.${voice.age}`)} · ${(locale === 'es' ? voice.traits_es : voice.traits).slice(0, 2).join(', ')}`;
}
