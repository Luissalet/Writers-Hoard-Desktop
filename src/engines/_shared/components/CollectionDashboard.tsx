// The documents of a tool — its outlines, its timelines, its maps — as one row
// of names over the one that is open, with what makes a new one at the end.

import { useState } from 'react';
import { Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import NewItemForm from './NewItemForm';
import ConfirmDialog from './ConfirmDialog';
import { useTranslation } from '@/i18n/useTranslation';

/** Past this many names a row stops being read at a glance, and a list does it better. */
const ROW = 8;

export interface CollectionDashboardProps<T extends { id: string; title: string; createdAt: number }> {
  /** What stands for the kind of document where there are none yet. */
  icon: LucideIcon;
  /** What the row holds, e.g. "Your Maps", "Your Timelines": its accessible name. */
  title: string;
  /** Noun for the item type, e.g. "Map", "Timeline", "Board" */
  itemNoun: string;
  /** The list of items to display */
  items: T[];
  /** Currently active/selected item ID */
  activeId: string;
  /** Called when user selects an item */
  onSelect: (id: string) => void;
  /** Called when user creates a new item. Receives the trimmed name string. */
  onCreate: (name: string) => Promise<void> | void;
  /** Gives one another name: from the menu, or pressing its name twice. */
  onRename?: (id: string, title: string) => Promise<unknown> | void;
  /** Called when user deletes an item */
  onDelete: (id: string) => Promise<void>;
  /** Placeholder for the new item input */
  placeholder?: string;
  /** Optional guided-tour anchor (`data-tour`) for this list. */
  tourAnchor?: string;
  /** A figure or a word beside the name: how many beats, that it is a session. */
  note?: (item: T) => string | undefined;
  /** What is lost with it, said before deleting; the plain question without it. */
  deleteMessage?: (item: T) => string;
  /** Whether the last one can go too; a tool that always keeps one open says no. */
  mayEmpty?: boolean;
  /** Optional document preview; only callers with an image surface opt in. */
  preview?: (item: T) => { src: string; alt: string } | null | undefined;
}

export default function CollectionDashboard<T extends { id: string; title: string; createdAt: number }>({
  icon: Icon, title, itemNoun, items, activeId, onSelect, onCreate, onRename, onDelete, placeholder, tourAnchor, note, deleteMessage, mayEmpty = false, preview,
}: CollectionDashboardProps<T>) {
  const { t } = useTranslation();
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  // A dialog of our own and never `window.confirm()`: a browser may answer that
  // one by itself when the tab is put to sleep, and has deleted things that way.
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const rename = async () => { if (!renaming || !onRename) return; const { id, title: name } = renaming; setRenaming(null); if (name.trim() && name.trim() !== items.find(item => item.id === id)?.title) await onRename(id, name.trim()); };
  const renamer = renaming && <NewItemForm key={renaming.id} variant="compact" value={renaming.title} onChange={value => setRenaming({ ...renaming, title: value })} label={t('shared.dashboard.rename')} confirmLabel={t('common.save')} onConfirm={rename} onCancel={() => setRenaming(null)} />;

  const create = async () => {
    if (!newName.trim()) return;
    await onCreate(newName.trim());
    setNewName('');
    setShowNew(false);
  };
  const pending = items.find(item => item.id === pendingDeleteId) ?? null, active = items.find(item => item.id === activeId);
  const named = (item: T) => [item.title, note?.(item)].filter(Boolean).join(', ');

  return (
    <div data-tour={tourAnchor} className="wh-docs">
      {items.length === 0 && <p className="flex items-center gap-2 text-text-muted"><Icon size={15} aria-hidden="true" />{t('shared.dashboard.empty').replace('{item}', itemNoun.toLocaleLowerCase())}</p>}
      {items.length > ROW
        ? <select className="h-sel" aria-label={title} value={activeId} onChange={event => onSelect(event.target.value)}>
            {items.map(item => <option key={item.id} value={item.id}>{named(item)}</option>)}
          </select>
        : items.length > 0 && <div role="group" aria-label={title} className="wh-docs-row">
            {items.map(item => {
              const image = preview?.(item), extra = note?.(item);
              return renaming?.id === item.id ? renamer : <button key={item.id} type="button" className="h-btn h-btn-0" aria-pressed={item.id === activeId} title={new Date(item.createdAt).toLocaleDateString()} onClick={() => onSelect(item.id)} onDoubleClick={onRename && (() => setRenaming({ id: item.id, title: item.title }))}>
                {image?.src && <img src={image.src} alt={image.alt} data-testid="collection-preview" data-item-id={item.id} />}
                <span>{item.title}</span>{extra && <small>{extra}</small>}
              </button>;
            })}
          </div>}
      {items.length > ROW && renamer}
      {active && (items.length > 1 || mayEmpty || onRename) && <details className="wh-menu">
        <summary className="h-btn h-btn-0 h-btn-i" title={t('shared.dashboard.more')} aria-label={t('shared.dashboard.more')}><Ellipsis size={15} aria-hidden="true" /></summary>
        <div className="wh-menu-body">
          {onRename && <button type="button" className="h-btn h-btn-0" onClick={() => setRenaming({ id: active.id, title: active.title })}><Pencil size={15} aria-hidden="true" />{t('shared.dashboard.rename')}</button>}
          {(items.length > 1 || mayEmpty) && <button type="button" className="h-btn h-btn-0 h-btn-x" title={t('shared.dashboard.deleteItem').replace('{item}', itemNoun)} onClick={() => setPendingDeleteId(active.id)}><Trash2 size={15} aria-hidden="true" />{t('shared.dashboard.delete').replace('{name}', active.title)}</button>}
        </div>
      </details>}
      {showNew
        ? <NewItemForm variant="compact" value={newName} onChange={setNewName} placeholder={placeholder ?? t('shared.dashboard.namePlaceholder')} onConfirm={() => void create()} onCancel={() => { setShowNew(false); setNewName(''); }} />
        : <button type="button" className="h-btn h-btn-0" onClick={() => setShowNew(true)}><Plus size={14} aria-hidden="true" />{t('shared.dashboard.newItem').replace('{item}', itemNoun.toLocaleLowerCase())}</button>}

      <ConfirmDialog
        open={pending !== null}
        destructive
        title={t('shared.dashboard.deleteItem').replace('{item}', itemNoun.toLocaleLowerCase())}
        message={pending ? deleteMessage?.(pending) ?? t('shared.dashboard.deleteConfirm').replace('{item}', itemNoun.toLocaleLowerCase()).replace('{name}', pending.title) : ''}
        onConfirm={async () => { const id = pendingDeleteId; setPendingDeleteId(null); if (id) await onDelete(id); }}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
