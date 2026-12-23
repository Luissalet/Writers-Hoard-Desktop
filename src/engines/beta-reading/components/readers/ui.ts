// Buttons, fields and cards of beta reading, the same ones on its three tabs.
export const fieldClass = 'rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-text-primary outline-none focus:border-accent-gold';
export const buttonClass = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-text-primary transition hover:border-accent-gold hover:text-accent-gold focus-visible:outline focus-visible:outline-accent-gold disabled:opacity-50';
export const primaryClass = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent-gold px-3 py-1.5 text-sm font-medium text-background transition hover:brightness-110 focus-visible:outline focus-visible:outline-accent-gold disabled:opacity-50';
export const cardClass = 'rounded-xl border border-border bg-surface';
export const smallClass = 'inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-text-primary transition hover:border-accent-gold hover:text-accent-gold disabled:opacity-50';
export const noticeClass = 'flex flex-wrap items-center gap-3 rounded-lg border border-accent-amber/40 bg-accent-amber/10 px-3.5 py-2.5 text-sm text-text-primary';
export const rowClass = (on: boolean): string => `block w-full border-l-2 px-3 py-2 text-left transition hover:bg-elevated ${on ? 'border-l-accent-gold bg-elevated' : 'border-l-transparent'}`;
/** The two lines, the same colour wherever they are drawn. */
export const INK = { interest: 'var(--color-accent-gold)', followed: 'var(--color-yarn-blue)' } as const;
