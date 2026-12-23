import { useTranslation } from '@/i18n/useTranslation';
import { callName, carried, detailsOf, exitsFrom, peopleAt, placeById, thingsAt } from '../core/state';
import type { PlayGame, PlayPage } from '../types';
import { fill } from './copy';
import Places from './Places';
import Section from './Section';
import { useAvatars } from './useGame';
import { label, row } from './ui';

/** Where the lead is and what is within reach. Everything here can be done by writing it too. */
export default function Now({ game, page, busy, onGo, onSay }: { game: PlayGame; page: PlayPage; busy: boolean; onGo: (text: string) => void; onSay: (text: string) => void }) {
  const { t } = useTranslation();
  const a = game.adventure, s = page.state;
  const place = placeById(a, s, s.place), people = peopleAt(a, s, s.place), things = thingsAt(a, s, s.place), bag = carried(a, s), ways = exitsFrom(a, s, s.place);
  const avatars = useAvatars([place, ...people].flatMap((one) => (one?.card ? [one.card] : [])));
  const details = detailsOf(a, s);
  return <>
    <div className="space-y-1">
      {place?.card && avatars[place.card] && <img className="max-h-40 w-full rounded-lg object-cover" src={avatars[place.card]} alt="" />}
      <h3 className="font-serif text-sm font-semibold text-text-primary" data-testid="play-place">{place?.name}</h3>
      {place?.look && <p className="text-sm text-text-muted">{place.look}</p>}
    </div>
    <Section title={t('play.now.people')}>
      {people.length ? people.map((person) => <button key={person.id} type="button" className={row} disabled={busy || !s.people[person.id].alive} title={person.look} onClick={() => onSay(fill(t('play.talk'), { name: callName(a, s, person.id) }))}>
        {person.card && avatars[person.card] && <img className="h-6 w-6 rounded object-cover" src={avatars[person.card]} alt="" />}<span className="min-w-0 flex-1">{callName(a, s, person.id)}</span><span className={label}>{!s.people[person.id].alive ? t('play.now.dead') : s.people[person.id].marks.join(', ')}</span>
      </button>) : <p className="text-sm text-text-dim">{t('play.now.alone')}</p>}
    </Section>
    <Section title={t('play.now.ways')}>
      {ways.map((exit) => <button key={exit.to} type="button" className={row} disabled={busy} onClick={() => onGo(fill(t('play.go'), { place: exit.name }))}><span className="min-w-0 flex-1">{exit.name}</span><span className={`${label} shrink-0`}>{exit.closed ? t('play.now.closed') : fill(t('play.now.min'), { n: exit.minutes })}</span></button>)}
    </Section>
    {(things.length > 0 || details.length > 0) && <Section title={t('play.now.things')}>
      {things.map((thing) => <button key={thing.id} type="button" className={row} disabled={busy} title={thing.look || undefined} onClick={() => onSay(fill(t(thing.fixed ? 'play.use' : 'play.take.thing'), { name: thing.name }))}>{thing.name}</button>)}
      {details.map((detail) => <p key={detail} className="text-sm text-text-muted">{detail}</p>)}
    </Section>}
    <Section title={t(a.style.person === 'second' ? 'play.now.bag' : 'play.now.bagHim')}>
      {bag.length ? bag.map((thing) => <button key={thing.id} type="button" className={row} disabled={busy} title={thing.use || undefined} onClick={() => onSay(fill(t('play.use'), { name: thing.name }))}>{thing.name}</button>) : <p className="text-sm text-text-dim">—</p>}
    </Section>
    {s.marks.length > 0 && <Section title={t('play.now.state')}><p className="text-sm text-text-muted">{s.marks.join(', ')}</p></Section>}
    <Section title={t('play.now.map')}><Places game={game} page={page} busy={busy} onGo={onGo} /></Section>
  </>;
}
