import { useTranslation } from '@/i18n/useTranslation';
import { callName } from '../core/state';
import { clock } from '../core/text';
import type { PlayGame, PlayPage } from '../types';
import Section, { Known } from './Section';

/** What the lead knows: questions with the evidence so far, what is settled, and what they have been told, true or not. */
export default function Notebook({ game, page }: { game: PlayGame; page: PlayPage }) {
  const { t } = useTranslation();
  const a = game.adventure, s = page.state, lang = a.style.lang;
  const evidence = (fact: string) => a.clues.filter((clue) => clue.fact === fact && clue.id in s.clues).sort((x, y) => s.clues[x.id].at - s.clues[y.id].at);
  const secret = a.facts.filter((fact) => fact.secret);
  const open = secret.filter((fact) => !(fact.id in s.known) && evidence(fact.id).length);
  const settled = secret.filter((fact) => fact.id in s.known);
  const before = a.facts.filter((fact) => !fact.secret);
  if (!open.length && !settled.length && !s.said.length && !before.length) return <p className="text-sm text-text-dim">{t('play.notes.empty')}</p>;
  const shows = (fact: string) => evidence(fact).map((clue) => clue.shows);
  return <>
    {open.length > 0 && <Section title={t('play.notes.open')}>{open.map((fact) => <Known key={fact.id} title={fact.question} lines={shows(fact.id)} />)}</Section>}
    {settled.length > 0 && <Section title={t('play.notes.settled')}>{settled.map((fact) => <Known key={fact.id} title={fact.text} lines={shows(fact.id)} />)}</Section>}
    {s.said.length > 0 && <Section title={t('play.notes.said')}>{[...s.said].reverse().map((row, index) => <Known key={index} lines={[row.text]} foot={`${callName(a, s, row.who)}, ${clock(row.at, lang)}`} />)}</Section>}
    {before.length > 0 && <Section title={t('play.notes.start')}>{before.map((fact) => <Known key={fact.id} lines={[fact.text]} />)}</Section>}
  </>;
}
