import { useState } from 'react';
import { createPortal } from 'react-dom';
import {useWorkspaceFocusChrome} from '@/components/project/workspace/workspaceFocus';
import { Compass, Keyboard, Network, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings } from 'lucide-react';
import { openFamilyMemorySearch } from '@/components/family/FamilyMemorySearch';
import { openQuickNote } from '@/engines/notes/quickCapture';
import { useAppStore } from '@/stores/appStore';
import { useTranslation } from '@/i18n/useTranslation';
import SettingsModal from '@/components/settings/SettingsModal';
import StorageStatus from '@/components/common/StorageStatus';
import { PendingWriteStatus } from '@/components/common/PendingWritesHost';
import { openShortcutsPanel } from '@/components/common/ShortcutsPanel';
import { openToursPanel } from '@/components/tutorial/tourStore';
import { tourCopy } from '@/components/tutorial/tourCopy';
import { COMMAND_CENTRE_SHORTCUT, FAMILY_MEMORY_SHORTCUT, SIDEBAR_SHORTCUT, shortcutCaps } from '@/components/common/shortcuts';

import { useTitleBarSlot } from './titleBarSlot';
import { useNarrow } from '@/hooks/useNarrow';

interface TopBarProps {
  title?: string;
  subtitle?: string;
}

export default function TopBar({ title, subtitle }: TopBarProps) {
  const focusChrome=useWorkspaceFocusChrome();
  const slot = useTitleBarSlot();
  const { t, locale } = useTranslation();
  const { setSearchOpen, sidebarHidden: tucked, toggleSidebarHidden: tuck, sidebarOver, setSidebarOver } = useAppStore();
  // One palette for everything where the shared one is loaded; the app's own search otherwise.
  const openPalette = () => { const shared = window.hoardGestures?.palette; if (shared) shared({ things: [] }); else setSearchOpen(true); };
  const narrow = useNarrow(), sidebarHidden = narrow ? !sidebarOver : tucked;
  const toggleSidebarHidden = () => { if (narrow) setSidebarOver(!sidebarOver); else tuck(); };
  const [showSettings, setShowSettings] = useState(false);
  // The ⌘/Ctrl label used to be worked out here. It now comes from the
  // shortcuts table, so this badge cannot say one key while the palette
  // answers to another.
  const capsText = (caps: ReturnType<typeof shortcutCaps>[number] = []) =>
    caps.map((cap) => (cap.localeKey ? t(cap.localeKey) : cap.text)).join(' ');
  const commandShortcut = capsText(shortcutCaps(COMMAND_CENTRE_SHORTCUT)[0]);
  const sidebarShortcut = capsText(shortcutCaps(SIDEBAR_SHORTCUT)[0]);
  const sidebarLabel = `${t(sidebarHidden ? 'topbar.showSidebar' : 'topbar.hideSidebar')} (${sidebarShortcut})`;
  const memoryLabel = `${t('family.memory.title')} (${capsText(shortcutCaps(FAMILY_MEMORY_SHORTCUT)[0])})`;

  const icon = 'grid size-7 shrink-0 place-items-center rounded text-text-muted hover:bg-elevated hover:text-text-primary transition-colors max-sm:size-9';
  const row = (
    <>
      {/* The sidebar's way back lives here, where it is still on screen
          once the sidebar is not. */}
      <button
        type="button"
        onClick={toggleSidebarHidden}
        className={icon}
        title={sidebarLabel}
        aria-label={sidebarLabel}
        aria-pressed={sidebarHidden}
        data-testid="topbar-sidebar-toggle"
      >
        {sidebarHidden ? <PanelLeftOpen size={16} aria-hidden="true" /> : <PanelLeftClose size={16} aria-hidden="true" />}
      </button>
      <div className="flex min-w-0 flex-1 items-baseline gap-2 pl-1">
        {title && <h1 className="truncate text-sm font-semibold text-text-primary">{title}</h1>}
        {title && subtitle && <p className="hidden truncate text-xs text-text-dim lg:block">{subtitle}</p>}
      </div>
      <PendingWriteStatus />
      <StorageStatus />
      <button type="button" onClick={openQuickNote} data-tour="topbar-capture" className="h-btn h-btn-s shrink-0" aria-label={t('creative.capture')}>
        <Plus size={14} aria-hidden="true" />
        <span className="hidden sm:inline">{t('creative.capture')}</span>
      </button>
      <button
        type="button"
        onClick={() => openPalette()}
        data-tour="topbar-search"
        aria-label={`${t('topbar.search')} (${commandShortcut})`}
        title={`${t('topbar.search')} (${commandShortcut})`}
        className="h-btn h-btn-s shrink-0"
      >
        <Search size={14} aria-hidden="true" />
        <span className="hidden lg:inline">{t('topbar.search')}</span>
        <kbd className="h-tecl hidden xl:inline-flex">{commandShortcut}</kbd>
      </button>
      {/* The family's memory, from any view. Desktop only: the hub is local. */}
      {window.electronAPI?.family?.recall && (
        <button
          type="button"
          onClick={openFamilyMemorySearch}
          className={icon}
          title={memoryLabel}
          aria-label={memoryLabel}
          aria-haspopup="dialog"
          data-testid="topbar-family-memory"
        >
          <Network size={16} aria-hidden="true" />
        </button>
      )}
      {/* The sheet has a key of its own, which is no use at all to the writer
          who does not know it exists. */}
      <button type="button" onClick={() => openShortcutsPanel()} className={`${icon} max-sm:hidden`} title={t('topbar.shortcuts')} aria-label={t('topbar.shortcuts')}>
        <Keyboard size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={openToursPanel}
        className={`${icon} max-sm:hidden`}
        title={tourCopy[locale].open}
        aria-label={tourCopy[locale].open}
        aria-haspopup="dialog"
        data-testid="topbar-tours"
      >
        <Compass size={16} aria-hidden="true" />
      </button>
      <button type="button" onClick={() => setShowSettings(true)} className={icon} title={t('topbar.settings')} aria-label={t('topbar.settings')} aria-haspopup="dialog">
        <Settings size={16} aria-hidden="true" />
      </button>
    </>
  );

  return (
    <>
      {slot ? createPortal(row, slot) : (
        <header {...focusChrome} className="flex h-10 flex-shrink-0 items-center gap-1 border-b border-border bg-surface px-2">{row}</header>
      )}

      <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} />
    </>
  );
}
