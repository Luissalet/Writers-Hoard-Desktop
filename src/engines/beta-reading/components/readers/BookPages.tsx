// The book itself, read with their notes beside it: each one level with its
// words, and down the left edge the same two lines of the strip, paragraph by
// paragraph.
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { pulseOf } from '@/services/readers/curves';
import type { Finding, Place } from '@/services/readers/findings';
import type { ReadersView } from '@/services/readers/store';
import { notesOf, piecesOf, type MarginNote, type NoteKind } from '@/services/readers/marginNotes';
import { nameOf } from '@/services/readers/people';
import { useRoomWords, type RoomWords } from '@/services/readers/words';
import { INK, smallClass } from './ui';

export interface PagesHandle { go: (place: Pick<Place, 'sceneId' | 'paragraph'>, smooth?: boolean) => void }
const GAP = 7, PULSE = 24;
/** How each kind of note is drawn under its words. */
const LINE: Partial<Record<NoteKind, string>> = { lost: 'decoration-wavy', question: 'decoration-dashed', guess: 'decoration-dashed', comment: 'decoration-2' };
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A dash never parts from the word it opens or closes. */
const held = (text: string) => (text.includes('—') ? text.split(/(\S*—\S*)/).map((part, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part)) : text);

/** The notes a finding hangs from. */
function voicesIn(finding: Finding | null): ((note: MarginNote) => boolean) | null {
  if (!finding) return null;
  const voices = [...finding.voices, ...(finding.clues ?? []), ...(finding.against ?? [])];
  return (note) => voices.some((voice) => voice.entryId === note.entryId && voice.paragraph === note.paragraph && (voice.text === note.text || (!!voice.quote && voice.quote === note.quote)))
    || (finding.kind === 'left' && note.kind === 'left' && finding.readers.includes(note.readerId)) || (finding.kind === 'twist' && note.kind === 'settled' && finding.readers.includes(note.readerId) && note.paragraph === finding.place.paragraph);
}

export default function BookPages({ view, readerId, finding, focus, narrow, onNote, onMark, onAt, onOpenChapter, handle }: {
  view: ReadersView; readerId: string; /** The notes go under each scene instead of beside it. */ narrow: boolean; finding: Finding | null;
  /** Notes in hand, by id. */
  focus: ReadonlySet<string>;
  onNote: (note: MarginNote, sceneId: string) => void; onMark: (ids: string[]) => void; onAt: (sceneId: string) => void; onOpenChapter: (writingId: string) => void; handle: Ref<PagesHandle>;
}) {
  const words = useRoomWords(), scroller = useRef<HTMLDivElement>(null), { scenes } = view.book;
  useImperativeHandle(handle, () => ({
    go({ sceneId, paragraph }, smooth = true) {
      const box = scroller.current, section = box?.querySelector<HTMLElement>(`[data-scene="${CSS.escape(sceneId)}"]`);
      if (!box || !section) return;
      const place = () => { const target = section.querySelector<HTMLElement>(`[data-p="${paragraph}"]`) ?? section; return box.scrollTop + target.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * 0.26; };
      // Scenes off screen have only an estimated height: go near first, then to the place itself.
      const far = Math.abs(place() - box.scrollTop) > box.clientHeight * 2;
      box.scrollTo({ top: place(), behavior: smooth && !far && !calm() ? 'smooth' : 'auto' });
      if (far) requestAnimationFrame(() => requestAnimationFrame(() => box.scrollTo({ top: place() })));
    },
  }), []);
  // The scene under the eye, a third of the way down.
  const at = useRef('');
  const look = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    const line = box.getBoundingClientRect().top + box.clientHeight * 0.32;
    let found = '';
    for (const section of box.querySelectorAll<HTMLElement>('[data-scene]')) { if (section.getBoundingClientRect().top > line) break; found = section.dataset.scene!; }
    found ||= scenes[0]?.id ?? '';
    if (found && found !== at.current) { at.current = found; onAt(found); }
  }, [onAt, scenes]);
  useEffect(() => {
    let frame = 0;
    const box = scroller.current, moved = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(look); };
    look();
    box?.addEventListener('scroll', moved, { passive: true });
    return () => { cancelAnimationFrame(frame); box?.removeEventListener('scroll', moved); };
  }, [look]);
  const lit = useMemo(() => voicesIn(finding), [finding]);
  return <div ref={scroller} className="min-h-0 overflow-y-auto pb-[30vh]" tabIndex={-1} data-testid="readers-pages">
    {scenes.map((scene) => <Scene key={scene.id} view={view} order={scene.order} words={words} readerId={readerId} lit={lit} focus={focus} narrow={narrow} finding={finding?.place.sceneId === scene.id ? finding : null} onNote={onNote} onMark={onMark} onOpenChapter={onOpenChapter} />)}
  </div>;
}

const Scene = memo(function Scene({ view, order, words, readerId, lit, focus, narrow, finding, onNote, onMark, onOpenChapter }: {
  view: ReadersView; order: number; words: RoomWords; readerId: string; lit: ((note: MarginNote) => boolean) | null; focus: ReadonlySet<string>; narrow: boolean; finding: Finding | null;
  onNote: (note: MarginNote, sceneId: string) => void; onMark: (ids: string[]) => void; onOpenChapter: (writingId: string) => void;
}) {
  const scene = view.book.scenes[order], first = scene.n === 0, last = view.book.scenes[order + 1]?.writingId !== scene.writingId;
  const root = useRef<HTMLElement>(null), [near, setNear] = useState(false);
  const [layout, setLayout] = useState<{ tops: Record<string, number>; height: number; rows: Array<[number, number]> }>({ tops: {}, height: 0, rows: [] });
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setNear(true); }, { root: root.current?.closest('[data-testid="readers-pages"]'), rootMargin: '900px 0px' });
    if (root.current) watch.observe(root.current);
    return () => watch.disconnect();
  }, []);
  const notes = useMemo(() => notesOf(view, order, words, readerId), [view, order, words, readerId]);
  const steps = useMemo(() => view.group.filter(({ reader }) => !readerId || reader.id === readerId).map(({ steps: list }) => list[order]), [view, readerId, order]);
  const entries = useMemo(() => steps.flatMap(({ entry }) => (entry ? [entry] : [])), [steps]);
  const changed = entries.length > 0 && steps.some(({ state }) => state === 'changed'), change = view.changes.find((row) => row.sceneId === scene.id);
  const italics = view.italics[scene.writingId] ?? {}, name = (id: string) => nameOf(view.readers, id);
  const slid = (index: number) => entries.filter(({ note }) => note.skipped.some(({ from, to }) => index >= from && index <= to)).length;
  const on = (note: MarginNote) => focus.has(note.id) || Boolean(lit?.(note));
  const some = notes.some(on);

  const measure = useCallback(() => {
    const box = root.current;
    if (!box) return;
    const origin = box.getBoundingClientRect().top, rows: Array<[number, number]> = [], tops: Record<string, number> = {};
    const lines = new Map<number, HTMLElement>();
    for (const line of box.querySelectorAll<HTMLElement>('[data-p]')) { const rect = line.getBoundingClientRect(); lines.set(Number(line.dataset.p), line); rows.push([rect.top - origin, rect.height]); }
    const placed = [...box.querySelectorAll<HTMLElement>('[data-note-row]')].map((element) => {
      const id = element.dataset.noteRow!, mark = box.querySelector<HTMLElement>(`[data-notes~="${CSS.escape(id)}"]`), line = mark ?? lines.get(Number(element.dataset.at));
      return { id, element, want: line ? (mark?.getClientRects()[0] ?? line.getBoundingClientRect()).top - origin + (mark ? 2 : 4) : 0 };
    }).sort((a, b) => a.want - b.want);
    let floor = 0;
    for (const { id, element, want } of placed) { tops[id] = Math.max(floor, want); floor = tops[id] + element.offsetHeight + GAP; }
    // What does not fit below goes up into the room there is.
    let ceiling = Math.max(box.querySelector<HTMLElement>('[data-sheet]')?.offsetHeight ?? 0, 0);
    for (const { id, element } of [...placed].reverse()) { if (tops[id] + element.offsetHeight <= ceiling) break; tops[id] = Math.max(0, ceiling - element.offsetHeight); ceiling = tops[id] - GAP; }
    floor = 0;
    for (const { id, element } of placed) { tops[id] = Math.max(floor, tops[id]); floor = tops[id] + element.offsetHeight + GAP; }
    const next = { tops, height: Math.ceil(floor), rows };
    setLayout((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  }, []);
  useLayoutEffect(() => {
    if (!near || !root.current) return;
    const watch = new ResizeObserver(() => measure());
    const sheet = root.current.querySelector('[data-sheet]');
    if (sheet) watch.observe(sheet);
    for (const note of root.current.querySelectorAll('[data-note-row]')) watch.observe(note);
    return () => watch.disconnect();
  }, [near, measure, notes]);

  const pulse = useMemo(() => (near ? pulseOf(scene, entries) : []), [near, scene, entries]);
  // Drawn out from the edge of the page: the wider, the more it pulls.
  const trace = (key: 'interest' | 'followed') => pulse.flatMap((row, i) => { const box = layout.rows[i], x = (PULSE + 4 - row[key] * PULSE).toFixed(1); return box ? [...(i ? [] : [`${x} ${box[0].toFixed(1)}`]), `${x} ${(box[0] + box[1] / 2).toFixed(1)}`, ...(i === pulse.length - 1 ? [`${x} ${(box[0] + box[1]).toFixed(1)}`] : [])] : []; });
  return <section ref={root} className={`relative grid [contain-intrinsic-size:auto_900px] [content-visibility:auto] ${narrow ? 'grid-cols-[20px_minmax(0,1fr)]' : 'grid-cols-[32px_minmax(0,1fr)_220px]'} ${last ? 'pb-8' : ''}`} data-scene={scene.id}>
    <div className="relative" aria-hidden="true">{pulse.length > 1 && layout.rows.length === pulse.length && <svg className="absolute inset-0 h-full w-8 overflow-visible"><path d={`M${PULSE + 4} ${layout.rows[0][0]}L${trace('interest').join('L')}L${PULSE + 4} ${layout.rows.at(-1)![0] + layout.rows.at(-1)![1]}Z`} fill={INK.interest} opacity={0.12} /><path d={`M${trace('interest').join('L')}`} fill="none" stroke={INK.interest} strokeWidth={1} strokeLinejoin="round" /><path d={`M${trace('followed').join('L')}`} fill="none" stroke={INK.followed} strokeWidth={1.4} strokeLinejoin="round" /></svg>}</div>
    <div className={`px-4 font-serif text-[15px] leading-[26px] text-text-primary ${first ? 'pt-5' : ''}`} data-sheet lang={view.locale}>
      {first && <h2 className="mb-3 text-lg font-bold">{scene.chapter !== null && <small className="block font-sans text-xs font-normal text-text-dim">{words.chapter(scene.chapter)}</small>}{scene.title || words.untitled}</h2>}
      {!first && <div className="py-2 text-center text-text-dim" aria-hidden="true">{scene.opens === 'break' ? '⁂' : ''}</div>}
      {(changed || change) && <div className="mb-2 border-l-2 border-accent-gold bg-accent-gold/10 px-2.5 py-1.5 font-sans text-xs leading-5 text-text-muted" role="note">
        {changed ? words.sceneChanged(notes.length) : change && <>{words.compare(words.and(change.readers.map((row) => name(row.readerId))))}{change.readers.some((row) => row.gone.length) && <> {words.noLonger}: {[...new Set(change.readers.flatMap((row) => row.gone.map(({ text }) => `«${text}»`)))].slice(0, 3).join(' ')}</>}</>}
      </div>}
      {scene.paragraphs.map(({ index, text }) => {
        const mine = notes.filter((note) => note.paragraph === index), over = slid(index);
        const passed = finding?.kind === 'skipped' && index >= finding.place.paragraph && index <= (finding.to ?? finding.place.paragraph);
        return <p key={index} data-p={index} className={`mb-2 ${passed ? 'border-l-2 border-accent-gold pl-2' : ''} ${over * 2 > entries.length || passed ? 'text-text-dim' : ''}`} title={over ? words.slidBy(over, entries.length) : undefined}>
          {piecesOf(text.normalize('NFC'), mine, italics[index]).map((piece, i) => {
            const text = held(piece.text), body = piece.italic ? <em>{text}</em> : text;
            if (!piece.notes.length) return <span key={i}>{body}</span>;
            const active = mine.some((note) => piece.notes.includes(note.id) && on(note)) || (finding?.place.paragraph === index && !!finding.place.quote && finding.place.quote.includes(piece.text.trim()));
            return <span key={i} className={`cursor-pointer underline underline-offset-4 hover:bg-accent-gold/20 ${LINE[piece.kind!] ?? ''} ${active ? 'bg-accent-gold/25 decoration-accent-gold' : 'decoration-text-dim'}`} data-notes={piece.notes.join(' ')} onClick={() => onMark(piece.notes)}>{body}</span>;
          })}
        </p>;
      })}
    </div>
    <div className={narrow ? 'col-span-2 px-4 pb-4 pt-2' : 'relative pl-2 pr-3'}>{near && <div className="relative" style={narrow ? undefined : { height: layout.height }}>
      {notes.map((note) => <button key={note.id} type="button" className={`${narrow ? 'block w-full' : 'absolute inset-x-0'} rounded border-l px-2 py-0.5 text-left text-xs leading-[17px] hover:z-10 hover:bg-elevated ${on(note) ? 'z-10 border-accent-gold bg-elevated text-text-primary' : `border-transparent text-text-muted ${some ? 'opacity-45' : ''}`}`} data-testid="readers-note" data-kind={note.kind} data-note-row={note.id} data-at={note.paragraph} data-on={on(note) || undefined} style={narrow ? undefined : { top: layout.tops[note.id] ?? 0 }} onClick={() => onNote(note, scene.id)}>
        <span className={on(note) || narrow ? undefined : 'line-clamp-2'}><b className="font-semibold text-text-primary">{name(note.readerId)}</b> <em className="not-italic text-text-dim">{note.lead}</em>{note.text ? <>. {note.text}</> : null}</span>
      </button>)}
    </div>}
    {first && <button type="button" className={`${smallClass} absolute right-3 top-2 z-10 bg-surface`} onClick={() => onOpenChapter(scene.writingId)}>{words.openChapter}</button>}</div>
  </section>;
});
