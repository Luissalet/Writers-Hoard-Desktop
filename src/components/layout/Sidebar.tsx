import { lazy, Suspense, useEffect, useState } from 'react';
import { NavLink, useLocation, useParams } from 'react-router-dom';
import { useNarrow } from '@/hooks/useNarrow';
import {
  Home,
  ChevronLeft,
  ChevronRight,
  Settings2,
  Download,
  FileText,
  StickyNote,
  LayoutDashboard,
  Bot,
  Dices,
  LibraryBig,
} from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import {useWorkspaceFocusChrome} from '@/components/project/workspace/workspaceFocus';
import { useTranslation } from '@/i18n/useTranslation';
import { useProject } from '@/hooks/useProjects';
import { getEngine, getEnginesByIds } from '@/engines';
import { useInboxNoteCount } from '@/engines/notes/hooks';
import { isDesktop } from '@/utils/platform';
import { toast } from '@/components/common/toast';

const WorldMarkdownExportModal = lazy(() => import('@/components/project/WorldMarkdownExportModal'));

export default function Sidebar() {
  const focusChrome=useWorkspaceFocusChrome();
  const { t, locale } = useTranslation();
  const { sidebarOpen: open, sidebarHidden: tucked, sidebarOver, setSidebarOver, toggleSidebar, setShowEngineManager } = useAppStore();
  const narrow = useNarrow(), sidebarOpen = narrow || open, sidebarHidden = narrow ? !sidebarOver : tucked;
  const { pathname } = useLocation();
  useEffect(() => { setSidebarOver(false); }, [pathname, setSidebarOver]);
  const { id: projectId } = useParams<{ id?: string }>();

  // Fetch project data to get dynamic engine list
  const { project } = useProject(projectId);

  const rawOrder = project?.engineOrder || project?.enabledEngines || [];
  const enabled = new Set(project?.enabledEngines ?? []);
  const engineIds = [...new Set([...rawOrder, ...enabled])].filter(id => enabled.has(id) && getEngine(id));
  const engines = getEnginesByIds(engineIds);

  const desktop = isDesktop();
  const inboxCount = useInboxNoteCount();
  const [exporting, setExporting] = useState(false);
  const [markdownOpen, setMarkdownOpen] = useState(false);

  const navClass = (active: boolean, strong = false) =>
    `flex h-[30px] w-full items-center gap-2.5 rounded px-2 text-sm transition-colors max-sm:h-11 ${
      active
        ? `bg-[var(--hoard-elegido)] text-text-primary${strong ? ' font-medium' : ''}`
        : 'text-text-muted hover:text-text-primary hover:bg-[var(--hoard-pasar)]'
    }`;

  const handleExport = async () => {
    if (!projectId || exporting) return;
    setExporting(true);
    try {
      // ZIP export covers EVERY engine's tables via the backup registry —
      // the old JSON export silently dropped everything added after the
      // original 13-table schema.
      const { exportProjectZip } = await import('@/services/zipBackup');
      await exportProjectZip(projectId);
      toast.success(t('project.exportDone'));
    } catch (error) {
      console.error('Export failed:', error);
      const { describeBackupError } = await import('@/services/zipBackup');
      toast.error(describeBackupError(error, t('project.exportError')), 10000);
    } finally {
      setExporting(false);
    }
  };

  return (
    // Hidden is a third width, zero, rather than an unmount: the width
    // animates shut the way collapse does, and `inert` keeps a sidebar the
    // eye cannot see out of the Tab order too. The top bar owns the way back
    // (and Mod+Shift+B), because a button on a sidebar that is not there
    // is no button at all.
    <>
    {narrow && sidebarOver && <div className="app-sidebar-veil" aria-hidden="true" onClick={() => setSidebarOver(false)} />}
    <aside
      data-tour="sidebar"
      data-over={(narrow && sidebarOver) || undefined}
      {...focusChrome}
      inert={sidebarHidden || focusChrome.inert}
      aria-hidden={sidebarHidden || focusChrome['aria-hidden']}
      className={`app-sidebar h-full shrink-0 bg-surface flex flex-col overflow-hidden transition-[width] duration-200 ${
        sidebarHidden ? 'w-0' : sidebarOpen ? 'w-[204px] border-r border-[var(--hoard-linea)]' : 'w-[48px] border-r border-[var(--hoard-linea)]'
      }`}
    >
      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-1.5 py-2" aria-label={t('sidebar.brand')}>
        {/* Home */}
        <NavLink
          to="/"
          end
          className={({ isActive }) => navClass(isActive)}
          title={t('sidebar.home')}
          aria-label={t('sidebar.home')}
        >
          <Home size={16} className="flex-shrink-0" aria-hidden="true" />
          {sidebarOpen && <span className="whitespace-nowrap">{t('sidebar.home')}</span>}
        </NavLink>

        {/* Notes inbox — project-less quick captures, always reachable. */}
        <NavLink
          to="/notes"
          className={({ isActive }) => navClass(isActive)}
          title={t('sidebar.notes')}
          aria-label={t('sidebar.notes')}
        >
          <StickyNote size={16} className="flex-shrink-0" aria-hidden="true" />
          {sidebarOpen && (
            <>
              <span className="whitespace-nowrap">{t('sidebar.notes')}</span>
              {inboxCount > 0 && (
                <span className="ml-auto text-xs text-text-dim">
                  {inboxCount}
                </span>
              )}
            </>
          )}
        </NavLink>

        {/* Media Downloader — desktop only (bundled yt-dlp backend). */}
        {desktop && (
          <NavLink
            to="/media-downloader"
            className={({ isActive }) => navClass(isActive)}
            title={t('sidebar.mediaDownloader')}
            aria-label={t('sidebar.mediaDownloader')}
          >
            <Download size={16} className="flex-shrink-0" aria-hidden="true" />
            {sidebarOpen && (
              <span className="whitespace-nowrap">{t('sidebar.mediaDownloader')}</span>
            )}
          </NavLink>
        )}

        <NavLink to="/publishing" data-tour="nav-publishing" className={({ isActive }) => navClass(isActive)} title={locale === 'es' ? 'Biblioteca y publicación' : 'Library and publishing'} aria-label={locale === 'es' ? 'Biblioteca y publicación' : 'Library and publishing'}>
          <LibraryBig size={16} className="shrink-0" />{sidebarOpen && <span className="truncate">{locale === 'es' ? 'Biblioteca y publicación' : 'Library and publishing'}</span>}
        </NavLink>
        <NavLink to="/fiction" className={({ isActive }) => navClass(isActive)} title={t('sidebar.fiction')} aria-label={t('sidebar.fiction')}>
          <Dices size={16} className="flex-shrink-0" aria-hidden="true" />
          {sidebarOpen && <span className="whitespace-nowrap">{t('sidebar.fiction')}</span>}
        </NavLink>

        {/* AI settings — connections by IP, local models, copilot defaults. */}
        <NavLink
          to="/settings/ai"
          className={({ isActive }) => navClass(isActive)}
          title={t('sidebar.aiSettings')}
          aria-label={t('sidebar.aiSettings')}
        >
          <Bot size={16} className="flex-shrink-0" aria-hidden="true" />
          {sidebarOpen && <span className="whitespace-nowrap">{t('sidebar.aiSettings')}</span>}
        </NavLink>

        {/* Dynamic engine list — only when inside a project */}
        {projectId && (
          <>
            <div className="px-2 pb-1 pt-4">
              {sidebarOpen && (
                <span className="block truncate text-sm font-semibold text-text-primary" title={project?.title}>
                  {project?.title ?? t('sidebar.project')}
                </span>
              )}
              {!sidebarOpen && <div className="border-t border-border" />}
            </div>
            <NavLink
              to={`/project/${projectId}/overview`}
              className={({ isActive }) => navClass(isActive, true)}
              title={t('sidebar.overview')}
              aria-label={t('sidebar.overview')}
            >
              <LayoutDashboard size={16} className="flex-shrink-0" aria-hidden="true" />
              {sidebarOpen && <span className="whitespace-nowrap">{t('sidebar.overview')}</span>}
            </NavLink>
            {engines.map((engine) => {
              const Icon = engine.icon;
              const Badge = engine.SidebarBadge;
              return (
                <NavLink
                  key={engine.id}
                  data-tour={`nav-${engine.id}`}
                  to={`/project/${projectId}/${engine.id}`}
                  className={({ isActive }) => navClass(isActive, true)}
                  title={t(`engines.${engine.id}.name`)}
                  aria-label={t(`engines.${engine.id}.name`)}
                >
                  <Icon size={16} className="flex-shrink-0" aria-hidden="true" />
                  {sidebarOpen && (
                    <>
                      <span className="whitespace-nowrap">{t(`engines.${engine.id}.name`)}</span>
                      {Badge && projectId && <Badge projectId={projectId} />}
                    </>
                  )}
                </NavLink>
              );
            })}
          </>
        )}
      </nav>

      {/* Bottom actions — only when inside a project */}
      {projectId && (
        <div className="border-t border-[var(--hoard-linea)] px-1.5 py-1.5">
          <button
            type="button"
            onClick={() => setShowEngineManager(true)}
            data-tour="sidebar-manage-engines"
            className={navClass(false)}
            title={t('project.manageEngines')}
          >
            <Settings2 size={16} className="flex-shrink-0" />
            {sidebarOpen && <span className="whitespace-nowrap">{t('project.manageEngines')}</span>}
          </button>
          <button
            type="button"
            onClick={handleExport}
            data-tour="sidebar-export"
            disabled={exporting}
            className={navClass(false)}
            title={t('project.exportProject')}
          >
            <Download size={16} className="flex-shrink-0" />
            {sidebarOpen && (
              <span className="whitespace-nowrap">
                {exporting ? t('project.exporting') : t('project.export')}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMarkdownOpen(true)}
            data-testid="sidebar-export-markdown"
            className={navClass(false)}
            title={t('project.exportMarkdownTitle')}
          >
            <FileText size={16} className="flex-shrink-0" />
            {sidebarOpen && <span className="whitespace-nowrap">{t('project.exportMarkdown')}</span>}
          </button>
        </div>
      )}
      {markdownOpen && projectId && (
        <Suspense fallback={null}>
          <WorldMarkdownExportModal projectId={projectId} onClose={() => setMarkdownOpen(false)} />
        </Suspense>
      )}

      {/* Collapse toggle */}
      <button
        type="button"
        onClick={toggleSidebar}
        className="flex h-[26px] shrink-0 items-center justify-center border-t border-[var(--hoard-linea)] text-text-dim hover:text-text-primary transition-colors"
        title={sidebarOpen ? t('common.collapse') : t('common.expand')}
        aria-label={sidebarOpen ? t('common.collapse') : t('common.expand')}
      >
        {sidebarOpen ? <ChevronLeft size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
      </button>
    </aside>
    </>
  );
}
