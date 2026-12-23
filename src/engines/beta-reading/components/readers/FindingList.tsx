// What happened to them, by kind. Each line opens the words it hangs from.
import { memo, useMemo, useState } from 'react';
import type { SceneChange } from '@/services/readers/compare';
import { FINDING_KINDS, type Finding, type Place, type Voice } from '@/services/readers/findings';
import type { ReadersView } from '@/services/readers/store';
import { useRoomWords } from '@/services/readers/words';
import { rowClass, smallClass } from './ui';

/** Of each kind, the ones that happen to more of them; the rest, on asking. */
const FIRST = 7;
const head = 'flex items-baseline justify-between px-3 pb-1 pt-3 text-xs font-semibold text-text-dim', lineClass = 'block w-full py-0.5 text-left hover:text-text-primary', quiet = 'mx-2 rounded px-1.5 py-0.5 text-xs text-text-muted hover:bg-elevated hover:text-text-primary';
/** The same words from the same reader, in another scene, are not said twice. */
const said = (voices: readonly Voice[]) => voices.filter((voice, i) => voices.findIndex((other) => other.readerId === voice.readerId && other.text === voice.text) === i);

export default memo(function FindingList({ view, selected, onSelect, onPlace, onDismiss }: {
  view: ReadersView; selected: string | null; onSelect: (finding: Finding | null) => void; onPlace: (place: Place) => void; onDismiss: (finding: Finding, note: string | null) => void;
}) {
  const words = useRoomWords(), [away, setAway] = useState(false), [whole, setWhole] = useState<ReadonlySet<string>>(new Set());
  const name = (id: string) => view.readers.find((reader) => reader.id === id)?.name ?? '';
  const by = useMemo(() => FINDING_KINDS.map((kind) => [kind, view.findings.filter((finding) => finding.kind === kind)] as const).filter(([, list]) => list.length), [view.findings]);
  const where = (place: Place) => { const scene = view.book.scenes[place.order]; return scene ? words.scene(scene.title || words.untitled, scene.n) : ''; };
  const item = (finding: Finding, gone = false) => {
    const on = selected === finding.id, quote = finding.place.quote;
    const more = finding.kind === 'open' ? finding.voices[0]?.text : finding.kind === 'left' ? finding.voices[0]?.text : finding.kind === 'skipped' ? `${finding.readers.length > 1 ? `${words.and(finding.readers.map(name))}, ` : ''}${words.paragraphs((finding.to ?? finding.place.paragraph) - finding.place.paragraph + 1)}` : '';
    return <li key={finding.id}>
      <button type="button" className={rowClass(on)} aria-current={on || undefined} data-testid="readers-finding" data-kind={finding.kind} onClick={() => onSelect(on ? null : finding)}>
        <b className="block text-sm font-medium text-text-primary">{words.find(finding, name)}</b>
        {more ? <span className="line-clamp-2 text-xs text-text-muted">{more}</span> : quote ? <span className="line-clamp-2 font-serif text-xs text-text-muted">«{quote}»</span> : null}
        <span className="block text-xs text-text-dim">{where(finding.place)}</span>
      </button>
      {on && <div className="space-y-1.5 border-l-2 border-accent-gold bg-elevated px-3 pb-2.5 text-xs text-text-muted">
        {finding.clues && <ul>{finding.clues.map((clue) => <li key={clue.entryId + clue.quote}><button type="button" className={lineClass} data-testid="readers-clue" onClick={() => onPlace(clue)}><b className="font-semibold text-text-primary">{name(clue.readerId)}</b>, {words.ahead(clue.scenes, clue.quote)}: {clue.text}</button></li>)}</ul>}
        {finding.kind === 'twist' && !!finding.against?.length && <p className="text-text-dim">{words.surprised([...new Set(finding.against.map(({ readerId }) => name(readerId)))])}</p>}
        {finding.kind === 'open' && <>{finding.waiting && <p className="text-text-dim">{words.waiting}</p>}{!!finding.gone?.length && <p className="text-text-dim">{words.forgotIt(finding.gone.map(name))}</p>}{finding.others.length > 0 && <p className="text-text-dim">{words.gotAnswer(finding.others.map(name))}</p>}</>}
        {!finding.clues && finding.voices.length > 0 && <ul>{said(finding.voices).map((voice, i) => <li key={voice.entryId + i}><button type="button" className={lineClass} onClick={() => onPlace(voice)}><b className="font-semibold text-text-primary">{name(voice.readerId)}</b>: {voice.text}</button></li>)}</ul>}
        {finding.kind === 'split' && !!finding.against?.length && <ul>{said(finding.against).map((voice, i) => <li key={voice.entryId + i}><button type="button" className={lineClass} onClick={() => onPlace(voice)}><b className="font-semibold text-text-primary">{name(voice.readerId)}</b>: {voice.text}</button></li>)}</ul>}
        {gone && view.dismissed[finding.id] ? <p className="text-text-dim">{view.dismissed[finding.id]}</p> : null}
        <button type="button" className={smallClass} data-testid={gone ? 'readers-bring-back' : 'readers-dismiss'} onClick={() => onDismiss(finding, gone ? null : '')}>{gone ? words.bringBack : words.onPurpose}</button>
      </div>}
    </li>;
  };
  return <nav className="min-h-0 overflow-y-auto pb-4" aria-label={words.findings} data-testid="readers-findings">
    {view.changes.length > 0 && <><h3 className={head}>{words.changed}</h3><ul>{view.changes.map((change) => <Changed key={change.sceneId} view={view} change={change} onPlace={onPlace} />)}</ul></>}
    {by.map(([kind, list]) => <div key={kind}><h3 className={head}>{words.kinds[kind]}<small className="font-normal">{list.length}</small></h3><ul>{list.filter((finding, i) => i < FIRST || whole.has(kind) || finding.id === selected).map((finding) => item(finding))}</ul>{list.length > FIRST && !whole.has(kind) && <button type="button" className={quiet} data-testid="readers-more" onClick={() => setWhole((now) => new Set([...now, kind]))}>{words.more(list.length - FIRST)}</button>}</div>)}
    {!by.length && !view.changes.length && <p className="p-3 text-xs text-text-dim">{words.nothing}</p>}
    {view.away.length > 0 && <div className="border-t border-border pt-2"><button type="button" className={quiet} aria-expanded={away} onClick={() => setAway((open) => !open)}>{words.away(view.away.length)}</button>{away && <ul>{view.away.map((finding) => item(finding, true))}</ul>}</div>}
  </nav>;
});

function Changed({ view, change, onPlace }: { view: ReadersView; change: SceneChange; onPlace: (place: Place) => void }) {
  const words = useRoomWords(), scene = view.book.scenes[change.order];
  const gone = change.readers.reduce((sum, row) => sum + row.gone.length, 0), fresh = change.readers.reduce((sum, row) => sum + row.fresh.length, 0);
  const said = [gone > 0 && words.better(gone), fresh > 0 && words.worse(fresh), !gone && !fresh && words.same].filter(Boolean).join('. ');
  const lines = [words.line(change.interest, 'interest'), words.line(change.followed, 'followed')].filter(Boolean).join('. ');
  return <li><button type="button" className={rowClass(false)} data-testid="readers-change" onClick={() => onPlace({ writingId: change.writingId, sceneId: change.sceneId, order: change.order, paragraph: scene.paragraphs[0].index, quote: '' })}>
    <b className="block text-sm font-medium text-text-primary">{words.scene(scene.title || words.untitled, scene.n)}</b><span className="block text-xs text-text-muted">{said}</span>{lines && <span className="block text-xs text-text-dim">{lines}</span>}
  </button></li>;
}
