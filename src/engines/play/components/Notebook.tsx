import { useTranslation } from '@/i18n/useTranslation';
import { callName } from '../core/state';
import { clock } from '../core/text';
import type { PlayGame, PlayPage } from '../types';

/** What the lead knows: questions with the evidence so far, what is settled, and what they have been told, true or not. */
export default function Notebook({ game, page }: { game: PlayGame; page: PlayPage }) {
  const { t } = useTranslation();
  const a = game.adventure, s = page.state, lang = a.style.lang;
  const evidence = (fact: string) => a.clues.filter((clue) => clue.fact === fact && clue.id in s.clues).sort((x, y) => s.clues[x.id].at - s.clues[y.id].at);
  const secret = a.facts.filter((fact) => fact.secret);
  const open = secret.filter((fact) => !(fact.id in s.known) && evidence(fact.id).length);
  const settled = secret.filter((fact) => fact.id in s.known);
  const before = a.facts.filter((fact) => !fact.secret);
  if (!open.length && !settled.length && !s.said.length && !before.length) return <p className="wp-none">{t('play.notes.empty')}</p>;
  return <>
    {open.length > 0 && <section><h3>{t('play.notes.open')}</h3>{open.map((fact) => <div key={fact.id} className="wp-note"><b>{fact.question}</b>{evidence(fact.id).map((clue) => <p key={clue.id}>{clue.shows}</p>)}</div>)}</section>}
    {settled.length > 0 && <section><h3>{t('play.notes.settled')}</h3>{settled.map((fact) => <div key={fact.id} className="wp-note"><b>{fact.text}</b>{evidence(fact.id).map((clue) => <p key={clue.id}>{clue.shows}</p>)}</div>)}</section>}
    {s.said.length > 0 && <section><h3>{t('play.notes.said')}</h3>{[...s.said].reverse().map((row, index) => <div key={index} className="wp-note"><p>{row.text}</p><small>{callName(a, s, row.who)}, {clock(row.at, lang)}</small></div>)}</section>}
    {before.length > 0 && <section><h3>{t('play.notes.start')}</h3>{before.map((fact) => <p key={fact.id} className="wp-seen">{fact.text}</p>)}</section>}
  </>;
}
