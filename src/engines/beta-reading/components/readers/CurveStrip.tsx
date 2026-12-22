// The whole book in one line: how much each scene pulled and how much of it was
// followed. The line under the pointer is the scene; a click goes to it.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SceneChange } from '@/services/readers/compare';
import type { SceneCurve } from '@/services/readers/curves';
import type { Finding, FindingKind } from '@/services/readers/findings';
import type { ReadersView } from '@/services/readers/store';
import { smooth } from './smooth';
import { useRoomWords } from '@/services/readers/words';

export type Measure = 'interest' | 'followed';
const LEFT = 92, RIGHT = 72, TOP = 12, FLOOR = 88, TRACK = 101, CHAPTERS = 122;

function Glyph({ kind, x, y, on }: { kind: FindingKind; x: number; y: number; on: boolean }) {
  const shape: Record<FindingKind, string> = {
    lost: `M${x - 4} ${y}q2-4 4 0t4 0`, twist: `M${x} ${y - 4.5}l4.5 4.5l-4.5 4.5l-4.5-4.5z`, open: `M${x + 3} ${y - 3}a4 4 0 1 0 0 6`, mixed: `M${x - 4.5} ${y - 3}h6v6h-6zM${x - 1.5} ${y - 4.5}h6v6`,
    left: `M${x} ${y - 5}v10M${x - 3.5} ${y + 5}h7`, forgot: `M${x - 4} ${y}h2M${x - 1} ${y}h2M${x + 2} ${y}h2`, skipped: `M${x - 4} ${y - 3}l4 3l-4 3M${x + 1} ${y - 3}l4 3l-4 3`, split: `M${x} ${y + 4}v-4l-4-4M${x} ${y}l4-4`, distrust: `M${x - 4} ${y - 3}h8v3q0 4-4 5q-4-1-4-5z`,
  };
  return <path className="rd-glyph" d={shape[kind]} data-on={on || undefined} data-solid={kind === 'twist' || undefined} />;
}

export default function CurveStrip({ view, measures, readerId, at, selected, changes, onScene, onFinding }: {
  view: ReadersView; measures: readonly Measure[]; readerId: string; at: string | null; selected: string | null; changes: readonly SceneChange[];
  onScene: (sceneId: string) => void; onFinding: (finding: Finding) => void;
}) {
  const words = useRoomWords(), host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0), [over, setOver] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (!host.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watch.observe(host.current);
    return () => watch.disconnect();
  }, []);
  const { curves, book } = view, total = Math.max(1, curves.reduce((sum, { words: n }) => sum + n, 0)), span = Math.max(10, width - LEFT - RIGHT);
  const x = (n: number) => LEFT + (n / total) * span, y = (value: number) => FLOOR - value * (FLOOR - TOP), middle = (curve: SceneCurve) => x(curve.start + curve.words / 2);
  const value = (curve: SceneCurve, measure: Measure): number | null => { const point = curve[measure]; return point ? (readerId ? point.by[readerId] ?? null : point.mean) : null; };
  const chapters = useMemo(() => curves.filter((curve, i) => i === 0 || curves[i - 1].writingId !== curve.writingId), [curves]);
  const hovered = curves.find(({ sceneId }) => sceneId === over), hoveredScene = hovered && book.scenes[hovered.order];
  // One beside another on the track; when a long book has more than fit, the ones that matter most stay.
  const marks: Array<{ finding: Finding; cx: number }> = [];
  for (const finding of [...view.findings].sort((a, b) => Number(b.id === selected) - Number(a.id === selected))) {
    const curve = curves[finding.place.order], reach = Math.max(13, x(curve.start + curve.words) - x(curve.start)) / 2;
    const cx = [0, 13, -13, 26, -26, 39, -39].filter((by) => Math.abs(by) <= reach).map((by) => middle(curve) + by).find((at_) => marks.every((mark) => Math.abs(mark.cx - at_) >= 12.5));
    if (cx !== undefined) marks.push({ finding, cx });
  }
  const each = [1, 2, 5, 10, 20, 50].find((step) => (step * span) / Math.max(1, chapters.length) >= 22) ?? 100, crowded = span / Math.max(1, curves.length) < 14;
  const lines = measures.map((measure) => {
    // A gap where nobody has read yet.
    const runs: Array<Array<readonly [number, number]>> = [[]];
    for (const curve of curves) { const v = value(curve, measure); if (v === null) { if (runs.at(-1)!.length) runs.push([]); } else runs.at(-1)!.push([middle(curve), y(v)]); }
    return { measure, runs: runs.filter((run) => run.length) };
  });
  const read = curves.filter((curve) => curve[measures[0]]);
  const band = !readerId && read.length > 1 ? `${smooth(read.map((curve) => [middle(curve), y(curve[measures[0]]!.high)]))}L${[...read].reverse().map((curve) => `${middle(curve)} ${y(curve[measures[0]]!.low)}`).join('L')}Z` : '';
  const here = curves.find(({ sceneId }) => sceneId === at);

  return <div ref={host} className="rd-curve" data-testid="readers-curve">
    {width > 0 && <svg role="img" aria-label={`${words.curves}: ${measures.map((measure) => words[measure]).join(', ')}`} viewBox={`0 0 ${width} 128`}>
      <text x={12} y={TOP + 5}>{words.axis[measures[0]][0]}</text><text x={12} y={FLOOR + 2}>{words.axis[measures[0]][1]}</text>
      {measures.length > 1 && <><text x={width - 12} y={TOP + 5} textAnchor="end" style={{ fill: 'var(--rd-sigue)' }}>{words.axis.followed[0]}</text><text x={width - 12} y={FLOOR + 2} textAnchor="end" style={{ fill: 'var(--rd-sigue)' }}>{words.axis.followed[1]}</text></>}
      <path d={`M${LEFT} ${y(0.5)}H${width - RIGHT}`} stroke="var(--rd-linea)" />
      {chapters.map((curve, i) => {
        const from = x(curve.start), to = x(chapters[i + 1]?.start ?? total), label = book.scenes[curve.order].chapter;
        return <g key={curve.sceneId}>{i > 0 && (each === 1 || i % each === 0) && <path d={`M${from} ${TOP - 4}V${CHAPTERS - 8}`} stroke="var(--rd-linea)" />}{(each === 1 ? to - from > 16 : i === 0 || (label ?? i + 1) % each === 0) && <text x={(from + to) / 2} y={CHAPTERS} textAnchor="middle">{label ?? ''}</text>}</g>;
      })}
      {band && <path d={band} fill="var(--rd-tinta)" opacity={0.07} data-look="data" />}
      {here && <rect x={x(here.start)} y={TOP - 6} width={Math.max(2, x(here.start + here.words) - x(here.start))} height={FLOOR - TOP + 12} fill="var(--rd-elegido)" />}
      {lines.map(({ measure, runs }) => runs.map((run, i) => <path key={`${measure}${i}`} d={smooth(run)} fill="none" stroke={measure === 'interest' ? 'var(--rd-tinta)' : 'var(--rd-sigue)'} strokeWidth={1.8} strokeLinecap="round" data-look="data" />))}
      {readerId && lines.slice(0, 1).map(({ measure }) => <path key="all" d={smooth(read.map((curve) => [middle(curve), y(curve[measure]!.mean)]))} fill="none" stroke="var(--rd-tinta-3)" strokeWidth={1} strokeDasharray="3 3" />)}
      {lines.map(({ measure }) => curves.map((curve) => { const v = value(curve, measure); return v === null || (crowded && curve.sceneId !== over && curve.sceneId !== at && !curve.old) ? null : <circle key={`${measure}${curve.sceneId}`} cx={middle(curve)} cy={y(v)} r={curve.sceneId === over || curve.sceneId === at ? 3.4 : 2.2} fill={curve.old ? 'var(--rd-base)' : measure === 'interest' ? 'var(--rd-tinta)' : 'var(--rd-sigue)'} stroke={measure === 'interest' ? 'var(--rd-tinta)' : 'var(--rd-sigue)'} data-look="data" />; }))}
      {changes.flatMap((change) => measures.map((measure) => {
        const curve = curves[change.order], mine = readerId ? change.readers.filter((row) => row.readerId === readerId) : change.readers;
        if (!curve || !mine.length) return null;
        const old = mine.reduce((sum, row) => sum + row.before[measure], 0) / mine.length, now = mine.reduce((sum, row) => sum + row.now[measure], 0) / mine.length, cx = middle(curve) + (measure === 'followed' ? 5 : 0);
        return <g key={`${change.sceneId}${measure}`} data-testid="readers-before"><path d={`M${cx} ${y(old)}V${y(now)}`} stroke="var(--rd-acento)" strokeWidth={1.4} /><circle cx={cx} cy={y(old)} r={2.6} fill="var(--rd-base)" stroke="var(--rd-acento)" /></g>;
      }))}
      {curves.map((curve) => <rect key={curve.sceneId} className="rd-hit" x={x(curve.start)} y={0} width={Math.max(2, x(curve.start + curve.words) - x(curve.start))} height={FLOOR + 4} data-scene-hit={curve.sceneId}
        onPointerEnter={() => setOver(curve.sceneId)} onPointerLeave={() => setOver(null)} onClick={() => onScene(curve.sceneId)} />)}
      {marks.map(({ finding, cx }) => <g key={finding.id} role="button" tabIndex={-1} aria-label={words.find(finding, (id) => view.readers.find((reader) => reader.id === id)?.name ?? '')} onClick={() => onFinding(finding)}><title>{`${words.kinds[finding.kind]}: ${words.find(finding, (id) => view.readers.find((reader) => reader.id === id)?.name ?? '')}`}</title><rect x={cx - 6.5} y={TRACK - 7} width={13} height={14} fill="transparent" /><Glyph kind={finding.kind} x={cx} y={TRACK} on={selected === finding.id} /></g>)}
    </svg>}
    {hovered && hoveredScene && <div className="rd-curve-tip" style={middle(hovered) > width / 2 ? { right: width - middle(hovered) + 12 } : { left: middle(hovered) + 12 }}>
      <b>{words.scene(hoveredScene.title || words.untitled, hoveredScene.n)}</b>
      {hovered.interest ? <Pulls view={view} order={hovered.order} /> : <div className="rd-quiet">{words.group.read(0, 1)}</div>}
    </div>}
  </div>;
}

/** What each one would do after a scene, together when they agree. */
function Pulls({ view, order }: { view: ReadersView; order: number }) {
  const words = useRoomWords(), by = new Map<string, string[]>();
  for (const { reader, steps } of view.group) { const pull = steps[order]?.entry?.note.pull; if (pull) by.set(pull, [...(by.get(pull) ?? []), reader.name]); }
  return <>{(['hooked', 'wants', 'goes', 'drags', 'stop'] as const).filter((pull) => by.has(pull)).map((pull) => <div key={pull}>{words.and(by.get(pull)!)}: {words.pulls[pull]}</div>)}</>;
}
