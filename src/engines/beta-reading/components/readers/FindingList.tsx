// What happened to them, by kind. Each line opens the words it hangs from.
import { memo, useMemo, useState } from 'react';
import type { SceneChange } from '@/services/readers/compare';
import { FINDING_KINDS, type Finding, type Place, type Voice } from '@/services/readers/findings';
import type { ReadersView } from '@/services/readers/store';
import { useRoomWords } from '@/services/readers/words';

/** Of each kind, the ones that happen to more of them; the rest, on asking. */
const FIRST = 7;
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
      <button type="button" className="rd-item" aria-current={on || undefined} data-testid="readers-finding" data-kind={finding.kind} onClick={() => onSelect(on ? null : finding)}>
        <b>{words.find(finding, name)}</b>
        {more ? <span>{more}</span> : quote ? <q>{quote}</q> : null}
        <span className="rd-quiet">{where(finding.place)}</span>
      </button>
      {on && <div className="rd-more">
        {finding.clues && <ul>{finding.clues.map((clue) => <li key={clue.entryId + clue.quote}><button type="button" data-testid="readers-clue" onClick={() => onPlace(clue)}><b>{name(clue.readerId)}</b>, {words.ahead(clue.scenes, clue.quote)}: {clue.text}</button></li>)}</ul>}
        {finding.kind === 'twist' && !!finding.against?.length && <p className="rd-quiet">{words.surprised([...new Set(finding.against.map(({ readerId }) => name(readerId)))])}</p>}
        {finding.kind === 'open' && <>{finding.waiting && <p className="rd-quiet">{words.waiting}</p>}{!!finding.gone?.length && <p className="rd-quiet">{words.forgotIt(finding.gone.map(name))}</p>}{finding.others.length > 0 && <p className="rd-quiet">{words.gotAnswer(finding.others.map(name))}</p>}</>}
        {!finding.clues && finding.voices.length > 0 && <ul>{said(finding.voices).map((voice, i) => <li key={voice.entryId + i}><button type="button" onClick={() => onPlace(voice)}><b>{name(voice.readerId)}</b>: {voice.text}</button></li>)}</ul>}
        {finding.kind === 'split' && !!finding.against?.length && <ul>{said(finding.against).map((voice, i) => <li key={voice.entryId + i}><button type="button" onClick={() => onPlace(voice)}><b>{name(voice.readerId)}</b>: {voice.text}</button></li>)}</ul>}
        {gone && view.dismissed[finding.id] ? <p className="rd-quiet">{view.dismissed[finding.id]}</p> : null}
        <button type="button" className="rd-btn" data-small data-testid={gone ? 'readers-bring-back' : 'readers-dismiss'} onClick={() => onDismiss(finding, gone ? null : '')}>{gone ? words.bringBack : words.onPurpose}</button>
      </div>}
    </li>;
  };
  return <nav className="rd-list" aria-label={words.findings} data-testid="readers-findings">
    {view.changes.length > 0 && <><h3>{words.changed}</h3><ul className="rd-plain">{view.changes.map((change) => <Changed key={change.sceneId} view={view} change={change} onPlace={onPlace} />)}</ul></>}
    {by.map(([kind, list]) => <div key={kind}><h3>{words.kinds[kind]}<small>{list.length}</small></h3><ul className="rd-plain">{list.filter((finding, i) => i < FIRST || whole.has(kind) || finding.id === selected).map((finding) => item(finding))}</ul>{list.length > FIRST && !whole.has(kind) && <button type="button" className="rd-btn" data-plain data-small style={{ margin: '2px 6px 4px' }} data-testid="readers-more" onClick={() => setWhole((now) => new Set([...now, kind]))}>{words.more(list.length - FIRST)}</button>}</div>)}
    {!by.length && !view.changes.length && <p className="rd-quiet" style={{ padding: 12 }}>{words.nothing}</p>}
    {view.away.length > 0 && <div><h3><button type="button" className="rd-btn" data-plain data-small aria-expanded={away} onClick={() => setAway((open) => !open)}>{words.away(view.away.length)}</button></h3>{away && <ul className="rd-plain">{view.away.map((finding) => item(finding, true))}</ul>}</div>}
  </nav>;
});

function Changed({ view, change, onPlace }: { view: ReadersView; change: SceneChange; onPlace: (place: Place) => void }) {
  const words = useRoomWords(), scene = view.book.scenes[change.order];
  const gone = change.readers.reduce((sum, row) => sum + row.gone.length, 0), fresh = change.readers.reduce((sum, row) => sum + row.fresh.length, 0);
  const said = [gone > 0 && words.better(gone), fresh > 0 && words.worse(fresh), !gone && !fresh && words.same].filter(Boolean).join('. ');
  const lines = [words.line(change.interest, 'interest'), words.line(change.followed, 'followed')].filter(Boolean).join('. ');
  return <li><button type="button" className="rd-item" data-testid="readers-change" onClick={() => onPlace({ writingId: change.writingId, sceneId: change.sceneId, order: change.order, paragraph: scene.paragraphs[0].index, quote: '' })}>
    <b>{words.scene(scene.title || words.untitled, scene.n)}</b><span>{said}</span>{lines && <span className="rd-quiet">{lines}</span>}
  </button></li>;
}
