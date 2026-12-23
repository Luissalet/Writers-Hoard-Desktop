// The look of what stands over the page: the same buttons as the banner of a
// chapter changed elsewhere and the same box as the menu of a selection.

export const act = 'inline-flex items-center gap-1 rounded-md border border-accent-gold/40 px-2.5 py-1 text-xs font-semibold text-accent-gold transition hover:bg-accent-gold/10 disabled:opacity-50';
export const plain = 'inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-text-primary transition hover:bg-elevated disabled:opacity-50';
export const quiet = 'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-text-muted hover:bg-elevated hover:text-text-primary';
export const icon = 'rounded p-1 text-text-muted transition hover:bg-elevated hover:text-text-primary';
export const bar = 'flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-muted';
export const field = 'w-full rounded-lg border border-border bg-elevated px-2.5 py-1.5 text-xs text-text-primary outline-none transition focus:border-accent-gold';
/** The text keeps the caret while a button over it is pressed. */
export const keepCaret = (event: { preventDefault: () => void }): void => event.preventDefault();
