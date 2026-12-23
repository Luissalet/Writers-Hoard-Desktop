/** "1 escrito", "6 escritos": the key holds both, `.one` and `.many`. */
export function counted(t: (key: string) => string, locale: string, key: string, n: number): string {
  return t(`${key}.${n === 1 ? 'one' : 'many'}`).replace('{n}', n.toLocaleString(locale));
}

/** The moment as a machine reads it; nothing for a stored date no calendar can hold. */
export const isoOf = (at: number): string | undefined => { const date = new Date(at); return Number.isFinite(date.getTime()) ? date.toISOString() : undefined; };

const STEPS: readonly [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['week', 604_800], ['day', 86_400], ['hour', 3600], ['minute', 60]];

/** How long ago, in the shortest words the language has for it. */
export function ago(at: number, locale: string, now = Date.now()): string {
  if (!isoOf(at)) return '—';
  const seconds = Math.max(0, (now - at) / 1000), format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  const step = STEPS.find(([, size]) => seconds >= size);
  return step ? format.format(-Math.floor(seconds / step[1]), step[0]) : format.format(0, 'second');
}
