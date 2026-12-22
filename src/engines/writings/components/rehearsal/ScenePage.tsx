// The scene as it goes, on paper: the author's opening, then one turn after
// another. What each one keeps to themselves is at the margin, beside the turn
// in hand, and only the author reads it.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cardOf } from '@/engines/writings/rehearsal/cards';
import { proseGroup } from '@/engines/writings/rehearsal/narrate';
import { childrenOf, tipFrom } from '@/engines/writings/rehearsal/tree';
import type { Beat } from '@/engines/writings/rehearsal/types';
import { deed, happening, lineAsWritten } from '@/engines/writings/rehearsal/wall';
import { toast } from '@/components/common/toast';
import { bringTurns, editRehearsal, leaveOut, moveTo } from '@/services/rehearsal/store';
import { listed, whyBack, type RehearsalCopy } from './copy';
import type { OpenRehearsal, SceneVoices } from './useRehearsal';

interface Props {
  open: OpenRehearsal;
  voices: SceneVoices;
  copy: RehearsalCopy;
  locale: 'es' | 'en';
  chosen: string | null;
  onChoose: (id: string | null) => void;
  /** Runs something that talks to the model, and shows what went wrong if it does. */
  act: (work: () => Promise<unknown>) => void;
  onTell: () => void;
  /** Turns in hand, from any take, to be put after another. */
  picked: readonly string[];
  onPick: (ids: readonly string[]) => void;
}

const paragraphs = (text: string): string[] => text.split(/\n+/).filter((row) => row.trim());
const dash = (line: string): string => /^[—–-]/.test(line.trim()) ? line : `—${line}`;

export default function ScenePage({ open, voices, copy, locale, chosen, onChoose, act, onTell, picked, onPick }: Props) {
  const { rehearsal, path, live, names, take } = open, page = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null), follow = useRef(true);
  const cut = path.find((beat) => beat.kind === 'cut'), last = cut?.keep ? path.findIndex(({ id }) => id === cut.keep) : -1;
  const out = new Set(take.out ?? []);

  // The page follows the scene while the reader is at the end of it, and stays put when they are not.
  useEffect(() => {
    const box = page.current?.closest('.wh-reh-scroll');
    if (!box) return;
    const watch = () => { follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 140; };
    box.addEventListener('scroll', watch, { passive: true });
    return () => box.removeEventListener('scroll', watch);
  }, []);
  useLayoutEffect(() => { if (follow.current) end.current?.scrollIntoView({ block: 'end' }); }, [path.length, live.asking.length, live.back]);

  return (
    <div className="wh-reh-page" ref={page}>
      <article className="wh-reh-paper" aria-label={copy.scene}>
        {rehearsal.setup.opening && <div className="wh-reh-opening" data-look="content">{paragraphs(rehearsal.setup.opening).map((row, index) => <p key={index}>{row}</p>)}</div>}
        <ol className="wh-reh-beats">
          {path.map((beat, index) => (
            <Row key={beat.id} beat={beat} previous={path[index - 1]} after={last >= 0 && index > last && beat.kind !== 'cut'} out={out.has(beat.id)} saying={voices.saying === beat.id} chosen={chosen === beat.id} {...{ open, copy, locale, onChoose, picked }}>
              {chosen === beat.id && beat.kind === 'turn' && <Margin {...{ beat, open, voices, copy, locale, act, onChoose, picked, onPick }} out={out.has(beat.id)} onClose={() => onChoose(null)} />}
              {beat.kind === 'cut' && beat.id === path.at(-1)?.id && live.phase === 'idle' && (
                <div className="wh-reh-cut-do">
                  <button type="button" className="h-btn h-btn-s" onClick={onTell}>{copy.tell}</button>
                  <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => act(() => open.session.play())}>{copy.goOn}</button>
                </div>
              )}
            </Row>
          ))}
        </ol>
        <Coming live={live} names={names} copy={copy} locale={locale} />
        <div ref={end} />
      </article>
    </div>
  );
}

function Coming({ live, names, copy, locale }: Pick<OpenRehearsal, 'live' | 'names'> & Pick<Props, 'copy' | 'locale'>) {
  if (live.phase === 'preparing') return <p className="wh-reh-coming" role="status"><span className="h-carga">{copy.reading}</span></p>;
  if (live.phase !== 'playing' || !live.asking.length) return null;
  const waiting = live.asking.filter((id) => !(id in live.ready));
  const text = live.back ? copy.sentBack(names[live.back.role], whyBack(live.back.faults, locale)) : copy.thinking(listed((waiting.length ? waiting : live.asking).map((id) => names[id]), copy.and));
  return <p className="wh-reh-coming" role="status"><span className="h-carga">{text}</span>{live.waiting > 0 && <small>{copy.waiting(live.waiting)}</small>}</p>;
}

function Row({ beat, previous, after, out, saying, chosen, open, copy, onChoose, picked, children }: { beat: Beat; previous?: Beat; after: boolean; out: boolean; saying: boolean; chosen: boolean; children?: ReactNode } & Pick<Props, 'open' | 'copy' | 'locale' | 'onChoose' | 'picked'>) {
  const { names, beats, rehearsal } = open, name = names[beat.role ?? ''] ?? '';
  if (beat.kind === 'cut') return <li className="wh-reh-cut"><span>{copy.cut}</span>{beat.why && <p>{beat.why}</p>}{children}</li>;
  if (beat.kind === 'note' || beat.kind === 'goal') return (
    <li className="wh-reh-aside" data-after={after || undefined}>
      <b>{beat.kind === 'note' ? beat.role ? copy.toEar(name) : copy.all : copy.nowWants(name)}</b> {beat.kind === 'note' ? beat.text : [beat.wants, beat.hides && `${copy.nowHides} ${beat.hides}`].filter(Boolean).join(', ')}
    </li>
  );
  if (beat.kind !== 'turn') return <li className="wh-reh-event" data-after={after || undefined} data-look="content"><p>{beat.text ? happening(beat.text) : (beat.kind === 'enter' ? copy.enters(name) : copy.leaves(name))}</p></li>;
  const ways = childrenOf(beats, beat.parent).filter(({ kind, role }) => kind === 'turn' && role === beat.role), at = ways.findIndex(({ id }) => id === beat.id);
  const choose = () => onChoose(chosen ? null : beat.id);
  const go = (step: number) => { const way = ways[(at + step + ways.length) % ways.length]; void moveTo(rehearsal.id, tipFrom(beats, way.id), beats).then(() => onChoose(way.id)); };
  return (
    <li className="wh-reh-beat" data-beat={beat.id} data-chosen={chosen || undefined} data-after={after || undefined} data-out={out || undefined} data-saying={saying || undefined} data-same={previous?.kind === 'turn' && previous.role === beat.role || undefined}>
      <div className="wh-reh-who">
        <b>{name}</b>
        {ways.length > 1 && <span className="wh-reh-ways">
          <button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={copy.previous} title={copy.previous} onClick={() => go(-1)}><ChevronLeft size={13} aria-hidden="true" /></button>
          <span>{copy.of(at + 1, ways.length)}</span>
          <button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={copy.next} title={copy.next} onClick={() => go(1)}><ChevronRight size={13} aria-hidden="true" /></button>
        </span>}
      </div>
      <button type="button" className="wh-reh-text" data-look="content" aria-expanded={chosen} onClick={choose}>
        {beat.does && <span className="wh-reh-does">{beat.does}</span>}
        {beat.says && <span className="wh-reh-says">{dash(lineAsWritten(beat))}{beat.to?.length ? <small>{copy.whisper(listed(beat.to.map((id) => names[id]), copy.and))}</small> : null}</span>}
        {!beat.says && !beat.does && <span className="wh-reh-does">{copy.silent}</span>}
        {Object.entries(beat.others ?? {}).map(([id, row]) => row.does ? <span key={id} className="wh-reh-does">{deed(names[id], row.does)}</span> : null)}
        {(beat.lie || beat.mended || picked.includes(beat.id)) && <small className="wh-reh-mark">{[picked.includes(beat.id) && copy.picked, beat.lie && copy.lieMark, beat.mended && (beat.was ? copy.mended : copy.yours)].filter(Boolean).join(' · ')}</small>}
      </button>
      {children}
    </li>
  );
}

/** Everything about one turn: what was going on inside, why it came out like that, and what the author can do with it. */
function Margin({ beat, open, voices, copy, locale, act, out, onClose, onChoose, picked, onPick }: { beat: Beat; out: boolean; onClose: () => void } & Pick<Props, 'open' | 'voices' | 'copy' | 'locale' | 'act' | 'onChoose' | 'picked' | 'onPick'>) {
  const { session, rehearsal, names, live, take, path } = open;
  const [asking, setAsking] = useState<'how' | 'lie' | 'edit' | null>(null), [text, setText] = useState(''), [says, setSays] = useState(beat.says ?? ''), [does, setDoes] = useState(beat.does ?? '');
  const busy = live.phase === 'ways' && live.moment === beat.id, playing = live.phase === 'playing', card = cardOf(beat.card), tip = path.at(-1)?.id === beat.id;
  const inner = (label: string, value?: string | number) => value !== undefined && value !== '' ? <p key={label}><i>{label}</i> {value}</p> : null;
  const done = () => { setAsking(null); setText(''); };
  const inHand = picked.includes(beat.id), others = picked.filter((id) => id !== beat.id);
  const put = async () => {
    const before = { takes: rehearsal.takes, active: rehearsal.active }, made = await bringTurns(rehearsal.id, beat.id, others);
    onPick([]);
    if (!made.length) return;
    onChoose(made[0].id);
    toast.withAction('info', copy.put(made.length), { label: copy.undo, onAction: async () => { await editRehearsal(rehearsal.id, () => before); } });
  };
  return (
    <aside className="wh-reh-margin" data-testid="rehearsal-turn" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); if (asking) done(); else onClose(); } }}>
      <div className="wh-reh-inner">
        {inner(copy.noticed, beat.inner?.noticed)}
        {inner(copy.kept, beat.inner?.kept)}
        {inner(copy.aim, beat.inner?.move)}
        {inner(copy.unsaid, beat.unsaid)}
        {Object.entries(beat.others ?? {}).map(([id, row]) => row.kept ? inner(names[id], row.kept) : null)}
        {card && inner(copy.card, card.name[locale])}
        {inner(copy.asked, beat.asked)}
        {typeof beat.lie === 'string' && inner(copy.truth, beat.lie)}
        {inner(copy.faultsTitle, beat.remark)}
      </div>
      {beat.returned?.length ? <details><summary>{copy.returned}: {beat.returned.length}</summary>{beat.returned.map((row, index) => <p key={index}><s>{row.says || row.does}</s><br />{row.faults.slice(0, 3).map(({ id, quote }) => `${proseGroup(id).name[locale]}: «${quote}»`).join('. ')}</p>)}</details> : null}
      {beat.was && <details><summary>{copy.original}</summary><p>{[beat.was.does, beat.was.says && dash(beat.was.says)].filter(Boolean).join(' ')}</p><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => void session.unmend(beat.id)}>{copy.undo}</button></details>}

      {asking === 'edit' ? (
        <form className="wh-reh-ask" onSubmit={(event) => { event.preventDefault(); void session.mend(beat.id, { says, does }).then(done); }}>
          <label>{copy.deedField}<textarea className="h-campo" rows={2} value={does} onChange={(event) => setDoes(event.target.value)} /></label>
          <label>{copy.speechField}<textarea className="h-campo" rows={3} autoFocus value={says} onChange={(event) => setSays(event.target.value)} /></label>
          <span><button type="submit" className="h-btn h-btn-s">{copy.save}</button><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={done}>{copy.cancel}</button></span>
        </form>
      ) : asking ? (
        <form className="wh-reh-ask" onSubmit={(event) => {
          event.preventDefault();
          const said = text.trim();
          if (asking === 'lie') void session.lie(beat.id, said || true).then(done); else { done(); act(() => session.again(beat.id, { note: said || copy.notLike })); }
        }}>
          <label>{asking === 'lie' ? copy.truth : copy.how}<textarea className="h-campo" rows={2} autoFocus placeholder={asking === 'lie' ? copy.truthHint : copy.howHint} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /></label>
          <span><button type="submit" className="h-btn h-btn-s">{asking === 'lie' ? copy.lies : copy.say}</button><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={done}>{copy.cancel}</button></span>
        </form>
      ) : busy ? <p role="status"><span className="h-carga">{live.back ? copy.sentBack(names[live.back.role], whyBack(live.back.faults, locale)) : copy.thinking(names[beat.role!])}</span></p> : (
        <div className="wh-reh-do">
          <button type="button" className="h-btn h-btn-s" disabled={playing} onClick={() => setAsking('how')}>{copy.notLike}</button>
          <button type="button" className="h-btn h-btn-s" disabled={playing} onClick={() => act(() => session.ways(beat.id))}>{copy.ways}</button>
          <button type="button" className="h-btn h-btn-0 h-btn-s" disabled={playing} onClick={() => act(() => session.again(beat.id))}>{copy.redo}</button>
          <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => { setSays(beat.says ?? ''); setDoes(beat.does ?? ''); setAsking('edit'); }}>{copy.edit}</button>
          {beat.says && (beat.lie ? <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => void session.lie(beat.id, undefined)}>{copy.honest}</button> : <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => { setText(''); setAsking('lie'); }}>{copy.lies}</button>)}
          <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => void session.cut(beat.id)}>{copy.cutHere}</button>
          {!tip && <button type="button" className="h-btn h-btn-0 h-btn-s" disabled={playing} onClick={() => void moveTo(rehearsal.id, beat.id, open.beats)}>{copy.backHere}</button>}
          <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => onPick(inHand ? others : [...picked, beat.id])}>{inHand ? copy.putDown : copy.pickUp}</button>
          {others.length > 0 && <button type="button" className="h-btn h-btn-s" disabled={playing} onClick={() => act(put)}>{copy.putHere(others.length)}</button>}
          <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => void leaveOut(rehearsal.id, take.id, beat.id, !out)}>{out ? copy.putBack : copy.leaveOut}</button>
          {beat.says && <button type="button" className="h-btn h-btn-0 h-btn-s" aria-pressed={voices.saying === beat.id} onClick={() => voices.hear(beat)}>{copy.listen}</button>}
        </div>
      )}
    </aside>
  );
}
