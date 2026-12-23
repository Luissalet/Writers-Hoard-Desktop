// ============================================
// Storyboard Engine — Root Component
// ============================================

import { useState, useMemo, useCallback, useEffect } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { EngineComponentProps } from '@/engines/_types';
import EngineSpinner from '@/engines/_shared/components/EngineSpinner';
import NewItemForm from '@/engines/_shared/components/NewItemForm';
import { useAutoSelect, useEnsureDefault, ConfirmDialog, useDeepLinkParam } from '@/engines/_shared';
import { RenameField } from '@/engines/_shared/components/RenameField';
import { useStoryboards, useStoryboardPanels, useStoryboardConnectors } from './hooks';
import { findStoryboardIdForEntity, getPanelCountsByStoryboard } from './operations';
import { generateId } from '@/utils/idGenerator';
import StoryboardView from './components/StoryboardView';
import { useScenes } from '@/engines/dialog-scene/hooks';

export default function StoryboardEngine({ projectId }: EngineComponentProps) {
  const { t } = useTranslation();
  const { items: storyboards, loading: storyboardsLoading, addItem: addStoryboard, editItem: updateStoryboard, removeItem: deleteStoryboard } = useStoryboards(projectId);
  const [activeStoryboardId, setActiveStoryboardId] = useState<string>('');
  const [showNewStoryboard, setShowNewStoryboard] = useState(false);
  const [newStoryboardName, setNewStoryboardName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [pendingDeleteStoryboardId, setPendingDeleteStoryboardId] = useState<string | null>(null);

  const { items: panels, addItem: addPanel, editItem: updatePanel, removeItem: deletePanel, reorder: reorderPanels } = useStoryboardPanels(activeStoryboardId);
  const { items: connectors, addItem: addConnector, editItem: updateConnector, removeItem: deleteConnector } = useStoryboardConnectors(activeStoryboardId);
  const { items: scenes } = useScenes(projectId);

  // Per-storyboard panel totals for the cards below. `panels` only ever holds
  // the ACTIVE storyboard's panels, so counting it per card printed the same
  // number on every card.
  const [panelCounts, setPanelCounts] = useState<Record<string, number>>({});

  const refreshPanelCounts = useCallback(() => {
    let cancelled = false;
    void getPanelCountsByStoryboard(projectId).then((counts) => {
      if (!cancelled) setPanelCounts(counts);
    });
    return () => { cancelled = true; };
  }, [projectId]);

  useEffect(() => refreshPanelCounts(), [refreshPanelCounts, storyboards.length, panels.length]);

  useAutoSelect(storyboards, activeStoryboardId, setActiveStoryboardId);

  // Deep link (`?entity=<id>`): global search, backlinks and the cockpit reach
  // this engine through the fallback anchor adapter, which emits `?entity=`.
  // Nothing read it, so a hit opened the tab on whatever storyboard happened to be
  // selected. Keyed on the link alone, so picking another storyboard afterwards is
  // not undone.
  const deepLinkedEntityId = useDeepLinkParam('entity');
  useEffect(() => {
    if (!deepLinkedEntityId) return;
    let cancelled = false;
    void findStoryboardIdForEntity(projectId, deepLinkedEntityId).then((id) => {
      if (!cancelled && id) setActiveStoryboardId(id);
    });
    return () => { cancelled = true; };
  }, [deepLinkedEntityId, projectId]);

  useEnsureDefault({
    items: storyboards,
    loading: storyboardsLoading,
    createDefault: () => ({
      id: generateId('sb'),
      projectId,
      title: t('storyboard.defaultName'),
      columns: 3,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
    addItem: addStoryboard,
    onCreated: setActiveStoryboardId,
  });

  const activeStoryboard = useMemo(
    () => storyboards.find(s => s.id === activeStoryboardId),
    [storyboards, activeStoryboardId],
  );

  const handleCreateStoryboard = async () => {
    const sb = {
      id: generateId('sb'),
      projectId,
      title: newStoryboardName.trim(),
      columns: 3,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await addStoryboard(sb);
    setActiveStoryboardId(sb.id);
    setNewStoryboardName('');
    setShowNewStoryboard(false);
  };

  const confirmDeleteStoryboard = async () => {
    if (!pendingDeleteStoryboardId) return;
    const storyboardId = pendingDeleteStoryboardId;
    setPendingDeleteStoryboardId(null);
    await deleteStoryboard(storyboardId);
    if (activeStoryboardId === storyboardId) {
      const remaining = storyboards.filter(s => s.id !== storyboardId);
      if (remaining.length > 0) {
        setActiveStoryboardId(remaining[0].id);
      } else {
        setActiveStoryboardId('');
      }
    }
  };

  if (storyboardsLoading && storyboards.length === 0) return <EngineSpinner />;

  return (
    <div className="space-y-6">
      {/* Main Storyboard View */}
      {activeStoryboard && (
        <StoryboardView
          key={activeStoryboard.id}
          storyboard={activeStoryboard}
          panels={panels}
          connectors={connectors}
          onAddPanel={addPanel}
          onUpdatePanel={updatePanel}
          onDeletePanel={deletePanel}
          onReorderPanels={reorderPanels}
          onAddConnector={addConnector}
          onUpdateConnector={updateConnector}
          onDeleteConnector={deleteConnector}
          onUpdateStoryboard={updateStoryboard}
          scenes={scenes}
        />
      )}

      {/* Storyboards List */}
      <div className="border border-border rounded-xl bg-surface/50 p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-text-primary">{t('storyboard.yourStoryboards')}</h3>
          <button
            onClick={() => setShowNewStoryboard(true)}
            className="flex items-center gap-1.5 px-3 py-1 bg-accent-gold text-deep rounded font-semibold text-sm hover:bg-accent-amber transition"
          >
            <Plus size={14} />
            {t('storyboard.new')}
          </button>
        </div>

        {/* New Storyboard Form */}
        {showNewStoryboard && (
          <NewItemForm
            variant="expanded"
            value={newStoryboardName}
            onChange={setNewStoryboardName}
            placeholder={t('storyboard.namePlaceholder')}
            onConfirm={handleCreateStoryboard}
            onCancel={() => {
              setShowNewStoryboard(false);
              setNewStoryboardName('');
            }}
          />
        )}

        {/* Storyboards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {storyboards.map((sb) => (
            <div
              key={sb.id}
              className={`p-3 rounded-lg border-2 text-left transition ${
                activeStoryboardId === sb.id
                  ? 'border-accent-gold bg-accent-gold/10'
                  : 'border-border bg-surface hover:border-accent-gold'
              }`}
            >
              {renamingId === sb.id ? <RenameField value={sb.title} onSave={title => updateStoryboard(sb.id, { title })} onClose={() => setRenamingId(null)} /> : <div className="flex items-start justify-between">
                <button type="button" onClick={() => setActiveStoryboardId(sb.id)} onDoubleClick={() => setRenamingId(sb.id)} aria-pressed={activeStoryboardId === sb.id} className="min-w-0 flex-1 text-left">
                  <h4 className="font-semibold text-text-primary text-sm mb-1">{sb.title}</h4>
                  <p className="text-text-muted text-xs">{panelCounts[sb.id] ?? 0} {t('storyboard.panels')} • {sb.columns} {t('storyboard.columns')}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingId(sb.id)}
                  className="p-2 text-text-muted hover:text-accent-gold focus-visible:text-accent-gold transition"
                  title={t('shared.dashboard.rename')}
                  aria-label={t('shared.dashboard.rename')}
                  data-testid="rename-document"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDeleteStoryboardId(sb.id);
                  }}
                  className="p-2 text-text-muted hover:text-danger focus-visible:text-danger transition"
                  title={t('storyboard.deleteStoryboard')}
                >
                  <Trash2 size={14} />
                </button>
              </div>}
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={pendingDeleteStoryboardId !== null}
        destructive
        message={
          pendingDeleteStoryboardId
            ? t('storyboard.deleteConfirm').replace(
                '{name}',
                storyboards.find((s) => s.id === pendingDeleteStoryboardId)?.title || 'Unnamed',
              )
            : ''
        }
        onConfirm={confirmDeleteStoryboard}
        onCancel={() => setPendingDeleteStoryboardId(null)}
      />
    </div>
  );
}
