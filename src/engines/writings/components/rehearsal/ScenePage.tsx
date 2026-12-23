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
import { field, iconQuiet, label, quiet, small } from '../ui';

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
  const { rehearsal, path, live, names, take } = open, end = useRef<HTMLDivElement>(null), follow = useRef(false);
  const cut = path.find((beat) => beat.kind === 'cut'), last = cut?.keep ? path.findIndex(({ id }) => id === cut.keep) : -1;
  const out = new Set(take.out ?? []);

  // The page follows the scene while the reader is at the end of it, and stays put when they are not.
  useEffect(() => {
    const watch = () => { const top = end.current?.getBoundingClientRect().top; if (top !== undefined) follow.current = top > 0 && top < window.innerHeight + 60; };
    watch();
    // Whatever scrolls the page is above this one: heard on the way down.
    document.addEventListener('scroll', watch, { passive: true, capture: true });
    return () => document.removeEventListener('scroll', watch, { capture: true });
  }, []);
  // Letting it run is asking to see what comes.
  const going = live.phase === 'playing' || live.phase === 'preparing';
  useLayoutEffect(() => { if (going) follow.current = true; }, [going]);
  useLayoutEffect(() => { if (follow.current) end.current?.scrollIntoView({ block: 'end' }); }, [path.length, live.asking.length, live.back]);

  return (
    <article className="@container p-4 @xl:p-6" aria-label={copy.scene}>
        {rehearsal.setup.opening && <div className="mb-4 space-y-2 border-b border-border pb-4 font-serif text-sm leading-6 text-text-muted">{paragraphs(rehearsal.setup.opening).map((row, index) => <p key={index}>{row}</p>)}</div>}
        <ol className="space-y-1">
          {path.map((beat, index) => (
            <Row key={beat.id} beat={beat} previous={path[index - 1]} after={last >= 0 && index > last && beat.kind !== 'cut'} out={out.has(beat.id)} saying={voices.saying === beat.id} chosen={chosen === beat.id} {...{ open, copy, locale, onChoose, picked }}>
              {chosen === beat.id && beat.kind === 'turn' && <Margin {...{ beat, open, voices, copy, locale, act, onChoose, picked, onPick }} out={out.has(beat.id)} onClose={() => onChoose(null)} />}
              {beat.kind === 'cut' && beat.id === path.at(-1)?.id && live.phase === 'idle' && (
                <div className="flex gap-1">
                  <button type="button" className={small} onClick={onTell}>{copy.tell}</button>
                  <button type="button" className={quiet} onClick={() => act(() => open.session.play())}>{copy.goOn}</button>
                </div>
              )}
            </Row>
          ))}
        </ol>
        <Coming live={live} names={names} copy={copy} locale={locale} />
        <div ref={end} className="scroll-mb-28" />
    </article>
  );
}

function Coming({ live, names, copy, locale }: Pick<OpenRehearsal, 'live' | 'names'> & Pick<Props, 'copy' | 'locale'>) {
  if (live.phase === 'preparing') return <p className="mt-3 text-[11px] text-text-dim" role="status"><span className="animate-pulse">{copy.reading}</span></p>;
  if (live.phase !== 'playing' || !live.asking.length) return null;
  const waiting = live.asking.filter((id) => !(id in live.ready));
  const text = live.back ? copy.sentBack(names[live.back.role], whyBack(live.back.faults, locale)) : copy.thinking(listed((waiting.length ? waiting : live.asking).map((id) => names[id]), copy.and));
  return <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-dim" role="status"><span className="animate-pulse">{text}</span>{live.waiting > 0 && <small>{copy.waiting(live.waiting)}</small>}</p>;
}

function Row({ beat, previous, after, out, saying, chosen, open, copy, onChoose, picked, children }: { beat: Beat; previous?: Beat; after: boolean; out: boolean; saying: boolean; chosen: boolean; children?: ReactNode } & Pick<Props, 'open' | 'copy' | 'locale' | 'onChoose' | 'picked'>) {
  const { names, beats, rehearsal } = open, name = names[beat.role ?? ''] ?? '';
  if (beat.kind === 'cut') return <li className="my-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border pt-3 text-[11px] text-text-muted"><b className="text-text-primary">{copy.cut}</b>{beat.why && <p className="min-w-40 flex-1">{beat.why}</p>}{children}</li>;
  if (beat.kind === 'note' || beat.kind === 'goal') return (
    <li className={`border-l-2 border-border py-0.5 pl-3 text-[11px] text-text-dim ${after ? 'opacity-50' : ''}`}>
      <b>{beat.kind === 'note' ? beat.role ? copy.toEar(name) : copy.all : copy.nowWants(name)}</b> {beat.kind === 'note' ? beat.text : [beat.wants, beat.hides && `${copy.nowHides} ${beat.hides}`].filter(Boolean).join(', ')}
    </li>
  );
  if (beat.kind !== 'turn') return <li className={`py-1 font-serif text-base leading-7 text-text-muted ${after ? 'opacity-50' : ''}`}><p>{beat.text ? happening(beat.text) : (beat.kind === 'enter' ? copy.enters(name) : copy.leaves(name))}</p></li>;
  const ways = childrenOf(beats, beat.parent).filter(({ kind, role }) => kind === 'turn' && role === beat.role), at = ways.findIndex(({ id }) => id === beat.id);
  const same = previous?.kind === 'turn' && previous.role === beat.role;
  const choose = () => onChoose(chosen ? null : beat.id);
  const go = (step: number) => { const way = ways[(at + step + ways.length) % ways.length]; void moveTo(rehearsal.id, tipFrom(beats, way.id), beats).then(() => onChoose(way.id)); };
  return (
    <li data-beat={beat.id} data-chosen={chosen || undefined} data-out={out || undefined} className={`grid gap-x-4 rounded-md px-2 py-1 @lg:grid-cols-[88px_minmax(0,1fr)] ${chosen ? 'bg-elevated/50' : ''} ${after ? 'opacity-50' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-2 text-[11px] leading-7 text-text-dim @lg:block @lg:text-right">
        {!same && <b className="block truncate font-semibold">{name}</b>}
        {ways.length > 1 && <span className="inline-flex items-center whitespace-nowrap text-[10px]">
          <button type="button" className={iconQuiet} aria-label={copy.previous} title={copy.previous} onClick={() => go(-1)}><ChevronLeft size={13} aria-hidden="true" /></button>
          <span>{copy.of(at + 1, ways.length)}</span>
          <button type="button" className={iconQuiet} aria-label={copy.next} title={copy.next} onClick={() => go(1)}><ChevronRight size={13} aria-hidden="true" /></button>
        </span>}
      </div>
      <button type="button" className={`block w-full text-left font-serif text-base leading-7 ${out ? 'text-text-dim line-through' : saying ? 'text-accent-gold' : 'text-text-primary'}`} aria-expanded={chosen} onClick={choose}>
        {beat.does && <span className="block text-text-muted first-letter:uppercase">{beat.does}</span>}
        {beat.says && <span className="block">{dash(lineAsWritten(beat))}{beat.to?.length ? <small className="ml-2 font-sans text-[11px] text-text-dim">{copy.whisper(listed(beat.to.map((id) => names[id]), copy.and))}</small> : null}</span>}
        {!beat.says && !beat.does && <span className="block text-text-muted first-letter:uppercase">{copy.silent}</span>}
        {Object.entries(beat.others ?? {}).map(([id, row]) => row.does ? <span key={id} className="block text-text-muted first-letter:uppercase">{deed(names[id], row.does)}</span> : null)}
        {(beat.lie || beat.mended || picked.includes(beat.id)) && <small className="block font-sans text-[10px] font-semibold text-accent-gold">{[picked.includes(beat.id) && copy.picked, beat.lie && copy.lieMark, beat.mended && (beat.was ? copy.mended : copy.yours)].filter(Boolean).join(' · ')}</small>}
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
  const inner = (name: string, value?: string | number) => value !== undefined && value !== '' ? <p key={name}><span className="text-text-dim">{name}</span> {value}</p> : null;
  const done = () => { setAsking(null); setText(''); };
  const inHand = picked.includes(beat.id), others = picked.filter((id) => id !== beat.id);
  // The new way of saying it takes the place of this one, also in hand.
  const again = (order?: { note: string }) => act(async () => { const made = await session.again(beat.id, order); if (made) onChoose(made); });
  const put = async () => {
    const before = { takes: rehearsal.takes, active: rehearsal.active }, made = await bringTurns(rehearsal.id, beat.id, others);
    onPick([]);
    if (!made.length) return;
    onChoose(made[0].id);
    toast.withAction('info', copy.put(made.length), { label: copy.undo, onAction: async () => { await editRehearsal(rehearsal.id, () => before); } });
  };
  return (
    <aside className="mb-2 mt-1 space-y-2 border-l-2 border-accent-gold pl-3 text-[11px] leading-5 text-text-muted @lg:col-start-2" data-testid="rehearsal-turn" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); if (asking) done(); else onClose(); } }}>
      <div>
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
      {beat.returned?.length ? <details><summary className="cursor-pointer text-text-dim">{copy.returned}: {beat.returned.length}</summary>{beat.returned.map((row, index) => <p key={index}><s>{row.says || row.does}</s><br />{row.faults.slice(0, 3).map(({ id, quote }) => `${proseGroup(id).name[locale]}: «${quote}»`).join('. ')}</p>)}</details> : null}
      {beat.was && <details><summary className="cursor-pointer text-text-dim">{copy.original}</summary><p>{[beat.was.does, beat.was.says && dash(beat.was.says)].filter(Boolean).join(' ')}</p><button type="button" className={quiet} onClick={() => void session.unmend(beat.id)}>{copy.undo}</button></details>}

      {asking === 'edit' ? (
        <form className="max-w-md space-y-2" onSubmit={(event) => { event.preventDefault(); void session.mend(beat.id, { says, does }).then(done); }}>
          <label className={label}>{copy.deedField}<textarea className={field} rows={2} value={does} onChange={(event) => setDoes(event.target.value)} /></label>
          <label className={label}>{copy.speechField}<textarea className={field} rows={3} autoFocus value={says} onChange={(event) => setSays(event.target.value)} /></label>
          <span className="flex gap-1"><button type="submit" className={small}>{copy.save}</button><button type="button" className={quiet} onClick={done}>{copy.cancel}</button></span>
        </form>
      ) : asking ? (
        <form className="max-w-md space-y-2" onSubmit={(event) => {
          event.preventDefault();
          const said = text.trim();
          if (asking === 'lie') void session.lie(beat.id, said || true).then(done); else { done(); again({ note: said || copy.notLike }); }
        }}>
          <label className={label}>{asking === 'lie' ? copy.truth : copy.how}<textarea className={field} rows={2} autoFocus placeholder={asking === 'lie' ? copy.truthHint : copy.howHint} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /></label>
          <span className="flex gap-1"><button type="submit" className={small}>{asking === 'lie' ? copy.lies : copy.say}</button><button type="button" className={quiet} onClick={done}>{copy.cancel}</button></span>
        </form>
      ) : busy ? <p role="status"><span className="animate-pulse">{live.back ? copy.sentBack(names[live.back.role], whyBack(live.back.faults, locale)) : copy.thinking(names[beat.role!])}</span></p> : (
        <div className="flex flex-wrap gap-1">
          <button type="button" className={small} disabled={playing} onClick={() => setAsking('how')}>{copy.notLike}</button>
          <button type="button" className={small} disabled={playing} onClick={() => act(() => session.ways(beat.id))}>{copy.ways}</button>
          <button type="button" className={quiet} disabled={playing} onClick={() => again()}>{copy.redo}</button>
          <button type="button" className={quiet} onClick={() => { setSays(beat.says ?? ''); setDoes(beat.does ?? ''); setAsking('edit'); }}>{copy.edit}</button>
          {beat.says && (beat.lie ? <button type="button" className={quiet} onClick={() => void session.lie(beat.id, undefined)}>{copy.honest}</button> : <button type="button" className={quiet} onClick={() => { setText(''); setAsking('lie'); }}>{copy.lies}</button>)}
          <button type="button" className={quiet} onClick={() => void session.cut(beat.id)}>{copy.cutHere}</button>
          {!tip && <button type="button" className={quiet} disabled={playing} onClick={() => void moveTo(rehearsal.id, beat.id, open.beats)}>{copy.backHere}</button>}
          <button type="button" className={quiet} onClick={() => onPick(inHand ? others : [...picked, beat.id])}>{inHand ? copy.putDown : copy.pickUp}</button>
          {others.length > 0 && <button type="button" className={small} disabled={playing} onClick={() => act(put)}>{copy.putHere(others.length)}</button>}
          <button type="button" className={quiet} onClick={() => void leaveOut(rehearsal.id, take.id, beat.id, !out)}>{out ? copy.putBack : copy.leaveOut}</button>
          {beat.says && <button type="button" className={quiet} aria-pressed={voices.saying === beat.id} onClick={() => voices.hear(beat)}>{copy.listen}</button>}
        </div>
      )}
    </aside>
  );
}
