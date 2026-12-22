// The front page of a book: how big it is, the page where the writing stopped,
// its chapters at their real length, and what was touched last. The tools to
// start something new stay at the side.

import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Compass, Lightbulb, ListTree, Network } from 'lucide-react';
import { db } from '@/db';
import { getEngine } from '@/engines';
import { getAnchorAdapter } from '@/engines/_shared/anchoring';
import { useEnginePane } from '@/engines/_shared/EnginePaneContext';
import LastPage from '@/components/dashboard/LastPage';
import { useProject } from '@/hooks/useProjects';
import { useTranslation } from '@/i18n/useTranslation';
import type { ProjectCockpitData } from '@/services/projectIntelligence';
import { useEraNavigate } from '@/services/worldEras/navigation';
import ProjectHomeTools, { DocumentGrowthPanel } from '../ProjectHomeTools';
import BookStrip from './BookStrip';
import { ago, counted, isoOf } from './words';
import './front.css';

/** Opens a place of the project, in this pane when there are two side by side. */
function useOpen(projectId: string): (engineId: string, entityId?: string) => void {
  const navigate = useEraNavigate(), pane = useEnginePane();
  return (engineId, entityId) => {
    const go = (path: string) => pane?.projectId === projectId && pane.navigate ? pane.navigate(path) : navigate(path);
    const adapter = getAnchorAdapter(engineId);
    if (entityId && adapter) adapter.navigateToEntity(entityId, projectId, go);
    else go(`/project/${encodeURIComponent(projectId)}/${encodeURIComponent(engineId)}`);
  };
}

/** How much there is of everything, in one line; each figure opens its place. */
export function BookFacts({ projectId, data, onReview }: { projectId: string; data: ProjectCockpitData; onReview: () => void }) {
  const { t, locale } = useTranslation(), { project } = useProject(projectId), open = useOpen(projectId);
  const { counts } = data;
  const facts = [
    { key: 'words', n: data.intelligence.totalWords, engine: 'writing-stats' },
    { key: 'writings', n: counts.writings, engine: 'writings' },
    { key: 'scenes', n: counts.scenes, engine: 'dialog-scene' },
    { key: 'codex', n: counts.codex, engine: 'codex' },
    { key: 'notes', n: counts.notes, engine: 'notes' },
    { key: 'research', n: counts.research, engine: 'scrapper' },
  ].filter(fact => fact.n > 0);
  return <p className="wh-front-facts">
    {facts.map(({ key, n, engine }) => {
      const words = counted(t, locale, `front.${key}`, n);
      return project?.enabledEngines.includes(engine)
        ? <button key={key} type="button" onClick={() => open(engine)}>{words}</button>
        : <span key={key}>{words}</span>;
    })}
    <button type="button" className={counts.unresolved ? 'is-due' : undefined} onClick={onReview}
      title={t(data.healthStatus === 'issues' ? 'projectCockpit.overview.openHealth' : 'projectCockpit.overview.openProofreader')}>
      {counts.unresolved ? counted(t, locale, 'front.review', counts.unresolved) : t('front.review.none')}
    </button>
  </p>;
}

export default function ProjectFront({ projectId, data, onReview, onManage, onDevelop, onOrganize }: {
  projectId: string; data: ProjectCockpitData; onReview: () => void; onManage: () => void; onDevelop: () => void; onOrganize: () => void;
}) {
  const { t, locale } = useTranslation(), { project } = useProject(projectId), open = useOpen(projectId);
  const writings = useLiveQuery(() => db.writings.where('projectId').equals(projectId).toArray(), [projectId]);
  const last = useMemo(() => writings?.filter(row => row.content && row.wordCount > 0).sort((a, b) => b.updatedAt - a.updatedAt)[0], [writings]);
  const enabled = (id: string) => project?.enabledEngines.includes(id) ?? false;
  const explore = [
    { id: 'develop', icon: Lightbulb, title: t('creative.develop'), detail: t('creative.developDetail'), run: onDevelop },
    { id: 'connect', icon: Network, title: t('creative.connect'), detail: t(enabled('board') ? 'creative.connectDetail' : 'creative.enableBoard'), run: () => enabled('board') ? open('board') : onManage() },
    { id: 'world', icon: Compass, title: t('creative.world'), detail: t(enabled('worldgen') ? 'creative.worldDetail' : 'creative.enableWorld'), run: () => enabled('worldgen') ? open('worldgen') : onManage() },
    { id: 'organize', icon: ListTree, title: t('creative.organize'), detail: t('projectCockpit.tabs.entities'), run: onOrganize },
  ];
  const first = data.recent[0];

  return <div className="wh-front">
    <div className="wh-front-main">
      {last && project && <LastPage writingId={last.id} projectTitle="" when={ago(last.updatedAt, locale)} onOpen={() => open('writings', last.id)} />}
      {project && writings && writings.length > 0 && <BookStrip project={project} writings={writings} here={last?.id} onOpen={id => open('writings', id)} />}
      <section aria-labelledby="wh-front-recent">
        <h3 id="wh-front-recent">{t('projectCockpit.overview.recent')}</h3>
        {data.recent.length === 0 && <p className="wh-front-empty">{t('projectCockpit.overview.recentEmpty')}</p>}
        <div className="wh-front-rows">
          {data.recent.map(item => {
            const engine = getEngine(item.engineId), Icon = engine?.icon;
            return <button key={`${item.engineId}:${item.id}`} type="button" className="wh-front-row" onClick={() => open(item.engineId, item.id)}>
              {Icon ? <Icon size={15} aria-hidden="true" /> : <i />}
              <span className="wh-front-name">{item.title}</span>
              <span className="wh-front-kind">{t(`engines.${item.engineId}.name`)}</span>
              <time dateTime={isoOf(item.updatedAt)} title={isoOf(item.updatedAt) && new Date(item.updatedAt).toLocaleString(locale)}>{ago(item.updatedAt, locale)}</time>
            </button>;
          })}
        </div>
      </section>
    </div>

    <aside className="wh-front-side">
      <ProjectHomeTools key={projectId} projectId={projectId} data={data} started={Boolean(last)} onReview={onReview} onContinue={() => first ? open(first.engineId, first.id) : onManage()} />
      <section aria-labelledby="wh-front-explore">
        <h3 id="wh-front-explore">{t('front.explore')}</h3>
        <div className="wh-front-list">
          {explore.map(item => <button key={item.id} type="button" title={item.detail} onClick={item.run}><item.icon size={15} aria-hidden="true" />{item.title}</button>)}
        </div>
      </section>
      {data.healthStatus === 'issues' && <section aria-labelledby="wh-front-due">
        <h3 id="wh-front-due">{t('front.due')}</h3>
        <div className="wh-front-list">
          {data.health.slice(0, 5).map(row => <button key={row.id} type="button" onClick={onReview}><span>{t(`projectCockpit.health.issue.${row.id}.title`)}</span><b>{row.count}</b></button>)}
        </div>
      </section>}
      {data.documentGrowth && <DocumentGrowthPanel growth={data.documentGrowth} />}
    </aside>
  </div>;
}
