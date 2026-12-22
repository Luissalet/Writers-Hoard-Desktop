import { Lightbulb, ListTree, Network, Plus, Compass } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useProject } from '@/hooks/useProjects';
import { useTranslation } from '@/i18n/useTranslation';
import { openQuickNote } from '@/engines/notes/quickCapture';

/** Entry points into the existing creative tools, kept alongside project context. */
export default function CreativeLaunchpad({ projectId, onDevelop, onOrganize, onManage }: {
  projectId: string;
  onDevelop: () => void;
  onOrganize: () => void;
  onManage: () => void;
}) {
  const { t } = useTranslation();
  const { project } = useProject(projectId);
  const navigate = useNavigate();
  const openEngine = (id: string) => {
    if (!project?.enabledEngines.includes(id)) { onManage(); return; }
    navigate(`/project/${encodeURIComponent(projectId)}/${id}`);
  };
  const actions = [
    { id: 'capture', icon: Plus, title: t('creative.capture'), detail: t('creative.description'), run: openQuickNote },
    { id: 'develop', icon: Lightbulb, title: t('creative.develop'), detail: t('creative.developDetail'), run: onDevelop },
    { id: 'connect', icon: Network, title: t('creative.connect'), detail: t(project?.enabledEngines.includes('board') ? 'creative.connectDetail' : 'creative.enableBoard'), run: () => openEngine('board') },
    { id: 'world', icon: Compass, title: t('creative.world'), detail: t(project?.enabledEngines.includes('worldgen') ? 'creative.worldDetail' : 'creative.enableWorld'), run: () => openEngine('worldgen') },
    { id: 'organize', icon: ListTree, title: t('creative.organize'), detail: t('creative.organize'), run: onOrganize },
  ];
  return (
    <section aria-label={t('creative.title')} className="flex flex-wrap items-center gap-1.5">
      {actions.map(action => (
        <button key={action.id} type="button" onClick={action.run} title={action.detail} className={action.id === 'capture' ? 'h-btn' : 'h-btn h-btn-0'}>
          <action.icon size={15} aria-hidden="true" />{action.title}
        </button>
      ))}
    </section>
  );
}
