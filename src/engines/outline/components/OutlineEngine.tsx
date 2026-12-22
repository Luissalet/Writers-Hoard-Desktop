import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { ListTree } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { EngineComponentProps } from '@/engines/_types';
import { useAutoSelect, useEnsureDefault, EngineSpinner, CollectionDashboard, useDebouncedField, useDeepLinkParam } from '@/engines/_shared';
import { useAllProjectBeats, useOutlines, useOutlineBeats } from '../hooks';
import { createOutlineFromTemplate, getBeatCountsByOutline } from '../operations';
import { useScenes } from '@/engines/dialog-scene/hooks';
import { useWritings } from '@/engines/writings/hooks';
import { BEAT_SHEET_TEMPLATES } from '../types';
import type { Outline, OutlineBeat } from '../types';
import { generateId } from '@/utils/idGenerator';
import TemplateSelector from './TemplateSelector';
import BeatList from './BeatList';
import SessionFields from './SessionFields';
import SessionPlanner from './SessionPlanner';
import { isSession } from '../session';
import Modal from '@/components/common/Modal';
import './outline.css';

export default function OutlineEngine({ projectId }: EngineComponentProps) {
  const { t } = useTranslation();
  const { items: outlines, loading, addItem: addOutline, editItem: editOutline, removeItem: removeOutline, refresh: refreshOutlines } = useOutlines(projectId);
  const { items: projectBeats, loading: projectBeatsLoading } = useAllProjectBeats(projectId);
  const [activeOutlineId, setActiveOutlineId] = useState<string>('');
  const [newOutlineName, setNewOutlineName] = useState('');
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [creatingOutline, setCreatingOutline] = useState(false);
  const [createError, setCreateError] = useState(false);
  const creatingRef = useRef(false);

  const { items: beats, addItem: addBeat, editItem: editBeat, removeItem: removeBeat, reorder: reorderBeats } = useOutlineBeats(activeOutlineId);
  const { items: scenes } = useScenes(projectId);
  const { writings } = useWritings(projectId);

  // Per-outline beat totals for the dashboard cards. `beats` only ever holds
  // the ACTIVE outline's beats, so counting it per card showed "0 beats" on
  // every inactive outline.
  const [beatCounts, setBeatCounts] = useState<Record<string, number>>({});
  const deepLinkedOutlineId = useDeepLinkParam('outline');
  const deepLinkedView = useDeepLinkParam('view');
  const [view, setView] = useState<'outlines' | 'planner'>(deepLinkedView === 'planner' ? 'planner' : 'outlines');
  const deepLinkedBeatId = useDeepLinkParam('beat');
  const [appliedDeepLink, setAppliedDeepLink] = useState<string | null>(null);
  const deepLinkedBeat = useMemo(
    () => projectBeats.find(beat => beat.id === deepLinkedBeatId),
    [deepLinkedBeatId, projectBeats],
  );
  const requestedOutlineId = deepLinkedBeat?.outlineId ?? deepLinkedOutlineId;
  const deepLinkKey = `${deepLinkedOutlineId ?? ''}:${deepLinkedBeatId ?? ''}`;

  if (
    deepLinkKey !== ':' &&
    deepLinkKey !== appliedDeepLink &&
    !loading &&
    !projectBeatsLoading
  ) {
    setAppliedDeepLink(deepLinkKey);
    if (requestedOutlineId && outlines.some(outline => outline.id === requestedOutlineId)) {
      setActiveOutlineId(requestedOutlineId);
    }
  }

  const refreshBeatCounts = useCallback(() => {
    let cancelled = false;
    void getBeatCountsByOutline(projectId).then((counts) => {
      if (!cancelled) setBeatCounts(counts);
    });
    return () => { cancelled = true; };
  }, [projectId]);

  useEffect(() => refreshBeatCounts(), [refreshBeatCounts, outlines.length, beats.length]);

  useAutoSelect(outlines, activeOutlineId, setActiveOutlineId);

  useEnsureDefault({
    items: outlines,
    loading,
    createDefault: () => ({
      id: generateId('outline'),
      projectId,
      title: t('outline.defaultName'),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
    addItem: addOutline,
    onCreated: setActiveOutlineId,
  });

  const activeOutline = useMemo(
    () => outlines.find((o) => o.id === activeOutlineId),
    [outlines, activeOutlineId],
  );

  const activeTemplate = useMemo(
    () => BEAT_SHEET_TEMPLATES.find((tmpl) => tmpl.id === activeOutline?.templateId),
    [activeOutline?.templateId],
  );

  // Buffered: the title used to hit Dexie plus a full table refresh on every
  // keystroke, with the input bound to the refreshed row — so typing fast lost
  // characters.
  const handleCreateOutline = async (name: string, selectedTemplateId?: string) => {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreatingOutline(true);
    setCreateError(false);
    try {
      const outline = await createOutlineFromTemplate(projectId, name, selectedTemplateId, t);
      await refreshOutlines();
      setActiveOutlineId(outline.id);
      setNewOutlineName('');
      setShowTemplateSelector(false);
    } catch {
      setCreateError(true);
    } finally {
      creatingRef.current = false;
      setCreatingOutline(false);
    }
  };

  const handleDeleteOutline = async (id: string) => {
    await removeOutline(id);
    if (activeOutlineId === id) {
      const remaining = outlines.filter((o) => o.id !== id);
      setActiveOutlineId(remaining.length > 0 ? remaining[0].id : '');
    }
    setBeatCounts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  if (loading) return <EngineSpinner />;

  const count = (id: string) => { const n = beatCounts[id] ?? 0; return `${n} ${t(n === 1 ? 'outline.beatSingular' : 'outline.beats')}`; };

  return (
    <div className="wh-plan">
      <div className="wh-plan-top">
        <CollectionDashboard
          icon={ListTree}
          title={t('outline.yourOutlines')}
          itemNoun={t('outline.itemNoun')}
          items={outlines}
          activeId={view === 'outlines' ? activeOutlineId : ''}
          note={outline => [count(outline.id), isSession(outline) ? t('outline.session.badge') : ''].filter(Boolean).join(', ')}
          onSelect={id => { setActiveOutlineId(id); setView('outlines'); }}
          onCreate={name => { setNewOutlineName(name); setShowTemplateSelector(true); }}
          onRename={(id, title) => editOutline(id, { title })}
          onDelete={handleDeleteOutline}
          deleteMessage={outline => t('outline.deleteConfirm').replace('{name}', outline.title)}
          mayEmpty
          placeholder={t('outline.namePlaceholder')}
        />
        <div role="tablist" aria-label={t('outline.view.label')} className="h-seg" data-testid="outline-views">
          <button type="button" role="tab" aria-selected={view === 'outlines'} aria-pressed={view === 'outlines'} onClick={() => setView('outlines')} data-testid="outline-view-outlines">{t('outline.view.outlines')}</button>
          <button type="button" role="tab" aria-selected={view === 'planner'} aria-pressed={view === 'planner'} onClick={() => setView('planner')} data-testid="outline-view-planner">{t('outline.view.planner')}</button>
        </div>
      </div>

      {view === 'planner' && (
        <SessionPlanner
          projectId={projectId}
          outlines={outlines}
          writings={writings}
          onOpenOutline={(id) => { setActiveOutlineId(id); setView('outlines'); }}
          onChanged={refreshOutlines}
        />
      )}

      {view === 'outlines' && activeOutline && <>
        <div>
          <OutlineTitle key={activeOutline.id} outline={activeOutline} onSave={editOutline} />
          {activeOutline.templateId && <p className="text-text-dim">{t('outline.usingTemplate')} {activeTemplate ? t(activeTemplate.nameKey) : activeOutline.templateId}</p>}
          <SessionFields key={`session-${activeOutline.id}`} outline={activeOutline} writings={writings} onChanged={refreshOutlines} />
        </div>
        <BeatList
          key={activeOutlineId}
          beats={beats}
          outlineId={activeOutlineId}
          projectId={projectId}
          focusedBeatId={deepLinkedBeat?.outlineId === activeOutlineId ? deepLinkedBeat.id : undefined}
          scenes={scenes}
          writings={writings}
          onAddBeat={async (beatData) => {
            const beat: OutlineBeat = { ...beatData, id: generateId('beat'), createdAt: Date.now(), updatedAt: Date.now() };
            await addBeat(beat);
            return beat.id;
          }}
          onUpdateBeat={editBeat}
          onDeleteBeat={removeBeat}
          onReorder={reorderBeats}
        />
      </>}

      {showTemplateSelector && newOutlineName.trim() && (
        <Modal open busy={creatingOutline} onClose={() => setShowTemplateSelector(false)} title={t('outline.templateSelector.title')} wide>
          <fieldset disabled={creatingOutline} aria-busy={creatingOutline}>
            {createError && <p role="alert" className="mb-4 text-sm text-red-400">{t('outline.createError')}</p>}
            <TemplateSelector onSelectTemplate={(templateId) => { void handleCreateOutline(newOutlineName, templateId); }} />
          </fieldset>
        </Modal>
      )}
    </div>
  );
}

/** A buffered title belongs to one outline for its entire mounted lifetime. */
export function OutlineTitle({ outline, onSave }: {
  outline: Outline;
  onSave: (id: string, changes: Partial<Outline>) => Promise<void>;
}) {
  const { t } = useTranslation();
  const titleField = useDebouncedField(outline.title, (title) => onSave(outline.id, { title }));
  return (
    <input
      type="text"
      value={titleField.value}
      onChange={(e) => titleField.onChange(e.target.value)}
      onBlur={titleField.onBlur}
      className="wh-plan-title w-full"
      placeholder={t('outline.titlePlaceholder')}
      aria-label={t('outline.titlePlaceholder')}
    />
  );
}
