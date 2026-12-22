// What a reader had in their head when a scene began, what it left them with, and
// a place to ask them. They answer from that page.
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Place } from '@/services/readers/findings';
import { askAReader } from '@/services/readers/session';
import { talksWith, type ReadersView } from '@/services/readers/store';
import { ModelDown } from '@/services/readers/run';
import { useRoomWords } from '@/services/readers/words';

export default function ReaderHead({ view, readerId, sceneId, toAsk, onClose, onPlace }: { view: ReadersView; readerId: string; sceneId: string; /** Opened to ask them something. */ toAsk?: boolean; onClose: () => void; onPlace: (place: Place) => void }) {
  const words = useRoomWords(), say = words.head;
  const [question, setQuestion] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const progress = view.group.find(({ reader }) => reader.id === readerId), step = progress?.steps.find(({ scene }) => scene.id === sceneId), entry = step?.entry;
  const talks = useLiveQuery(() => talksWith(readerId), [readerId])?.filter((talk) => talk.sceneId === sceneId) ?? [];
  const stop = useRef<AbortController | null>(null), end = useRef<HTMLDivElement>(null), asked = useRef(false);
  useEffect(() => () => stop.current?.abort(), [readerId, sceneId]);
  const count = talks.length;
  useEffect(() => { if (count) end.current?.scrollIntoView({ block: 'nearest' }); }, [count]);
  if (!progress || !step || !entry) return null;
  const { reader } = progress, { recall, note } = entry, { scene } = step;
  const empty = !recall.people.length && !recall.events.length && !recall.mixed.length && !recall.questions.length && !recall.guesses.length;
  const ask = async () => {
    const text = question.trim();
    if (!text || busy) return;
    const control = new AbortController();
    stop.current = control;
    setBusy(true); setError('');
    try { await askAReader(view, readerId, sceneId, text, control.signal); setQuestion(''); }
    catch (reason) { if (!control.signal.aborted) setError(reason instanceof ModelDown ? words.noModel : say.failedAsk); }
    finally { if (stop.current === control) setBusy(false); }
  };
  return <aside className="rd-head" aria-label={say.title(reader.name)} data-testid="readers-head">
    <header><span className="rd-grow">{say.title(reader.name)}</span><button type="button" className="rd-btn" data-plain data-small onClick={onClose}>{words.close}</button></header>
    <section><p className="rd-quiet" style={{ margin: 0 }}>{words.scene(scene.title || words.untitled, scene.n)}</p></section>
    <section><h4>{say.remembers}</h4><ul>
      {empty && <li>{scene.order ? say.blank : say.nothing}</li>}
      {recall.events.map((row, i) => <li key={`e${i}`} data-dim={row.hazy}>{row.text}{row.hazy && ` (${say.dim})`}</li>)}
      {recall.people.map((row) => <li key={row.name} data-dim={row.hazy}><b>{row.name}</b>: {row.text}{row.hazy && ` (${say.dim})`}</li>)}
      {recall.mixed.map(({ names }) => <li key={names.join()} data-testid="readers-mixed"><b>{say.mixed(...names)}</b></li>)}
      {recall.forgotten.length > 0 && <li>{say.forgot}: <b>{words.and(recall.forgotten)}</b></li>}
    </ul></section>
    {recall.questions.length > 0 && <section><h4>{say.wondered}</h4><ul>{recall.questions.map((row) => <li key={row.id}>{row.text}</li>)}</ul></section>}
    {recall.guesses.length > 0 && <section><h4>{say.believed}</h4><ul>{recall.guesses.map((row) => <li key={row.id}>{row.text}</li>)}</ul></section>}
    <section><h4>{say.after}</h4><ul><li>{note.happened}</li><li><b>{reader.name}</b> {words.pulls[note.pull]}{note.why && `. ${note.why}`}</li></ul></section>
    <section>
      <h4>{say.ask(reader.name)}</h4>
      {talks.map((talk) => <div key={talk.id} className="rd-talk" data-testid="readers-talk"><p>{talk.question}</p><p>{talk.answer}</p>
        {talk.quotes.map((quote, i) => { const target = view.book.scenes.find((row) => row.writingId === quote.writingId && row.paragraphs.some(({ index }) => index === quote.paragraph)); return target && <div key={i}><button type="button" onClick={() => onPlace({ ...quote, sceneId: target.id, order: target.order })}>«{quote.quote}»</button></div>; })}</div>)}
      <form style={{ display: 'flex', gap: 6, marginTop: 8 }} onSubmit={(event) => { event.preventDefault(); void ask(); }}>
        <input ref={(input) => { if (input && toAsk && !asked.current) { asked.current = true; input.focus(); } }} className="rd-field rd-grow" value={question} maxLength={600} placeholder={say.example} aria-label={say.ask(reader.name)} data-testid="readers-question" onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit" className="rd-btn" data-testid="readers-ask" disabled={busy || !question.trim()}>{busy ? say.asking : say.send}</button>
      </form>
      <div ref={end} />
      {error && <p role="alert" style={{ margin: '6px 0 0', color: 'var(--rd-peligro)' }}>{error}</p>}
    </section>
  </aside>;
}
