// The people of the story as its text names them, and which names are easy to
// take for one another. Nothing here looks at the cards: whoever goes by a
// nickname until chapter nine is, for a reader, the nickname.
export const foldName = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const TITLES = new Set('don dona senor senora senorita sr sra srta doctor doctora dr dra padre madre tia tio abuela abuelo sor fray capitan sargento inspector inspectora mr mrs ms miss sir lady lord aunt uncle father mother captain sergeant the el la los las de del'.split(' '));

/** The word people are called by: «doña Elvira Sanz» is Elvira. */
export function givenName(name: string): string {
  const words = name.trim().split(/\s+/);
  return words.find((word) => !TITLES.has(foldName(word).replace(/\./g, ''))) ?? words[0] ?? '';
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether a passage names somebody. A description («la mujer del abrigo») has to be there whole. */
export function mentions(text: string, name: string): boolean {
  const word = foldName(/\p{Lu}/u.test(name) ? givenName(name) : name);
  return word.length > 1 && new RegExp(`(?<![\\p{L}\\p{N}])${escaped(word)}(?![\\p{L}\\p{N}])`, 'u').test(foldName(text));
}

/** The same person under two spellings a reader may use. */
export function sameName(a: string, b: string): boolean {
  const x = foldName(a), y = foldName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const p = foldName(givenName(a)), q = foldName(givenName(b));
  return p.length > 2 && q.length > 2 && (p === q || x.split(/\s+/).includes(q) || y.split(/\s+/).includes(p));
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Two names somebody reading fast takes for one: Marcos and Marcial, Elvira and Elisa. */
export function alikeNames(one: string, other: string): boolean {
  const a = foldName(givenName(one)), b = foldName(givenName(other));
  if (a.length < 3 || b.length < 3 || a === b || a[0] !== b[0]) return false;
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared++;
  const gap = Math.abs(a.length - b.length);
  return shared >= 4 || (shared >= 3 && gap <= 3) || (gap <= 2 && distance(a, b) <= Math.max(1, Math.floor(Math.max(a.length, b.length) / 2.5)));
}
