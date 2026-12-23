// A Writer world at one moment of its story, as whoever prepares a game reads
// it. Built by world.ts from the project; here it only becomes text.
import { clip, joined, tail } from './text';
import type { Lang, Style } from './types';

export interface DigestPerson {
  /** Codex card. */
  id: string;
  name: string;
  gist: string;
  /** The rest of the card: age, past, what they can do… */
  more?: string;
  look?: string;
  temper?: string;
  /** What they want, what they fear, where they fail; each with its name. */
  drives?: string;
  speech?: string;
  lines: string[];
  relations: string[];
  /** Where the continuity ledger and the beliefs put them at that moment. */
  place?: string;
  carries?: string[];
  knows?: string[];
  secrets?: string[];
  condition?: string;
  dead?: boolean;
  weight: number;
}
export interface DigestCard { id: string; name: string; kind: string; gist: string; more?: string; weight: number }
export interface DigestChapter { id: string; n: number; title: string; gist: string; before: boolean }
export interface WorldDigest {
  project: string;
  title: string;
  lang: Lang;
  genres: string[];
  about: string;
  people: DigestPerson[];
  places: DigestCard[];
  things: DigestCard[];
  ideas: DigestCard[];
  rules: Array<{ id: string; text: string }>;
  events: Array<{ id: string; text: string; before: boolean }>;
  chapters: DigestChapter[];
  /** The chapter the game starts after; null: before the first. Undefined: anywhere. */
  moment?: { id: string | null; label: string };
  /** The last page before that moment. */
  recent: string;
  /** What the author has set down outside the chapters. It is not in the novel. */
  asides?: string[];
  style: Style;
}

/** The world as text, the most relevant first, cut to `budget` characters. */
export function digestText(d: WorldDigest, budget = 26000, focus: string[] = []): string {
  const es = d.lang === 'es';
  const near = (id: string) => (focus.includes(id) ? 100 : 0);
  const out: string[] = [];
  let used = 0;
  const add = (line: string) => { if (used + line.length > budget) return false; out.push(line); used += line.length + 1; return true; };
  const section = (title: string, lines: string[]) => { if (!lines.length || !add(`\n${title}`)) return; for (const line of lines) if (!add(line)) break; };
  add(`${es ? 'NOVELA' : 'NOVEL'}: ${d.title}${d.genres.length ? ` (${d.genres.join(', ')})` : ''}. ${clip(d.about, 700)}`);
  if (d.moment) add(`${es ? 'MOMENTO' : 'MOMENT'}: ${d.moment.label}`);
  section(es ? 'PERSONAJES' : 'CHARACTERS', [...d.people].sort((x, y) => near(y.id) + y.weight - near(x.id) - x.weight).slice(0, 26).map((p, index) => {
    const full = index < 10 || focus.includes(p.id);
    const say = (label: [string, string], value: string | undefined | false, max = 600) => value && `${label[es ? 0 : 1]}: ${clip(value, max)}`;
    return `[${p.id}] ${p.name}${p.dead ? (es ? ' (ha muerto)' : ' (dead)') : ''}: ${joined([clip(p.gist, full ? 380 : 140), ...(!full ? [] : [
      p.more && clip(p.more, 420), say(['Aspecto', 'Looks'], p.look, 160), say(['Carácter', 'Temper'], p.temper, 160), p.drives && clip(p.drives, 260), say(['Habla', 'Speech'], p.speech, 140),
      say(['Relaciones', 'Relations'], p.relations.slice(0, 6).join('; ')), say(['Está en', 'Is at'], p.place), say(['Lleva', 'Carries'], p.carries?.slice(0, 5).join(', ')), say(['Estado', 'State'], p.condition),
      say(['Sabe', 'Knows'], p.knows?.slice(0, 6).join(' / '), 900), say(['Calla', 'Keeps quiet'], p.secrets?.slice(0, 4).join(' / ')),
    ])])}`;
  }));
  const cards = (rows: DigestCard[], top: number) => [...rows].sort((x, y) => near(y.id) + y.weight - near(x.id) - x.weight).slice(0, top).map((row, index) => `[${row.id}] ${row.name}: ${joined([clip(row.gist, index < 8 ? 260 : 110), index < 8 && row.more && clip(row.more, 200)])}`);
  section(es ? 'LUGARES' : 'PLACES', cards(d.places, 22));
  section(es ? 'REGLAS DE ESTE MUNDO' : 'RULES OF THIS WORLD', d.rules.slice(0, 14).map((row) => `[${row.id}] ${clip(row.text, 260)}`));
  section(es ? 'COSAS' : 'THINGS', cards(d.things, 14));
  section(es ? 'OTRAS FICHAS' : 'OTHER CARDS', cards(d.ideas, 10));
  section(es ? 'LO QUE YA HA PASADO' : 'WHAT HAS ALREADY HAPPENED', [
    ...d.chapters.filter((row) => row.before).slice(-14).map((row) => `[${row.id}] ${row.n}. ${row.title}: ${clip(row.gist, 420)}`),
    ...d.events.filter((row) => row.before).slice(-16).map((row) => `- ${clip(row.text, 180)}`),
  ]);
  section(es ? 'LO QUE LA NOVELA CUENTA DESPUÉS' : 'WHAT THE NOVEL TELLS LATER', [
    ...d.chapters.filter((row) => !row.before).slice(0, 8).map((row) => `[${row.id}] ${row.n}. ${row.title}: ${clip(row.gist, 240)}`),
    ...d.events.filter((row) => !row.before).slice(0, 10).map((row) => `- ${clip(row.text, 160)}`),
  ]);
  section(es ? 'APUNTES DEL AUTOR (no están en la novela; pueden valer para lo que hay que averiguar)' : 'THE AUTHOR\'S OWN NOTES (they are not in the novel; they may do for what there is to find out)', (d.asides ?? []).slice(0, 14).map((row) => `- ${row}`));
  if (d.recent) section(es ? 'JUSTO ANTES DE ESTE MOMENTO' : 'JUST BEFORE THIS MOMENT', [`«${tail(d.recent, 1800)}»`]);
  return out.join('\n');
}
