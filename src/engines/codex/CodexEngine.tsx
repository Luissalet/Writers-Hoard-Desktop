import { useEraNavigate } from '@/services/worldEras/navigation';
import { useWorldEraScope } from '@/services/worldEras/hooks';
import { lazy, Suspense, useState } from 'react';
import { Wand2 } from 'lucide-react';
import '@/components/codex/codexPage.css';
import Modal from '@/components/common/Modal';
import type { EngineComponentProps } from '@/engines/_types';
import EngineSpinner from '@/engines/_shared/components/EngineSpinner';
import { useCodexEntries } from './hooks';
import CodexEntryList from '@/components/codex/CodexEntryList';
import { rememberOwnResults } from '@/services/cardTraits/ops';
import { saveCodexDraft } from './operations';
import type { CodexEntry } from '@/types';
import WikiExportControl from './WikiExportControl';
import { useTranslation } from '@/i18n/useTranslation';
import { worldGraphCopy } from './worldGraph/copy';
import { useWorkspaceExclusivePane } from '@/components/project/workspace/workspaceFocus';
import { useEnginePane } from '@/engines/_shared/EnginePaneContext';
const WorldGraphPane = lazy(() => import('./worldGraph/WorldGraphPane'));
const NameGenerator = lazy(() => import('@/engines/names/NameGenerator'));

export default function CodexEngine({ projectId }: EngineComponentProps) {
  const scope = useWorldEraScope(projectId);
  const { items: entries, loading, refresh, addItem: addEntry, editItem: editEntry, removeItem: removeEntry } = useCodexEntries(projectId);
  const [view, setView] = useState<'cards' | 'graph'>('cards');
  const pane = useEnginePane(), exclusivePane = useWorkspaceExclusivePane();
  const graphExpanded = view === 'graph' && !!exclusivePane && pane?.instanceId === exclusivePane;
  const [focusEntryId, setFocusEntryId] = useState<string | null>(null);
  const [names, setNames] = useState(false);
  const { locale } = useTranslation(); const copy = worldGraphCopy[locale];
  const navigate = useEraNavigate();

  if (loading) return <EngineSpinner />;

  const views = <div className="h-seg" role="group" aria-label={copy.title} data-tour="codex-view-toggle">
    <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')} data-testid="codex-show-cards">{copy.cards}</button>
    <button type="button" aria-pressed={view === 'graph'} onClick={() => setView('graph')} data-testid="codex-show-graph">{copy.graph}</button>
  </div>;
  const more = <>
    {!scope.eraId && <button type="button" onClick={() => setNames(true)} className="h-btn h-btn-0" data-testid="codex-name-generator"><Wand2 size={15} aria-hidden="true" />{locale === 'es' ? 'Generar un nombre' : 'Generate a name'}</button>}
    <WikiExportControl key={`wiki-${projectId}`} projectId={projectId} entries={entries} />
  </>;

  return (
    <div className={view === 'graph' ? graphExpanded ? 'h-full min-h-0' : 'space-y-3' : 'contents'}>
    {view === 'graph' && <div hidden={graphExpanded} inert={graphExpanded} className="wh-codex-tools px-0! [&[hidden]]:hidden">{views}<span className="flex-1" /><details className="wh-menu wh-menu-end"><summary className="h-btn h-btn-0">{locale === 'es' ? 'Más' : 'More'}</summary><div className="wh-menu-body">{more}</div></details></div>}
    <Modal open={names} onClose={() => { setNames(false); void refresh(); }} title={locale === 'es' ? 'Generar un nombre' : 'Generate a name'} wide><Suspense fallback={null}><NameGenerator projectId={projectId} locale={locale === 'en' ? 'en' : 'es'} onOpenCard={id => { setNames(false); void refresh().then(() => { setFocusEntryId(id); setView('cards'); navigate(`/project/${projectId}/codex?entry=${encodeURIComponent(id)}`); }); }} /></Suspense></Modal>
    {view === 'graph' ? <Suspense fallback={<EngineSpinner />}><WorldGraphPane projectId={projectId} entries={entries} onOpenEntry={id => { setFocusEntryId(id); setView('cards'); navigate(`/project/${projectId}/codex?entry=${encodeURIComponent(id)}`); }} /></Suspense> : <CodexEntryList
      key={projectId}
      projectId={projectId}
      entries={entries}
      focusEntryId={focusEntryId}
      views={views}
      more={more}
      onAdd={addEntry}
      onEdit={async (id, changes, base) => {
        if (base) {
          await rememberOwnResults(scope, base, await saveCodexDraft(base, changes as CodexEntry, scope));
          await refresh();
        } else await editEntry(id, changes);
      }}
      onDelete={removeEntry}
    />}
    </div>
  );
}
