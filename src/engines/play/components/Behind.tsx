import { useState } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import { allPeople, placeById } from '../core/state';
import { clock } from '../core/text';
import type { PlayGame, PlayPage } from '../types';
import Section, { Known } from './Section';
import { button } from './ui';

/** The author's side: plans, threats, truths. Behind a click, because it spoils the game. */
export default function Behind({ game, trail }: { game: PlayGame; trail: PlayPage[] }) {
  const { t } = useTranslation();
  const page = trail[trail.length - 1];
  const [shown, setShown] = useState(Boolean(page.state.over));
  if (!shown) return <div className="space-y-3 py-6 text-center"><p className="text-sm text-text-muted">{t('play.behind.warn')}</p><button type="button" className={button} onClick={() => setShown(true)}>{t('play.behind.show')}</button></div>;
  const a = game.adventure, s = page.state, lang = a.style.lang;
  const reasons = page.act?.reactions.filter((row) => row.why) ?? [];
  const away = s.log.filter((row) => !row.seen).slice(-12).reverse();
  return <>
    {reasons.length > 0 && <Section title={t('play.behind.why')}>{reasons.map((row, index) => <Known key={index} title={a.people.find((person) => person.id === row.who)?.name} lines={[row.why!]} />)}</Section>}
    <Section title={t('play.behind.people')}>{allPeople(a, s).map((person) => {
      const now = s.people[person.id], plan = now.plan[0];
      return <Known key={person.id} title={person.name} lines={now.alive ? [person.wants, ...(plan ? [`${clock(plan.at, lang)} ${plan.does}`] : [])] : []} foot={now.alive ? placeById(a, s, now.place)?.name : t('play.now.dead')} />;
    })}</Section>
    {a.threats.length > 0 && <Section title={t('play.behind.threats')}>{a.threats.map((threat) => <div key={threat.id} className="space-y-1.5 rounded-lg bg-elevated px-3 py-2 text-sm text-text-primary"><p>{threat.name}</p><div className="h-1.5 overflow-hidden rounded-full bg-deep"><div className="h-full bg-accent-gold" style={{ width: `${Math.min(1, (s.threats[threat.id] ?? 0) / threat.size) * 100}%` }} /></div></div>)}</Section>}
    <Section title={t('play.behind.secrets')}>{a.facts.filter((fact) => fact.secret).map((fact) => <Known key={fact.id} lines={[fact.text]} />)}</Section>
    {away.length > 0 && <Section title={t('play.behind.offstage')}>{away.map((row, index) => <Known key={index} lines={[row.text]} foot={`${clock(row.at, lang)}, ${placeById(a, s, row.place)?.name ?? ''}`} />)}</Section>}
  </>;
}
