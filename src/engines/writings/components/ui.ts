// The buttons, fields and cards of the pages that open from a chapter, as the rest of the app draws them.
export const button = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-text-primary transition hover:border-accent-gold hover:text-accent-gold disabled:opacity-50';
export const primary = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent-gold px-3 py-1.5 text-xs font-semibold text-deep transition hover:bg-accent-amber disabled:opacity-50';
export const small = 'inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-text-primary transition hover:border-accent-gold disabled:opacity-50';
export const quiet = 'inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-text-muted transition hover:bg-elevated hover:text-text-primary disabled:opacity-50';
export const icon = 'rounded-lg border border-border p-1.5 text-text-muted transition hover:bg-elevated hover:text-text-primary disabled:opacity-50';
export const iconOn = 'rounded-lg border border-accent-gold/40 bg-accent-gold/10 p-1.5 text-accent-gold transition';
export const iconQuiet = 'rounded p-1 text-text-dim transition hover:bg-elevated hover:text-text-primary disabled:opacity-50';
export const field = 'w-full min-w-0 rounded-md border border-border bg-elevated px-2 py-1.5 text-xs text-text-primary outline-none placeholder:text-text-dim focus:border-accent-gold';
export const card = 'overflow-hidden rounded-xl border border-border bg-surface';
export const notice = 'flex flex-wrap items-center gap-3 rounded-lg border border-accent-amber/40 bg-accent-amber/10 px-3.5 py-2.5 text-sm text-text-primary';
export const heading = 'text-xs font-bold text-text-primary';
export const overline = 'text-[10px] uppercase tracking-wider text-text-dim';
export const label = 'block space-y-1 text-[11px] text-text-dim';
export const tab = (on: boolean): string => `rounded-md px-1.5 py-1.5 text-[11px] ${on ? 'bg-elevated font-semibold text-accent-gold shadow-sm' : 'text-text-muted hover:text-text-primary'}`;
