import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Loader2 } from 'lucide-react';
import { toast } from '@/components/common/toast';
import { PROPOSAL_COPY } from '@/components/editor/proposals/copy';
import { useTranslation } from '@/i18n/useTranslation';
import type { Proposal, ProposalChange } from '@/services/proposals/protocol';
import { useProposals } from '@/services/proposals/store';
import { placeById } from '../core/state';
import { clip, clock } from '../core/text';
import { stopTaking, take, takeErrorKey, usePlay } from '../runner';
import { gameUri, likelyPages } from '../take';
import type { PlayGame, PlayPage } from '../types';
import { playMoments, type PlayMoment } from '../world';
import { fill } from './copy';
import { Prose } from './Prose';
import { button, card, field, iconButton, label, primary } from './ui';

/** What was played, on its way to the novel: which pages, as what, and each piece kept or not. */
export default function Take({ game, trail, onClose }: { game: PlayGame; trail: PlayPage[]; onClose: () => void }) {
  const { t, locale } = useTranslation();
  const taking = usePlay((state) => state.taking[game.id]), error = usePlay((state) => state.errors[takeErrorKey(game.id)]);
  const { store, state } = useProposals(gameUri(game.id));
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(likelyPages(trail).map((page) => page.id)));
  const [scene, setScene] = useState(true);
  const [asPlayed, setAsPlayed] = useState(false);
  const [facts, setFacts] = useState(true);
  const [idea, setIdea] = useState(true);
  const [to, setTo] = useState('');
  const [chapters, setChapters] = useState<PlayMoment[]>([]);
  const copy = PROPOSAL_COPY[locale], a = game.adventure, lang = a.style.lang;
  useEffect(() => { let live = true; void playMoments(game.projectId, locale).then((rows) => { if (live) setChapters(rows.filter((row) => row.id)); }); return () => { live = false; }; }, [game.projectId, locale]);
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) onClose(); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, [onClose]);

  const marked = trail.filter((page) => page.kept !== undefined);
  const toggle = (id: string) => setPicked((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next; });
  const some = trail.some((page) => picked.has(page.id)), waiting = state.proposals.some((proposal) => proposal.counts.pending + proposal.counts.stale > 0);
  const start = () => { void take(game.id, [...picked], { scene, asPlayed, to: to || null, facts, idea }).then((taken) => { if (!taken.proposal) toast.success(t('play.take.saved')); }).catch(() => undefined); };
  async function decide(proposal: Proposal, ids: string[], keep: boolean) {
    const answers = await store.decide(keep ? ids : [], keep ? [] : ids);
    if (answers.some((answer) => !answer.ok || answer.failed?.length)) return;
    toast.withAction('info', keep ? t('play.take.kept') : t('play.take.discarded'), { label: copy.undo, onAction: () => { void store.undo(proposal.id, ids); } }, 8000);
  }

  const check = (text: string, on: boolean, set: (on: boolean) => void) => <label className="flex items-center gap-2 text-sm text-text-primary"><input type="checkbox" className="accent-accent-gold" checked={on} onChange={(event) => set(event.target.checked)} />{text}</label>;
  return (
    <div className="@container space-y-4" data-testid="play-take">
      <div className="flex items-center gap-2">
        <button type="button" className={iconButton} title={t('play.take.back')} aria-label={t('play.take.back')} onClick={onClose}><ArrowLeft size={16} aria-hidden="true" /></button>
        <h2 className="flex min-w-0 items-center gap-2 font-serif text-base font-semibold text-text-primary"><BookOpen size={15} className="shrink-0 text-accent-gold" aria-hidden="true" />{t('play.take')}</h2>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-[20rem_minmax(0,1fr)]">
        <form className={`${card} space-y-4 p-4`} onSubmit={(event) => { event.preventDefault(); start(); }}>
          <div className="space-y-2">
            <div className="flex items-center gap-3 text-xs"><h3 className="flex-1 text-sm font-semibold text-text-primary">{t('play.take.pages')}</h3>
              <button type="button" className="text-text-muted hover:text-accent-gold" onClick={() => setPicked(new Set(trail.map((page) => page.id)))}>{t('play.take.all')}</button>
              {marked.length > 0 && <button type="button" className="text-text-muted hover:text-accent-gold" onClick={() => setPicked(new Set(marked.map((page) => page.id)))}>{t('play.take.marked')}</button>}
            </div>
            <ul className="max-h-64 space-y-2 overflow-y-auto">{trail.map((page) => (
              <li key={page.id}><label className="flex items-start gap-2 text-sm text-text-primary">
                <input type="checkbox" className="mt-1 accent-accent-gold" checked={picked.has(page.id)} onChange={() => toggle(page.id)} />
                <span className="min-w-0">{page.n}. {page.input ?? t('play.path.first')}<span className={`${label} block`}>{clock(page.state.at, lang)}, {placeById(a, page.state, page.state.place)?.name}{page.taken ? ` · ${t('play.take.before')}` : ''}</span></span>
              </label></li>
            ))}</ul>
          </div>
          <div className="space-y-2 border-t border-border pt-3">
            {check(t('play.take.scene'), scene, setScene)}
            {scene && <div className="space-y-2 pl-6">
              <label className="block space-y-1"><span className={label}>{t('play.take.how')}</span><select className={field} value={asPlayed ? 'played' : 'told'} onChange={(event) => setAsPlayed(event.target.value === 'played')}><option value="told">{t('play.take.told')}</option><option value="played">{t('play.take.played')}</option></select></label>
              <label className="block space-y-1"><span className={label}>{t('play.take.to')}</span><select className={field} value={to} onChange={(event) => setTo(event.target.value)}><option value="">{t('play.take.new')}</option>{chapters.map((row) => <option key={row.id} value={row.id!}>{fill(t('play.take.end'), { title: row.label })}</option>)}</select></label>
            </div>}
            {check(t('play.take.facts'), facts, setFacts)}
            {check(t('play.take.idea'), idea, setIdea)}
          </div>
          {error && <p role="alert" className="text-sm text-danger">{t(`play.error.${error}`)}</p>}
          {taking
            ? <div className="flex flex-wrap items-center gap-3"><button type="button" className={button} onClick={() => stopTaking(game.id)}>{t('play.stop')}</button><span className="flex items-center gap-2 text-xs text-text-dim"><Loader2 size={12} className="animate-spin" aria-hidden="true" />{t(`play.take.step.${taking.step}`)}</span></div>
            : <button type="submit" className={waiting ? button : primary} disabled={!some || !(scene || facts || idea)}>{t('play.take.do')}</button>}
        </form>
        <div className="min-w-0 space-y-4" aria-live="polite">
          {taking && taking.text && <article className={`${card} p-4`} lang={lang}><Prose text={taking.text} /></article>}
          {[...state.proposals].reverse().map((proposal) => {
            const left = proposal.changes.filter((change) => change.status === 'pending' || change.status === 'stale'), ids = left.map((change) => change.id);
            return left.length === 0 ? null : (
              <section key={proposal.id} className="space-y-3" data-testid="play-proposal">
                <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 basis-40 text-sm font-semibold text-text-primary">{proposal.request}</h3>{left.length > 1 && <><button type="button" className={button} disabled={state.busy} onClick={() => void decide(proposal, ids, true)}>{copy.keepAll}</button><button type="button" className={button} disabled={state.busy} onClick={() => void decide(proposal, ids, false)}>{copy.discardAll}</button></>}</div>
                {left.map((change) => <Piece key={change.id} change={change} busy={state.busy} chapters={chapters} onDecide={(keep) => void decide(proposal, [change.id], keep)} />)}
              </section>
            );
          })}
          {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
          {!taking && !waiting && some && <article className={`${card} space-y-4 p-4 md:p-6`} lang={lang}>{trail.filter((page) => picked.has(page.id)).map((page) => <Prose key={page.id} text={page.text} />)}</article>}
        </div>
      </div>
    </div>
  );
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
/** One piece of what is proposed: the scene on paper, the rest as a line for a card. */
function Piece({ change, busy, chapters, onDecide }: { change: ProposalChange; busy: boolean; chapters: PlayMoment[]; onDecide: (keep: boolean) => void }) {
  const { t, locale } = useTranslation();
  const copy = PROPOSAL_COPY[locale], given = change.arguments ?? {}, chapter = change.uri.startsWith('hoard://writer/writing/') ? decodeURIComponent(change.uri.split('/').pop() ?? '') : '';
  const made = change.tool === 'wh_create_writing', scene = made || Boolean(chapter);
  const where = made ? fill(t('play.take.newNamed'), { title: text(given.title) })
    : chapter ? fill(t('play.take.end'), { title: chapters.find((row) => row.id === chapter)?.label ?? change.label })
      : change.tool === 'wh_create_codex_entry' ? fill(t('play.take.card'), { name: text(given.title) })
        : change.tool === 'wh_create_relationship' ? t('play.take.relation')
          : change.tool === 'wh_create_event' ? t('play.take.event')
            : change.tool === 'wh_create_note' ? (text(given.title) || t(given.kind === 'idea' ? 'play.take.idea' : 'play.take.note'))
              : change.label;
  const said = change.tool ? text(given.content) || text(given.notes) || text(given.description) || text(given.text) || text(given.title) : text(change.after);
  const note = change.status === 'stale' && change.stale_reason ? copy.stale[change.stale_reason] : scene ? '' : change.reason;
  return (
    <article className={`${card} space-y-3 p-4`} data-testid="play-piece" data-stale={change.status === 'stale' || undefined}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-40"><h4 className="font-serif text-sm font-semibold text-text-primary">{where}</h4>{note && <p className={label}>{note}</p>}</div>
        {change.status !== 'stale' && <button type="button" className={button} disabled={busy} onClick={() => onDecide(true)}>{copy.keep}</button>}
        <button type="button" className={button} disabled={busy} onClick={() => onDecide(false)}>{copy.discard}</button>
      </div>
      {scene ? <Prose text={said} /> : <p className="text-sm text-text-muted">{clip(said, 600)}</p>}
    </article>
  );
}
