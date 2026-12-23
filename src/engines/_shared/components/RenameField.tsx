import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';

/** The name of a document while it is being changed, in the place of the name: Enter or leaving it keeps it, Escape does not. */
export function RenameField({ value, onSave, onClose, className = '' }: { value: string; onSave: (name: string) => Promise<unknown> | void; onClose: () => void; className?: string }) {
  const { t } = useTranslation(), [draft, setDraft] = useState(value);
  const save = () => { const name = draft.trim(); onClose(); if (name && name !== value) void onSave(name); };
  return (
    <input autoFocus value={draft} aria-label={t('shared.dashboard.rename')} data-testid="rename-field"
      onFocus={event => event.target.select()} onChange={event => setDraft(event.target.value)} onBlur={save}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); save(); }
        if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      }}
      className={`w-full min-w-0 rounded border border-border bg-elevated px-2 py-1 text-sm text-text-primary outline-none ${className}`} />
  );
}

/** The pencil of a card in a list of documents, beside its bin. */
export function RenameButton({ onClick, className = '', size = 11 }: { onClick: () => void; className?: string; size?: number }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={event => { event.stopPropagation(); onClick(); }} title={t('shared.dashboard.rename')} aria-label={t('shared.dashboard.rename')} data-testid="rename-document"
      className={`p-1 rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-text-dim hover:text-accent-gold hover:bg-accent-gold/10 transition ${className}`}>
      <Pencil size={size} />
    </button>
  );
}
