import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '@/db';
import { useTranslation } from '@/i18n/useTranslation';
import type { PrepareStep, Premise } from '../core/prepare';
import { PlayError } from '../core/turn';
import { clock } from '../core/text';
import { playErrorCode, premisesFor, startGame, usePlay } from '../runner';
import { showPlay } from '../view';
import { playMoments, type PlayMoment } from '../world';
import { fill } from './copy';

const STEPS: PrepareStep[] = ['cast', 'places', 'plans', 'web', 'audit'];
/** Pages, and minutes: writing, waiting and reading come to about one a page. */
const LENGTHS = [10, 20, 40] as const;

export default function Setup({ projectId, asHero, after, onClose }: { projectId: string; asHero?: string; after?: string; onClose?: () => void }) {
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

  if (people && !people.length) return <div className="wp"><div className="h-vacio"><b>{t('play.new.noPeople')}</b><button type="button" className="h-btn" onClick={() => navigate(`/project/${projectId}/codex`)}>{t('play.new.noPeopleDo')}</button></div></div>;
  const lang = locale;
  return <div className="wp wp-setup">
    <form className="wp-form" onSubmit={(event) => { event.preventDefault(); void propose(); }}>
      <div className="h-panel-cab">{t('play.new')}</div>
      <div className="wp-pad">
        <label className="h-dato"><span>{t('play.new.who')}</span><select className="h-sel" value={hero} onChange={(event) => setHero(event.target.value)}><option value="">{t('play.new.anyone')}</option>{people?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label className="h-dato"><span>{t('play.new.when')}</span><select className="h-sel" value={moment} onChange={(event) => setMoment(event.target.value)}><option value="any">{t('play.new.anywhen')}</option>{moments.map((row) => <option key={row.id ?? 'start'} value={row.id ?? 'start'}>{row.id ? fill(t('play.new.after'), { title: row.label }) : t('play.new.before')}</option>)}</select></label>
        <div className="h-dato"><span>{t('play.new.length')}</span><div className="h-seg" role="group" aria-label={t('play.new.length')}>{LENGTHS.map((value) => <button key={value} type="button" aria-pressed={pages === value} onClick={() => setPages(value)}>{t(`play.new.length${value}`)}</button>)}</div></div>
        <label className="wp-wish"><span>{t('play.new.wish')}</span><textarea className="h-campo" rows={3} value={wish} placeholder={t('play.new.wishHint')} onChange={(event) => setWish(event.target.value)} /></label>
        {error && <div className="h-aviso" role="alert"><span className="h-crece">{t(`play.error.${error}`)}</span>{error === 'no-model' && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => navigate('/settings/ai')}>{t('play.error.settings')}</button>}</div>}
      </div>
      <div className="wp-foot">
        <button type="submit" className={premises ? 'h-btn' : 'h-btn h-btn-1'} disabled={busy || Boolean(preparing) || !people}>{t(premises ? 'play.new.others' : 'play.new.propose')}</button>
        <span className="h-crece" />
        {onClose && <button type="button" className="h-btn h-btn-0" onClick={onClose}>{t('play.games')}</button>}
      </div>
    </form>
    <div className="h-rueda wp-openings" aria-live="polite">
      {preparing ? <Preparing title={preparing.title} done={preparing.done} onCancel={() => control.current?.abort()} />
        : busy ? <div className="wp-pad"><span className="h-carga">{t('play.new.reading')}</span></div>
          : premises?.map((premise, index) => <article key={index} className="wp-opening">
            <header><h2>{premise.title}</h2><p>{fill(t('play.new.you'), { name: premise.heroName })}</p></header>
            <div className="wp-excerpt" data-look="content"><p>{premise.situation}</p></div>
            <footer><span className="h-crece">{fill(t('play.new.clock'), { start: clock(premise.start, lang), end: clock(premise.end, lang), deadline: premise.deadline })}</span><button type="button" className={index === 0 ? 'h-btn h-btn-1' : 'h-btn'} onClick={() => void begin(premise)}>{t('play.new.play')}</button></footer>
          </article>)}
    </div>
  </div>;
}

function Preparing({ title, done, onCancel }: { title: string; done: PrepareStep[]; onCancel: () => void }) {
  const { t } = useTranslation();
  const working = new Set<PrepareStep>(done.includes('cast') && done.includes('places') ? (done.includes('plans') && done.includes('web') ? ['audit'] : ['plans', 'web']) : ['cast', 'places']);
  return <div className="wp-pad wp-preparing">
    <h2>{fill(t('play.prep.title'), { title })}</h2>
    <div className="h-prog" style={{ ['--v' as string]: Math.max(0.04, done.length / STEPS.length) }} />
    <ul>{STEPS.map((step) => <li key={step} data-state={done.includes(step) ? 'done' : working.has(step) ? 'doing' : 'waiting'}><span className="h-crece">{t(`play.prep.${step}`)}</span><small>{done.includes(step) ? t('play.prep.done') : working.has(step) ? t('play.prep.doing') : ''}</small></li>)}</ul>
    <button type="button" className="h-btn" onClick={onCancel}>{t('play.new.cancel')}</button>
  </div>;
}
