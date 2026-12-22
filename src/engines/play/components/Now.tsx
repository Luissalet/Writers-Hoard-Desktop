import { useTranslation } from '@/i18n/useTranslation';
import { callName, carried, exitsFrom, peopleAt, placeById, thingsAt } from '../core/state';
import type { PlayGame, PlayPage } from '../types';
import { fill } from './copy';
import Places from './Places';
import { useAvatars } from './useGame';

/** Where the lead is and what is within reach. Everything here can be done by writing it too. */
export default function Now({ game, page, busy, onGo, onSay }: { game: PlayGame; page: PlayPage; busy: boolean; onGo: (text: string) => void; onSay: (text: string) => void }) {
  const { t } = useTranslation();
  const a = game.adventure, s = page.state;
  const place = placeById(a, s, s.place), people = peopleAt(a, s, s.place), things = thingsAt(a, s, s.place), bag = carried(a, s), ways = exitsFrom(a, s, s.place);
  const avatars = useAvatars([place, ...people].flatMap((row) => (row?.card ? [row.card] : [])));
  const extra = s.added.details[s.place] ?? [];
  return <>
    {place?.card && avatars[place.card] && <img className="wp-view" src={avatars[place.card]} alt="" />}
    <h2 className="wp-place">{place?.name}</h2>
    {place?.look && <p className="wp-look">{place.look}</p>}
    <section><h3>{t('play.now.people')}</h3>
      {people.length ? people.map((person) => <button key={person.id} type="button" className="h-fila" disabled={busy || !s.people[person.id].alive} title={person.look} onClick={() => onSay(fill(t('play.talk'), { name: callName(a, s, person.id) }))}>
        {person.card && avatars[person.card] && <img src={avatars[person.card]} alt="" />}<span className="h-crece">{callName(a, s, person.id)}</span><small>{!s.people[person.id].alive ? t('play.now.dead') : s.people[person.id].marks.join(', ')}</small>
      </button>) : <p className="wp-none">{t('play.now.alone')}</p>}
    </section>
    <section><h3>{t('play.now.ways')}</h3>
      {ways.map((exit) => <button key={exit.to} type="button" className="h-fila" disabled={busy} onClick={() => onGo(fill(t('play.go'), { place: exit.name }))}><span className="h-crece">{exit.name}</span><small>{exit.closed ? t('play.now.closed') : fill(t('play.now.min'), { n: exit.minutes })}</small></button>)}
    </section>
    {(things.length > 0 || extra.length > 0 || (place?.details.length ?? 0) > 0) && <section><h3>{t('play.now.things')}</h3>
      {things.map((thing) => <button key={thing.id} type="button" className="h-fila" disabled={busy} title={thing.look || undefined} onClick={() => onSay(fill(t(thing.fixed ? 'play.use' : 'play.take.thing'), { name: thing.name }))}><span className="h-crece">{thing.name}</span></button>)}
      {[...(place?.details ?? []), ...extra].map((detail) => <p key={detail} className="wp-seen">{detail}</p>)}
    </section>}
    <section><h3>{t(a.style.person === 'second' ? 'play.now.bag' : 'play.now.bagHim')}</h3>
      {bag.length ? bag.map((thing) => <button key={thing.id} type="button" className="h-fila" disabled={busy} title={thing.use || undefined} onClick={() => onSay(fill(t('play.use'), { name: thing.name }))}><span className="h-crece">{thing.name}</span></button>) : <p className="wp-none">—</p>}
    </section>
    {s.marks.length > 0 && <section><h3>{t('play.now.state')}</h3><p className="wp-seen">{s.marks.join(', ')}</p></section>}
    <section><h3>{t('play.now.map')}</h3><Places game={game} page={page} busy={busy} onGo={onGo} /></section>
  </>;
}
