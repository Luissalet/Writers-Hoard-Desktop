// ============================================
// Storyboard Engine — Root Component
// ============================================

import { useState, useMemo, useCallback, useEffect } from 'react';
import { LayoutGrid } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { EngineComponentProps } from '@/engines/_types';
import EngineSpinner from '@/engines/_shared/components/EngineSpinner';
import { useAutoSelect, useEnsureDefault, CollectionDashboard, useDeepLinkParam } from '@/engines/_shared';
import { useStoryboards, useStoryboardPanels, useStoryboardConnectors } from './hooks';
import { findStoryboardIdForEntity, getPanelCountsByStoryboard } from './operations';
import { generateId } from '@/utils/idGenerator';
import StoryboardView from './components/StoryboardView';
import { useScenes } from '@/engines/dialog-scene/hooks';

export default function StoryboardEngine({ projectId }: EngineComponentProps) {
  const { t } = useTranslation();
  const { items: storyboards, loading: storyboardsLoading, addItem: addStoryboard, editItem: updateStoryboard, removeItem: deleteStoryboard } = useStoryboards(projectId);
  const [activeStoryboardId, setActiveStoryboardId] = useState<string>('');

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

  const createStoryboard = async (title: string) => {
    const sb = { id: generateId('sb'), projectId, title, columns: 3, createdAt: Date.now(), updatedAt: Date.now() };
    await addStoryboard(sb);
    setActiveStoryboardId(sb.id);
  };
  const removeStoryboard = async (id: string) => {
    await deleteStoryboard(id);
    if (activeStoryboardId === id) setActiveStoryboardId(storyboards.find(row => row.id !== id)?.id ?? '');
  };

  if (storyboardsLoading && storyboards.length === 0) return <EngineSpinner />;

  return (
    <div className="space-y-4">
      <CollectionDashboard
        icon={LayoutGrid}
        title={t('storyboard.yourStoryboards')}
        itemNoun={t('storyboard.itemNoun')}
        items={storyboards}
        activeId={activeStoryboardId}
        note={sb => `${panelCounts[sb.id] ?? 0} ${t('storyboard.panels')}`}
        onSelect={setActiveStoryboardId}
        onCreate={createStoryboard}
        onRename={(id, title) => updateStoryboard(id, { title })}
        onDelete={removeStoryboard}
        deleteMessage={sb => t('storyboard.deleteConfirm').replace('{name}', sb.title)}
        mayEmpty
        placeholder={t('storyboard.namePlaceholder')}
      />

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
    </div>
  );
}
