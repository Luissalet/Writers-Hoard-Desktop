import { useEffect, useState } from 'react';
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

  return <div className="wp wp-take">
    <div className="h-herr wp-bar">
      <button type="button" className="h-btn h-btn-0" onClick={onClose}>{t('play.take.back')}</button>
      <b className="wp-title">{game.title}</b>
    </div>
    <form className="wp-form" onSubmit={(event) => { event.preventDefault(); start(); }}>
      <div className="wp-pick">
        <b className="h-crece">{t('play.take.pages')}</b>
        <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => setPicked(new Set(trail.map((page) => page.id)))}>{t('play.take.all')}</button>
        {marked.length > 0 && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => setPicked(new Set(marked.map((page) => page.id)))}>{t('play.take.marked')}</button>}
      </div>
      <div className="h-rueda wp-pages">{trail.map((page) => <label key={page.id} className="wp-pickpage">
        <input type="checkbox" className="h-cas" checked={picked.has(page.id)} onChange={() => toggle(page.id)} />
        <span><b>{page.n}</b> {page.input ?? t('play.path.first')}<small>{clock(page.state.at, lang)}, {placeById(a, page.state, page.state.place)?.name}{page.taken ? `. ${t('play.take.before')}` : ''}</small></span>
      </label>)}</div>
      <div className="wp-as">
        <label><input type="checkbox" className="h-cas" checked={scene} onChange={(event) => setScene(event.target.checked)} /> {t('play.take.scene')}</label>
        {scene && <><label className="h-dato"><span>{t('play.take.how')}</span><select className="h-sel" value={asPlayed ? 'played' : 'told'} onChange={(event) => setAsPlayed(event.target.value === 'played')}><option value="told">{t('play.take.told')}</option><option value="played">{t('play.take.played')}</option></select></label>
          <label className="h-dato"><span>{t('play.take.to')}</span><select className="h-sel" value={to} onChange={(event) => setTo(event.target.value)}><option value="">{t('play.take.new')}</option>{chapters.map((row) => <option key={row.id} value={row.id!}>{fill(t('play.take.end'), { title: row.label })}</option>)}</select></label></>}
        <label><input type="checkbox" className="h-cas" checked={facts} onChange={(event) => setFacts(event.target.checked)} /> {t('play.take.facts')}</label>
        <label><input type="checkbox" className="h-cas" checked={idea} onChange={(event) => setIdea(event.target.checked)} /> {t('play.take.idea')}</label>
        {error && <p className="h-error" role="alert">{t(`play.error.${error}`)}</p>}
      </div>
      <div className="wp-foot">{taking
        ? <><button type="button" className="h-btn" onClick={() => stopTaking(game.id)}>{t('play.stop')}</button><span className="h-carga">{t(`play.take.step.${taking.step}`)}</span></>
        : <button type="submit" className={waiting ? 'h-btn' : 'h-btn h-btn-1'} disabled={!some || !(scene || facts || idea)}>{t('play.take.do')}</button>}</div>
    </form>
    <div className="h-rueda wp-taken" aria-live="polite">
      {taking && taking.text && <article className="wp-piece"><div className="wp-paper" data-look="content" lang={lang}><Prose text={taking.text} /></div></article>}
      {[...state.proposals].reverse().map((proposal) => { const left = proposal.changes.filter((change) => change.status === 'pending' || change.status === 'stale'); return left.length === 0 ? null : <section key={proposal.id} data-hoard-thing={gameUri(game.id)} data-hoard-type="game" data-hoard-title={proposal.title}>
        <header><b className="h-crece">{proposal.request}</b>{left.length > 1 && <><button type="button" className="h-btn" disabled={state.busy} onClick={() => void decide(proposal, left.map((change) => change.id), true)}>{copy.keepAll}</button><button type="button" className="h-btn h-btn-0" disabled={state.busy} onClick={() => void decide(proposal, left.map((change) => change.id), false)}>{copy.discardAll}</button></>}</header>
        {left.map((change) => <Piece key={change.id} change={change} busy={state.busy} chapters={chapters} onDecide={(keep) => void decide(proposal, [change.id], keep)} />)}
      </section>; })}
      {state.error && <p className="h-error wp-pad" role="alert">{state.error}</p>}
      {!taking && !waiting && some && <article className="wp-piece"><div className="wp-paper" data-look="content" lang={lang}>{trail.filter((page) => picked.has(page.id)).map((page) => <Prose key={page.id} text={page.text} />)}</div></article>}
    </div>
  </div>;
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
  return <article className="wp-piece" data-stale={change.status === 'stale' || undefined}>
    <header><b>{where}</b><span className="h-crece">{change.status === 'stale' && change.stale_reason ? copy.stale[change.stale_reason] : scene ? '' : change.reason}</span>
      {change.status !== 'stale' && <button type="button" className={scene ? 'h-btn h-btn-1' : 'h-btn h-btn-s'} disabled={busy} onClick={() => onDecide(true)}>{copy.keep}</button>}
      <button type="button" className={scene ? 'h-btn h-btn-0' : 'h-btn h-btn-0 h-btn-s'} disabled={busy} onClick={() => onDecide(false)}>{copy.discard}</button></header>
    {scene ? <div className="wp-paper" data-look="content"><Prose text={said} /></div> : <p>{clip(said, 600)}</p>}
  </article>;
}
