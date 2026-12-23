import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type MouseEvent, type Ref } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useTranslation } from '@/i18n/useTranslation';
import type { BookGeometry, ProofFinding } from '@/engines/writings/press/types';
import { drawPage } from './pdf';
import { fill, markOf, nameOf } from './strings';

export interface SpreadsHandle { goTo: (page: number, y?: number) => void }
interface Props {
  pdf: PDFDocumentProxy;
  pages: number;
  geometry: BookGeometry;
  /** Width of one page in CSS pixels. */
  width: number;
  /** Number printed on the first sheet, when it is not 1. */
  firstPage?: number;
  marks: readonly ProofFinding[];
  selected?: ProofFinding;
  onSelect?: (finding: ProofFinding) => void;
  /** A point of a page, in points from its top left corner. */
  onPick: (page: number, x: number, y: number) => void;
  onVisible?: (page: number) => void;
  handle?: Ref<SpreadsHandle>;
}

function Page({ pdf, number, printed, width, height, near, marks, selected, geometry, onPick, onSelect }: { pdf: PDFDocumentProxy; number: number; printed: number; width: number; height: number; near: boolean } & Pick<Props, 'marks' | 'selected' | 'geometry' | 'onPick' | 'onSelect'>) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (near && canvas.current) void drawPage(pdf, number, canvas.current, width); }, [pdf, number, width, near]);
  const scale = width / geometry.width;
  const click = (event: MouseEvent<HTMLElement>): void => { const box = event.currentTarget.getBoundingClientRect(); onPick(number, (event.clientX - box.left) / scale, (event.clientY - box.top) / scale); };
  return (
    <div className="relative shrink-0 bg-white shadow-md shadow-black/50" style={{ width, height }} data-press-page={number}>
      <canvas ref={canvas} className="block h-full w-full" role="img" aria-label={fill(t('press.page'), { n: printed })} />
      <button type="button" className="absolute inset-0 cursor-text" onClick={click} aria-label={t('press.pick')} title={t('press.pick')} tabIndex={-1} />
      {marks.map((mark, index) => mark.from && mark.to && (
        <button key={index} type="button" data-press-mark={mark.kind} aria-label={nameOf(t, mark)} title={nameOf(t, mark)}
          onClick={() => onSelect?.(mark)}
          className={`absolute rounded-sm aria-pressed:ring-2 aria-pressed:ring-accent-amber ${markOf(mark.weight)}`} aria-pressed={mark === selected}
          style={{ left: (mark.from.x - 3) * scale, top: (mark.from.y - geometry.leading * 0.74) * scale, width: Math.max(10, mark.to.x - mark.from.x + 6) * scale, height: (mark.to.y - mark.from.y + geometry.leading) * scale }} />
      ))}
    </div>
  );
}

/** Facing pages in a column, drawn as they come near the window. */
export default function Spreads({ pdf, pages, geometry, width, firstPage = 1, marks, selected, onSelect, onPick, onVisible, handle }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState<ReadonlySet<number>>(() => new Set([0, 1]));
  const height = Math.round(width * geometry.height / geometry.width);
  const spreads = useMemo(() => {
    const out: [number | null, number | null][] = [];
    for (let page = 1; page <= pages;) { if (page % 2) { out.push([null, page]); page += 1; } else { out.push([page, page < pages ? page + 1 : null]); page += 2; } }
    return out;
  }, [pages]);
  const byPage = useMemo(() => { const map = new Map<number, ProofFinding[]>(); for (const mark of marks) if (mark.page && mark.from) map.set(mark.page, [...(map.get(mark.page) ?? []), mark]); return map; }, [marks]);
  const visible = useRef(onVisible);
  useEffect(() => { visible.current = onVisible; });

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const inView = new Map<number, number>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) { const index = Number((entry.target as HTMLElement).dataset.spread); if (entry.isIntersecting) inView.set(index, entry.intersectionRatio); else inView.delete(index); }
      if (!inView.size) return;
      const indexes = [...inView.keys()], top = [...inView].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      setNear(new Set(indexes.flatMap(i => [i - 1, i, i + 1])));
      const spread = spreads[top];
      if (spread) visible.current?.(spread[0] ?? spread[1] ?? 1);
    }, { root, rootMargin: '30% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] });
    root.querySelectorAll('[data-spread]').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [spreads, height]);

  const goTo = useCallback((page: number, y = 0) => {
    const root = scroller.current, node = root?.querySelector<HTMLElement>(`[data-spread="${Math.floor(page / 2)}"]`);
    if (root && node) root.scrollTo({ top: node.offsetTop - root.clientHeight * 0.3 + y * height / geometry.height, behavior: Math.abs(node.offsetTop - root.scrollTop) < root.clientHeight * 3 ? 'smooth' : 'auto' });
  }, [height, geometry.height]);
  useImperativeHandle(handle, () => ({ goTo }), [goTo]);

  const page = (number: number, index: number) => <Page pdf={pdf} number={number} printed={number + firstPage - 1} width={width} height={height} near={near.has(index)} marks={byPage.get(number) ?? []} selected={selected} geometry={geometry} onPick={onPick} onSelect={onSelect} />;
  return (
    <div ref={scroller} className="relative h-full overflow-auto outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent-gold/60" data-testid="press-spreads" tabIndex={0}>
      <div className="mx-auto flex w-max flex-col gap-6 p-6">
        {spreads.map(([left, right], index) => (
          <div key={index} data-spread={index} className="flex" style={{ width: width * 2, height }}>
            {left ? page(left, index) : <div style={{ width, height }} />}
            {right ? page(right, index) : <div style={{ width, height }} />}
          </div>
        ))}
      </div>
    </div>
  );
}
