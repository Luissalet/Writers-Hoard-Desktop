import { useState, useMemo } from 'react';
import { Sprout, Plus, Trash2, Target, ArrowRight, ArrowLeft } from 'lucide-react';
import EmptyState from '@/components/common/EmptyState';
import { useTranslation } from '@/i18n/useTranslation';
import type { EngineComponentProps } from '@/engines/_types';
import { EngineSpinner, ConfirmDialog, LinkSelect, useDeepLinkParam, useDebouncedField } from '@/engines/_shared';
import { useSeeds, usePayoffs, useAllPayoffs } from '../hooks';
import type { Seed, Payoff, SeedKind, SeedStatus } from '../types';
import {
  AUTHORED_SEED_STATUSES,
  DERIVED_SEED_STATUSES,
  SEED_KIND_CONFIG,
  SEED_STATUS_CONFIG,
  computeSeedStatus,
} from '../types';
import { buildQuickPayoff } from '../quickPayoff';
import { createPayoff } from '../operations';
import { generateId } from '@/utils/idGenerator';
import AnnotationSurface from '@/engines/annotations/components/AnnotationSurface';
import { useTextareaSelectionAnchor } from '@/engines/_shared/anchoring';
import { useProject } from '@/hooks/useProjects';
import { useWritings } from '@/engines/writings/hooks';
import { useScenes } from '@/engines/dialog-scene/hooks';
import { useAllProjectBeats } from '@/engines/outline/hooks';
import { getSeedsCopy } from '../copy';
import SourceLinks, { type SeedSourceCatalog } from './SourceLinks';

// ---------------------------------------------------------------------------
// SeedsEngine
// ---------------------------------------------------------------------------

export default function SeedsEngine({ projectId }: EngineComponentProps) {
  const { t, locale } = useTranslation();
  const copy = getSeedsCopy(locale);
  const { items: seeds, loading: seedsLoading, addItem: addSeed, editItem: editSeed, removeItem: removeSeed } = useSeeds(projectId);
  const { items: allPayoffs, loading: payoffsLoading, refresh: refreshAllPayoffs } = useAllPayoffs(projectId);
  const [activeSeedId, setActiveSeedId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [filterKind, setFilterKind] = useState<SeedKind | ''>('');
  const [filterStatus, setFilterStatus] = useState<SeedStatus | ''>('');
  const [pendingDeleteSeedId, setPendingDeleteSeedId] = useState<string | null>(null);

  // Deep link: `/project/:id/seeds?seed=<id>` — the URL the anchor adapter has
  // always emitted for backlinks and Cmd+K hits, and that nothing ever read.
  // Render-adjust, so going Back to the dashboard isn't instantly undone.
  const deepLinkedSeedId = useDeepLinkParam('seed');
  const [appliedDeepLink, setAppliedDeepLink] = useState<string | null>(null);
  if (deepLinkedSeedId && deepLinkedSeedId !== appliedDeepLink && seeds.some((s) => s.id === deepLinkedSeedId)) {
    setAppliedDeepLink(deepLinkedSeedId);
    setActiveSeedId(deepLinkedSeedId);
  }

  const payoffsBySeed = useMemo(() => {
    const map = new Map<string, Payoff[]>();
    for (const p of allPayoffs) {
      if (!map.has(p.seedId)) map.set(p.seedId, []);
      map.get(p.seedId)!.push(p);
    }
    return map;
  }, [allPayoffs]);

  const filteredSeeds = useMemo(() => {
    return seeds.filter((s) => {
      const status = computeSeedStatus(s, payoffsBySeed.get(s.id) ?? []);
      if (filterKind && s.kind !== filterKind) return false;
      if (filterStatus && status !== filterStatus) return false;
      return true;
    });
  }, [seeds, payoffsBySeed, filterKind, filterStatus]);

  if (seedsLoading || payoffsLoading) return <EngineSpinner />;

  if (activeSeedId) {
    const seed = seeds.find((s) => s.id === activeSeedId);
    if (seed) {
      return (
        <SeedDetail
          key={seed.id}
          seed={seed}
          projectId={projectId}
          onBack={() => setActiveSeedId(null)}
          onUpdate={(changes) => editSeed(seed.id, changes)}
          onDelete={async () => {
            await removeSeed(seed.id);
            await refreshAllPayoffs();
            setActiveSeedId(null);
          }}
          onPayoffsChanged={refreshAllPayoffs}
        />
      );
    }
  }

  // --- Dashboard totals ---
  const totalSeeds = seeds.length;
  // Counted through computeSeedStatus so the KPIs, the cards and the filter can
  // never disagree again — they all share one definition of every status. (A
  // cut seed that once had a payoff reads "cut" on its card, so it must not
  // also be counted as paid here.)
  const paidCount = seeds.filter(
    (s) => computeSeedStatus(s, payoffsBySeed.get(s.id) ?? []) === 'paid',
  ).length;
  const orphanCount = seeds.filter(
    (s) => computeSeedStatus(s, payoffsBySeed.get(s.id) ?? []) === 'orphaned',
  ).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-base font-serif font-semibold text-text-primary flex items-center gap-2">
          <Sprout size={15} className="text-accent-gold" />
          {t('seeds.title')}
        </h2>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-accent-gold/10 text-accent-gold rounded-lg hover:bg-accent-gold/20 transition"
        >
          <Plus size={14} />
          {t('seeds.newSeed')}
        </button>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-3 gap-2">
        <StatCard label={t('seeds.stats.total')} value={totalSeeds} color="text-accent-gold" />
        <StatCard label={t('seeds.stats.paid')} value={paidCount} color="text-green-400" />
        <StatCard label={t('seeds.stats.orphans')} value={orphanCount} color="text-amber-400" />
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <select
          aria-label={t('seeds.filter.allKinds')}
          value={filterKind}
          onChange={(e) => setFilterKind(e.target.value as SeedKind | '')}
          className="px-2.5 py-1.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition cursor-pointer"
        >
          <option value="">{t('seeds.filter.allKinds')}</option>
          {(Object.entries(SEED_KIND_CONFIG) as [SeedKind, { labelKey: string }][]).map(([k, v]) => (
            <option key={k} value={k}>{t(v.labelKey)}</option>
          ))}
        </select>
        <select
          aria-label={t('seeds.filter.allStatuses')}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as SeedStatus | '')}
          className="px-2.5 py-1.5 bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition cursor-pointer"
        >
          <option value="">{t('seeds.filter.allStatuses')}</option>
          {DERIVED_SEED_STATUSES.map((k) => (
            <option key={k} value={k}>{t(SEED_STATUS_CONFIG[k].labelKey)}</option>
          ))}
        </select>
        {(filterKind || filterStatus) && <button type="button" onClick={() => { setFilterKind(''); setFilterStatus(''); }} className="rounded px-2 py-1 text-accent-gold hover:bg-elevated focus-visible:outline-2 focus-visible:outline-accent-gold">{copy.reset}</button>}
      </div>

      {showNew && (
        <NewSeedForm
          projectId={projectId}
          onCreate={async (seed) => {
            await addSeed(seed);
            setShowNew(false);
            setActiveSeedId(seed.id);
          }}
          onCancel={() => setShowNew(false)}
        />
      )}

      {filteredSeeds.length === 0 ? (
        // Two different situations behind one blank list, and only one of them
        // is a first run. A filter that matched nothing is a filtering result —
        // offering "plant a seed" there would answer a question nobody asked.
        seeds.length === 0 ? (
          <EmptyState
            icon={<Sprout size={40} className="text-accent-gold" />}
            title={t('seeds.empty.title')}
            message={t('seeds.empty.message')}
            action={{ label: t('seeds.newSeed'), onClick: () => setShowNew(true) }}
          />
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-text-dim">
            <Sprout size={36} className="mb-3 opacity-40" aria-hidden="true" />
            <p className="text-sm">{t('seeds.noResults')}</p>
            <button type="button" onClick={() => { setFilterKind(''); setFilterStatus(''); }} className="mt-3 rounded-lg border border-border px-3 py-2 text-sm text-accent-gold hover:bg-elevated focus-visible:outline-2 focus-visible:outline-accent-gold">{copy.reset}</button>
          </div>
        )
      ) : (
        <div className="space-y-2">
          {filteredSeeds.map((seed) => (
            <SeedCard
              key={seed.id}
              seed={seed}
              projectId={projectId}
              payoffs={payoffsBySeed.get(seed.id) ?? []}
              onOpen={() => setActiveSeedId(seed.id)}
              onDelete={() => setPendingDeleteSeedId(seed.id)}
              onPaidOff={async (payoff) => {
                await createPayoff(payoff);
                // The card reads its status back through `computeSeedStatus`,
                // so the fresh payoff list is the whole update: no seed row is
                // touched, and none should be.
                await refreshAllPayoffs();
              }}
            />
          ))}
        </div>
      )}

      <Debts seeds={filteredSeeds} payoffsBySeed={payoffsBySeed} total={totalSeeds} paid={paidCount} onOpen={setActiveSeedId} />

      <ConfirmDialog
        open={pendingDeleteSeedId !== null}
        destructive
        message={t('seeds.confirmDelete')}
        onConfirm={async () => {
          if (!pendingDeleteSeedId) return;
          const id = pendingDeleteSeedId;
          setPendingDeleteSeedId(null);
          await removeSeed(id);
          await refreshAllPayoffs();
        }}
        onCancel={() => setPendingDeleteSeedId(null)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Debts: each seed over the length of the story, from where it is planted to
// where it is paid. One nobody has paid runs on to the end.
// ---------------------------------------------------------------------------

function Debts({ seeds, payoffsBySeed, total, paid, onOpen }: { seeds: Seed[]; payoffsBySeed: Map<string, Payoff[]>; total: number; paid: number; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const at = (value: number) => Math.min(100, Math.max(0, value));
  const placed = seeds.filter((seed) => seed.plantedAt !== undefined).sort((a, b) => a.plantedAt! - b.plantedAt!);
  if (!placed.length) return null;
  return (
    <section aria-label={t('seeds.debts')} className="border border-border rounded-xl bg-surface/50 p-4 space-y-3" data-testid="seed-debts">
      <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-semibold text-text-primary">
        {t('seeds.debts')}
        <span className="text-xs font-normal text-text-dim">{t('seeds.debt').replace('{total}', String(total)).replace('{paid}', String(paid))}</span>
      </h3>
      <div className="space-y-1">
        {placed.map((seed) => {
          const payoffs = payoffsBySeed.get(seed.id) ?? [], status = computeSeedStatus(seed, payoffs), color = seed.color ?? SEED_KIND_CONFIG[seed.kind].color;
          const from = at(seed.plantedAt!), ends = payoffs.flatMap((payoff) => payoff.paidAt === undefined ? [] : [at(payoff.paidAt)]);
          // A payoff set before its seed is drawn back to it: it is the order that is wrong.
          const open = status === 'orphaned', left = Math.min(from, ...ends), right = open ? 100 : Math.max(from, ...ends);
          return (
            <button key={seed.id} type="button" onClick={() => onOpen(seed.id)} data-testid="seed-debt" data-status={status}
              title={`${seed.title} · ${[from, ...ends].map((value) => `${value}%`).join(' → ')} · ${t(SEED_STATUS_CONFIG[status].labelKey)}`}
              className="grid w-full grid-cols-1 items-center gap-x-4 rounded-lg px-2 py-1.5 text-left transition hover:bg-elevated sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
              <span className={`truncate text-xs ${open ? 'text-text-primary' : 'text-text-muted'}`}>{seed.title}</span>
              <span className="relative mx-1.5 block h-7">
                <span className="absolute inset-x-0 top-2 h-px bg-border" />
                <span className={`absolute top-[7px] ${open ? 'border-t-2 border-dashed border-amber-400/70' : 'h-[3px] rounded-full bg-green-400/60'}`} style={{ left: `${left}%`, width: `${right - left}%` }} />
                <span className="absolute top-1 -ml-1 h-2.5 w-2.5 rounded-full" style={{ left: `${from}%`, backgroundColor: color }} />
                {ends.map((value, index) => <span key={index} className="absolute top-1 -ml-1 h-2.5 w-2.5 rounded-sm bg-green-400" style={{ left: `${value}%` }} />)}
                {[from, ...ends].map((value, index) => <span key={`n${index}`} className="absolute top-4 -translate-x-1/2 text-[10px] leading-3 tabular-nums text-text-dim" style={{ left: `${value}%` }}>{value}%</span>)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// StatCard
// ---------------------------------------------------------------------------

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="border border-border rounded-xl bg-surface/50 p-3 text-center">
      <div className={`text-2xl font-serif font-semibold ${color}`}>{value}</div>
      <div className="text-[11px] text-text-dim uppercase tracking-wide">{label}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SeedCard
// ---------------------------------------------------------------------------

function SeedCard({
  seed,
  projectId,
  payoffs,
  onOpen,
  onDelete,
  onPaidOff,
}: {
  seed: Seed;
  projectId: string;
  payoffs: Payoff[];
  onOpen: () => void;
  onDelete: () => void;
  onPaidOff: (payoff: Payoff) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const status = computeSeedStatus(seed, payoffs);
  const kindCfg = SEED_KIND_CONFIG[seed.kind];
  const statusCfg = SEED_STATUS_CONFIG[status];
  return (
    <div className="group border border-border rounded-xl bg-elevated/40 hover:border-accent-gold/40 transition overflow-hidden">
      <div className="flex items-stretch">
        <div className="w-1" style={{ backgroundColor: seed.color ?? kindCfg.color }} />
        <button onClick={onOpen} className="flex-1 min-w-0 text-left p-3 space-y-1">
          <div className="flex items-center gap-2">
            <span
              className="text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold tracking-wide"
              style={{ backgroundColor: `${kindCfg.color}20`, color: kindCfg.color }}
            >
              {t(kindCfg.labelKey)}
            </span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded ${statusCfg.color}`}>
              {t(statusCfg.labelKey)}
            </span>
            {seed.plantedAt !== undefined && (
              <span className="text-[10px] text-text-dim">@ {seed.plantedAt}%</span>
            )}
            <h3 className="text-sm font-semibold text-text-primary truncate flex-1">{seed.title}</h3>
          </div>
          {seed.description && <p className="text-xs text-text-dim line-clamp-2">{seed.description}</p>}
          {payoffs.length > 0 && (
            <div className="flex items-center gap-1 text-[11px] text-green-400">
              <Target size={10} />
              <span>
                {t(payoffs.length === 1 ? 'seeds.payoffCountOne' : 'seeds.payoffCount').replace(
                  '{count}',
                  payoffs.length.toLocaleString(),
                )}
              </span>
            </div>
          )}
        </button>
        {/* The one action the orphan badge is asking for, so it stays lit
            rather than waiting for a hover the way Delete does. */}
        {status === 'orphaned' && (
          <button
            onClick={() => setPicking((open) => !open)}
            className={`flex items-center gap-1 px-2.5 text-[11px] whitespace-nowrap transition ${
              picking ? 'bg-green-500/20 text-green-400' : 'text-green-400/70 hover:bg-green-500/10 hover:text-green-400'
            }`}
          >
            <Target size={11} />
            {t('seeds.payoff.markPaid')}
          </button>
        )}
        <button
          onClick={onDelete}
          className="px-2 text-text-dim opacity-0 group-hover:opacity-100 hover:text-danger hover:bg-danger/10 transition"
          title={t('common.delete')}
        >
          <Trash2 size={13} />
        </button>
      </div>
      {picking && (
        <PayoffTargetPicker
          seed={seed}
          projectId={projectId}
          onCancel={() => setPicking(false)}
          onCreate={async (payoff) => {
            await onPaidOff(payoff);
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PayoffTargetPicker
// ---------------------------------------------------------------------------

/**
 * «Esto se paga en el capítulo 7», dicho en un paso.
 *
 * Se monta sólo al abrir el desplegable, y por eso carga aquí sus propias
 * listas en vez de recibirlas del panel: `getWritings` trae el HTML completo
 * de cada capítulo, y el listado de semillas no debe pagar una novela entera
 * por un menú que casi nadie abre en una visita dada.
 *
 * La escena sólo se ofrece si el proyecto tiene encendido el motor de guion:
 * las filas de `scenes` sobreviven a apagarlo, y enlazar un pago a una escena
 * que su autor ya no puede abrir es exactamente el enlace muerto que el
 * corrector existe para cazar.
 */
function PayoffTargetPicker({
  seed,
  projectId,
  onCancel,
  onCreate,
}: {
  seed: Seed;
  projectId: string;
  onCancel: () => void;
  onCreate: (payoff: Payoff) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { project, loading: projectLoading } = useProject(projectId);
  const { writings, loading: writingsLoading } = useWritings(projectId);
  const { items: scenes, loading: scenesLoading } = useScenes(projectId);
  const [writingId, setWritingId] = useState('');
  const [sceneId, setSceneId] = useState('');

  const writingOptions = useMemo(
    () => writings.map((w) => ({ id: w.id, label: w.title })),
    [writings],
  );
  const sceneOptions = useMemo(
    () =>
      project?.enabledEngines.includes('dialog-scene')
        ? scenes.map((sc) => ({
            id: sc.id,
            label: `${sc.sceneNumber ? `#${sc.sceneNumber} ` : ''}${sc.title}`,
          }))
        : [],
    [project, scenes],
  );

  const loading = projectLoading || writingsLoading || scenesLoading;
  const nothingToPointAt = !loading && writingOptions.length === 0 && sceneOptions.length === 0;

  const handleCreate = async () => {
    const payoff = buildQuickPayoff({
      seed,
      writingId,
      sceneId,
      writings: writingOptions,
      scenes: sceneOptions,
      titleTemplate: t('seeds.payoff.markPaid.title'),
      id: generateId('payoff'),
      now: Date.now(),
    });
    if (!payoff) return;
    await onCreate(payoff);
  };

  return (
    <div className="border-t border-border bg-surface/50 p-3 space-y-2">
      <p className="text-xs text-text-dim">{t('seeds.payoff.markPaid.hint')}</p>
      {loading && <p className="text-xs text-text-dim">{t('common.loading')}</p>}
      {nothingToPointAt && <p className="text-xs text-text-dim">{t('seeds.payoff.markPaid.empty')}</p>}
      <LinkSelect
        label={t('seeds.linkedWriting')}
        value={writingId}
        onChange={(v) => setWritingId(v)}
        options={writingOptions}
      />
      <LinkSelect
        label={t('seeds.linkedScene')}
        value={sceneId}
        onChange={(v) => setSceneId(v)}
        options={sceneOptions}
      />
      <div className="flex items-center justify-end gap-2 pt-1">
        <button onClick={onCancel} className="px-3 py-1.5 text-xs text-text-dim hover:text-text-primary transition">
          {t('common.cancel')}
        </button>
        <button
          onClick={handleCreate}
          disabled={!writingId && !sceneId}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-green-500/10 text-green-400 rounded-lg hover:bg-green-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <Target size={12} />
          {t('seeds.payoffs.add')}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// NewSeedForm
// ---------------------------------------------------------------------------

function NewSeedForm({
  projectId,
  onCreate,
  onCancel,
}: {
  projectId: string;
  onCreate: (seed: Seed) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<SeedKind>('foreshadow');

  const handleSubmit = async () => {
    if (!title.trim()) return;
    const now = Date.now();
    const seed: Seed = {
      id: generateId('seed'),
      projectId,
      title: title.trim(),
      description: '',
      kind,
      status: 'planted',
      tags: [],
      createdAt: now,
      updatedAt: now,
    };
    await onCreate(seed);
  };

  return (
    <div className="border border-accent-gold/40 rounded-xl bg-surface/60 p-4 space-y-3">
      <h3 className="text-sm font-serif font-semibold text-accent-gold">{t('seeds.newSeed')}</h3>
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t('seeds.titlePlaceholder')}
        className="w-full px-3 py-1.5 text-sm bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
      />
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
        {(Object.entries(SEED_KIND_CONFIG) as [SeedKind, { labelKey: string; description: string; color: string }][]).map(([k, v]) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={`rounded-lg border-2 p-2 text-left transition ${
              kind === k ? 'border-accent-gold bg-accent-gold/10' : 'border-border bg-elevated hover:border-accent-gold/40'
            }`}
          >
            <div className="text-xs font-semibold" style={{ color: v.color }}>{t(v.labelKey)}</div>
            <div className="text-[10px] text-text-dim mt-0.5 line-clamp-2">{v.description}</div>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-end gap-2 pt-1">
        <button onClick={onCancel} className="px-3 py-1.5 text-xs text-text-dim hover:text-text-primary transition">
          {t('common.cancel')}
        </button>
        <button
          onClick={handleSubmit}
          disabled={!title.trim()}
          className="px-3 py-1.5 text-xs bg-accent-gold text-bg rounded-lg hover:bg-accent-gold/90 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          {t('common.create')}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SeedDetail — shows seed + its payoffs
// ---------------------------------------------------------------------------

function SeedDetail({
  seed,
  projectId,
  onBack,
  onUpdate,
  onDelete,
  onPayoffsChanged,
}: {
  seed: Seed;
  projectId: string;
  onBack: () => void;
  onUpdate: (changes: Partial<Seed>) => Promise<void>;
  onDelete: () => Promise<void>;
  onPayoffsChanged: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { project } = useProject(projectId);
  const { items: payoffs, addItem: addPayoff, editItem: editPayoff, removeItem: removePayoff } = usePayoffs(seed.id);
  const kindCfg = SEED_KIND_CONFIG[seed.kind];
  const [pendingDeleteSeed, setPendingDeleteSeed] = useState(false);
  const [pendingDeletePayoffId, setPendingDeletePayoffId] = useState<string | null>(null);
  // Text-range anchoring for the description — selection in the textarea
  // stages a pendingAnchor which AnnotationSurface consumes to open the
  // composer pre-seeded with that range.
  const { pendingAnchor, consumePendingAnchor, bindProps } =
    useTextareaSelectionAnchor(seed.description ?? '');

  const handleField = <K extends keyof Seed>(key: K) => (value: Seed[K]) =>
    onUpdate({ [key]: value, updatedAt: Date.now() } as Partial<Seed>);

  // Buffered — one Dexie write plus a full refresh per keystroke used to make
  // the description swallow characters as you typed.
  // The three cross-engine links declared in types.ts that never had any UI —
  // a seed could not point at the chapter, beat or scene it was planted in.
  const { writings } = useWritings(projectId);
  const { items: scenes } = useScenes(projectId);
  const { items: outlineBeats } = useAllProjectBeats(projectId);

  const titleField = useDebouncedField(seed.title, handleField('title'));
  const descriptionField = useDebouncedField(seed.description ?? '', handleField('description'));
  const locationField = useDebouncedField(seed.locationLabel ?? '', handleField('locationLabel'));
  const sourceCatalog: SeedSourceCatalog = { writings, scenes, outlineBeats, enabledEngines: project?.enabledEngines ?? [] };
  const flushDraft = async () => (await Promise.all([titleField.flush(), descriptionField.flush(), locationField.flush()])).every(Boolean);

  const handleAddPayoff = async () => {
    const now = Date.now();
    const payoff: Payoff = {
      id: generateId('payoff'),
      seedId: seed.id,
      projectId,
      title: t('seeds.payoff.newTitle'),
      description: '',
      strength: 3,
      createdAt: now,
      updatedAt: now,
    };
    await addPayoff(payoff);
    await onPayoffsChanged();
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2 flex-1 min-w-0">
          <button
            onClick={onBack}
            className="p-1.5 rounded-lg text-text-dim hover:bg-elevated hover:text-text-primary transition"
            title={t('common.back')}
          >
            <ArrowLeft size={16} />
          </button>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold tracking-wide"
                style={{ backgroundColor: `${kindCfg.color}20`, color: kindCfg.color }}
              >
                {t(kindCfg.labelKey)}
              </span>
            </div>
            <input
              value={titleField.value}
              onChange={(e) => titleField.onChange(e.target.value)}
              onBlur={titleField.onBlur}
              placeholder={t('seeds.titlePlaceholder')}
              className="w-full bg-transparent text-lg font-serif font-semibold text-text-primary outline-none border-b border-transparent focus:border-accent-gold transition"
            />
          </div>
        </div>
        <button
          onClick={() => setPendingDeleteSeed(true)}
          className="p-1.5 rounded-lg text-text-dim hover:text-danger hover:bg-danger/10 transition"
          title={t('common.delete')}
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Seed editor */}
      <div className="border border-border rounded-xl bg-surface/50 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-xs text-text-dim">{t('seeds.kind')}</span>
            <select
              value={seed.kind}
              onChange={(e) => handleField('kind')(e.target.value as SeedKind)}
              className="w-full px-3 py-1.5 text-sm bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
            >
              {(Object.entries(SEED_KIND_CONFIG) as [SeedKind, { labelKey: string }][]).map(([k, v]) => (
                <option key={k} value={k}>{t(v.labelKey)}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-text-dim">{t('seeds.status')}</span>
            {/* Only 'cut' vs 'planted' is ever read back: 'paid' and 'orphaned'
                are derived from the payoff table, so offering them here wrote a
                value nothing would honour. */}
            <select
              value={seed.status === 'cut' ? 'cut' : 'planted'}
              onChange={(e) => handleField('status')(e.target.value as SeedStatus)}
              className="w-full px-3 py-1.5 text-sm bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
            >
              {AUTHORED_SEED_STATUSES.map((k) => (
                <option key={k} value={k}>{t(SEED_STATUS_CONFIG[k].labelKey)}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-text-dim">{t('seeds.plantedAt')}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={seed.plantedAt ?? ''}
              onChange={(e) => handleField('plantedAt')(e.target.value === '' ? undefined : Number(e.target.value))}
              placeholder="0-100"
              className="w-full px-3 py-1.5 text-sm bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
            />
          </label>
        </div>

        <label className="space-y-1 block">
          <span className="text-xs text-text-dim">{t('seeds.description')}</span>
          <textarea
            value={descriptionField.value}
            onChange={(e) => descriptionField.onChange(e.target.value)}
            onBlur={descriptionField.onBlur}
            rows={3}
            placeholder={t('seeds.descriptionPlaceholder')}
            className="w-full px-3 py-2 text-sm bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition resize-none"
            {...bindProps}
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-xs text-text-dim">{t('seeds.locationLabel')}</span>
          <input
            value={locationField.value}
            onChange={(e) => locationField.onChange(e.target.value)}
              onBlur={locationField.onBlur}
            placeholder={t('seeds.locationPlaceholder')}
            className="w-full px-3 py-1.5 text-sm bg-elevated border border-border rounded-lg text-text-primary outline-none focus:border-accent-gold transition"
          />
        </label>

        <LinkSelect
          label={t('seeds.linkedWriting')}
          value={seed.linkedWritingId ?? ''}
          onChange={(v) => handleField('linkedWritingId')(v || undefined)}
          options={writings.map((w) => ({ id: w.id, label: w.title }))}
        />
        <LinkSelect
          label={t('seeds.linkedBeat')}
          value={seed.linkedBeatId ?? ''}
          onChange={(v) => handleField('linkedBeatId')(v || undefined)}
          options={outlineBeats.map((b) => ({ id: b.id, label: b.title }))}
        />
        <LinkSelect
          label={t('seeds.linkedScene')}
          value={seed.linkedSceneId ?? ''}
          onChange={(v) => handleField('linkedSceneId')(v || undefined)}
          options={scenes.map((sc) => ({
            id: sc.id,
            label: `${sc.sceneNumber ? `#${sc.sceneNumber} ` : ''}${sc.title}`,
          }))}
        />
      </div>

      <SourceLinks row={seed} catalog={sourceCatalog} kind="planting" beforeNavigate={flushDraft} />

      {/* Payoffs */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-serif font-semibold text-text-primary flex items-center gap-2">
            <Target size={13} className="text-green-400" />
            {t('seeds.payoffs.title')}
          </h3>
          <button
            onClick={handleAddPayoff}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-green-500/10 text-green-400 rounded-lg hover:bg-green-500/20 transition"
          >
            <Plus size={12} />
            {t('seeds.payoffs.add')}
          </button>
        </div>
        {payoffs.length === 0 ? (
          <p className="text-xs text-text-dim text-center py-6">{t('seeds.payoffs.empty')}</p>
        ) : (
          <div className="space-y-2 pl-4 border-l-2 border-green-500/30">
            {payoffs.map((p) => (
              <PayoffCard
                key={p.id}
                payoff={p}
                onUpdate={async (changes) => {
                  await editPayoff(p.id, changes);
                  await onPayoffsChanged();
                }}
                onDelete={() => setPendingDeletePayoffId(p.id)}
                writings={writings}
                scenes={scenes}
                outlineBeats={outlineBeats}
                sourceCatalog={sourceCatalog}
              />
            ))}
          </div>
        )}
      </div>

      {/* Annotation surface — margin notes + backlinks. Text-range anchors
          flow in from the description textarea via `pendingAnchor`. */}
      <div className="pt-2 border-t border-border">
        <AnnotationSurface
          projectId={projectId}
          engineId="seeds"
          entityId={seed.id}
          layout="stack"
          pendingAnchor={pendingAnchor}
          onPendingAnchorConsumed={consumePendingAnchor}
        />
      </div>

      <ConfirmDialog
        open={pendingDeleteSeed}
        destructive
        message={t('seeds.confirmDelete')}
        onConfirm={async () => {
          setPendingDeleteSeed(false);
          await onDelete();
        }}
        onCancel={() => setPendingDeleteSeed(false)}
      />

      <ConfirmDialog
        open={pendingDeletePayoffId !== null}
        destructive
        message={t('seeds.payoff.confirmDelete')}
        onConfirm={async () => {
          if (!pendingDeletePayoffId) return;
          const id = pendingDeletePayoffId;
          setPendingDeletePayoffId(null);
          await removePayoff(id);
          await onPayoffsChanged();
        }}
        onCancel={() => setPendingDeletePayoffId(null)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// PayoffCard
// ---------------------------------------------------------------------------

/**
 * El pago recibe los mismos tres enlaces que la semilla.
 *
 * `Payoff.linkedWritingId` / `linkedBeatId` / `linkedSceneId` estaban
 * declarados en `types.ts` desde el principio y **ningún componente los
 * escribía ni los leía**: la semilla tenía sus tres desplegables y el pago sólo
 * una «ubicación» de texto libre. Y es en el pago donde más falta hacen — la
 * pregunta que uno se hace revisando es «¿dónde se paga esto?», y contestarla
 * con una cadena escrita a mano no permite saltar allí ni saber si esa escena
 * sigue existiendo.
 */
function PayoffCard({
  payoff,
  onUpdate,
  onDelete,
  writings,
  scenes,
  outlineBeats,
  sourceCatalog,
}: {
  payoff: Payoff;
  onUpdate: (changes: Partial<Payoff>) => Promise<void>;
  onDelete: () => void;
  writings: { id: string; title: string }[];
  scenes: { id: string; title: string; sceneNumber?: number }[];
  outlineBeats: { id: string; title: string }[];
  sourceCatalog: SeedSourceCatalog;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const handleField = <K extends keyof Payoff>(key: K) => (value: Payoff[K]) =>
    onUpdate({ [key]: value, updatedAt: Date.now() } as Partial<Payoff>);

  const titleField = useDebouncedField(payoff.title, handleField('title'));
  const descriptionField = useDebouncedField(payoff.description ?? '', handleField('description'));
  const locationField = useDebouncedField(payoff.locationLabel ?? '', handleField('locationLabel'));

  return (
    <div className="group border border-border rounded-lg bg-elevated/40 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <ArrowRight size={12} className="text-green-400 flex-shrink-0" />
        <input
          value={titleField.value}
          onChange={(e) => titleField.onChange(e.target.value)}
              onBlur={titleField.onBlur}
          className="flex-1 bg-transparent text-sm text-text-primary outline-none border-b border-transparent focus:border-green-400 transition"
        />
        <button
          onClick={() => setExpanded((e) => !e)}
          className="text-[11px] text-text-dim hover:text-text-primary px-1.5 py-0.5 rounded transition"
        >
          {expanded ? t('common.less') : t('common.more')}
        </button>
        <button
          onClick={onDelete}
          className="p-1 rounded text-text-dim opacity-0 group-hover:opacity-100 hover:text-danger hover:bg-danger/10 transition"
          title={t('common.delete')}
        >
          <Trash2 size={11} />
        </button>
      </div>
      <SourceLinks row={payoff} catalog={sourceCatalog} kind="payoff" beforeNavigate={async () => (await Promise.all([titleField.flush(), descriptionField.flush(), locationField.flush()])).every(Boolean)} />
      {expanded && (
        <div className="space-y-2 pl-5">
          <textarea
            value={descriptionField.value}
            onChange={(e) => descriptionField.onChange(e.target.value)}
            onBlur={descriptionField.onBlur}
            rows={3}
            placeholder={t('seeds.payoff.descriptionPlaceholder')}
            className="w-full px-2 py-1.5 text-xs bg-elevated border border-border rounded text-text-primary outline-none focus:border-green-400 transition resize-none"
          />
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-1 text-[11px] text-text-dim">
              <span>{t('seeds.payoff.strength')}</span>
              <select
                value={payoff.strength}
                onChange={(e) => handleField('strength')(Number(e.target.value) as Payoff['strength'])}
                className="text-xs bg-elevated border border-border rounded px-1.5 py-0.5 text-text-primary outline-none focus:border-green-400 cursor-pointer"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{'⭐'.repeat(n)}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-[11px] text-text-dim">
              <span>@ %</span>
              <input
                type="number"
                min={0}
                max={100}
                value={payoff.paidAt ?? ''}
                onChange={(e) => handleField('paidAt')(e.target.value === '' ? undefined : Number(e.target.value))}
                className="w-16 px-1.5 py-0.5 text-xs bg-elevated border border-border rounded text-text-primary outline-none focus:border-green-400 transition"
              />
            </label>
            <input
              value={locationField.value}
              onChange={(e) => locationField.onChange(e.target.value)}
              onBlur={locationField.onBlur}
              placeholder={t('seeds.locationPlaceholder')}
              className="flex-1 min-w-[140px] px-2 py-0.5 text-xs bg-elevated border border-border rounded text-text-primary outline-none focus:border-green-400 transition"
            />
          </div>

          <LinkSelect
            label={t('seeds.linkedWriting')}
            value={payoff.linkedWritingId ?? ''}
            onChange={(v) => handleField('linkedWritingId')(v || undefined)}
            options={writings.map((w) => ({ id: w.id, label: w.title }))}
          />
          <LinkSelect
            label={t('seeds.linkedBeat')}
            value={payoff.linkedBeatId ?? ''}
            onChange={(v) => handleField('linkedBeatId')(v || undefined)}
            options={outlineBeats.map((b) => ({ id: b.id, label: b.title }))}
          />
          <LinkSelect
            label={t('seeds.linkedScene')}
            value={payoff.linkedSceneId ?? ''}
            onChange={(v) => handleField('linkedSceneId')(v || undefined)}
            options={scenes.map((sc) => ({
              id: sc.id,
              label: `${sc.sceneNumber ? `#${sc.sceneNumber} ` : ''}${sc.title}`,
            }))}
          />
        </div>
      )}
    </div>
  );
}

// `LinkSelect` vivía aquí, como función local. Subió a `@/engines/_shared` el
// 2026-08-16, cuando dejó de ser cosa de un motor: character-arc y los pagos de
// este mismo motor tenían cinco campos de enlace declarados y sin interfaz, y
// cuatro copias de un desplegable divergen a la primera corrección.
