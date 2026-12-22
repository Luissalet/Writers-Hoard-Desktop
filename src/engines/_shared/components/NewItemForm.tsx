import { X } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';

export interface NewItemFormProps {
  /**
   * 'compact'  — inline flex row in a header bar (biography/maps/yarn-board style)
   * 'expanded' — card with padding, suitable for list sections (storyboard/timeline style)
   */
  variant: 'compact' | 'expanded';
  /** Controlled input value */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /**
   * Called when the user confirms (Enter key or confirm button).
   * Only called when value.trim() is non-empty.
   */
  onConfirm: () => void | Promise<void>;
  /** Called when the user cancels (Escape key or X button) */
  onCancel: () => void;
  /** Label for the confirm button. Defaults to "Create". */
  confirmLabel?: string;
  /** What the field is for, said to a screen reader; the placeholder without it. */
  label?: string;
}

export default function NewItemForm({
  variant,
  value,
  onChange,
  placeholder,
  onConfirm,
  onCancel,
  confirmLabel,
  label,
}: NewItemFormProps) {
  const { t } = useTranslation();
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && value.trim()) {
      e.preventDefault();
      void onConfirm();
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCancel();
    }
  };

  const buttons = <>
    <button type="button" onClick={() => value.trim() && void onConfirm()} disabled={!value.trim()} className="h-btn h-btn-1">{confirmLabel ?? t('common.create')}</button>
    <button type="button" onClick={onCancel} className="h-btn h-btn-0 h-btn-i" title={t('common.cancel')} aria-label={t('common.cancel')}><X size={15} aria-hidden="true" /></button>
  </>;
  const field = <input autoFocus type="text" value={value} aria-label={label ?? placeholder ?? t('shared.dashboard.namePlaceholder')} placeholder={placeholder ?? t('shared.dashboard.namePlaceholder')}
    onChange={e => onChange(e.target.value)} onFocus={e => e.target.select()} onKeyDown={handleKeyDown} className={variant === 'compact' ? 'h-campo w-44' : 'h-campo min-w-0 flex-1'} />;
  return <div className={variant === 'compact' ? 'flex items-center gap-1' : 'mb-4 flex gap-2'}>{field}{buttons}</div>;
}
