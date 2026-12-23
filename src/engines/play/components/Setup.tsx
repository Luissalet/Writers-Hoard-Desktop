import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, DoorOpen, Loader2, Users } from 'lucide-react';
import { db } from '@/db';
import EmptyState from '@/components/common/EmptyState';
import { useTranslation } from '@/i18n/useTranslation';
import type { PrepareStep, Premise } from '../core/prepare';
import { PlayError } from '../core/turn';
import { clock } from '../core/text';
import { playErrorCode, premisesFor, startGame, usePlay } from '../runner';
import { showPlay } from '../view';
import { playMoments, type PlayMoment } from '../world';
import { fill } from './copy';
import { button, card, field, iconButton, label, primary } from './ui';

const STEPS: PrepareStep[] = ['cast', 'places', 'plans', 'web', 'audit'];
/** Pages, and minutes: writing, waiting and reading come to about one a page. */
const LENGTHS = [10, 20, 40] as const;

export default function Setup({ projectId, asHero, after, onClose }: { projectId: string; asHero?: string; after?: string; onClose: () => void }) {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const [people, setPeople] = useState<Array<{ id: string; name: string }> | null>(null);
  const [moments, setMoments] = useState<PlayMoment[]>([]);
  const [hero, setHero] = useState(asHero ?? '');
  const [moment, setMoment] = useState(after ?? 'any');
  const [wish, setWish] = useState('');
  const [pages, setPages] = useState<number>(20);
  const [premises, setPremises] = useState<Premise[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preparing = usePlay((state) => state.preparing[projectId]);
  const control = useRef<AbortController | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([db.codexEntries.where('projectId').equals(projectId).toArray(), playMoments(projectId, locale)]).then(([rows, found]) => {
      if (!live) return;
      setPeople(rows.filter((row) => row.type === 'character').map((row) => ({ id: row.id, name: row.title })).sort((x, y) => x.name.localeCompare(y.name)));
      setMoments(found);
    });
    return () => { live = false; };
  }, [projectId, locale]);
  useEffect(() => () => control.current?.abort(), []);

  async function propose() {
    control.current?.abort();
    const mine = new AbortController();
    control.current = mine;
    setBusy(true); setError(''); setPremises(null);
    try { setPremises(await premisesFor(projectId, { hero: hero || undefined, ...(moment === 'any' ? {} : { moment: moment === 'start' ? null : moment }), wish: wish.trim() || undefined, pages }, mine.signal)); }
    catch (failure) { if (!(failure instanceof PlayError && failure.code === 'stopped')) setError(failure instanceof PlayError && failure.message === 'no-people' ? 'no-people' : playErrorCode(failure)); }
    finally { if (control.current === mine) setBusy(false); }
  }
  async function begin(premise: Premise) {
    control.current?.abort();
    const mine = new AbortController();
    control.current = mine;
    setError('');
    try { const game = await startGame(projectId, premise, pages, { signal: mine.signal }); showPlay(projectId, { game: game.id }); }
    catch (failure) { if (!(failure instanceof PlayError && failure.code === 'stopped')) setError(playErrorCode(failure)); }
  }

  const head = (
    <div className="flex items-center gap-2">
      <button type="button" className={iconButton} title={t('play.games')} aria-label={t('play.games')} onClick={onClose}><ArrowLeft size={16} aria-hidden="true" /></button>
      <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-text-primary"><DoorOpen size={15} className="text-accent-gold" aria-hidden="true" />{t('play.new')}</h2>
    </div>
  );
  if (people && !people.length) return <div className="space-y-4">{head}<EmptyState icon={<Users size={40} className="text-accent-gold" />} title={t('play.new.noPeople')} message="" action={{ label: t('play.new.noPeopleDo'), onClick: () => navigate(`/project/${encodeURIComponent(projectId)}/codex`) }} /></div>;
  return (
    <div className="space-y-4" data-testid="play-setup">
      {head}
      <form className={`${card} space-y-3 p-4`} onSubmit={(event) => { event.preventDefault(); void propose(); }}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="space-y-1"><span className={label}>{t('play.new.who')}</span><select className={field} value={hero} onChange={(event) => setHero(event.target.value)}><option value="">{t('play.new.anyone')}</option>{people?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
          <label className="space-y-1"><span className={label}>{t('play.new.when')}</span><select className={field} value={moment} onChange={(event) => setMoment(event.target.value)}><option value="any">{t('play.new.anywhen')}</option>{moments.map((row) => <option key={row.id ?? 'start'} value={row.id ?? 'start'}>{row.id ? fill(t('play.new.after'), { title: row.label }) : t('play.new.before')}</option>)}</select></label>
          <label className="space-y-1"><span className={label}>{t('play.new.length')}</span><select className={field} value={pages} onChange={(event) => setPages(Number(event.target.value))}>{LENGTHS.map((value) => <option key={value} value={value}>{t(`play.new.length${value}`)}</option>)}</select></label>
        </div>
        <label className="block space-y-1"><span className={label}>{t('play.new.wish')}</span><textarea className={`${field} resize-none py-2`} rows={2} value={wish} placeholder={t('play.new.wishHint')} onChange={(event) => setWish(event.target.value)} /></label>
        {error && <p role="alert" className="text-sm text-danger">{t(`play.error.${error}`)}{error === 'no-model' && <button type="button" className="ml-2 text-accent-gold hover:underline" onClick={() => navigate('/settings/ai')}>{t('play.error.settings')}</button>}</p>}
        <button type="submit" className={premises ? button : primary} disabled={busy || Boolean(preparing) || !people}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}{t(busy ? 'play.new.reading' : premises ? 'play.new.others' : 'play.new.propose')}</button>
      </form>
      <div className="space-y-3" aria-live="polite">
        {preparing ? <Preparing title={preparing.title} done={preparing.done} onCancel={() => control.current?.abort()} />
          : premises?.map((premise, index) => (
            <article key={index} data-testid="play-opening" className={`${card} space-y-2 p-4`}>
              <h3 className="font-serif text-sm font-semibold text-text-primary">{premise.title}</h3>
              <p className="text-sm leading-relaxed text-text-muted">{premise.situation}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={label}>{fill(t('play.new.you'), { name: premise.heroName })} · {fill(t('play.new.clock'), { start: clock(premise.start, locale), end: clock(premise.end, locale), deadline: premise.deadline })}</p>
                <button type="button" className={button} onClick={() => void begin(premise)}>{t('play.new.play')}</button>
              </div>
            </article>
          ))}
      </div>
    </div>
  );
}

function Preparing({ title, done, onCancel }: { title: string; done: PrepareStep[]; onCancel: () => void }) {
  const { t } = useTranslation();
  const working = new Set<PrepareStep>(done.includes('cast') && done.includes('places') ? (done.includes('plans') && done.includes('web') ? ['audit'] : ['plans', 'web']) : ['cast', 'places']);
  return (
    <div className={`${card} space-y-3 p-4`} data-testid="play-preparing">
      <h3 className="font-serif text-sm font-semibold text-text-primary">{fill(t('play.prep.title'), { title })}</h3>
      <div className="h-2 overflow-hidden rounded-full bg-elevated"><div className="h-full bg-accent-gold transition-[width] duration-500" style={{ width: `${Math.max(4, done.length / STEPS.length * 100)}%` }} /></div>
      <ul className="space-y-1 text-sm">{STEPS.map((step) => {
        const ready = done.includes(step), doing = !ready && working.has(step);
        return <li key={step} className={`flex items-center gap-2 ${doing ? 'text-text-primary' : ready ? 'text-text-muted' : 'text-text-dim'}`}><span className="w-4">{ready ? <Check size={14} className="text-success" aria-label={t('play.prep.done')} /> : doing && <Loader2 size={14} className="animate-spin text-accent-gold" aria-label={t('play.prep.doing')} />}</span>{t(`play.prep.${step}`)}</li>;
      })}</ul>
      <button type="button" className={button} onClick={onCancel}>{t('play.new.cancel')}</button>
    </div>
  );
}
