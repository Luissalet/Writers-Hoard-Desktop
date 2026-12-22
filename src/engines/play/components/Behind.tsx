import { useState } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import { allPeople, placeById } from '../core/state';
import { clock } from '../core/text';
import type { PlayGame, PlayPage } from '../types';

/** The author's side: plans, threats, truths. Behind a click, because it spoils the game. */
export default function Behind({ game, trail }: { game: PlayGame; trail: PlayPage[] }) {
  const { t } = useTranslation();
  const page = trail[trail.length - 1];
  const [shown, setShown] = useState(Boolean(page.state.over));
  if (!shown) return <div className="h-vacio wp-spoil"><b>{t('play.behind.warn')}</b><button type="button" className="h-btn" onClick={() => setShown(true)}>{t('play.behind.show')}</button></div>;
  const a = game.adventure, s = page.state, lang = a.style.lang;
  const reasons = page.act?.reactions.filter((row) => row.why) ?? [];
  const away = s.log.filter((row) => !row.seen).slice(-12).reverse();
  return <>
    {reasons.length > 0 && <section><h3>{t('play.behind.why')}</h3>{reasons.map((row, index) => <div key={index} className="wp-note"><b>{a.people.find((person) => person.id === row.who)?.name}</b><p>{row.why}</p></div>)}</section>}
    <section><h3>{t('play.behind.people')}</h3>{allPeople(a, s).map((person) => { const now = s.people[person.id]; return <div key={person.id} className="wp-note"><b>{person.name}</b><small>{!now.alive ? t('play.now.dead') : placeById(a, s, now.place)?.name ?? ''}</small>{now.alive && <><p>{person.wants}</p>{now.plan[0] && <p>{clock(now.plan[0].at, lang)} {now.plan[0].does}</p>}</>}</div>; })}</section>
    {a.threats.length > 0 && <section><h3>{t('play.behind.threats')}</h3>{a.threats.map((threat) => <div key={threat.id} className="wp-note"><b>{threat.name}</b><div className="h-prog" style={{ ['--v' as string]: (s.threats[threat.id] ?? 0) / threat.size }} /></div>)}</section>}
    <section><h3>{t('play.behind.secrets')}</h3>{a.facts.filter((fact) => fact.secret).map((fact) => <p key={fact.id} className="wp-seen">{fact.text}</p>)}</section>
    {away.length > 0 && <section><h3>{t('play.behind.offstage')}</h3>{away.map((row, index) => <div key={index} className="wp-note"><p>{row.text}</p><small>{clock(row.at, lang)}, {placeById(a, s, row.place)?.name}</small></div>)}</section>}
  </>;
}
