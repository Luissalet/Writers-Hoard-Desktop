// What a reader had in their head when a scene began, what it left them with, and
// a place to ask them. They answer from that page.
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Place } from '@/services/readers/findings';
import { askAReader } from '@/services/readers/session';
import { talksWith, type ReadersView } from '@/services/readers/store';
import { ModelDown } from '@/services/readers/run';
import { useRoomWords } from '@/services/readers/words';
import { fieldClass, smallClass } from './ui';

const part = 'space-y-1 px-3 pt-3';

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
  return <aside className="min-h-0 overflow-y-auto pb-4 text-xs text-text-muted" aria-label={say.title(reader.name)} data-testid="readers-head">
    <header className="sticky top-0 flex items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2"><span className="text-sm font-semibold text-text-primary">{say.title(reader.name)}</span><button type="button" className={smallClass} onClick={onClose}>{words.close}</button></header>
    <section className={part}><p className="text-text-dim">{words.scene(scene.title || words.untitled, scene.n)}</p></section>
    <section className={part}><h4 className="text-text-dim">{say.remembers}</h4><ul>
      {empty && <li>{scene.order ? say.blank : say.nothing}</li>}
      {recall.events.map((row, i) => <li key={`e${i}`} className={row.hazy ? 'text-text-dim' : undefined}>{row.text}{row.hazy && ` (${say.dim})`}</li>)}
      {recall.people.map((row) => <li key={row.name} className={row.hazy ? 'text-text-dim' : undefined}><b className="font-semibold text-text-primary">{row.name}</b>: {row.text}{row.hazy && ` (${say.dim})`}</li>)}
      {recall.mixed.map(({ names }) => <li key={names.join()} data-testid="readers-mixed"><b className="font-semibold text-text-primary">{say.mixed(...names)}</b></li>)}
      {recall.forgotten.length > 0 && <li>{say.forgot}: <b className="font-semibold text-text-primary">{words.and(recall.forgotten)}</b></li>}
    </ul></section>
    {recall.questions.length > 0 && <section className={part}><h4 className="text-text-dim">{say.wondered}</h4><ul>{recall.questions.map((row) => <li key={row.id}>{row.text}</li>)}</ul></section>}
    {recall.guesses.length > 0 && <section className={part}><h4 className="text-text-dim">{say.believed}</h4><ul>{recall.guesses.map((row) => <li key={row.id}>{row.text}</li>)}</ul></section>}
    <section className={part}><h4 className="text-text-dim">{say.after}</h4><ul><li>{note.happened}</li><li><b className="font-semibold text-text-primary">{reader.name}</b> {words.pulls[note.pull]}{note.why && `. ${note.why}`}</li></ul></section>
    <section className={part}>
      <h4 className="text-text-dim">{say.ask(reader.name)}</h4>
      {talks.map((talk) => <div key={talk.id} className="space-y-1 border-t border-border pt-2" data-testid="readers-talk"><p className="text-text-dim">{talk.question}</p><p className="text-text-primary">{talk.answer}</p>
        {talk.quotes.map((quote, i) => { const target = view.book.scenes.find((row) => row.writingId === quote.writingId && row.paragraphs.some(({ index }) => index === quote.paragraph)); return target && <div key={i}><button type="button" className="text-left font-serif text-text-muted underline underline-offset-2 hover:text-accent-gold" onClick={() => onPlace({ ...quote, sceneId: target.id, order: target.order })}>«{quote.quote}»</button></div>; })}</div>)}
      <form className="flex gap-2 pt-1" onSubmit={(event) => { event.preventDefault(); void ask(); }}>
        <input ref={(input) => { if (input && toAsk && !asked.current) { asked.current = true; input.focus(); } }} className={`${fieldClass} min-w-0 flex-1`} value={question} maxLength={600} placeholder={say.example} aria-label={say.ask(reader.name)} data-testid="readers-question" onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit" className={smallClass} data-testid="readers-ask" disabled={busy || !question.trim()}>{busy ? say.asking : say.send}</button>
      </form>
      <div ref={end} />
      {error && <p role="alert" className="text-red-300">{error}</p>}
    </section>
  </aside>;
}
