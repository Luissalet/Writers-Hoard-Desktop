import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointer, type ReactNode } from 'react';
import { Box, LoaderCircle } from 'lucide-react';
import Modal from '@/components/common/Modal';
import { useTranslation } from '@/i18n/useTranslation';
import { useFamilyOpen } from '@/components/family/useFamilyOpen';
import type { WorldEraScope } from '@/services/worldEras/types';
import { generateId } from '@/utils/idGenerator';
import { renderCartoCanvas } from '../cartography/texture';
import { themeById } from '../cartography/theme';
import { fogChapters } from '../core/readerFog';
import { storyEventsFrom } from '../core/storyEvents';
import type { CartographerSource } from '../inWorldMaps/source';
import { kmPerWorldCell } from '../region/terrain';
import type { GeneratedWorld } from '../types';
import { reliefCopy } from './copy';
import { CROP_KM, cropFrame, cropRings, insideWorld, islandBox, type ReliefCrop } from './crop';
import { busy as underWay, madeOf, makeRelief, makingState, type MadeModel, type Making } from './made';
import type { ReliefPackage } from './pack';
import { firstCrop, openReliefWorld, packWorldRelief, plainModel } from './source';
import { changeRelief, normalizeModel, ReliefError } from './store';
import { RELIEF_THEMES, type ReliefModel, type ReliefOptions } from './types';
import { drawRelief } from './view';

const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm text-text-primary hover:bg-elevated focus-visible:outline-accent-gold disabled:opacity-50 aria-pressed:border-accent-gold/60 aria-pressed:text-accent-gold';
const field = 'block w-full min-w-0 rounded-lg border border-border bg-elevated px-2 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent-gold/60';
const line = 'grid min-h-8 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-2 text-xs text-text-muted';
const Busy = ({ children, className = '' }: { children: ReactNode; className?: string }) => <span role="status" className={`inline-flex items-center gap-1.5 text-xs text-text-muted ${className}`}><LoaderCircle size={13} className="animate-spin" aria-hidden="true" />{children}</span>;

const MAP_W = 1200;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const tidy = (value: number) => value >= 200 ? Math.round(value / 10) * 10 : Math.round(value);

export default function ReliefPanel({ scope, row }: { scope: WorldEraScope; row: GeneratedWorld }) {
  const { locale } = useTranslation(), copy = reliefCopy[locale];
  const [open, setOpen] = useState(false), [active, setActive] = useState<string | null>(null), [visit, setVisit] = useState(0);
  const check = useRef<() => boolean>(() => true);
  const models = row.reliefModels ?? [], current = models.find(model => model.id === active) ?? null;
  const leave = (next: () => void) => { if (check.current()) next(); };
  // Another model is another editor; saving the one in hand is not, so what is being made of it stays in sight.
  const show = (id: string | null) => { setActive(id); setVisit(count => count + 1); };
  return <>
    <button type="button" className={button} onClick={() => { show(models[0]?.id ?? null); setOpen(true); }} data-testid="relief-models">
      <Box size={17} aria-hidden="true" />{copy.title}
      {!!models.length && <span className="tabular-nums text-text-muted">{models.length}</span>}
    </button>
    <Modal open={open} onClose={() => leave(() => setOpen(false))} title={copy.title} fullscreen>
      {open && <div className="flex h-[min(80vh,900px)] flex-col">
        {!!models.length && <nav className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-3" aria-label={copy.title}>
          {models.map(model => <button type="button" key={model.id} className={button} aria-pressed={model.id === active}
            onClick={() => { if (model.id !== active) leave(() => show(model.id)); }}>{model.title}</button>)}
          <button type="button" className={button} aria-pressed={!active} onClick={() => { if (active) leave(() => show(null)); }}>{copy.fresh}</button>
        </nav>}
        <Editor key={visit} scope={scope} row={row} saved={current} check={check} onSaved={setActive} onRemoved={() => show(null)} />
      </div>}
    </Modal>
  </>;
}

function Editor({ scope, row, saved, check, onSaved, onRemoved }: { scope: WorldEraScope; row: GeneratedWorld; saved: ReliefModel | null; check: React.RefObject<() => boolean>; onSaved: (id: string) => void; onRemoved: () => void }) {
  const openThing = useFamilyOpen();
  const { locale } = useTranslation(), copy = reliefCopy[locale];
  const [world] = useState(row), [source, setSource] = useState<CartographerSource>(), [stage, setStage] = useState<string>(copy.forging);
  const [draft, setDraft] = useState<ReliefModel | null>(saved), [base, setBase] = useState(saved);
  const [pack, setPack] = useState<ReliefPackage>(), [reading, setReading] = useState(false), [note, setNote] = useState('');
  const [made, setMade] = useState<MadeModel | null>(null), [making, setMaking] = useState<Making | null>(null), [hubOff, setHubOff] = useState(false), [working, setWorking] = useState(false);
  const relief = useRef<HTMLCanvasElement>(null), projectId = scope.projectId, eraId = scope.eraId;
  const dirty = !!draft && !!base && JSON.stringify({ ...draft, updatedAt: 0 }) !== JSON.stringify({ ...base, updatedAt: 0 });

  useEffect(() => { check.current = () => !dirty || window.confirm(copy.discard); return () => { check.current = () => true; }; }, [check, copy.discard, dirty]);

  useEffect(() => {
    let alive = true, timer: number | undefined;
    const load = async () => {
      try {
        const found = await openReliefWorld(world, { projectId, eraId });
        if (!alive) return;
        setSource(found); setStage('');
        setDraft(known => { if (known) return known; const plain = plainModel(generateId('relief'), world.title, firstCrop(found)); setBase(plain); return plain; });
      } catch (error) {
        if (!alive) return;
        if (error instanceof ReliefError && error.code === 'pending') timer = window.setTimeout(() => void load(), 1400); else setStage(copy.failed);
      }
    };
    timer = window.setTimeout(() => void load(), 25);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [world, projectId, eraId, copy.failed]);

  // The preview: a light sheet of the piece, read again when the piece changes and drawn again when its look does.
  const cropKey = JSON.stringify([draft?.crop, draft?.story]);
  useEffect(() => {
    if (!source || !draft) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      setReading(true); setNote('');
      packWorldRelief(world, { projectId, eraId }, draft, { source, cells: 320 }).then(found => { if (alive) setPack(found); }, () => { if (alive) setNote(draft.crop.shape === 'island' ? copy.noLand : copy.failed); }).finally(() => { if (alive) setReading(false); });
    }, 350);
    return () => { alive = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the piece and the story change the sheet
  }, [source, world, projectId, eraId, cropKey]);
  useEffect(() => {
    const canvas = relief.current;
    if (!canvas || !pack || !draft) return;
    const box = canvas.getBoundingClientRect(), ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(320, Math.round(box.width * ratio)); canvas.height = Math.max(240, Math.round(box.height * ratio));
    const size = draft.options.size_mm ?? 180;
    drawRelief(canvas, pack, { theme: draft.options.theme, forests: draft.options.forests, places: draft.options.places !== 'none', ...(draft.options.relief_mm !== undefined ? { lift: draft.options.relief_mm / size } : {}) });
  }, [pack, draft]);

  const savedId = saved?.id, savedAt = saved?.updatedAt;
  const refresh = useCallback(async () => {
    if (!savedId) return;
    try { const state = await madeOf(savedId); setMade(state.made); setMaking(current => state.making ?? (underWay(current) ? current : null)); setHubOff(false); } catch { setHubOff(true); }
  }, [savedId]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh, savedAt]);
  useEffect(() => {
    if (!making || !underWay(making)) return;
    const timer = window.setTimeout(() => { makingState(making.id).then(next => { if (underWay(next) || next.state !== 'done') setMaking(next); else { setMaking(null); void refresh(); } }, () => setHubOff(true)); }, 2500);
    return () => window.clearTimeout(timer);
  }, [making, refresh]);

  async function save(): Promise<ReliefModel | null> {
    if (!draft) return null;
    try {
      const after = normalizeModel({ ...draft, title: draft.title.trim() || world.title, updatedAt: Date.now() });
      await changeRelief({ kind: 'world', id: row.id }, scope, { id: after.id, before: saved, after });
      setDraft(after); setBase(after); setNote(copy.saved); check.current = () => true; onSaved(after.id);
      return after;
    } catch (error) { setNote(error instanceof ReliefError && error.code === 'conflict' ? copy.conflict : error instanceof Error ? error.message : copy.failed); return null; }
  }
  async function make() {
    setWorking(true);
    try {
      const model = !saved || dirty ? await save() : saved;
      if (model) { setMaking(await makeRelief(model.id, model.title)); setHubOff(false); setNote(''); }
    } catch (error) { if (error instanceof ReliefError && error.message === 'hub') setHubOff(true); else setNote(error instanceof Error ? `${copy.makeFailed}: ${error.message}` : copy.makeFailed); }
    finally { setWorking(false); }
  }
  async function remove() {
    if (!saved || !window.confirm(copy.removeAsk)) return;
    try { await changeRelief({ kind: 'world', id: row.id }, scope, { id: saved.id, before: saved, after: null }); check.current = () => true; onRemoved(); } catch { setNote(copy.conflict); }
  }

  const chapters = useMemo(() => source ? [...new Set([...fogChapters(source.edits), ...storyEventsFrom(source.edits).flatMap(event => event.chapter === undefined ? [] : [event.chapter])])].sort((a, b) => a - b) : [], [source]);

  if (!source || !draft) return <p className="p-6">{stage === copy.failed ? <span role="alert" className="text-sm text-danger">{stage}</span> : <Busy>{stage}</Busy>}</p>;
  const setCrop = (next: ReliefCrop) => setDraft({ ...draft, crop: insideWorld(source.world.data, next, kmPerWorldCell(source.world.data)) });
  const patch = (options: Partial<ReliefOptions>) => setDraft({ ...draft, options: { ...draft.options, ...options } });
  const { options, crop } = draft, inWork = working || underWay(making);
  const toggle = (key: 'forests' | 'rivers' | 'roads' | 'borders' | 'compass', fallback: boolean) => <label key={key} className={line}><span>{copy[key]}</span><input type="checkbox" className="justify-self-start accent-accent-gold" checked={options[key] ?? fallback} onChange={event => patch({ [key]: event.target.checked })} /></label>;
  const choice = <T extends string>(label: string, value: T, names: Record<T, string>, set: (value: T) => void) => <label className={line}><span>{label}</span><select className={field} value={value} onChange={event => set(event.target.value as T)}>{(Object.keys(names) as T[]).map(key => <option key={key} value={key}>{names[key]}</option>)}</select></label>;
  const slide = (label: string, value: number, min: number, max: number, text: string, set: (value: number) => void) => <label className={line}><span>{label}</span><span className="flex min-w-0 items-center gap-2"><input type="range" className="w-0 min-w-0 flex-1 accent-accent-gold" min={min} max={max} value={value} onChange={event => set(Number(event.target.value))} /><span className="w-16 shrink-0 text-right text-[11px] tabular-nums">{text}</span></span></label>;
  // Kilometres go from a village to a continent: the slider moves by proportion.
  const kmSlide = (label: string, km: number, set: (km: number) => void) => slide(label, Math.round(Math.log(km / CROP_KM.min) / Math.log(CROP_KM.max / CROP_KM.min) * 1000), 0, 1000, `${km.toLocaleString(locale === 'es' ? 'es-ES' : 'en-GB')} km`, value => set(clamp(tidy(CROP_KM.min * (CROP_KM.max / CROP_KM.min) ** (value / 1000)), CROP_KM.min, CROP_KM.max)));
  return <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_300px] md:overflow-hidden" data-testid="relief-editor">
    <div className="grid min-h-[480px] grid-rows-2 gap-px md:min-h-0">
      <CropMap source={source} world={world} crop={crop} onCrop={setCrop} label={copy.map} />
      <div className="relative min-h-0">
        <canvas ref={relief} className="h-full w-full object-contain" role="img" aria-label={copy.preview} data-testid="relief-preview" />
        {reading && <Busy className="absolute left-3 top-2 rounded-lg bg-surface/85 px-2 py-1">{copy.reading}</Busy>}
      </div>
    </div>
    <aside className="flex flex-col border-border md:min-h-0 md:border-l">
      <div className="space-y-1 p-3 md:min-h-0 md:flex-1 md:overflow-y-auto">
        <label className={line}><span>{copy.name}</span><input className={field} maxLength={120} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
        {choice(copy.shape, crop.shape, copy.shapes, shape => setCrop(reshape(source, crop, shape)))}
        {crop.shape === 'island' ? slide(copy.margin, crop.marginKm, 0, 500, `${Math.round(crop.marginKm)} km`, marginKm => setCrop({ ...crop, marginKm })) : kmSlide(copy.width, crop.widthKm, widthKm => setCrop({ ...crop, widthKm }))}
        {crop.shape === 'rect' && kmSlide(copy.height, crop.heightKm, heightKm => setCrop({ ...crop, heightKm }))}
        {slide(copy.size, options.size_mm ?? 180, 80, 600, `${options.size_mm ?? 180} mm`, size_mm => patch({ size_mm: Math.round(size_mm / 5) * 5 }))}
        {slide(copy.relief, options.relief_mm ?? 0, 0, 60, options.relief_mm ? `${options.relief_mm} mm` : copy.auto, value => patch({ relief_mm: value || undefined }))}
        {choice(copy.theme, options.theme ?? 'natural', Object.fromEntries(RELIEF_THEMES.map(theme => [theme, copy.themes[theme]])) as Record<(typeof RELIEF_THEMES)[number], string>, theme => patch({ theme }))}
        <label className={line}><span>{copy.mono}</span><input type="checkbox" className="justify-self-start accent-accent-gold" checked={options.color === 'mono'} onChange={event => patch({ color: event.target.checked ? 'mono' : 'color' })} /></label>
        {toggle('forests', true)}{toggle('rivers', true)}{toggle('roads', true)}{toggle('borders', false)}{toggle('compass', true)}
        {choice(copy.places, options.places === 'towns' ? 'auto' : options.places ?? 'auto', copy.placesOf, places => patch({ places }))}
        {choice(copy.names, options.names ?? 'raised', copy.namesOf, names => patch({ names }))}
        {choice(copy.base, options.base ?? 'plinth', copy.bases, value => patch({ base: value }))}
        {(chapters.length > 0 || draft.story) && <>
          <label className={line}><span>{copy.story}</span><select className={field} data-testid="relief-story" value={!draft.story ? 'none' : draft.story.chapter ?? 'all'} onChange={event => { const { story, ...rest } = draft, { value } = event.target; setDraft(value === 'none' ? rest : { ...rest, story: { chapter: value === 'all' ? null : Number(value), fog: story?.fog ?? true } }); }}>
            <option value="none">{copy.noStory}</option>{chapters.map(chapter => <option key={chapter} value={chapter}>{copy.until} {chapter}</option>)}<option value="all">{copy.wholeStory}</option></select></label>
          {draft.story && <>{choice(copy.trail, options.trail ?? 'cord', copy.trails, trail => patch({ trail }))}
            <label className={line}><span>{copy.fog}</span><input type="checkbox" className="justify-self-start accent-accent-gold" checked={draft.story.fog} onChange={event => setDraft({ ...draft, story: { chapter: draft.story!.chapter, fog: event.target.checked } })} /></label></>}
        </>}
        {options.base !== 'none' && <><label className={line}><span>{copy.baseTitle}</span><input className={field} maxLength={80} placeholder={world.title} value={options.title ?? ''} onChange={event => patch({ title: event.target.value || undefined })} /></label>
          <label className={line}><span>{copy.baseLine}</span><input className={field} maxLength={120} value={options.subtitle ?? ''} onChange={event => patch({ subtitle: event.target.value || undefined })} /></label></>}
      </div>
      <div className="space-y-2 border-t border-border p-3">
        {made?.outdated && !inWork && <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-text-primary" role="status">{copy.old}</div>}
        {hubOff && <div className="text-xs text-danger" role="alert">{copy.hubOff}</div>}
        {making?.state === 'failed' && <div className="text-xs text-danger" role="alert">{copy.makeFailed}{making.error ? `: ${making.error}` : ''}</div>}
        {inWork ? <Busy>{copy.making}</Busy> : note && <p role="status" className="text-xs text-text-primary">{note}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="inline-flex min-h-9 items-center justify-center rounded-lg bg-accent-gold px-3 py-1.5 text-sm font-semibold text-deep hover:bg-accent-amber disabled:opacity-50" disabled={inWork} onClick={() => void make()}>{made ? copy.remake : copy.make}</button>
          <button type="button" className={button} disabled={inWork || (!!saved && !dirty)} onClick={() => void save()}>{copy.save}</button>
          {made && <button type="button" className={button} onClick={() => void openThing(made.uri)}>{copy.view}</button>}
          {saved && <button type="button" className="inline-flex min-h-9 items-center rounded-lg px-3 py-1.5 text-sm text-text-muted hover:bg-danger/10 hover:text-danger disabled:opacity-50" disabled={inWork} onClick={() => void remove()}>{copy.remove}</button>}
        </div>
      </div>
    </aside>
  </div>;
}

/** Another shape over the same ground, about the same size. */
function reshape(source: CartographerSource, crop: ReliefCrop, shape: ReliefCrop['shape']): ReliefCrop {
  const { data } = source.world, km = kmPerWorldCell(data);
  let frame: { cx: number; cy: number; widthKm: number; heightKm: number };
  try { frame = cropFrame(data, crop, km); } catch { frame = { cx: crop.x, cy: crop.y, widthKm: 1000, heightKm: 700 }; }
  const width = clamp(tidy(frame.widthKm), CROP_KM.min, CROP_KM.max), x = frame.cx, y = frame.cy;
  if (shape === 'rect') return { shape, x, y, widthKm: width, heightKm: clamp(tidy(frame.heightKm), CROP_KM.min, CROP_KM.max) };
  if (shape === 'circle') return { shape, x, y, widthKm: width };
  if (shape === 'hexes') return { shape, x, y, widthKm: clamp(tidy(frame.widthKm / 3), CROP_KM.min, CROP_KM.max), hexes: [[0, 0], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] };
  const town = [...source.world.geo.settlements].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  return { shape: 'island', x: town ? town.x + 0.5 : x, y: town ? town.y + 0.5 : y, marginKm: Math.round(frame.widthKm * 0.02) };
}

function CropMap({ source, world, crop, onCrop, label }: { source: CartographerSource; world: GeneratedWorld; crop: ReliefCrop; onCrop: (crop: ReliefCrop) => void; label: string }) {
  const { data, geo } = source.world, height = Math.round(MAP_W * data.height / data.width), km = kmPerWorldCell(data), scale = MAP_W / data.width;
  const canvas = useRef<HTMLCanvasElement>(null), svg = useRef<SVGSVGElement>(null), grip = useRef<{ dx: number; dy: number } | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const target = canvas.current?.getContext('2d'); if (!target) return;
      const drawn = renderCartoCanvas(data, { theme: themeById(world.presentation?.theme ?? 'relief'), width: MAP_W, height, geography: geo, layers: { roads: false } });
      target.drawImage(drawn, 0, 0); drawn.width = drawn.height = 0;
    }, 20);
    return () => window.clearTimeout(timer);
  }, [data, geo, height, world.presentation?.theme]);
  const shape = useMemo(() => {
    if (crop.shape === 'island') { const box = islandBox(data, crop.x, crop.y); return box ? [[[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]]] : []; }
    const frame = cropFrame(data, crop, km);
    return cropRings(crop, frame).map(ring => ring.map(([x, y]) => [frame.cx + (x - frame.widthKm / 2) / km, frame.cy + (y - frame.heightKm / 2) / km]));
  }, [crop, data, km]);
  const at = (event: { clientX: number; clientY: number }) => { const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return { x: point.x / scale, y: point.y / scale }; };
  const move = (event: ReactPointer) => { if (!grip.current || crop.shape === 'island') return; const p = at(event); onCrop({ ...crop, x: (p.x + grip.current.dx + data.width) % data.width, y: clamp(p.y + grip.current.dy, 0, data.height) }); };
  const down = (event: ReactPointer) => {
    const p = at(event);
    if (crop.shape === 'island') { onCrop({ ...crop, x: p.x, y: p.y }); return; }
    const near = Math.hypot(p.x - crop.x, p.y - crop.y) * km < ('hexes' in crop ? crop.widthKm * 2 : crop.widthKm * 0.6);
    grip.current = near ? { dx: crop.x - p.x, dy: crop.y - p.y } : { dx: 0, dy: 0 };
    event.currentTarget.setPointerCapture(event.pointerId); if (!near) move(event);
  };
  const resize = (factor: number) => {
    if (crop.shape === 'island') return;
    const widthKm = clamp(tidy(crop.widthKm * factor), CROP_KM.min, CROP_KM.max);
    onCrop(crop.shape === 'rect' ? { ...crop, widthKm, heightKm: clamp(tidy(crop.heightKm * factor), CROP_KM.min, CROP_KM.max) } : { ...crop, widthKm });
  };
  const nudge = (event: React.KeyboardEvent) => {
    const step = data.width / 200, [dx, dy] = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, [number, number]>)[event.key] ?? [0, 0];
    if (event.key === '+' || event.key === '-') { event.preventDefault(); resize(event.key === '+' ? 1.08 : 1 / 1.08); }
    if (!dx && !dy) return;
    event.preventDefault(); onCrop({ ...crop, x: (crop.x + dx + data.width) % data.width, y: clamp(crop.y + dy, 0, data.height) });
  };
  const outline = shape.map(ring => `M${ring.map(([x, y]) => `${(x * scale).toFixed(1)} ${(y * scale).toFixed(1)}`).join('L')}Z`).join('');
  return <div className="relative flex min-h-0 items-center justify-center overflow-hidden">
    <div className="relative max-h-full w-full max-w-full md:h-full md:w-auto" style={{ aspectRatio: `${MAP_W} / ${height}` }}>
      <canvas ref={canvas} width={MAP_W} height={height} className="absolute inset-0 h-full w-full" />
      <svg ref={svg} viewBox={`0 0 ${MAP_W} ${height}`} className="absolute inset-0 h-full w-full touch-none focus-visible:outline-accent-gold" style={{ cursor: crop.shape === 'island' ? 'crosshair' : 'move' }} tabIndex={0} role="application" aria-label={label} data-testid="relief-crop"
        onPointerDown={down} onPointerMove={move} onPointerUp={() => { grip.current = null; }} onWheel={event => resize(event.deltaY < 0 ? 1.08 : 1 / 1.08)} onKeyDown={nudge}>
        <path d={`M0 0H${MAP_W}V${height}H0Z${outline}`} fillRule="evenodd" fill="rgba(12,12,11,.5)" /><path d={outline} fill="none" stroke="#c4973b" strokeWidth={2.5} strokeLinejoin="round" strokeDasharray={crop.shape === 'island' ? '6 5' : undefined} />
      </svg>
    </div>
  </div>;
}
