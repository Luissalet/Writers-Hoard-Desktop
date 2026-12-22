import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/components/common/toast';
import { useTranslation } from '@/i18n/useTranslation';
import { db } from '@/db';
import { endingsOffered } from '../core/state';
import { clock } from '../core/text';
import type { Act } from '../core/types';
import { act as playAct, beginGame, beginIfNew, clearError, finish, forgetAhead, gamesChanged, stop, thinkAhead, usePlay } from '../runner';
import { turnTo } from '../store';
import type { PlayPage } from '../types';
import { useAloud } from '../aloud';
import Behind from './Behind';
import { fill } from './copy';
import Dice from './Dice';
import Last from './Last';
import Notebook from './Notebook';
import Now from './Now';
import Path from './Path';
import { Prose } from './Prose';
import Take from './Take';
import { useGame } from './useGame';
import { useGamePlace } from './useGamePlace';

type Tab = 'now' | 'notes' | 'path' | 'behind';
const TABS: Tab[] = ['now', 'notes', 'path', 'behind'];

export default function Game({ gameId, onClose }: { projectId: string; gameId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { open, missing } = useGame(gameId);
  const running = usePlay((state) => state.running[gameId]);
  const noting = usePlay((state) => state.noting[gameId]);
  const error = usePlay((state) => state.errors[gameId]);
  const [draft, setDraft] = useState('');
  const [tab, setTab] = useState<Tab>('now');
  /** On a narrow screen the side takes the place of the page. */
  const [aside, setAside] = useState(false);
  const [takingOut, setTakingOut] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const { game, page, trail, pages } = open ?? { game: null, page: null, trail: [], pages: [] };
  const lang = game?.adventure.style.lang ?? 'es';
  const over = page?.state.over;

  useGamePlace(game, page);
  // While a page is being written nobody reads the one before over it.
  const aloud = useAloud(game, running ? null : page, (closed, message) => toast.error(closed ? t('reading.closed') : message));
  useEffect(() => { if (missing) onClose(); }, [missing, onClose]);
  // A prepared game begins by itself; a page left without its choices gets them.
  useEffect(() => {
    if (!game || running || error) return;
    if (!game.head) void beginIfNew(game.id).catch(() => undefined);
    else if (page && !noting && !page.choices.length && !page.last) void finish(game.id, page);
  }, [game, page, running, noting, error]);

  // While the page is read, what each choice would mean is thought out.
  const adventureNow = game?.adventure;
  useEffect(() => { if (adventureNow && page && !running && !noting && page.choices.length) thinkAhead(gameId, adventureNow, page); }, [gameId, adventureNow, page, running, noting]);
  useEffect(() => () => forgetAhead(gameId), [gameId]);

  // The page being written starts near the top and stays put: one reads downwards while it grows.
  const writing = Boolean(running);
  const marker = running ? 'running' : page?.id;
  const placed = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box || !marker || placed.current === marker) return;
    const from = placed.current;
    // The row itself has no box (display: contents): its text does.
    const row = box.querySelector<HTMLElement>('[data-current] > .wp-text');
    if (!row) return;
    // When the page has just been written it takes the place of the one being written: nothing moves.
    if (!(from === 'running' && marker !== 'running')) box.scrollTo({ top: Math.max(0, row.offsetTop - 72), behavior: from && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    placed.current = marker;
  }, [marker, trail.length]);
  useEffect(() => { if (!writing && !over && matchMedia('(pointer: fine)').matches) field.current?.focus({ preventScroll: true }); }, [writing, over, page?.id]);
  useLayoutEffect(() => { const box = field.current; if (box) { box.style.height = 'auto'; box.style.height = `${Math.min(132, box.scrollHeight)}px`; } }, [draft]);

  const submit = (text: string) => {
    const said = text.trim();
    if (!said || usePlay.getState().running[gameId]) return;
    clearError(gameId);
    setDraft('');
    setAside(false);
    void playAct(gameId, said).catch(() => setDraft((now) => now || said));
  };
  const head = game?.head;
  const back = async (to: PlayPage) => {
    await turnTo(gameId, to.id);
    gamesChanged();
    clearError(gameId);
    setAside(false);
    if (head) toast.withAction('info', fill(t('play.returned'), { n: to.n }), { label: t('play.undo'), onAction: () => { void turnTo(gameId, head).then(gamesChanged); } }, 5000);
  };
  const keep = async (row: PlayPage) => { await db.playPages.update(row.id, { kept: row.kept === undefined ? '' : undefined }); gamesChanged(); };
  const put = (text: string) => { setDraft(text); setAside(false); requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(text.length, text.length); }); };

  const choices = !running && page && !over ? page.choices : [];
  // The story never ends by itself while there is something to decide: what would close it is one more way on.
  const closing = !running && page && adventureNow ? endingsOffered(adventureNow, page.state)[0]?.last : undefined;
  // The same keys whether one is writing or has clicked on the page to read it.
  const whole = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement, box = scroll.current, here = whole.current;
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || !here || !(at.contains(here) || here.contains(at))) return;
      const choice = /^[1-4]$/.test(event.key) && !draft ? [...choices, ...(closing ? [closing] : [])][Number(event.key) - 1] : undefined;
      if (choice) submit(choice);
      else if (event.key === 'Escape' && running) stop(gameId);
      else if ((event.key === 'PageDown' || event.key === 'PageUp') && box) box.scrollBy({ top: (event.key === 'PageDown' ? 0.85 : -0.85) * box.clientHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });

  if (!game) return <div className="wp" aria-busy="true" />;
  if (takingOut && trail.length) return <Take game={game} trail={trail} onClose={() => setTakingOut(false)} />;
  const { adventure } = game, state = page?.state;
  const you = adventure.style.person === 'second', name = adventure.hero.name.split(' ')[0];
  const gone = state ? Math.min(1, (state.at - adventure.start) / Math.max(1, adventure.end - adventure.start)) : 0;

  return <div className="wp wp-game" ref={whole} data-aside={aside || undefined}>
    <div className="h-herr wp-bar">
      <button type="button" className="h-btn h-btn-0" onClick={onClose}>{t('play.games')}</button>
      <b className="wp-title">{game.title}</b>
      {state && <span className="wp-time"><b>{clock(state.at, lang)}</b><span className="h-prog h-neutro" style={{ ['--v' as string]: gone }} aria-hidden="true" /><span className="wp-deadline">{over ? over.title : fill(t('play.deadline'), { time: clock(adventure.end, lang), deadline: adventure.deadline })}</span></span>}
      <span className="h-crece" />
      <button type="button" className="h-btn h-btn-0 h-btn-i" aria-pressed={aloud.on} aria-busy={aloud.waiting || undefined} title={t('play.aloud')} aria-label={t('play.aloud')} disabled={!page} onClick={aloud.toggle}><Volume2 size={15} aria-hidden="true" /></button>
      <button type="button" className="h-btn h-btn-0 wp-before" disabled={!page?.parent || writing} onClick={() => { const before = trail[trail.length - 2]; if (before) void back(before); }}>{t('play.back')}</button>
      <button type="button" className="h-btn wp-roomy" disabled={!page} onClick={() => setTakingOut(true)}>{t('play.take')}</button>
      <button type="button" className="h-btn wp-narrow" aria-pressed={aside} onClick={() => setAside((value) => !value)}>{t(aside ? 'play.tab.page' : `play.tab.${tab}`)}</button>
    </div>
    <div className="wp-center">
      <div className="h-rueda wp-scroll" ref={scroll}>
        <article className="wp-sheet" data-look="content" lang={lang}>
          <div className="wp-row wp-head"><div className="wp-margin" /><h1>{game.title}</h1></div>
          {trail.map((row, index) => <PageRow key={row.id} page={row} sounding={aloud.at?.page === row.id ? aloud.at.paragraph : undefined} current={!running && index === trail.length - 1} onKeep={() => void keep(row)} onReturn={index < trail.length - 1 && !writing ? () => void back(row) : undefined} onNotes={() => { setTab('notes'); setAside(true); }} />)}
          {running && <div className="wp-row" data-current="" aria-live="polite">
            <div className="wp-margin">{running.input && <p className="wp-order">{running.input}</p>}{running.act && <Dice act={running.act} />}</div>
            <div className="wp-text">{running.text ? <Prose text={running.text} /> : <p className="wp-waiting"><span className="h-carga">{t(`play.stage.${running.stage}`)}</span></p>}</div>
          </div>}
          {over && !running && <Last game={game} page={page!} noting={Boolean(noting)} />}
          <div className="wp-row wp-tail"><div className="wp-margin" /><div className="wp-text" /></div>
        </article>
      </div>
      <div className="wp-ask">
        {error && <div className="h-aviso" role="alert"><span className="h-crece">{t(`play.error.${error}`)}</span>{error === 'no-model' && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => navigate('/settings/ai')}>{t('play.error.settings')}</button>}{!page && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => clearError(gameId)}>{t('play.error.retry')}</button>}</div>}
        {over && !running ? <div className="wp-over"><b className="h-crece">{t('play.over')}: {over.title}</b><button type="button" className="h-btn" onClick={() => { setTab('path'); setAside(true); }}>{t('play.over.retry')}</button><button type="button" className="h-btn" title={t('play.againNote')} onClick={() => void beginGame(game.id).catch(() => undefined)}>{t('play.again')}</button><button type="button" className="h-btn h-btn-1" onClick={() => setTakingOut(true)}>{t('play.take')}</button></div>
          : <>
            <div className="wp-choices">{choices.map((choice, index) => <button key={choice} type="button" className="h-fila" onClick={() => submit(choice)}><kbd className="h-tecl">{index + 1}</kbd><span className="h-crece">{choice}</span></button>)}
              {closing && <button type="button" className="h-fila" onClick={() => submit(closing)}><kbd className="h-tecl">{choices.length + 1}</kbd><span className="h-crece">{closing}</span><small>{t('play.closing')}</small></button>}
              {!running && page && !choices.length && noting && <span className="h-carga">{t('play.stage.noting')}</span>}</div>
            <form className="wp-line" onSubmit={(event) => { event.preventDefault(); submit(draft); }}>
              <textarea ref={field} className="h-campo" rows={1} value={draft} disabled={!page} aria-label={you ? t('play.askYou') : fill(t('play.ask'), { name })} placeholder={you ? t('play.askYou') : fill(t('play.ask'), { name })}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(draft); }
                  else if (!draft && event.key === 'ArrowUp' && page?.input) { event.preventDefault(); put(page.input); }
                }} />
              {running ? <button type="button" className="h-btn" onClick={() => stop(gameId)}>{t('play.stop')}</button> : <button type="submit" className="h-btn h-btn-1" disabled={!draft.trim() || !page}>{t('play.do')}</button>}
            </form>
          </>}
      </div>
    </div>
    <aside className="wp-side">
      <div className="h-tabs" role="tablist">{TABS.map((id) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{t(`play.tab.${id}`)}</button>)}</div>
      <div className="h-rueda wp-pad" role="tabpanel">
        {page && tab === 'now' && <Now game={game} page={page} busy={writing || Boolean(over)} onGo={submit} onSay={put} />}
        {page && tab === 'notes' && <Notebook game={game} page={page} />}
        {page && tab === 'path' && <><Path pages={pages} trail={trail} busy={writing} onReturn={(row) => void back(row)} /><button type="button" className="h-btn wp-tight" onClick={() => setTakingOut(true)}>{t('play.take')}</button></>}
        {page && tab === 'behind' && <Behind game={game} trail={trail} />}
      </div>
    </aside>
  </div>;
}

function PageRow({ page, sounding, current, onKeep, onReturn, onNotes }: { page: PlayPage; sounding?: number; current: boolean; onKeep: () => void; onReturn?: () => void; onNotes: () => void }) {
  const { t } = useTranslation();
  const noted = page.act ? noteCount(page.act) : 0;
  return <section className="wp-row" data-current={current ? '' : undefined} data-kept={page.kept !== undefined || undefined}>
    <div className="wp-margin">
      {page.input && <p className="wp-order">{page.input}</p>}
      {page.act && <Dice act={page.act} />}
      {noted > 0 && <button type="button" className="wp-noted" onClick={onNotes}>{t('play.margin.note')}</button>}
      <div className="wp-tools"><button type="button" aria-pressed={page.kept !== undefined} onClick={onKeep}>{t(page.kept === undefined ? 'play.keep' : 'play.kept')}</button>{onReturn && <button type="button" onClick={onReturn}>{t('play.returnHere')}</button>}</div>
    </div>
    <div className="wp-text"><Prose text={page.text} sounding={sounding} /></div>
  </section>;
}
const noteCount = (act: Act) => act.found.length + act.learnt.length + act.reactions.filter((row) => row.claims).length;
