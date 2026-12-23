import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, LoaderCircle, Minus, Plus } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { toast } from '@/components/common/toast';
import { useTranslation } from '@/i18n/useTranslation';
import { sanitizeFilename } from '@/engines/writings/manuscriptExport';
import type { ProofFinding } from '@/engines/writings/press/types';
import { wordsOf } from '@/engines/writings/press/manuscript';
import { projectWritingHtml } from '@/engines/writings/revisionProjection';
import { db } from '@/db';
import { buildBook, chapterIdOf, keepAdjust, loadManuscript, picturesOf, wordingProofs, type PressScope } from '@/services/press/book';
import { mustPress } from '@/services/press/client';
import { buildEpub } from '@/services/press/epub';
import { correctChapters, savePress, undoCorrections } from '@/services/press/ops';
import { pictureProofs } from '@/services/press/pictures';
import type { PressSettings } from '@/services/press/settings';
import { CoverTab, DesignTab, MatterTab, ProofsTab } from './Inspector';
import { drawPage, openPages } from './pdf';
import Spreads, { type SpreadsHandle } from './Spreads';
import { button, field, fill, iconButton, quiet } from './strings';
import { usePress } from './usePress';

type Tab = 'proofs' | 'design' | 'matter' | 'cover' | 'export';
const TABS: readonly Tab[] = ['proofs', 'design', 'matter', 'cover', 'export'];
const WIDTHS = [150, 190, 240, 300, 370, 450, 550, 680, 840];

function CoverPicture({ scope, revision }: { scope: { book: ReturnType<typeof buildBook>; pages: number }; revision: string }) {
  const { t, locale } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null), [spine, setSpine] = useState<number>();
  const latest = useRef(scope);
  useEffect(() => { latest.current = scope; });
  useEffect(() => {
    let live = true, pdf: PDFDocumentProxy | undefined;
    const timer = setTimeout(async () => {
      try {
        const made = await mustPress({ action: 'cover', book: { ...latest.current.book, print: { bleed: 0, marks: false, black: 'gray' } }, pages: latest.current.pages });
        pdf = await openPages(made.pdf);
        if (!live || !canvas.current) return;
        setSpine(made.cover?.spine);
        await drawPage(pdf, 1, canvas.current, canvas.current.clientWidth || 320);
      } catch (error) { if (live) toast.error(error instanceof Error ? error.message : String(error)); }
    }, 250);
    return () => { live = false; clearTimeout(timer); void pdf?.loadingTask.destroy(); };
  }, [revision, scope.pages]);
  return <figure className="space-y-1.5"><canvas ref={canvas} className="block w-full rounded shadow-md shadow-black/50" data-testid="press-cover" />{spine !== undefined && <figcaption className="text-[11px] text-text-dim">{fill(t('press.cover.spine'), { spine: spine.toLocaleString(locale), pages: scope.pages })}</figcaption>}</figure>;
}

/** Which zoom shows two pages across the desk. */
function useFit() {
  const desk = useRef<HTMLDivElement>(null), [fit, setFit] = useState(3);
  useLayoutEffect(() => {
    const element = desk.current;
    if (!element) return;
    const measure = () => setFit(Math.max(0, WIDTHS.filter(width => width * 2 + 64 <= element.clientWidth).length - 1));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return [desk, fit] as const;
}

/** The manuscript set as a book: facing pages, the marks of a proofreader, the design and the files for the printer. */
export default function PressView({ scope, startAt, onClose, onOpenPassage }: { scope: PressScope; startAt?: string; onClose: () => void; onOpenPassage: (writingId: string, quote: string) => void }) {
  const { t, locale } = useTranslation();
  const { projectId, eraId, manuscriptId } = scope;
  const manuscript = useLiveQuery(() => loadManuscript({ projectId, eraId, manuscriptId }), [projectId, eraId, manuscriptId]);
  const [settings, setSettings] = useState<PressSettings | null>(null), [read, setRead] = useState(manuscript);
  if (read !== manuscript) { setRead(manuscript); if (manuscript) setSettings(manuscript.settings); }
  const book = useMemo(() => manuscript && settings && manuscript.rows.length ? buildBook({ ...manuscript, settings }) : null, [manuscript, settings]);
  const maps = useLiveQuery(async () => (await db.worldMaps.where('projectId').equals(projectId).toArray()).filter(map => map.backgroundImage).map(({ id, title }) => ({ id, title })), [projectId]) ?? [];
  const press = usePress(book, 'book');
  const [tab, setTab] = useState<Tab>('proofs'), [zoom, setZoom] = useState<number>(), [selected, setSelected] = useState<ProofFinding>(), [visible, setVisible] = useState(1), [working, setWorking] = useState<string | null>(null);
  const spreads = useRef<SpreadsHandle>(null), went = useRef(false), [desk, fit] = useFit();

  const change = useCallback((next: Partial<PressSettings>) => {
    setSettings(current => current && ({ ...current, ...next }));
    void savePress(projectId, manuscriptId, current => ({ ...current, ...next })).catch(error => toast.error(error instanceof Error ? error.message : String(error)));
  }, [projectId, manuscriptId]);

  const wording = useMemo(() => manuscript && book ? wordingProofs(manuscript.rows, book.lang) : [], [manuscript, book]);
  const [pale, setPale] = useState<ProofFinding[]>([]);
  useEffect(() => { let live = true; if (book && press.result?.info) void pictureProofs(book, press.result.info).then(found => { if (live) setPale(found); }); return () => { live = false; }; }, [book, press.result]);
  const findings = useMemo(() => [...(press.result?.findings ?? []), ...pale, ...wording].sort((a, b) => b.weight - a.weight || (a.page ?? 1e6) - (b.page ?? 1e6)), [press.result, pale, wording]);
  const titles = useMemo(() => new Map(manuscript?.rows.map(row => [row.id, row.title]) ?? []), [manuscript]);
  const places = press.result?.info?.places;

  useEffect(() => {
    if (went.current || !places || !press.pdf || !startAt) return;
    const place = places.find(([id]) => id === startAt);
    if (place) { went.current = true; requestAnimationFrame(() => spreads.current?.goTo(place[2], place[4])); }
  }, [places, press.pdf, startAt]);

  const openBlock = useCallback((block: string) => {
    const id = chapterIdOf(block), row = manuscript?.rows.find(item => item.id === id);
    if (!row) return;
    const words = wordsOf(projectWritingHtml(row.content), id), found = words.find(item => item.block === block) ?? words.find(item => item.block.startsWith(`${block}.`));
    onOpenPassage(id, (found?.text ?? words[0]?.text ?? '').trim().slice(0, 180));
  }, [manuscript, onOpenPassage]);
  const pick = useCallback((page: number, _x: number, y: number) => {
    const leading = press.result?.info?.geometry.leading ?? 14;
    const before = places?.filter(([id, , p, , top]) => id.includes(':') && !id.endsWith('^') && (p < page || (p === page && top <= y + leading * 0.6)));
    const block = before?.[before.length - 1] ?? places?.find(([, , p]) => p === page);
    if (block) openBlock(block[0]);
  }, [places, press.result, openBlock]);
  /** Page and height of a mark; those of the text are where their paragraph begins. */
  const at = useMemo(() => new Map(places?.map(([id, , page, , top]) => [id, [page, top] as const]) ?? []), [places]);
  const pictures = useMemo(() => book ? picturesOf(book).map(picture => ({ key: picture.key, src: picture.src, page: at.get(picture.block)?.[0] })) : [], [book, at]);
  const placeOf = (finding: ProofFinding): readonly [number, number | undefined] | undefined => finding.page ? [finding.page, finding.from?.y] : finding.block ? at.get(finding.block) ?? at.get(finding.block.replace(/\.[^:]*$/, '')) : undefined;
  const select = (finding: ProofFinding) => {
    setSelected(finding);
    const place = placeOf(finding);
    if (place) spreads.current?.goTo(place[0], place[1]);
  };

  const attempt = async (name: string, run: () => Promise<void>) => { setWorking(name); try { await run(); } catch (error) { toast.error(error instanceof Error ? error.message : String(error)); } finally { setWorking(null); } };
  const compose = () => attempt('compose', async () => {
    const made = await mustPress({ action: 'compose', book: book! });
    if (made.before === made.after) { toast.info(t('press.composedNone')); return; }
    const before = settings?.adjust;
    change({ adjust: { ...before, ...keepAdjust(book!, made.adjust ?? {}) } });
    toast.success(fill(t('press.composed'), { before: press.result?.findings?.length ?? 0, after: made.findings?.length ?? 0 }));
  });
  const correct = (list: readonly ProofFinding[]) => attempt('correct', async () => {
    const receipts = await correctChapters({ projectId, eraId }, list), n = receipts.reduce((sum, row) => sum + row.corrected, 0);
    if (n) toast.withAction('success', fill(t(n === 1 ? 'press.correctedOne' : 'press.corrected'), { n }), { label: t('press.undo'), onAction: () => undoCorrections(projectId, receipts) });
  });
  const save = (kind: 'pdf' | 'print' | 'cover' | 'epub') => attempt(kind, async () => {
    const stem = sanitizeFilename(manuscript!.project.title), ready = { ...manuscript!, settings: settings! };
    let bytes: Uint8Array | Blob, name: string;
    if (kind === 'epub') { bytes = await buildEpub(ready); name = `${stem}.epub`; }
    else if (kind === 'cover') { bytes = (await mustPress({ action: 'cover', book: buildBook(ready, 'print'), pages: press.result!.pages })).pdf; name = `${stem} - ${t('press.tab.cover').toLowerCase()}.pdf`; }
    else { bytes = (await mustPress({ action: 'set', book: buildBook(ready, kind === 'print' ? 'print' : 'screen'), proofs: false })).pdf; name = kind === 'print' ? `${stem} - ${locale === 'es' ? 'imprenta' : 'print'}.pdf` : `${stem}.pdf`; }
    const kept = await window.electronAPI!.press!.keep(name, bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : bytes, 'downloads');
    if (!kept.ok) throw Error(kept.error);
    toast.withAction('success', fill(t('press.export.done'), { name: kept.path.replace(/^.*[\\/]/, '') }), { label: t('press.export.show'), onAction: () => window.electronAPI!.press!.show(kept.path) });
  });

  // Escape leaves, as in reading mode; in a field it only leaves the field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const field = (event.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (field) (field as HTMLElement).blur(); else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const step = zoom ?? fit, width = WIDTHS[step], severe = findings.filter(f => f.weight === 3).length;
  const marks = findings.length === 1 ? t('press.mark') : findings.length ? fill(t('press.marks'), { n: findings.length }) : t('press.noMarks');
  const empty = !!manuscript && !manuscript.rows.length, ideas = manuscript?.ideas ?? [];
  const waiting = (text: string) => <span role="status" className="flex items-center gap-1.5 text-xs text-text-muted"><LoaderCircle size={13} className="animate-spin" aria-hidden="true" />{text}</span>;
  return (
    <div role="dialog" aria-modal="true" aria-label={t('press.open')} className="fixed inset-0 z-40 flex flex-col bg-deep" data-testid="press-view">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2.5">
        <button type="button" onClick={onClose} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-text-muted transition hover:bg-elevated hover:text-text-primary"><ArrowLeft size={16} aria-hidden="true" />{t('common.back')}</button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-sm font-bold text-text-primary">{manuscript?.project.title}</p>
          <p className="flex flex-wrap gap-x-3 text-[11px] text-text-dim" data-testid="press-status">
            {press.result && <span>{fill(t('press.pages'), { n: press.result.pages })}</span>}
            {press.result && <span>{marks}</span>}
            {press.error && press.result && <span role="alert" className="min-w-0 truncate text-red-300" title={press.error.text}>{fill(t('press.stale'), { why: press.error.text })}</span>}
          </p>
        </div>
        {working === 'compose' ? waiting(t('press.composing')) : press.busy && press.result && waiting(t('press.setting'))}
        {press.result && <label className="flex items-center gap-2 text-xs text-text-muted"><span className="hidden sm:inline">{t('press.goTo')}</span><input type="number" aria-label={t('press.goTo')} className={`${field} max-w-16`} min={1} max={press.result.pages} value={visible} onChange={event => { const page = Number(event.target.value); if (page >= 1 && page <= press.result!.pages) { setVisible(page); spreads.current?.goTo(page); } }} /></label>}
        <div className="flex items-center gap-1">
          <button type="button" className={iconButton} onClick={() => setZoom(Math.max(0, step - 1))} disabled={step === 0} aria-label={t('press.zoomOut')} title={t('press.zoomOut')}><Minus size={15} aria-hidden="true" /></button>
          <button type="button" className={iconButton} onClick={() => setZoom(Math.min(WIDTHS.length - 1, step + 1))} disabled={step === WIDTHS.length - 1} aria-label={t('press.zoomIn')} title={t('press.zoomIn')}><Plus size={15} aria-hidden="true" /></button>
        </div>
        {!!ideas.length && <p className="w-full truncate text-[11px] text-text-dim" title={ideas.join(' · ')} data-testid="press-ideas">{fill(t(ideas.length === 1 ? 'press.ideasOne' : 'press.ideas'), { n: ideas.length, titles: ideas.join(' · ') })}</p>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div ref={desk} className="min-h-0 min-w-0 flex-1">
          {press.pdf && press.result?.info && !empty ? <Spreads handle={spreads} pdf={press.pdf} pages={press.result.pages} geometry={press.result.info.geometry} width={width} marks={findings.filter(f => f.page)} selected={selected} onSelect={finding => { setSelected(finding); setTab('proofs'); }} onPick={pick} onVisible={setVisible} />
            : <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-text-muted">
              {empty ? <p>{t('press.empty')}</p>
                : press.error ? <><p role="alert">{press.error.code === 'unavailable' ? t('press.unavailable') : press.error.text}</p><button type="button" className={button} onClick={press.again}>{t('press.retry')}</button></>
                  : waiting(t('press.setting'))}
            </div>}
        </div>
        {!empty && <aside className="flex h-1/2 min-h-0 shrink-0 flex-col border-t border-border bg-surface md:h-auto md:w-[22rem] md:border-l md:border-t-0">
          <div role="tablist" aria-label={t('press.open')} className="flex shrink-0 overflow-x-auto overflow-y-hidden border-b border-border px-2">
            {TABS.map(key => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`-mb-px shrink-0 border-b-2 px-2 py-2 text-xs ${tab === key ? 'border-accent-gold text-accent-gold' : 'border-transparent text-text-muted hover:text-text-primary'}`}>{t(`press.tab.${key}`)}</button>)}
          </div>
          <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-3">
            {settings && tab === 'proofs' && <ProofsTab findings={findings} chapterTitle={block => titles.get(chapterIdOf(block)) ?? ''} selected={selected} composing={working === 'compose' || !press.result} adjusted={!!settings.adjust} pageOf={finding => placeOf(finding)?.[0]} onSelect={select} onCompose={() => void compose()} onRelease={() => change({ adjust: undefined })} onCorrect={list => void correct(list)} />}
            {settings && tab === 'design' && <DesignTab settings={settings} change={change} pictures={pictures} onShow={picture => { if (picture.page) spreads.current?.goTo(picture.page); }} />}
            {settings && tab === 'matter' && <MatterTab settings={settings} change={change} maps={maps} />}
            {settings && tab === 'cover' && book && <CoverTab settings={settings} change={change} hasPicture={!!manuscript?.project.coverImage} blurb={manuscript?.project.blurb ?? ''} picture={press.result && <CoverPicture scope={{ book, pages: press.result.pages }} revision={JSON.stringify([settings, manuscript?.project.title])} />} />}
            {tab === 'export' && <div className="space-y-1.5">
              {(['pdf', 'print', 'cover', 'epub'] as const).map(kind => <button key={kind} type="button" data-press-export={kind} disabled={!!working || !press.result} aria-busy={working === kind} onClick={() => void save(kind)} className="block w-full rounded-lg border border-border px-3 py-2 text-left text-xs transition hover:border-accent-gold/40 hover:bg-elevated disabled:opacity-50">
                <span className="flex items-center gap-2 font-semibold text-text-primary">{t(`press.export.${kind}`)}{working === kind && <LoaderCircle size={12} className="animate-spin" aria-hidden="true" />}</span>
                <span className="text-[11px] text-text-muted">{t(`press.export.${kind}.what`)}</span>
              </button>)}
              {severe > 0 && <button type="button" className={quiet} onClick={() => setTab('proofs')}>{severe === 1 ? t('press.export.pendingOne') : fill(t('press.export.pending'), { n: severe })}</button>}
            </div>}
          </div>
        </aside>}
      </div>
    </div>
  );
}
