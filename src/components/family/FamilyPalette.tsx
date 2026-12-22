// This app's part of the shared Ctrl K: where to go in the project, what the
// library has with those words, what can be made with them, and what can be
// done with the chapters in hand. Without the shared module (the web build)
// the app's own search answers the key, with the same rows.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getEngine } from '@/engines/_registry';
import { getAnchorAdapter } from '@/engines/_shared/anchoring';
import { getActiveEnginePaneScope } from '@/engines/_shared/EnginePaneContext';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { useCommandCenterSearch } from '@/components/common/useCommandCenterSearch';
import { useProject } from '@/hooks/useProjects';
import { useTranslation } from '@/i18n/useTranslation';
import { db } from '@/db';
import { buildCommandCenterActions, buildQuickCreateActions, getOrderedEnabledEngineIds, type CommandCenterActionIcon } from '@/services/commandCenter';
import { askChapter } from '@/services/familyGestures/chapterIntent';
import type { FamilyAction, FamilyRow, FamilyThing } from '@/services/familyGestures/install';
import { openLibraryThing } from '@/services/familyGestures/useLibraryGestures';
import { attend, leaveOrder } from '@/services/marginOrders/orders';
import { quickCreateProjectDocument, type QuickCreateEngine } from '@/services/projectQuickCreate';
import { parseSearchQuery } from '@/services/searchQuery';
import { eraWritingOperations } from '@/services/worldEras/writings';
import { useAppStore } from '@/stores/appStore';
import type { WritingStatus } from '@/types';

const ICONS: Record<CommandCenterActionIcon, string> = { home: 'app', notes: 'note', overview: 'document', health: 'ok', edit: 'text', publishing: 'document', engine: 'go', manage: 'app' };
const ENGINE_ICONS: Record<string, string> = { writings: 'document', codex: 'person', notes: 'note', maps: 'place', gallery: 'image', timeline: 'event', board: 'design', outline: 'text', dictionary: 'text' };
const GO = { es: 'Ir a', en: 'Go to' }, CREATE = { es: 'Crear', en: 'Create' }, CHAPTER = { es: 'Capítulo', en: 'Chapter' };
const STATUS: Array<{ to: WritingStatus; es: string; en: string }> = [{ to: 'finished', es: 'Marcar como terminado', en: 'Mark as finished' }, { to: 'draft', es: 'Pasar a borrador', en: 'Turn into a draft' }, { to: 'idea', es: 'Dejar en idea', en: 'Leave as an idea' }];
const chapters = (things: readonly FamilyThing[]) => things.length > 0 && things.every(thing => thing.app === 'writer' && thing.kind === 'writing');
const idOf = (thing: FamilyThing) => decodeURIComponent(thing.id);

async function setStatus(things: readonly FamilyThing[], status: WritingStatus): Promise<void> {
  for (const id of things.map(idOf)) {
    const row = await db.writings.get(id);
    if (!row || row.status === status) continue;
    await eraWritingOperations({ projectId: row.projectId }).updateWriting(id, { status }, row.updatedAt);
    notifyDataChanged({ source: 'other', table: 'writings', entityId: id, projectId: row.projectId });
  }
}
async function askEach(things: readonly FamilyThing[], words: string, when: 'now' | 'tonight'): Promise<void> {
  for (const id of things.map(idOf)) {
    const row = await db.writings.get(id);
    if (row) await attend(await leaveOrder({ projectId: row.projectId, writingId: id, anchor: { type: 'entity' }, words, when }), when);
  }
}

export default function FamilyPalette() {
  const { t } = useTranslation(), navigate = useNavigate(), { id: projectId } = useParams<{ id?: string }>(), { project: found } = useProject(projectId);
  const project = found?.id === projectId ? found : undefined;
  const engines = useMemo(() => project ? getOrderedEnabledEngineIds(project.enabledEngines, project.engineOrder) : [], [project]);
  const { search } = useCommandCenterSearch(projectId, engines);
  const latest = useRef({ t, navigate, project, projectId, search });
  useLayoutEffect(() => { latest.current = { t, navigate, project, projectId, search }; }, [t, navigate, project, projectId, search]);

  useEffect(() => {
    if (!window.electronAPI) return;
    const go = (path: string) => { const pane = getActiveEnginePaneScope(); if (pane?.navigate && pane.projectId === latest.current.projectId && path.startsWith(`/project/${pane.projectId}`)) pane.navigate(path); else latest.current.navigate(path); };
    const reach = (engineId: string | undefined, id: string, owner: string | undefined) => {
      if (!engineId) { go(`/project/${encodeURIComponent(id)}/overview`); return; }
      const adapter = getAnchorAdapter(engineId);
      if (adapter) adapter.navigateToEntity(id, owner, go); else if (owner) go(`/project/${encodeURIComponent(owner)}/${encodeURIComponent(engineId)}`);
    };
    const open = (thing: FamilyThing) => { if (thing.app !== 'writer') return false; if (!openLibraryThing(thing)) go(`/open?uri=${encodeURIComponent(thing.uri)}`); return true; };

    const actions = (things: FamilyThing[]): FamilyAction[] => {
      if (!chapters(things)) return [];
      const one = things.length === 1 ? things[0] : null, enter = (what: 'focus' | 'order') => () => { askChapter(idOf(one!), what); open(one!); };
      return [
        ...(one ? [
          { id: 'order', title: { es: 'Pedir un cambio', en: 'Ask for a change' }, icon: 'text', keys: 'Alt O', keywords: 'orden margen corregir reescribir order margin rewrite', run: enter('order') },
          { id: 'focus', title: { es: 'Escribir sin distracciones', en: 'Write without distractions' }, icon: 'eye', keywords: 'concentracion foco pantalla completa focus full screen', run: enter('focus') },
        ] : []),
        ...STATUS.map(status => ({ id: `status-${status.to}`, title: { es: status.es, en: status.en }, icon: 'ok', keywords: 'estado status', run: () => setStatus(things, status.to) })),
      ];
    };
    const rows = async (text: string, things: FamilyThing[]): Promise<FamilyRow[]> => {
      const { t: say, project: at, search: look } = latest.current, out: FamilyRow[] = [];
      const known = at ? { id: at.id, enabledEngines: at.enabledEngines, engineOrder: at.engineOrder } : undefined;
      for (const item of buildCommandCenterActions(known)) {
        if (item.engineId && !getEngine(item.engineId)) continue;
        out.push({ id: item.key, group: GO, title: say(item.labelKey), icon: item.engineId ? ENGINE_ICONS[item.engineId] ?? 'go' : ICONS[item.icon], keywords: `${say(item.detailKey)} ${say(item.keywordsKey)}`, weight: 2, quiet: things.length > 0, run: () => go(item.target) });
      }
      if (!text || text.startsWith('>')) return out;
      if (chapters(things)) out.push({ id: 'order-text', group: CHAPTER, title: say('writings.orders.askText').replace('{text}', text), icon: 'text', always: true, weight: -70, run: () => askEach(things, text, 'now'), alt: { title: { es: 'Esta noche', en: 'Tonight' }, run: () => askEach(things, text, 'tonight') } });
      const query = parseSearchQuery(text);
      for (const group of await look(query)) for (const item of group.items.slice(0, 6)) {
        out.push({ id: item.key, group: item.type === 'project' ? say('dashboard.projects') : getEngine(group.engineId) ? say(`engines.${group.engineId}.name`) : say('search.commandCenter.results'), title: item.title, detail: item.snippet || (group.engineId === 'codex' ? say(`codex.types.${item.subtitle}`) : item.subtitle), icon: ENGINE_ICONS[group.engineId] ?? 'document', always: true, weight: 3, run: () => reach(item.type === 'project' ? undefined : item.engineId, item.id, item.projectId) });
      }
      const pane = getActiveEnginePaneScope(), eraId = pane?.projectId === at?.id ? pane?.eraId : undefined;
      if (query.hasText && !query.hasFilters) for (const item of buildQuickCreateActions(known, text, eraId)) {
        out.push({ id: item.key, group: CREATE, title: `${say(item.labelKey)}: ${item.createTitle}`, icon: 'plus', always: true, weight: -15, run: async () => { const made = await quickCreateProjectDocument({ projectId: at!.id, eraId }, item.engineId as QuickCreateEngine, item.createTitle!); reach(made.engineId, made.id, at!.id); } });
      }
      out.push({ id: 'filters', group: GO, title: { es: 'Buscar con filtros', en: 'Search with filters' }, icon: 'search', keywords: text, always: true, weight: -18, run: () => useAppStore.getState().setSearchOpen(true) });
      return out;
    };

    window.hoardGestures = Object.assign(window.hoardGestures ?? {}, { ctrlK: true, actions, open });
    let forget: (() => void) | undefined;
    const provide = () => { forget?.(); forget = window.hoardGestures?.provide?.('writer', rows) as (() => void) | undefined; };
    provide();
    document.addEventListener('hoard-gestures', provide);
    return () => { document.removeEventListener('hoard-gestures', provide); forget?.(); };
  }, []);
  return null;
}
