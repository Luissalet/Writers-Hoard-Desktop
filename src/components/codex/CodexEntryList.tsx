import { useWorldEraScope } from '@/services/worldEras/hooks';
import { projectCodexEntry, propertyDefinitions } from '@/engines/codex/properties';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { ArrowLeft, Ellipsis, Plus, Search, SlidersHorizontal, User, HelpCircle, Image as ImageIcon, Wand2, X, Eye, Users } from 'lucide-react';
import { db } from '@/db';
import { loadCodexAppearances, type CodexAppearance } from '@/services/projectIntelligence';
import type { CodexEntry, CodexEntryType, InspirationImage } from '@/types';
import Modal from '@/components/common/Modal';
import CodexEntryForm from './CodexEntryForm';
import { FIELD_LABEL_KEYS } from './fieldLabels';
import CharacterConnections from './CharacterConnections';
import CharacterVoice from '@/engines/writings/components/voice/CharacterVoice';
import CodexCardFaces from './CodexCardFaces';
import './codexPage.css';
import { useNavigate } from 'react-router-dom';
import { CardFields, CardName, CardText } from './CardProposals';
import { cardUri } from './cardUri';
import { ProposalBar } from '@/components/editor/proposals/ProposalMargin';
import { useReview } from '@/components/editor/proposals/useReview';
import { useEnginePane } from '@/engines/_shared/EnginePaneContext';
import { useLibraryGestures } from '@/services/familyGestures/useLibraryGestures';
import EmptyState from '@/components/common/EmptyState';
import { useTranslation } from '@/i18n/useTranslation';
import CodexReadContent from './CodexReadContent';
import { useStoryFaces } from './story/useStoryFaces';
import { ConfirmDialog, useDeepLinkParam } from '@/engines/_shared';
import { deleteWithDraftCleanup } from '@/hooks/localDraftStore';
import { codexDraftStore } from './codexDrafts';
import AnnotationSurface from '@/engines/annotations/components/AnnotationSurface';
import { SendToProsperoButton, ScheherazadeButtons } from '@/components/family/FamilyHandoff';
import { codexTypeIcons as typeIcons } from './codexTypeMeta';
import { searchEntries } from '@/services/codexReference/matcher';
import { isAliasField, readAliases } from '@/services/codexReference/aliases';
import { useProject } from '@/hooks/useProjects';
import CodexTemplateManager from './CodexTemplateManager';
import GuidedCardDialog from './GuidedCardDialog';
import CodexEntryExportDialog from './CodexEntryExportDialog';
import { templateFromEntry, type CodexTemplate } from '@/engines/codex/templates';
import { effectiveCodexTemplate, effectiveTemplatePresentation,selectableCodexTemplates, templateIsWithin, templatePath } from '@/engines/codex/templateHierarchy';
import {ProjectIcon} from '@/components/common/ProjectIcon';
import {templatePresentationCopy} from '@/engines/codex/templatePresentationCopy';
import { generateId } from '@/utils/idGenerator';
import CodexRevealControl from './CodexRevealControl';
import { isRevealed, matchesRevealFilter, type RevealFilter } from '@/engines/codex/reveal';
import { playerHiddenFields, playerSafeHtml, playerVisibleEntries } from '@/engines/codex/playerView';
import { revealCopy } from '@/engines/codex/revealCopy';

const InWorldMapLinks = lazy(() => import('@/engines/worldgen/inWorldMaps/InWorldMapLinks'));

interface CodexEntryListProps {
  projectId: string;
  entries: CodexEntry[];
  onAdd: (entry: CodexEntry) => Promise<void>;
  onEdit: (id: string, changes: Partial<CodexEntry>, base?: CodexEntry) => Promise<void>;
  onDelete: (id: string) => void | Promise<unknown>;
  focusEntryId?: string | null;
  /** What the engine puts at the start of the bar and inside «Más». */
  views?: ReactNode;
  more?: ReactNode;
}

/**
 * The images linked to ONE entry, read through the `*linkedEntryIds` multi-entry
 * index when the detail modal opens. Taking the whole gallery as a prop held the
 * Codex tab behind a spinner until every base64 payload in the project had been
 * deserialised, to show a handful of thumbnails for a single record.
 */
function LinkedImages({
  projectId,
  entryId,
  onOpen,
}: {
  projectId: string;
  entryId: string;
  onOpen: (src: string) => void;
}) {
  const { t } = useTranslation();
  const [images, setImages] = useState<InspirationImage[]>([]);
  useEffect(() => {
    const subscription = liveQuery(() =>
      db.inspirationImages.where('linkedEntryIds').equals(entryId).toArray(),
    ).subscribe({
      next: rows => setImages(rows.filter(row => row.projectId === projectId)),
      error: error => {
        console.error('Linked codex images could not be loaded', error);
        setImages([]);
      },
    });
    return () => subscription.unsubscribe();
  }, [projectId, entryId]);

  if (images.length === 0) return null;
  return (
    <div>
      <h4 className="flex items-center gap-2 text-sm font-semibold text-text-primary mb-3">
        <ImageIcon size={14} className="text-accent-gold" />
        {t('codex.gallery')} ({images.length})
      </h4>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
        {images.map(img => (
          <button
            key={img.id}
            onClick={() => onOpen(img.imageData)}
            className="aspect-square rounded-lg overflow-hidden border border-border hover:border-accent-gold/40 transition"
          >
            <img
              src={img.thumbnailData ?? img.imageData}
              alt=""
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

const fieldLabel = (key: string, t: (name: string) => string): string => {
  const known = FIELD_LABEL_KEYS[key];
  return known ? t(known) : key.replace(/([A-Z])/g, ' $1').replace(/^./, first => first.toUpperCase());
};

export default function CodexEntryList({ projectId, entries, onAdd, onEdit, onDelete, focusEntryId, views, more }: CodexEntryListProps) {
  const { t,locale } = useTranslation();
  const { project } = useProject(projectId);
  const navigate = useNavigate();
  const [showTemplates, setShowTemplates] = useState(false);
  const [templateSeed, setTemplateSeed] = useState<CodexTemplate | undefined>();
  const [formTemplate, setFormTemplate] = useState<CodexTemplate | undefined>();
  const [filterTemplate, setFilterTemplate] = useState('');
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formDirty, setFormDirty] = useState(false);
  const scope = useWorldEraScope(projectId);
  const [drafts] = useState(() => codexDraftStore(projectId, scope.eraId));
  const [editEntry, setEditEntry] = useState<CodexEntry | null>(null);
  const ownerCloseGuard = useRef<(() => boolean) | null>(null);
  const registerOwnerCloseGuard = useCallback((guard: (() => boolean) | null) => { ownerCloseGuard.current = guard; }, []);
  const closeForm = () => {
    if (editEntry && ownerCloseGuard.current?.() === false) return;
    setShowForm(false);
    setEditEntry(null);
  };
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<CodexEntryType | 'all'>('all');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [revealFilter, setRevealFilter] = useState<RevealFilter>('all');
  // The player view is a way of looking, never saved: it only shows revealed cards and hides what the wiki hides.
  const [playerView, setPlayerView] = useState(false);
  const [exportEntryId,setExportEntryId]=useState<string|null>(null);
  const reveal = revealCopy[locale === 'en' ? 'en' : 'es'];
  const pickedEntry = entries.find(entry => entry.id === selectedEntryId && entry.projectId === projectId && (!playerView || playerVisibleEntries([entry], project?.codexTemplates, project ?? undefined).length > 0)) ?? null;

  // Deep link: `/project/:id/codex?entry=<id>` — how global search, Cmd+K and
  // annotation backlinks arrive here. Opens the detail modal on the record
  // instead of dumping the author on the grid.
  //
  // Render-adjust rather than an effect (same pattern as CompileModal): the
  // selection is applied while rendering and marked as applied, so closing the
  // modal doesn't get undone by the next unrelated re-render.
  const routedEntryId = useDeepLinkParam('entry');
  const deepLinkedEntryId = routedEntryId;
  const [appliedDeepLink, setAppliedDeepLink] = useState<string | null>(null);
  if (deepLinkedEntryId && deepLinkedEntryId !== appliedDeepLink) {
    const target = entries.find((e) => e.id === deepLinkedEntryId);
    if (target) {
      setAppliedDeepLink(deepLinkedEntryId);
      setSelectedEntryId(target.id);
    }
  }
  // A graph-open request is consumed once. Keeping it separate from route
  // requests allows later search/backlink navigation to open another card.
  const [appliedFocus, setAppliedFocus] = useState<string | null>(null);
  if (focusEntryId && focusEntryId !== appliedFocus) {
    const target = entries.find(entry => entry.id === focusEntryId && entry.projectId === projectId);
    if (target) { setAppliedFocus(focusEntryId); setSelectedEntryId(target.id); }
  }
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<CodexEntry | null>(null);

  const visibleEntries = playerView ? playerVisibleEntries(entries, project?.codexTemplates, project ?? undefined) : entries;
  const hiddenFields = playerView ? playerHiddenFields(project ?? undefined) : new Set<string>();
  const typeEntries = visibleEntries.filter(e => (filterType === 'all' || e.type === filterType) && (!filterTemplate || templateIsWithin(e.templateId, filterTemplate, project?.codexTemplates ?? [])) && (playerView || matchesRevealFilter(e, revealFilter)));
  // In the player view the search reads only what the players can read: no aliases, no hidden fields, the body as players see it.
  const playerBlocks = playerView ? new Set(visibleEntries.map(entry => entry.id)) : undefined;
  const searchable = (entry: CodexEntry) => playerView
    ? { ...entry, fields: Object.fromEntries(Object.entries(projectCodexEntry(entry, project?.codexTemplates ?? []).fields).filter(([key]) => !isAliasField(key) && !hiddenFields.has(key))), content: playerSafeHtml(entry.content ?? '', playerBlocks) }
    : { ...entry, fields: projectCodexEntry(entry, project?.codexTemplates ?? []).fields };
  const filtered = search.trim() ? searchEntries(search, typeEntries.map(searchable), typeEntries.length).map(found => typeEntries.find(entry => entry.id === found.id)!) : typeEntries;

  // With room for both, the first card is open: the page is never half empty.
  const pane = useEnginePane(), wide = (pane?.width ?? (typeof window === 'undefined' ? 1200 : window.innerWidth)) >= 860;
  const selectedEntry = pickedEntry ?? (wide ? filtered[0] ?? null : null);
  const storyFaces = useStoryFaces(projectId, playerView ? null : selectedEntry, scope.eraId);
  const selectedProjection = selectedEntry ? projectCodexEntry(selectedEntry, project?.codexTemplates ?? []) : undefined;
  const selectedTemplateSource = project?.codexTemplates?.find(template => template.id === selectedEntry?.templateId);
  const selectedTemplate = selectedTemplateSource ? effectiveCodexTemplate(selectedTemplateSource, project?.codexTemplates ?? []) : undefined;

  // Which chapters each character is named in. The scan reads every writing in
  // the project, so it runs ONCE per visit to this tab and only once a character
  // is actually opened — not on mount for a writer who came here for a location,
  // and never per entry or per render. Holding the result in state is the guard:
  // an index already here is an instant no-op, and `loadCodexAppearances` shares
  // one scan between the two mounts StrictMode makes (tasks/lessons.md #19).
  // Leaving the tab and coming back remounts this list, which is what picks up
  // the chapters written in between.
  const [appearanceScan, setAppearanceScan] = useState<{
    projectId: string;
    index: Map<string, CodexAppearance[]>;
  } | null>(null);
  const appearanceIndex = appearanceScan?.projectId === projectId ? appearanceScan.index : null;
  const characterOpened = selectedEntry?.type === 'character';

  useEffect(() => {
    if (!characterOpened || appearanceIndex) return;
    let cancelled = false;
    loadCodexAppearances(projectId)
      .then(index => {
        if (!cancelled) setAppearanceScan({ projectId, index });
      })
      .catch(error => console.error('Codex appearances could not be scanned', error));
    return () => {
      cancelled = true;
    };
  }, [projectId, characterOpened, appearanceIndex]);

  const cardRef = useRef<HTMLElement>(null);
  const review = useReview(selectedEntry && !scope.eraId && !playerView ? cardUri(selectedEntry) : undefined, null, cardRef);
  const lang = locale === 'en' ? 'en' : 'es';
  useLibraryGestures({ kinds: ['character', 'place', 'codex'], open: id => { if (!entries.some(entry => entry.id === id)) return false; setSelectedEntryId(id); return true; } });

  const types: (CodexEntryType | 'all')[] = ['all', 'character', 'location', 'item', 'faction', 'concept', 'magic', 'custom'];

  const filtering = revealFilter !== 'all' || !!filterTemplate;
  const label = (entry: CodexEntry) => project?.codexTemplates?.find(template => template.id === entry.templateId)?.name ?? t(`codex.types.${entry.type}`);
  const groups = filterType === 'all' && !search.trim()
    ? types.filter(type => type !== 'all').map(type => ({ type, rows: filtered.filter(entry => entry.type === type) })).filter(group => group.rows.length)
    : [{ type: filterType, rows: filtered }];

  return (
    <div className="wh-codex" data-open={pickedEntry ? '' : undefined}>
      <div className="wh-codex-list">
        <div className="wh-codex-tools">
          {views}
          <span className="flex-1" />
          <button type="button" data-testid="codex-guided-open" data-tour="codex-guided" onClick={() => setShowGuide(true)} className="h-btn h-btn-0 h-btn-i" title={lang === 'en' ? 'Guided card' : 'Ficha guiada'} aria-label={lang === 'en' ? 'Guided card' : 'Ficha guiada'}><Wand2 size={15} aria-hidden="true" /></button>
          <details className="wh-menu">
            <summary className="h-btn h-btn-0 h-btn-i" title={lang === 'en' ? 'More' : 'Más'} aria-label={lang === 'en' ? 'More' : 'Más'}><Ellipsis size={15} aria-hidden="true" /></summary>
            <div className="wh-menu-body">
              <button type="button" aria-pressed={playerView} title={reveal.playerViewHint} data-testid="codex-player-view" onClick={() => { setPlayerView(value => !value); setSelectedEntryId(null); }} className="h-btn h-btn-0"><Users size={15} aria-hidden="true" />{reveal.playerView}</button>
              <button type="button" onClick={() => { setTemplateSeed(undefined); setShowTemplates(true); }} className="h-btn h-btn-0">{t('codex.templates.title')}</button>
              <ScheherazadeButtons projectId={projectId} />
              {more}
            </div>
          </details>
          <button type="button" onClick={() => { setFormTemplate(undefined); setShowForm(true); }} data-tour="codex-new-entry" className="h-btn h-btn-1"><Plus size={14} aria-hidden="true" />{t('codex.newEntry')}</button>
        </div>
        <div className="wh-codex-tools">
          <label className="relative min-w-0 flex-1">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-dim" aria-hidden="true" />
            <input data-testid="codex-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('codex.searchEntries')} aria-label={t('codex.searchEntries')} className="h-campo pl-8!" />
          </label>
          <select className="h-sel w-auto!" aria-label={t('codex.entryType')} data-testid="codex-type-filter" value={filterType} onChange={event => setFilterType(event.target.value as CodexEntryType | 'all')}>
            {types.map(ty => <option key={ty} value={ty}>{ty === 'all' ? t('codex.types.all') : t(`codex.types.${ty}`)}</option>)}
          </select>
          {!playerView && <details className="wh-menu">
            <summary className="h-btn h-btn-0 h-btn-i" title={reveal.filterLabel} aria-label={reveal.filterLabel} data-on={filtering || undefined}><SlidersHorizontal size={15} aria-hidden="true" /></summary>
            <div className="wh-menu-body">
              <div role="group" aria-label={reveal.filterLabel} className="grid" data-testid="codex-reveal-filter">
                {(['all', 'revealed', 'unrevealed'] as const).map(value => (
                  <button key={value} type="button" aria-pressed={revealFilter === value} data-testid={`codex-reveal-filter-${value}`} onClick={() => setRevealFilter(value)} className="h-btn h-btn-0">{value === 'all' ? reveal.filterAll : value === 'revealed' ? reveal.filterRevealed : reveal.filterUnrevealed}</button>
                ))}
              </div>
              {!!project?.codexTemplates?.length && <select aria-label={t('codex.templates.template')} value={filterTemplate} onChange={event => setFilterTemplate(event.target.value)} className="h-sel mt-1"><option value="">{t('codex.types.all')}</option>{selectableCodexTemplates(project.codexTemplates,filterTemplate).map(template => <option key={template.id} value={template.id}>{templatePath(template, project.codexTemplates!)}{effectiveTemplatePresentation(template,project.codexTemplates??[]).hiddenFromPickers?` (${templatePresentationCopy[locale].hiddenTag})`:''}</option>)}</select>}
            </div>
          </details>}
        </div>
        {playerView && <p role="status" data-testid="codex-player-view-note" className="px-3 pb-2 text-xs text-text-muted">{reveal.playerViewHint}</p>}
        <div className="wh-codex-rows h-rueda" data-hoard-drop={projectId ? `hoard://writer/project/${projectId}` : undefined}>
          {filtered.length === 0 && playerView ? (
            <p data-testid="codex-player-view-empty" className="p-6 text-sm text-text-muted">{reveal.playerEmpty}</p>
          ) : filtered.length === 0 ? (
            <EmptyState icon={<User size={28} />} title={t('codex.noEntries.title')} message={t('codex.noEntries.message')} action={{ label: t('codex.createEntry'), onClick: () => setShowForm(true) }} />
          ) : groups.map(group => (
            <section key={group.type} aria-label={group.type === 'all' ? undefined : t(`codex.types.${group.type}`)}>
              {groups.length > 1 && <h3 className="wh-codex-kind">{t(`codex.types.${group.type}`)}<span>{group.rows.length}</span></h3>}
              {group.rows.map(entry => {
                const Icon = typeIcons[entry.type] || HelpCircle;
                const entryTemplate = project?.codexTemplates?.find(template => template.id === entry.templateId), appearance = effectiveTemplatePresentation(entryTemplate, project?.codexTemplates ?? []);
                return (
                  <button key={entry.id} type="button" data-testid="codex-card" data-entry-id={entry.id} data-hoard-thing={cardUri(entry)} data-hoard-type={entry.type === 'character' ? 'character/json' : entry.type === 'location' ? 'place/json' : 'document'} data-hoard-title={entry.title}
                    aria-current={entry.id === selectedEntry?.id || undefined} onClick={() => setSelectedEntryId(entry.id)} className="h-fila wh-codex-row">
                    {entry.avatar && appearance.imageLayout !== 'none'
                      ? <img src={entry.avatar} alt="" loading="lazy" className="wh-codex-face" />
                      : <span className="wh-codex-face"><ProjectIcon name={appearance.icon} fallback={Icon} size={14} /></span>}
                    <span className="h-crece">{entry.title}</span>
                    {!playerView && isRevealed(entry) && <span data-testid="codex-revealed-badge" title={reveal.badge}><Eye size={13} aria-hidden="true" /><span className="sr-only">{reveal.badge}</span></span>}
                    {(groups.length === 1 || entryTemplate) && <small>{label(entry)}</small>}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      </div>

      {/* The card, as a page */}
      <section className="wh-codex-card h-rueda" ref={cardRef} aria-label={selectedEntry?.title} data-hoard-thing={selectedEntry && !playerView ? cardUri(selectedEntry) : undefined} data-hoard-title={selectedEntry?.title}>
        {selectedEntry ? (
          <>
            <ProposalBar review={review} locale={lang} />
            <header className="wh-card-head">
              <button type="button" className="h-btn h-btn-0 h-btn-i wh-card-back" onClick={() => setSelectedEntryId(null)} aria-label={t('common.back')} title={t('common.back')}><ArrowLeft size={16} aria-hidden="true" /></button>
              {selectedEntry.avatar && selectedTemplate?.imageLayout !== 'none' && (
                <button type="button" onClick={() => setLightboxSrc(selectedEntry.avatarOriginal || selectedEntry.avatar || null)} className="wh-card-portrait" data-layout={selectedTemplate?.imageLayout} aria-label={t('gallery.lightbox.title')} title={t('gallery.lightbox.title')}>
                  <img src={selectedEntry.avatar} alt="" />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <CardName entry={selectedEntry} review={review} locale={lang} />
                <p className="wh-card-kind"><ProjectIcon name={selectedTemplate?.icon} fallback={typeIcons[selectedEntry.type]} size={14} />{label(selectedEntry)}{readAliases(selectedEntry.fields).length > 0 && !playerView && <span>{readAliases(selectedEntry.fields).join(', ')}</span>}</p>
                {selectedEntry.tags.length > 0 && <p className="mt-2 flex flex-wrap gap-1">{selectedEntry.tags.map(tag => <span key={tag} className="h-ins">{tag}</span>)}</p>}
                {!playerView && <div className="mt-3"><CodexRevealControl projectId={projectId} entry={selectedEntry} /></div>}
              </div>
              {!playerView && <div className="wh-card-acts">
                <button type="button" onClick={() => setEditEntry(selectedEntry)} className="h-btn">{t('common.edit')}</button>
                {selectedEntry.type === 'character' && <SendToProsperoButton kind="character" projectId={projectId} id={selectedEntry.id} className="h-btn h-btn-0" />}
                <details className="wh-menu wh-menu-end">
                  <summary className="h-btn h-btn-0 h-btn-i" title={lang === 'en' ? 'More' : 'Más'} aria-label={lang === 'en' ? 'More' : 'Más'}><Ellipsis size={15} aria-hidden="true" /></summary>
                  <div className="wh-menu-body">
                    {selectedEntry.type === 'character' && project?.enabledEngines.includes('play') && <button type="button" onClick={() => navigate(`/project/${encodeURIComponent(projectId)}/play?hero=${encodeURIComponent(selectedEntry.id)}`)} className="h-btn h-btn-0">{lang === 'en' ? 'Play as this character' : 'Jugar con este personaje'}</button>}
                    <button type="button" onClick={()=>setExportEntryId(selectedEntry.id)} className="h-btn h-btn-0">{t('codex.export.action')}</button>
                    <button type="button" onClick={() => { const source = project?.codexTemplates?.find(template => template.id === selectedEntry.templateId); const seed = templateFromEntry(selectedEntry, generateId('codex-template'), selectedEntry.title, Date.now(), source ? propertyDefinitions(effectiveCodexTemplate(source, project?.codexTemplates ?? [])) : selectedEntry.propertyDefinitions); setTemplateSeed({ ...seed, ...effectiveTemplatePresentation(source,project?.codexTemplates??[]),referenceFieldDefinitions: source ? effectiveCodexTemplate(source, project?.codexTemplates ?? []).referenceFieldDefinitions : seed.referenceFieldDefinitions }); setShowTemplates(true); }} className="h-btn h-btn-0">{t('codex.templates.fromEntry')}</button>
                    <button type="button" onClick={() => setPendingDeleteEntry(selectedEntry)} className="h-btn h-btn-0 h-btn-x">{t('common.delete')}</button>
                  </div>
                </details>
              </div>}
            </header>
            <div className="wh-card-body">
            {playerView ? (
              <div className="space-y-4" data-testid="codex-player-card">
                <div className="wh-card-fields">
                  {Object.entries(selectedProjection?.fields ?? selectedEntry.fields).filter(([key, v]) => v && !isAliasField(key) && !hiddenFields.has(key)).map(([key, value]) => (
                    <div key={key}>
                      <div>{selectedProjection?.properties[key]?.label ?? fieldLabel(key, t)}</div>
                      <div>{selectedProjection?.properties[key]?.displayValue ?? value}</div>
                    </div>
                  ))}
                </div>
                {selectedEntry.content && <div className="tiptap-editor wh-card-prose"><CodexReadContent key={`${projectId}:${scope.eraId??'base'}:${selectedEntry.id}:player`} html={playerSafeHtml(selectedEntry.content, playerBlocks)} projectId={projectId} eraId={scope.eraId} locale={locale} player /></div>}
              </div>
            ) : <CodexCardFaces key={selectedEntry.id} entry={selectedEntry} project={project} extra={storyFaces} about={<>
            {selectedEntry.templateId && <p className="text-sm text-text-muted">{t('codex.templates.template')}: {project?.codexTemplates?.find(template => template.id === selectedEntry.templateId)?.name ?? t('codex.templates.retired')}</p>}
            {Object.entries(selectedEntry.referenceFields ?? {}).map(([key, ids]) => <div key={key}><h4 className="text-sm text-text-muted mb-1">{selectedTemplate?.referenceFieldDefinitions?.find(definition => definition.key === key)?.label ?? key}</h4><div className="flex flex-wrap gap-2">{ids.map(id => { const target = entries.find(entry => entry.id === id); return target ? <button key={id} type="button" onClick={() => setSelectedEntryId(target.id)} className="text-sm text-accent-gold underline underline-offset-2">{target.title}</button> : <span key={id} className="text-xs text-text-dim">{t('codex.fields.missingReference')}</span>; })}</div></div>)}

            {/* What it says, and in its place what is proposed for it. */}
            <CardFields review={review} locale={lang} rows={Object.entries(selectedProjection?.fields ?? selectedEntry.fields).filter(([key, v]) => v && !isAliasField(key)).map(([key, value]) => ({ key, label: selectedProjection?.properties[key]?.label ?? fieldLabel(key, t), value: String(selectedProjection?.properties[key]?.displayValue ?? value) }))} labelOf={key => selectedProjection?.properties[key]?.label ?? fieldLabel(key, t)} />

            {/* Content */}
            <CardText review={review} locale={lang} />
            {selectedEntry.content && (
              <div className="tiptap-editor wh-card-prose">
                <CodexReadContent key={`${projectId}:${scope.eraId??'base'}:${selectedEntry.id}`} html={selectedEntry.content} projectId={projectId} eraId={scope.eraId} locale={locale} />
              </div>
            )}

            <Suspense fallback={null}><InWorldMapLinks scope={scope} entryId={selectedEntry.id} /></Suspense>

            {/* Linked Images Gallery */}
            <LinkedImages
              projectId={projectId}
              entryId={selectedEntry.id}
              onOpen={setLightboxSrc}
            />

            {/* Character web — arcs, relationships, scene appearances */}
            {selectedEntry.type === 'character' && (
              <CharacterConnections
                projectId={projectId}
                entry={selectedEntry}
                appearances={appearanceIndex?.get(selectedEntry.id)}
              />
            )}

            {/* How they speak: same voice report as the panel beside the manuscript */}
            {selectedEntry.type === 'character' && !playerView && (
              <CharacterVoice projectId={projectId} characterId={selectedEntry.id} />
            )}

            </>} notes={<>
            {/* Annotation surface — margin notes + backlinks */}
            <div className="pt-2 border-t border-border">
              <AnnotationSurface
                projectId={projectId}
                engineId="codex"
                entityId={selectedEntry.id}
                layout="stack"
              />
            </div>
            </>} />}
            </div>
          </>
        ) : <p className="h-vacio">{filtered.length ? (lang === 'en' ? 'Pick a card' : 'Elige una ficha') : ''}</p>}
      </section>

      {/* Create/Edit Modal */}
      <Modal open={showForm || !!editEntry} withinPane={!!editEntry} busy={savingForm} dismissible={!formDirty} onClose={closeForm} title={editEntry ? t('codex.editEntry') : t('codex.newCodexEntry')} wide>
        <CodexEntryForm
          key={editEntry?.id ?? 'new'}
          projectId={projectId}
          entry={editEntry || undefined}
          template={editEntry ? undefined : formTemplate}
          onPendingChange={setSavingForm}
          onDirtyChange={setFormDirty}
          registerOwnerCloseGuard={editEntry ? registerOwnerCloseGuard : undefined}
          onSave={async (entry, base) => {
            if (editEntry) {
              await onEdit(entry.id, entry, base);
            } else {
              await onAdd(entry);
              // Open the freshly created entry instead of dumping the user
              // back on the grid to hunt for it.
              setSelectedEntryId(entry.id);
            }
            closeForm();
          }}
          onCancel={closeForm}
        />
      </Modal>
      <GuidedCardDialog projectId={projectId} open={showGuide} locale={locale} onClose={() => setShowGuide(false)} onCreate={onAdd} />
      <CodexTemplateManager key={templateSeed?.id ?? 'templates'} projectId={projectId} open={showTemplates} initial={templateSeed} onClose={() => setShowTemplates(false)} onUse={template => { setFormTemplate(template); setShowTemplates(false); setSelectedEntryId(null); setEditEntry(null); setShowForm(true); }} />

      {!playerView&&selectedEntry&&exportEntryId===selectedEntry.id&&<CodexEntryExportDialog key={JSON.stringify([projectId,scope.eraId,selectedEntry.id,locale])} title={selectedEntry.title} eraName={project?.worldEras?.find(era=>era.id===scope.eraId)?.name} request={{projectId,eraId:scope.eraId,entryId:selectedEntry.id,locale:locale==='es'?'es':'en'}} onClose={()=>setExportEntryId(null)}/>}

      <ConfirmDialog
        open={pendingDeleteEntry !== null}
        destructive
        message={t('codex.confirmDelete').replace('{name}', pendingDeleteEntry?.title ?? '')}
        onConfirm={() => {
          const entry = pendingDeleteEntry;
          setPendingDeleteEntry(null);
          if (!entry) return;
          setSelectedEntryId(null);
          // A deleted entry leaves no edit to recover.
          void deleteWithDraftCleanup(drafts, [entry.id], async () => onDelete(entry.id))
            .catch(error => console.error('Codex entry could not be deleted', error));
        }}
        onCancel={() => setPendingDeleteEntry(null)}
      />

      {/* Image lightbox — a stacked modal: an inline overlay sat under the
          detail dialog's inert background and could be neither clicked nor escaped. */}
      <Modal open={lightboxSrc !== null} onClose={() => setLightboxSrc(null)} ariaLabel={t('gallery.lightbox.title')} fullscreen>
        <div className="relative flex min-h-[70vh] items-center justify-center px-12 py-8">
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            className="absolute top-2 right-2 p-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            title={t('common.close')}
            aria-label={t('common.close')}
          >
            <X size={24} className="text-white" aria-hidden="true" />
          </button>
          {lightboxSrc && <img src={lightboxSrc} alt="" className="max-w-[90vw] max-h-[80vh] rounded-lg shadow-2xl" />}
        </div>
      </Modal>
    </div>
  );
}
