import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, BookOpen, Loader2, Undo2, Volume2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/components/common/toast';
import { useTranslation } from '@/i18n/useTranslation';
import { db } from '@/db';
import { EngineSpinner } from '@/engines/_shared';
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
import { button, card, field as fieldClass, iconButton, label, primary, soft } from './ui';
import { useGame } from './useGame';
import { useGamePlace } from './useGamePlace';

type Tab = 'now' | 'notes' | 'path' | 'behind';
const TABS: Tab[] = ['now', 'notes', 'path', 'behind'];

export default function Game({ gameId, onClose }: { gameId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { open, missing } = useGame(gameId);
  const running = usePlay((state) => state.running[gameId]);
  const noting = usePlay((state) => state.noting[gameId]);
  const error = usePlay((state) => state.errors[gameId]);
  const [draft, setDraft] = useState('');
  const [tab, setTab] = useState<Tab>('now');
  const [takingOut, setTakingOut] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const whole = useRef<HTMLDivElement>(null);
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
    const row = box.querySelector<HTMLElement>('[data-current]');
    if (!row) return;
    // When the page has just been written it takes the place of the one being written: nothing moves.
    if (!(from === 'running' && marker !== 'running')) box.scrollTo({ top: Math.max(0, row.offsetTop - 24), behavior: from && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    placed.current = marker;
  }, [marker, trail.length]);
  useEffect(() => { if (!writing && !over && matchMedia('(pointer: fine)').matches) field.current?.focus({ preventScroll: (whole.current?.clientWidth ?? 0) < 896 }); }, [writing, over, page?.id]);
  useLayoutEffect(() => { const box = field.current; if (box) { box.style.height = 'auto'; box.style.height = `${Math.min(132, box.scrollHeight + 2)}px`; } }, [draft]);

  const submit = (text: string) => {
    const said = text.trim();
    if (!said || usePlay.getState().running[gameId]) return;
    clearError(gameId);
    setDraft('');
    void playAct(gameId, said).catch(() => setDraft((now) => now || said));
  };
  const head = game?.head;
  const back = async (to: PlayPage) => {
    await turnTo(gameId, to.id);
    gamesChanged();
    clearError(gameId);
    if (head) toast.withAction('info', fill(t('play.returned'), { n: to.n }), { label: t('play.undo'), onAction: () => { void turnTo(gameId, head).then(gamesChanged); } }, 5000);
  };
  const keep = async (row: PlayPage) => { await db.playPages.update(row.id, { kept: row.kept === undefined ? '' : undefined }); gamesChanged(); };
  const put = (text: string) => { setDraft(text); requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(text.length, text.length); }); };

  const choices = !running && page && !over ? page.choices : [];
  // The story never ends by itself while there is something to decide: what would close it is one more way on.
  const closing = !running && page && adventureNow ? endingsOffered(adventureNow, page.state)[0]?.last : undefined;
  // The same keys whether one is writing or has clicked on the page to read it.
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

  if (!game) return <EngineSpinner />;
  if (takingOut && trail.length) return <Take game={game} trail={trail} onClose={() => setTakingOut(false)} />;
  const { adventure } = game, state = page?.state;
  const you = adventure.style.person === 'second', name = adventure.hero.name.split(' ')[0], asking = you ? t('play.askYou') : fill(t('play.ask'), { name });
  const gone = state ? Math.min(1, (state.at - adventure.start) / Math.max(1, adventure.end - adventure.start)) : 0;

  return (
    <div className="@container space-y-4" ref={whole} data-testid="play-game-open">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={iconButton} title={t('play.games')} aria-label={t('play.games')} onClick={onClose}><ArrowLeft size={16} aria-hidden="true" /></button>
        <h2 className="min-w-0 flex-1 basis-48 font-serif text-base font-semibold text-text-primary">{game.title}</h2>
        <button type="button" className={aloud.on ? 'rounded-lg bg-accent-gold/15 p-1.5 text-accent-gold' : iconButton} aria-pressed={aloud.on} aria-busy={aloud.waiting || undefined} title={t('play.aloud')} aria-label={t('play.aloud')} disabled={!page} onClick={aloud.toggle}>{aloud.waiting ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}</button>
        <button type="button" className={iconButton} title={t('play.back')} aria-label={t('play.back')} disabled={!page?.parent || writing} onClick={() => { const before = trail[trail.length - 2]; if (before) void back(before); }}><Undo2 size={16} aria-hidden="true" /></button>
        <button type="button" className={soft} disabled={!page} onClick={() => setTakingOut(true)}><BookOpen size={14} aria-hidden="true" />{t('play.take')}</button>
      </div>
      {state && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-dim">
          <span className="font-semibold tabular-nums text-text-primary">{clock(state.at, lang)}</span>
          <span className="h-1.5 w-32 overflow-hidden rounded-full bg-elevated" aria-hidden="true"><span className="block h-full bg-accent-gold transition-[width] duration-500" style={{ width: `${gone * 100}%` }} /></span>
          <span>{over ? over.title : fill(t('play.deadline'), { time: clock(adventure.end, lang), deadline: adventure.deadline })}</span>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className={`${card} flex min-w-0 flex-col overflow-hidden @4xl:h-[calc(100vh-20rem)] @4xl:min-h-[30rem]`}>
          <div className="relative max-h-[60vh] min-h-0 flex-1 overflow-y-auto p-4 md:px-8 md:py-6 @4xl:max-h-none" ref={scroll} lang={lang} data-testid="play-pages">
            <div className="mx-auto max-w-2xl space-y-6">
              {trail.map((row, index) => <PageRow key={row.id} page={row} sounding={aloud.at?.page === row.id ? aloud.at.paragraph : undefined} current={!running && index === trail.length - 1} onKeep={() => void keep(row)} onReturn={index < trail.length - 1 && !writing ? () => void back(row) : undefined} onNotes={() => setTab('notes')} />)}
              {running && (
                <section className="space-y-3" data-current="" aria-live="polite">
                  {(running.input || running.act) && <div className="space-y-1.5 border-l-2 border-accent-gold/40 pl-3">{running.input && <p className="text-sm text-text-muted">{running.input}</p>}{running.act && <Dice act={running.act} />}</div>}
                  {running.text ? <Prose text={running.text} /> : <p className="flex items-center gap-2 text-sm text-text-dim"><Loader2 size={14} className="animate-spin text-accent-gold" aria-hidden="true" />{t(`play.stage.${running.stage}`)}</p>}
                </section>
              )}
              {over && !running && <Last game={game} page={page!} noting={Boolean(noting)} />}
            </div>
          </div>
          <div className="space-y-2 border-t border-border p-3">
            {error && <p role="alert" className="text-sm text-danger">{t(`play.error.${error}`)}{error === 'no-model' && <button type="button" className="ml-2 text-accent-gold hover:underline" onClick={() => navigate('/settings/ai')}>{t('play.error.settings')}</button>}{!page && <button type="button" className="ml-2 text-accent-gold hover:underline" onClick={() => clearError(gameId)}>{t('play.error.retry')}</button>}</p>}
            {over && !running ? (
              <div className="flex flex-wrap items-center gap-2" data-testid="play-over">
                <p className="min-w-0 flex-1 basis-40 text-sm font-semibold text-text-primary">{t('play.over')}: {over.title}</p>
                <button type="button" className={button} onClick={() => setTab('path')}>{t('play.over.retry')}</button>
                <button type="button" className={button} title={t('play.againNote')} onClick={() => void beginGame(game.id).catch(() => undefined)}>{t('play.again')}</button>
              </div>
            ) : <>
              {(choices.length > 0 || closing) && (
                <div className="space-y-1" data-testid="play-choices">
                  {[...choices, ...(closing ? [closing] : [])].map((choice, index) => (
                    <button key={`${index}${choice}`} type="button" className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-text-primary transition hover:bg-elevated" onClick={() => submit(choice)}>
                      <kbd className="mt-0.5 shrink-0 rounded border border-border bg-elevated px-1.5 text-[10px] text-text-dim">{index + 1}</kbd><span className="min-w-0 flex-1">{choice}</span>{index === choices.length && <span className={`${label} shrink-0`}>{t('play.closing')}</span>}
                    </button>
                  ))}
                </div>
              )}
              {!running && page && !choices.length && noting && <p className="flex items-center gap-2 px-2 text-xs text-text-dim"><Loader2 size={12} className="animate-spin" aria-hidden="true" />{t('play.stage.noting')}</p>}
              <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); submit(draft); }}>
                <textarea ref={field} className={`${fieldClass} resize-none py-2`} rows={1} value={draft} disabled={!page} aria-label={asking} placeholder={asking}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(draft); }
                    else if (!draft && event.key === 'ArrowUp' && page?.input) { event.preventDefault(); put(page.input); }
                  }} />
                {running ? <button type="button" className={`${button} py-2`} onClick={() => stop(gameId)}>{t('play.stop')}</button> : <button type="submit" className={`${primary} shrink-0 whitespace-nowrap py-2`} disabled={!draft.trim() || !page}>{t('play.do')}</button>}
              </form>
            </>}
          </div>
        </div>
        <aside className={`${card} flex min-w-0 flex-col overflow-hidden @4xl:h-[calc(100vh-20rem)] @4xl:min-h-[30rem]`}>
          <div className="p-3 pb-0"><div role="tablist" aria-label={game.title} className="grid grid-cols-4 gap-1 rounded-lg bg-deep p-1">{TABS.map((id) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`rounded-md px-1.5 py-1.5 text-xs ${tab === id ? 'bg-elevated font-semibold text-accent-gold shadow-sm' : 'text-text-muted hover:text-text-primary'}`} onClick={() => setTab(id)}>{t(`play.tab.${id}`)}</button>)}</div></div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3" role="tabpanel">
            {page && tab === 'now' && <Now game={game} page={page} busy={writing || Boolean(over)} onGo={submit} onSay={put} />}
            {page && tab === 'notes' && <Notebook game={game} page={page} />}
            {page && tab === 'path' && <Path pages={pages} trail={trail} busy={writing} onReturn={(row) => void back(row)} />}
            {page && tab === 'behind' && <Behind game={game} trail={trail} />}
          </div>
        </aside>
      </div>
    </div>
  );
}

function PageRow({ page, sounding, current, onKeep, onReturn, onNotes }: { page: PlayPage; sounding?: number; current: boolean; onKeep: () => void; onReturn?: () => void; onNotes: () => void }) {
  const { t } = useTranslation();
  const noted = page.act ? noteCount(page.act) : 0, kept = page.kept !== undefined;
  return (
    <section className="group space-y-3" data-testid="play-page" data-current={current ? '' : undefined} data-kept={kept || undefined}>
      {(page.input || page.act) && (
        <div className="space-y-1.5 border-l-2 border-accent-gold/40 pl-3">
          {page.input && <p className="text-sm text-text-muted">{page.input}</p>}
          {page.act && <Dice act={page.act} />}
          {noted > 0 && <button type="button" className="text-xs text-accent-gold hover:underline" onClick={onNotes}>{t('play.margin.note')}</button>}
        </div>
      )}
      <Prose text={page.text} sounding={sounding} />
      <div className={`flex items-center gap-3 text-xs text-text-dim ${kept || current ? '' : 'opacity-60 transition group-focus-within:opacity-100 group-hover:opacity-100'}`}>
        <button type="button" className={`inline-flex items-center gap-1 hover:text-text-primary ${kept ? 'text-accent-gold' : ''}`} aria-pressed={kept} onClick={onKeep}><Bookmark size={12} className={kept ? 'fill-current' : undefined} aria-hidden="true" />{t(kept ? 'play.kept' : 'play.keep')}</button>
        {onReturn && <button type="button" className="inline-flex items-center gap-1 hover:text-text-primary" onClick={onReturn}><Undo2 size={12} aria-hidden="true" />{t('play.returnHere')}</button>}
      </div>
    </section>
  );
}
const noteCount = (act: Act) => act.found.length + act.learnt.length + act.reactions.filter((row) => row.claims).length;
