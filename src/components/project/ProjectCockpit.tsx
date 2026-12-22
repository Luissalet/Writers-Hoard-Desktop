import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Boxes,
  CircleAlert,
  ExternalLink,
  FileText,
  Loader2,
  Network,
  Pencil,
  Search,
  Settings2,
} from 'lucide-react';
import { useProjectCockpit } from '@/hooks/useProjectCockpit';
import {
  repairMissingManagedAssets,
  updateNarrativeSpineLink,
  type HubEntity,
  type NarrativeContinuitySignal,
  type NarrativeSpineRow,
  type ProjectCockpitData,
} from '@/services/projectIntelligence';
import { getEngine } from '@/engines';
import { getAnchorAdapter } from '@/engines/_shared/anchoring';
import { toast } from '@/components/common/toast';
import { useProject } from '@/hooks/useProjects';
import { useTranslation } from '@/i18n/useTranslation';
import ProjectToolsPanel from './ProjectToolsPanel';
import ProofreaderPanel from '@/components/proofreader/ProofreaderPanel';
import HealthRecoveryPanel from './HealthRecoveryPanel';
import CreativeDevelopmentLab from './CreativeDevelopmentLab';
import AssetsLibrary from './AssetsLibrary';
import ProjectFront, { BookFacts } from './front/ProjectFront';
import {
  COCKPIT_GROUPS,
  COCKPIT_TAB_LABEL_KEYS,
  getCockpitGroup,
  isCockpitToolTab,
  resolveCockpitTab,
  type CockpitGroupId,
  type CockpitTab,
} from './cockpitNavigation';

interface ProjectCockpitProps {
  projectId: string;
  onManageEngines: () => void;
  onEditProject: () => void;
}

const groupIcons: Record<CockpitGroupId, typeof Activity> = {
  supervise: Activity,
  develop: Network,
  produce: Boxes,
  prepare: FileText,
};

function CockpitNavigation({
  activeTab,
  onSelect,
}: {
  activeTab: CockpitTab;
  onSelect: (tab: CockpitTab) => void;
}) {
  const { t } = useTranslation();
  const activeGroup = getCockpitGroup(activeTab);

  return (
    <div className="wh-cockpit-nav">
      <nav aria-label={t('projectCockpit.navigation.groups')} className="h-tabs px-0!">
        {COCKPIT_GROUPS.map((group) => {
          const Icon = groupIcons[group.id];
          const active = activeGroup.id === group.id;
          return (
            <button
              key={group.id}
              type="button"
              aria-pressed={active}
              aria-selected={active}
              onClick={() => {
                if (!active) onSelect(group.defaultTab);
              }}
              className="inline-flex! items-center gap-2"
            >
              <Icon size={15} aria-hidden="true" />
              <span>{t(group.labelKey)}</span>
            </button>
          );
        })}
      </nav>
      {/* On a phone the two rows are one list, grouped the same way. */}
      <select
        id="cockpit-view-select"
        aria-label={t('projectCockpit.navigation.selectView')}
        value={activeTab}
        onChange={(event) => onSelect(event.target.value as CockpitTab)}
        className="h-sel wh-cockpit-pick"
      >
        {COCKPIT_GROUPS.map((group) => (
          <optgroup key={group.id} label={t(group.labelKey)}>
            {group.tabs.map((tab) => <option key={tab} value={tab}>{t(COCKPIT_TAB_LABEL_KEYS[tab])}</option>)}
          </optgroup>
        ))}
      </select>
      <nav aria-label={t('projectCockpit.navigation.views')} className="h-seg">
        {activeGroup.tabs.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-pressed={active}
              onClick={() => onSelect(tab)}
            >
              {t(COCKPIT_TAB_LABEL_KEYS[tab])}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function StatCard({ label, value, detail, onClick }: {
  label: string;
  value: string | number;
  detail?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="font-semibold tabular-nums text-text-primary">{value}</span>{' '}
      <span className="text-sm text-text-muted" title={detail}>{label}</span>
    </>
  );
  // A card that leads somewhere has to be reachable by keyboard and say so on
  // hover; a plain figure stays a plain figure.
  if (!onClick) {
    return <div className="px-2 py-1">{body}</div>;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded px-2 py-1 text-left hover:bg-elevated"
    >
      {body}
    </button>
  );
}

function Meter({ label, value }: { label: string; value: number | null }) {
  const { t } = useTranslation();
  const available = value !== null;
  return (
    <div className="wh-measure">
      <span>{label}</span>
      {available ? <>
        <div role="progressbar" aria-label={`${label}: ${value}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><i style={{ width: `${value}%` }} /></div>
        <b>{value}%</b>
      </> : <span className="is-none">{t('projectCockpit.notApplicableLong')}</span>}
    </div>
  );
}

function EngineLink({
  projectId,
  engineId,
  entityId,
  children,
  className,
  ariaLabel,
  onBeforeNavigate,
}: {
  projectId: string;
  engineId: string;
  entityId?: string;
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
  onBeforeNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const open = () => {
    onBeforeNavigate?.();
    const adapter = getAnchorAdapter(engineId);
    if (entityId && adapter) adapter.navigateToEntity(entityId, projectId);
    else navigate(`/project/${encodeURIComponent(projectId)}/${encodeURIComponent(engineId)}`);
  };
  return (
    <button
      type="button"
      onClick={open}
      aria-label={ariaLabel}
      className={className ?? 'block w-full text-left transition hover:bg-elevated hover:text-accent-gold'}
    >
      {children}
    </button>
  );
}

function Health({
  projectId,
  data,
  onOpenWorkflows,
  onRefreshIntegrity,
}: {
  projectId: string;
  data: ProjectCockpitData;
  onOpenWorkflows: () => void;
  onRefreshIntegrity: () => void;
}) {

  // The integrity report and the proofreader answer different questions —
  // "is the data sound?" and "is the story sound?" — so they stack in the same
  // tab instead of one of them early-returning the other off the screen.
  return (
    <div className="space-y-6">
      <HealthRecoveryPanel
        key={projectId}
        projectId={projectId}
        healthStatus={data.healthStatus}
        issues={data.health}
        onOpenWorkflows={onOpenWorkflows}
        onRefreshIntegrity={onRefreshIntegrity}
      />
      <ProofreaderPanel projectId={projectId} />
    </div>
  );
}

function EntityHub({ projectId, data }: { projectId: string; data: ProjectCockpitData }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const entities = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized
      ? data.entities.filter(row => [row.title, row.engineId, row.entityType, entityKind(row, t), t(`engines.${row.engineId}.name`)]
          .some(words => words.toLocaleLowerCase().includes(normalized)))
      : data.entities;
  }, [data.entities, query, t]);

  return (
    <div className="space-y-4">
      <label className="wh-entities-find">
        <Search size={15} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={t('projectCockpit.entities.filter')} placeholder={t('projectCockpit.entities.filter')} className="h-campo" />
      </label>
      <div className="wh-entities">
        <div className="wh-entity is-head" aria-hidden="true">
          <i /><span>{t('projectCockpit.entities.entity')}</span><span>{t('projectCockpit.entities.engine')}</span><span>{t('projectCockpit.entities.backlinks')}</span>
        </div>
        {entities.map(entity => {
          const Icon = getEngine(entity.engineId)?.icon;
          return (
            <EngineLink key={entity.key} projectId={projectId} engineId={entity.engineId} entityId={entity.id} className="wh-entity">
              {Icon ? <Icon size={15} aria-hidden="true" /> : <i />}
              <span className="wh-front-name">{entity.title}</span>
              <span>{entityKind(entity, t)}</span>
              <span>{entity.backlinkCount || ''}</span>
            </EngineLink>
          );
        })}
      </div>
    </div>
  );
}

/** What it is, in the interface's words: "Personaje", "Cita", or the tool that holds it. */
function entityKind(entity: HubEntity, t: (key: string) => string): string {
  const key = entity.engineId === 'codex' ? `codex.types.${entity.entityType}` : entity.engineId === 'notes' && entity.subtitle ? `notes.kind.${entity.subtitle}` : '';
  const kind = key && t(key);
  return kind && kind !== key ? kind : t(`engines.${entity.engineId}.name`);
}

function NarrativeSpine({
  projectId,
  data,
  focusedBeatId,
  onRememberBeat,
}: {
  projectId: string;
  data: ProjectCockpitData;
  focusedBeatId: string | null;
  onRememberBeat: (beatId: string) => void;
}) {
  const { t } = useTranslation();
  const { project } = useProject(projectId);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const appliedFocusRef = useRef<string | null>(null);
  // The links the selects have just been given, keyed beat|field and held until
  // the cockpit's liveQuery has reloaded the whole read model. Without them a
  // controlled select snaps back to its previous option for as long as that
  // reload takes — which is exactly how a stale row got written back.
  const [pendingLinks, setPendingLinks] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!focusedBeatId) {
      appliedFocusRef.current = null;
      return;
    }
    if (appliedFocusRef.current === focusedBeatId) return;
    const row = rowRefs.current.get(focusedBeatId);
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.focus({ preventScroll: true });
    appliedFocusRef.current = focusedBeatId;
  }, [focusedBeatId, data.spine]);

  type LinkField = 'scene' | 'writing';
  const pendingKey = (beatId: string, field: LinkField) => `${beatId}|${field}`;
  const linkOf = (row: NarrativeSpineRow, field: LinkField) =>
    (field === 'scene' ? row.sceneId : row.writingId) ?? '';
  // Render-adjust rather than an effect (same pattern as CodexEntryList): each
  // optimistic value is dropped the moment the reloaded row agrees with it, so
  // a later change from anywhere else is never masked.
  const settledKeys = Object.keys(pendingLinks).filter(key => {
    const separator = key.lastIndexOf('|');
    const beatId = key.slice(0, separator);
    const row = data.spine.find(candidate => candidate.beatId === beatId);
    return row !== undefined && linkOf(row, key.slice(separator + 1) as LinkField) === pendingLinks[key];
  });
  if (settledKeys.length > 0) {
    setPendingLinks(current => {
      const next = { ...current };
      for (const key of settledKeys) delete next[key];
      return next;
    });
  }
  const linkValue = (row: NarrativeSpineRow, field: LinkField) =>
    pendingLinks[pendingKey(row.beatId, field)] ?? linkOf(row, field);
  // One field per write. Sending both meant the sibling link was rewritten from
  // whatever this render happened to hold, erasing a change made from the
  // select next to it.
  const changeLink = (row: NarrativeSpineRow, field: LinkField, value: string) => {
    const key = pendingKey(row.beatId, field);
    setPendingLinks(current => ({ ...current, [key]: value }));
    void updateNarrativeSpineLink(
      projectId,
      row.beatId,
      field === 'scene' ? { sceneId: value || undefined } : { writingId: value || undefined },
    ).catch(() => {
      setPendingLinks(current => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      toast.error(t(field === 'scene'
        ? 'projectCockpit.spine.sceneError'
        : 'projectCockpit.spine.writingError'));
    });
  };

  if (data.spine.length === 0) {
    return <div className="flex flex-wrap items-center gap-3 text-text-muted">
      <p>{t('projectCockpit.spine.empty')}</p>
      {project?.enabledEngines.includes('outline') && <EngineLink projectId={projectId} engineId="outline" className="h-btn">{t('engines.outline.name')}</EngineLink>}
    </div>;
  }

  const unplacedSignals = data.continuity.signals.filter(signal => !signal.beatId);
  const signalLabel = (signal: NarrativeContinuitySignal) => {
    if (signal.kind === 'unlinked-beat') {
      return t('projectCockpit.spine.signal.unlinkedBeat');
    }
    if (signal.kind === 'unpaid-seed') {
      return t('projectCockpit.spine.signal.unpaidSeed')
        .replace('{seed}', signal.seedTitle ?? t('projectCockpit.spine.unknownSeed'));
    }
    return t('projectCockpit.spine.signal.earlyPayoff')
      .replace('{seed}', signal.seedTitle ?? t('projectCockpit.spine.unknownSeed'))
      .replace('{payoff}', String(signal.payoffPosition ?? '—'))
      .replace('{setup}', String(signal.setupPosition ?? '—'));
  };
  const signalLink = (signal: NarrativeContinuitySignal) => {
    const opensBeat = signal.kind === 'unlinked-beat' && Boolean(signal.beatId);
    const engineId = opensBeat ? 'outline' : 'seeds';
    const entityId = opensBeat ? signal.beatId : signal.seedId;
    if (!entityId) return null;
    return (
      <EngineLink
        key={signal.id}
        projectId={projectId}
        engineId={engineId}
        entityId={entityId}
        onBeforeNavigate={() => {
          if (signal.beatId) onRememberBeat(signal.beatId);
        }}
        ariaLabel={
          opensBeat
            ? t('projectCockpit.spine.openBeat').replace('{beat}', signalLabel(signal))
            : t('projectCockpit.spine.openSeed').replace('{seed}', signal.seedTitle ?? '')
        }
        className={`inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2 py-1 text-left text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold ${
          signal.kind === 'payoff-before-setup'
            ? 'border-red-500/30 bg-red-500/10 text-red-300 hover:border-red-400'
            : 'border-amber-500/30 bg-amber-500/10 text-amber-200 hover:border-amber-400'
        }`}
      >
        <CircleAlert size={12} aria-hidden="true" />
        <span>{signalLabel(signal)}</span>
        <ExternalLink size={11} aria-hidden="true" />
      </EngineLink>
    );
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-surface p-4" aria-labelledby="continuity-summary-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 id="continuity-summary-title" className="font-serif font-semibold text-text-primary">
              {t('projectCockpit.spine.continuityTitle')}
            </h3>
            <p className="mt-1 text-xs text-text-muted">{t('projectCockpit.spine.continuityDetail')}</p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label={t('projectCockpit.spine.continuityCounts')}>
            <span className="rounded-full bg-elevated px-2.5 py-1 text-xs text-text-muted">
              {t('projectCockpit.spine.count.unlinked').replace('{count}', String(data.continuity.counts['unlinked-beat']))}
            </span>
            <span className="rounded-full bg-elevated px-2.5 py-1 text-xs text-text-muted">
              {t('projectCockpit.spine.count.unpaid').replace('{count}', String(data.continuity.counts['unpaid-seed']))}
            </span>
            <span className="rounded-full bg-elevated px-2.5 py-1 text-xs text-text-muted">
              {t('projectCockpit.spine.count.early').replace('{count}', String(data.continuity.counts['payoff-before-setup']))}
            </span>
          </div>
        </div>
        {data.continuity.signals.length === 0 && (
          <p className="mt-3 text-sm text-green-400">{t('projectCockpit.spine.noSignals')}</p>
        )}
      </section>

      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <div className="grid min-w-[48rem] grid-cols-[70px_1.3fr_1fr_1fr_100px] gap-3 border-b border-border px-4 py-2 text-xs uppercase tracking-wide text-text-dim">
          <span>{t('projectCockpit.spine.story')}</span><span>{t('projectCockpit.spine.beat')}</span><span>{t('projectCockpit.spine.scene')}</span><span>{t('projectCockpit.spine.writing')}</span><span>{t('projectCockpit.spine.links')}</span>
        </div>
        <div className="divide-y divide-border">
          {data.spine.map(row => (
            <div
              key={row.beatId}
              ref={node => {
                if (node) rowRefs.current.set(row.beatId, node);
                else rowRefs.current.delete(row.beatId);
              }}
              tabIndex={-1}
              aria-current={focusedBeatId === row.beatId ? 'true' : undefined}
              className={`scroll-m-6 px-4 py-3 outline-none transition ${
                focusedBeatId === row.beatId
                  ? 'bg-accent-gold/10 ring-2 ring-inset ring-accent-gold/70'
                  : ''
              }`}
            >
              <div className="grid min-w-[46rem] grid-cols-[70px_1.3fr_1fr_1fr_100px] gap-3 text-sm">
                <span className="text-text-dim">{row.position === undefined ? '—' : `${row.position}%`}</span>
                <EngineLink
                  projectId={projectId}
                  engineId="outline"
                  entityId={row.beatId}
                  onBeforeNavigate={() => onRememberBeat(row.beatId)}
                  ariaLabel={t('projectCockpit.spine.openBeat').replace('{beat}', row.beatTitle)}
                >
                  <span className="block text-text-primary">{row.beatTitle}</span>
                  <span className="block text-xs text-text-dim">{row.outlineTitle} · {t(`outline.status.${row.status}`)}</span>
                </EngineLink>
                <div className="flex min-w-0 items-center gap-1">
                  <select
                    aria-label={t('projectCockpit.spine.sceneAria').replace('{beat}', row.beatTitle)}
                    value={linkValue(row, 'scene')}
                    onChange={event => changeLink(row, 'scene', event.target.value)}
                    className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-xs text-text-primary"
                  >
                    <option value="">{t('projectCockpit.spine.notLinked')}</option>
                    {data.spineOptions.scenes.map(scene => <option key={scene.id} value={scene.id}>{scene.title}</option>)}
                  </select>
                  {row.sceneId && (
                    <EngineLink
                      projectId={projectId}
                      engineId="dialog-scene"
                      entityId={row.sceneId}
                      onBeforeNavigate={() => onRememberBeat(row.beatId)}
                      ariaLabel={t('projectCockpit.spine.openScene').replace('{scene}', row.sceneTitle ?? '')}
                      className="rounded p-1.5 text-text-dim transition hover:bg-elevated hover:text-accent-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
                    >
                      <ExternalLink size={13} aria-hidden="true" />
                    </EngineLink>
                  )}
                </div>
                <div className="flex min-w-0 items-center gap-1">
                  <select
                    aria-label={t('projectCockpit.spine.writingAria').replace('{beat}', row.beatTitle)}
                    value={linkValue(row, 'writing')}
                    onChange={event => changeLink(row, 'writing', event.target.value)}
                    className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-xs text-text-primary"
                  >
                    <option value="">{t('projectCockpit.spine.notLinked')}</option>
                    {data.spineOptions.writings.map(writing => <option key={writing.id} value={writing.id}>{writing.title}</option>)}
                  </select>
                  {row.writingId && (
                    <EngineLink
                      projectId={projectId}
                      engineId="writings"
                      entityId={row.writingId}
                      onBeforeNavigate={() => onRememberBeat(row.beatId)}
                      ariaLabel={t('projectCockpit.spine.openWriting').replace('{writing}', row.writingTitle ?? '')}
                      className="rounded p-1.5 text-text-dim transition hover:bg-elevated hover:text-accent-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
                    >
                      <ExternalLink size={13} aria-hidden="true" />
                    </EngineLink>
                  )}
                </div>
                <span className="text-xs text-text-muted">
                  {t('projectCockpit.spine.related')
                    .replace('{seeds}', String(row.seedCount))
                    .replace('{arcs}', String(row.arcBeatCount))}
                </span>
              </div>
              {row.continuitySignals.length > 0 && (
                <div className="mt-2 flex min-w-[46rem] flex-wrap gap-2 pl-[82px]" aria-label={t('projectCockpit.spine.signalsForBeat').replace('{beat}', row.beatTitle)}>
                  {row.continuitySignals.map(signalLink)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      {unplacedSignals.length > 0 && (
        <section className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
          <h3 className="text-sm font-medium text-text-primary">{t('projectCockpit.spine.unplacedTitle')}</h3>
          <p className="mt-1 text-xs text-text-muted">{t('projectCockpit.spine.unplacedDetail')}</p>
          <div className="mt-3 flex flex-wrap gap-2">{unplacedSignals.map(signalLink)}</div>
        </section>
      )}
    </div>
  );
}

function Intelligence({ data }: { data: ProjectCockpitData }) {
  const { t, locale } = useTranslation();
  const value = data.intelligence;
  const measures = [
    { key: 'outlineCoverage', value: value.outlineCoverage },
    { key: 'sceneCoverage', value: value.sceneCoverage },
    { key: 'seedPayoff', value: value.seedPayoffRate },
    { key: 'arcCoverage', value: value.arcCoverage },
    { key: 'researchCoverage', value: value.researchCoverage },
  ];
  return (
    <div className="grid gap-6">
      <div className="-mx-2 flex flex-wrap gap-x-4 gap-y-1">
        <StatCard label={t('projectCockpit.intelligence.words')} value={value.totalWords.toLocaleString(locale)} />
        <StatCard label={t('projectCockpit.intelligence.drafts')} value={value.draftedDocuments} />
        <StatCard label={t('projectCockpit.intelligence.unusedCharacters')} value={value.unusedCharacterCount} detail={t('projectCockpit.intelligence.unusedCharactersDetail')} />
        <StatCard label={t('projectCockpit.intelligence.unmappedSpeakers')} value={value.unmappedSpeakerCount} detail={t('projectCockpit.intelligence.unmappedSpeakersDetail')} />
      </div>
      <section>
        <h3 className="mb-1.5 font-semibold text-text-primary">{t('projectCockpit.intelligence.structure')}</h3>
        <div className="wh-measures">
          {measures.map(row => <Meter key={row.key} label={t(`projectCockpit.intelligence.${row.key}`)} value={row.value} />)}
        </div>
      </section>
    </div>
  );
}

function Assets({ projectId, data }: { projectId: string; data: ProjectCockpitData }) {
  const { t } = useTranslation();
  const [availablePaths, setAvailablePaths] = useState<Set<string> | null>(null);
  const [libraryRoot, setLibraryRoot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const totals = data.assets.reduce<Record<string, number>>((acc, row) => {
    acc[row.storage] = (acc[row.storage] ?? 0) + 1;
    return acc;
  }, {});
  const missing = availablePaths
    ? data.assets.filter(asset =>
        asset.storage === 'managed-file' && asset.path && !availablePaths.has(asset.path),
      )
    : [];
  const audit = async () => {
    const result = await window.electronAPI?.media.listLibraryFiles(projectId);
    if (!result) return;
    setLibraryRoot(result.root);
    setAvailablePaths(new Set(result.files.map(file => file.relPath)));
  };
  const relocate = async () => {
    setBusy(true);
    try {
      const result = await window.electronAPI?.media.relocateLibrary();
      if (!result || result.canceled) return;
      if (!result.ok) throw new Error(result.error || 'Relocation failed');
      toast.success(t('projectCockpit.assets.relocated').replace('{count}', String(result.copiedFiles ?? 0)));
      toast.info(t('projectCockpit.assets.previousRetained'));
      await audit();
    } catch (error) {
      console.error('Asset library relocation failed', error);
      toast.error(t('projectCockpit.assets.relocationError'));
    } finally {
      setBusy(false);
    }
  };
  const repair = async () => {
    if (!availablePaths) return;
    const repaired = await repairMissingManagedAssets(projectId, [...availablePaths]);
    toast.success(t(repaired === 1
      ? 'projectCockpit.assets.repairedOne'
      : 'projectCockpit.assets.repairedMany').replace('{count}', String(repaired)));
    await audit();
  };
  return (
    <div className="space-y-4">
      <AssetsLibrary projectId={projectId} />
      {window.electronAPI?.media.listLibraryFiles && (
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy} onClick={() => void audit()} className="h-btn">
              {t('projectCockpit.assets.audit')}
            </button>
            <button type="button" disabled={busy} onClick={() => void relocate()} className="h-btn">
              {t('projectCockpit.assets.relocate')}
            </button>
            {missing.length > 0 && (
              <button type="button" disabled={busy} onClick={() => void repair()} className="h-btn h-btn-1">
                {t(missing.length === 1
                  ? 'projectCockpit.assets.repairOne'
                  : 'projectCockpit.assets.repairMany').replace('{count}', String(missing.length))}
              </button>
            )}
            {libraryRoot && <span className="min-w-0 truncate text-xs text-text-dim">{libraryRoot}</span>}
          </div>
        </section>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t('projectCockpit.assets.embedded')} value={totals.indexeddb ?? 0} detail={t('projectCockpit.assets.embeddedDetail')} />
        <StatCard label={t('projectCockpit.assets.managed')} value={totals['managed-file'] ?? 0} detail={t('projectCockpit.assets.managedDetail')} />
        <StatCard label={t('projectCockpit.assets.remote')} value={totals.remote ?? 0} detail={t('projectCockpit.assets.remoteDetail')} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <div className="grid min-w-[32rem] grid-cols-[1fr_140px_140px] gap-3 border-b border-border px-4 py-2 text-xs uppercase tracking-wide text-text-dim">
          <span>{t('projectCockpit.assets.asset')}</span><span>{t('projectCockpit.assets.storage')}</span><span>{t('projectCockpit.assets.status')}</span>
        </div>
        <div className="max-h-[55vh] divide-y divide-border overflow-auto">
          {data.assets.map(asset => (
            <div key={asset.id} className="grid min-w-[32rem] grid-cols-[1fr_140px_140px] gap-3 px-4 py-3 text-sm">
              <span className="truncate text-text-primary">{asset.label}</span>
              <span className="text-text-muted">{t(`projectCockpit.assets.storage.${asset.storage}`)}</span>
              <span className={
                (asset.path && availablePaths && !availablePaths.has(asset.path)) || asset.status === 'failed'
                  ? 'text-red-400'
                  : asset.status === 'pending' ? 'text-amber-400' : 'text-text-muted'
              }>
                {t(`projectCockpit.assets.status.${asset.path && availablePaths && !availablePaths.has(asset.path) ? 'missing' : asset.status}`)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ProjectCockpit({ projectId, onManageEngines, onEditProject }: ProjectCockpitProps) {
  const { t } = useTranslation();
  const { project } = useProject(projectId);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveCockpitTab(searchParams.get('panel'));
  const focusedBeatId = searchParams.get('beat');
  const { data, error, loading, retry } = useProjectCockpit(projectId);
  const selectTab = (tab: CockpitTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') next.delete('panel');
    else next.set('panel', tab);
    if (tab !== 'spine') next.delete('beat');
    setSearchParams(next);
  };
  const rememberBeat = (beatId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('panel', 'spine');
    next.set('beat', beatId);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!data || activeTab !== 'spine' || !focusedBeatId) return;
    if (data.spine.some(row => row.beatId === focusedBeatId)) return;
    const next = new URLSearchParams(searchParams);
    next.delete('beat');
    setSearchParams(next, { replace: true });
  }, [activeTab, data, focusedBeatId, searchParams, setSearchParams]);

  if (loading) {
    return <div className="flex min-h-[24rem] items-center justify-center"><Loader2 className="animate-spin text-accent-gold" /></div>;
  }
  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-8 text-center">
        <AlertTriangle className="mx-auto text-red-400" />
        <p className="mt-3 text-sm text-text-muted">{t('projectCockpit.loadError')}</p>
        <button type="button" onClick={retry} className="h-btn h-btn-1 mt-4">{t('projectCockpit.retry')}</button>
      </div>
    );
  }

  return (
    <div className="wh-cockpit">
      <header className="wh-cockpit-head">
        <div className="min-w-0">
          <h2>{project?.title}</h2>
          <BookFacts projectId={projectId} data={data} onReview={() => selectTab('health')} />
        </div>
        <div className="wh-cockpit-acts">
          <button type="button" className="h-btn h-btn-0" onClick={onManageEngines}><Settings2 size={15} aria-hidden="true" />{t('project.manageEngines')}</button>
          <button type="button" className="h-btn" onClick={onEditProject}><Pencil size={14} aria-hidden="true" />{t('project.edit.action')}</button>
        </div>
      </header>
      <CockpitNavigation activeTab={activeTab} onSelect={selectTab} />
      <section
        id="cockpit-active-panel"
        className={activeTab === 'overview' || activeTab === 'lab' ? undefined : 'wh-cockpit-panel'}
        aria-label={t(COCKPIT_TAB_LABEL_KEYS[activeTab])}
      >
        {activeTab === 'overview' && (
          <ProjectFront
            projectId={projectId}
            data={data}
            onReview={() => selectTab('health')}
            onManage={onManageEngines}
            onDevelop={() => selectTab('lab')}
            onOrganize={() => selectTab('entities')}
          />
        )}
        {activeTab === 'health' && (
          <Health
            projectId={projectId}
            data={data}
            onOpenWorkflows={() => selectTab('workflows')}
            onRefreshIntegrity={retry}
          />
        )}
        {activeTab === 'entities' && <EntityHub projectId={projectId} data={data} />}
        {activeTab === 'lab' && <CreativeDevelopmentLab projectId={projectId} entities={data.entities} />}
        {activeTab === 'spine' && (
          <NarrativeSpine
            projectId={projectId}
            data={data}
            focusedBeatId={focusedBeatId}
            onRememberBeat={rememberBeat}
          />
        )}
        {activeTab === 'intelligence' && <Intelligence data={data} />}
        {activeTab === 'assets' && <Assets projectId={projectId} data={data} />}
        {isCockpitToolTab(activeTab) && (
          <ProjectToolsPanel projectId={projectId} view={activeTab} />
        )}
      </section>
    </div>
  );
}
