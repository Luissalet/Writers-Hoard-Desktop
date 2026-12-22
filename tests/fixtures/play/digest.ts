// The same world as the app would digest it, without a database.
import type { WorldDigest } from '@/engines/play/core/digest';
import { VALDEHOZ } from './valdehozWorld';

export function valdehozDigest(moment = 3): WorldDigest {
  const person = (name: string) => VALDEHOZ.people.find((row) => row.name === name)!;
  return {
    project: 'P', title: VALDEHOZ.title, lang: 'es', genres: VALDEHOZ.genres, about: VALDEHOZ.about,
    people: VALDEHOZ.people.map((row, index) => ({
      id: row.name, name: row.name, gist: `${row.role}. ${row.summary}`, look: row.look, temper: row.temper, speech: row.voice, lines: [], weight: 10 - index,
      relations: VALDEHOZ.relations.filter((relation) => relation.a === row.name || relation.b === row.name).map((relation) => `${relation.a === row.name ? relation.b : relation.a} (${relation.label})`),
      ...(row.secret ? { secrets: [row.secret] } : {}),
    })),
    places: VALDEHOZ.places.map((row, index) => ({ id: row.name, name: row.name, kind: 'location', gist: row.summary, weight: 5 - index })),
    things: VALDEHOZ.things.map((row) => ({ id: row.name, name: row.name, kind: 'item', gist: row.summary, weight: 1 })), ideas: [],
    rules: VALDEHOZ.rules.map((row) => ({ id: row.title, text: `${row.title}: ${row.condition}, ${row.effect}. ${row.limit}.` })),
    events: VALDEHOZ.events.map((row) => ({ id: row.title, text: `${row.date}: ${row.title}. ${row.description}`, before: row.after < moment })),
    chapters: VALDEHOZ.chapters.map((row, index) => ({ id: row.title, n: index + 1, title: row.title, gist: row.text.slice(0, 400), before: index < moment })),
    moment: { id: VALDEHOZ.chapters[moment - 1]?.title ?? null, label: moment ? `después del capítulo ${moment}` : 'antes del primer capítulo' },
    recent: VALDEHOZ.chapters[moment - 1]?.text ?? '',
    style: { lang: 'es', person: 'third', tense: 'past', notes: `Narrador pegado a ${person('Nieves Cobo').name}.`, sample: VALDEHOZ.chapters[2].text.slice(0, 700).replace(/\n[^\n]*$/, '').trim() },
  };
}
