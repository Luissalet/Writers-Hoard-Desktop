/** Writer hosts the shared Faustus panel and contributes its native context. */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Loader2, X } from 'lucide-react';
import FaustusMark from './FaustusMark';
import { createPortal } from 'react-dom';
import { useAssistantSlot } from '@/components/layout/titleBarSlot';
import { fictionContext } from '@/engines/fiction/context';
import { publishingContext } from '@/engines/publishing/context';
import { api as fictionApi } from '@/engines/fiction/native/lib/api';
import { getView } from '@/engines/fiction/native/lib/copilot-context';
import { useTranslation } from '@/i18n/useTranslation';
import { useLocaleStore } from '@/stores/localeStore';
import { useCopilotStore, COPILOT_DOCK_MIN_WIDTH, COPILOT_DOCK_MAX_WIDTH } from '@/stores/copilotStore';
import { useCopilotHandoffStore } from '@/stores/copilotHandoffStore';
import { db } from '@/db';
import { getSetting, setSetting } from '@/db/operations';
import { createFaustusFetch } from '@/services/copilot/faustusTransport';
import { writerContext } from '@/services/copilot/faustusContext';
import { legacyConversationImport } from '@/services/copilot/faustusHistory';
import type { WriterHoardContext } from '@/services/copilot/faustusProtocol';
import { getAnchorAdapter } from '@/engines/_shared/anchoring';

interface FaustusPanel extends HTMLElement {
  server: string;
  theme: 'dark' | 'light';
  locale: string;
  session: string | null;
  sessionId: string | null;
  fetch: typeof fetch;
  contextProvider: () => Promise<WriterHoardContext>;
  appendDraft(text: string): void;
  loadHistory(): Promise<void>;
  openReference?: (reference: { kind?: string; object_id?: string }) => void;
  onToolUndo?: (receipt: Record<string, unknown>) => Promise<void>;
}

/** Faustus is not there, or is not the one this panel needs: said in words, with the detail as its cause. */
class Away extends Error { key: 'copilot.error.away' | 'copilot.error.oldPanel'; constructor(key: Away['key'], cause: string) { super(cause); this.key = key; } }
const look = (): FaustusPanel['theme'] => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

let panelLoad: Promise<void> | null = null;
function loadPanel(url: string): Promise<void> {
  if (customElements.get('faustus-chat')) return Promise.resolve();
  return panelLoad ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = url;
    script.onload = () => {
      if (customElements.get('faustus-chat')) resolve();
      else { panelLoad = null; script.remove(); reject(new Away('copilot.error.oldPanel', 'no faustus-chat in the panel')); }
    };
    script.onerror = () => { panelLoad = null; script.remove(); reject(new Away('copilot.error.away', url)); };
    document.head.appendChild(script);
  });
}

/** It sits in the window's bar; without one, at the edge of the page while the panel is closed. */
function AssistantButton({ open, onClick }: { open?: boolean; onClick: () => void }) {
  const slot = useAssistantSlot();
  if (!slot && open) return null;
  const button = <button type="button" aria-label="Faustus" title="Faustus" aria-pressed={open} onClick={onClick} className={slot ? 'grid size-7 shrink-0 place-items-center rounded hover:bg-elevated aria-pressed:bg-[var(--hoard-elegido)]' : 'fixed bottom-10 right-3 z-30 rounded border border-border bg-surface p-2'}><FaustusMark size={18} /></button>;
  return slot ? createPortal(button, slot) : button;
}

export default function CopilotDock() {
  const { id, tab } = useParams<{ id?: string; tab?: string }>();
  const { pathname } = useLocation();
  const [fictionOpen, setFictionOpen] = useState(false);
  const [worldId, setWorldId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState<{ module: string; enabled: boolean }>({ module: 'library', enabled: false });
  const [nativeRoute, setNativeRoute] = useState(location.hash);
  const setDockOpen = useCopilotStore(state => state.setDockOpen);
  useEffect(() => {
    const update = (event: Event) => setPublishing((event as CustomEvent).detail);
    const route = (event: Event) => setNativeRoute(JSON.stringify((event as CustomEvent).detail));
    window.addEventListener('writer:publishing-module', update);
    window.addEventListener('writer:publishing-route', route);
    return () => { window.removeEventListener('writer:publishing-module', update); window.removeEventListener('writer:publishing-route', route); };
  }, []);
  useEffect(() => {
    const refresh = () => setWorldId(getView().worldId);
    window.addEventListener('hoard:copilot-context-changed', refresh);
    return () => window.removeEventListener('hoard:copilot-context-changed', refresh);
  }, []);
  if (pathname === '/publishing' && publishing.enabled && window.electronAPI?.faustus) {
    if (!fictionOpen) return <AssistantButton onClick={() => { setDockOpen(true); setFictionOpen(true); }} />;
    return <WriterDock key={`publishing:${publishing.module}:${nativeRoute}`} projectId={publishing.module} engine="publishing" publishing={publishing.module} onClose={() => setFictionOpen(false)} />;
  }
  if ((pathname === '/fiction' || tab === 'fiction') && window.electronAPI?.faustus) {
    if (!fictionOpen) return <AssistantButton onClick={() => { setDockOpen(true); setFictionOpen(true); }} />;
    return <WriterDock key={`fiction:${worldId}`} projectId={worldId || 'fiction-library'} engine="fiction" fiction onClose={() => setFictionOpen(false)} />;
  }
  if (!id || !window.electronAPI?.faustus) return null;
  return <WriterDock key={id} projectId={id} engine={tab && tab !== 'overview' ? tab : null} />;
}

function WriterDock({ projectId, engine, fiction = false, publishing, onClose }: { projectId: string; engine: string | null; fiction?: boolean; publishing?: string; onClose?: () => void }) {
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const { dockOpen, setDockOpen, dockWidth, setDockWidth } = useCopilotStore();
  const pendingHandoff = useCopilotHandoffStore((state) => state.pending);
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<FaustusPanel | null>(null);
  const current = useRef({ projectId, engine, locale });
  useEffect(() => { current.current = { projectId, engine, locale }; }, [projectId, engine, locale]);
  const [error, setError] = useState<'' | 'copilot.error.away' | 'copilot.error.oldPanel' | 'copilot.error.generic'>('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  useEffect(() => { const update = () => setWindowWidth(window.innerWidth); window.addEventListener('resize', update); return () => window.removeEventListener('resize', update); }, []);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    const bridge = window.electronAPI!.faustus;
    void (async () => {
      const info = await bridge.getInfo();
      if (fiction) info.data_space_id = (await fictionApi.identity()).data_space_id;
      await loadPanel(info.embed_url);
      const transport = createFaustusFetch(bridge);
      const contextProvider = async () => {
        const view = current.current;
        const context = publishing ? await publishingContext(publishing, view.locale) : fiction || view.engine === 'fiction'
          ? await fictionContext(info.data_space_id, view.locale)
          : await writerContext(info.data_space_id, view.projectId, view.engine, view.locale);
        if (info.tool_server_id) context.origin.tool_server_id = info.tool_server_id;
        return context;
      };
      const context = await contextProvider();
      if (publishing) info.data_space_id = context.origin.data_space_id;
      // Imports are idempotent at Faustus. Originals stay in Writer's backups.
      const threads = fiction || publishing ? [] : await db.aiThreads.where('projectId').equals(projectId).toArray();
      for (const thread of threads) {
        const messages = await db.aiMessages.where('threadId').equals(thread.id).toArray();
        const response = await transport(`${info.server}/api/hoard-copilot/imports`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(legacyConversationImport(context, thread, messages)) });
        if (!response.ok) throw new Error(`Faustus could not import conversation (${response.status}).`);
        await response.json();
      }
      const query = new URLSearchParams({ app_id: context.origin.app_id, data_space_id: info.data_space_id, external_project_id: publishing ? context.project.external_project_id : projectId });
      if (publishing && !context.project.external_project_id) query.delete('external_project_id');
      const response = await transport(`${info.server}/api/hoard-copilot/conversations?${query}`);
      if (!response.ok) throw new Away('copilot.error.away', String(response.status));
      const result = await response.json() as { conversations: Array<{ session_id: string; external_project_id?: string }> };
      if (publishing && !context.project.external_project_id) result.conversations = result.conversations.filter(row => !row.external_project_id);
      const viewKey = `faustus.active.${info.data_space_id}.${publishing ? context.project.external_project_id : projectId}`;
      const saved = await getSetting(viewKey);
      const sessionId = result.conversations.find((row) => row.session_id === saved)?.session_id ?? result.conversations[0]?.session_id ?? null;
      if (cancelled) return;
      const element = document.createElement('faustus-chat') as FaustusPanel;
      element.server = info.server;
      element.fetch = transport;
      element.contextProvider = contextProvider;
      element.session = sessionId;
      element.theme = look();
      element.locale = current.current.locale;
      element.style.cssText = 'display:flex; flex:1; min-height:0; width:100%; height:100%;';
      element.openReference = (reference) => {
        if (reference.kind && reference.object_id) getAnchorAdapter(reference.kind)?.navigateToEntity(reference.object_id, projectId);
      };
      element.onToolUndo = async (receipt) => {
        const index = receipt.audit_index ?? receipt.auditIndex;
        if (typeof index !== 'number') throw new Error('Writer undo receipt is unavailable.');
        const result = await window.electronAPI!.aiBridge.undo(index);
        if (!result.ok) throw new Error(result.error || 'Writer could not undo this change.');
      };
      const remember = () => { if (element.sessionId) void setSetting(viewKey, element.sessionId); };
      element.addEventListener('faustus:turn-start', remember);
      element.addEventListener('faustus:session-change', remember);
      cleanup = () => { element.removeEventListener('faustus:turn-start', remember); element.removeEventListener('faustus:session-change', remember); element.remove(); };
      panel.current = element;
      container.current?.replaceChildren(element);
      if (sessionId) await element.loadHistory();
      if (!cancelled) { setLoading(false); setError(''); }
    })().catch((failure) => { if (!cancelled) { console.warn('Faustus panel', failure); setError(failure instanceof Away ? failure.key : 'copilot.error.generic'); setLoading(false); } });
    return () => { cancelled = true; cleanup?.(); panel.current = null; };
  }, [projectId, attempt, fiction, publishing]);

  useEffect(() => {
    const follow = new MutationObserver(() => { if (panel.current) panel.current.theme = look(); });
    follow.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return () => follow.disconnect();
  }, []);

  useEffect(() => {
    if (!pendingHandoff || !panel.current || loading) return;
    const handoff = useCopilotHandoffStore.getState().take();
    if (handoff) { setDockOpen(true); panel.current.appendDraft(`${handoff.quote.split('\n').map((line) => `> ${line}`).join('\n')}\n\n`); }
  }, [pendingHandoff, loading, setDockOpen]);

  const resize = (event: React.MouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = dockWidth;
    const move = (next: MouseEvent) => setDockWidth(startWidth + startX - next.clientX);
    const end = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', end); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', end);
  };
  return <>
    <AssistantButton open={dockOpen} onClick={() => setDockOpen(!dockOpen)} />
    <aside hidden={!dockOpen} aria-label={t('copilot.title')} className={`${!dockOpen ? 'hidden' : 'flex'} ${windowWidth < 1200 ? 'absolute right-0 top-0 bottom-0 z-30 shadow-2xl' : 'relative'} h-full flex-col border-l border-border bg-surface`} style={{ width: Math.min(dockWidth, windowWidth), minWidth: Math.min(COPILOT_DOCK_MIN_WIDTH, windowWidth), maxWidth: COPILOT_DOCK_MAX_WIDTH }}>
      <div role="separator" aria-orientation="vertical" onMouseDown={resize} className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-accent-gold/40" />
      <div className="flex items-center gap-2 border-b border-border px-3 py-2"><FaustusMark size={20} /><span className="flex-1 text-sm">Faustus</span><button type="button" title={t('common.close')} onClick={() => { setDockOpen(false); onClose?.(); }}><X size={16} /></button></div>
      {loading && <div role="status" className="p-3"><Loader2 size={18} className="animate-spin" /></div>}
      {error && <div role="alert" className="p-3 text-sm text-warning"><p>{t(error)}</p><button type="button" className="h-btn mt-2" onClick={() => { setLoading(true); setError(''); setAttempt((value) => value + 1); }}>{t('copilot.retry')}</button></div>}
      <div ref={container} className="flex flex-1 min-h-0" />
    </aside>
  </>;
}
