// Words, sentences and loose matching. Pure.

export function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const EMPTY = new Set('el la los las un una unos unas de del al a en y o e u con por para sin su sus se que lo le les es son mi tu the an of to in on at and or with for his her its it is are'.split(' '));
export function words(value: string): string[] {
  return fold(value).split(' ').filter((word) => word.length > 1 && !EMPTY.has(word));
}

/** How much of `wanted` is said in `text`, 0..1. */
export function overlap(wanted: string, text: string): number {
  const need = words(wanted);
  if (!need.length) return 0;
  const has = new Set(words(text));
  return need.filter((word) => has.has(word)).length / need.length;
}

/** The row a model meant: by id, by exact name, by most of its words. */
export function pick<T extends { id: string; name?: string; text?: string; title?: string }>(rows: readonly T[], said: unknown): T | undefined {
  if (typeof said !== 'string' || !said.trim()) return undefined;
  const raw = said.trim();
  const byId = rows.find((row) => row.id === raw || row.id.toLowerCase() === raw.toLowerCase());
  if (byId) return byId;
  const wanted = fold(raw);
  const label = (row: T) => row.name ?? row.title ?? row.text ?? '';
  const exact = rows.find((row) => fold(label(row)) === wanted);
  if (exact) return exact;
  let best: T | undefined, score = 0;
  for (const row of rows) {
    const value = Math.max(overlap(label(row), raw), overlap(raw, label(row)) * 0.95);
    if (value > score) { best = row; score = value; }
  }
  return score >= 0.6 ? best : undefined;
}

/** Whole sentences at the front of `buffer`, and what is still being written. Dialogue dashes and quotes stay with their sentence. */
export function takeSentences(buffer: string): { whole: string[]; rest: string } {
  const whole: string[] = [];
  let from = 0;
  const end = /(?:[.!?…]+["»”')\]]*(?=\s)|\n+)\s*/gu;
  let hit: RegExpExecArray | null;
  while ((hit = end.exec(buffer))) {
    const to = hit.index + hit[0].length;
    if (to >= buffer.length && !hit[0].includes('\n')) break;
    const piece = buffer.slice(from, to);
    // "D. Anselmo", "Sr. Ruiz", "J. R.": the dot belongs to the name.
    if (/(?:^|[\s—«(])(?:\p{Lu}|D|Dª|Sr|Sra|Srta|Dr|Dra|Mr|Mrs|Ms|St|Sto|Sta)\.\s*$/u.test(piece)) continue;
    whole.push(piece);
    from = to;
  }
  return { whole, rest: buffer.slice(from) };
}

/** Pieces one after another, each a sentence of its own. */
export const joined = (parts: ReadonlyArray<string | undefined | false>): string => parts.filter((part): part is string => Boolean(part))
  .map((part, index, all) => (index === all.length - 1 || /[.!?…:]["»”)]?$/.test(part) ? part : `${part}.`)).join(' ');

/** What is asked is put together from pieces that may bring their own full stop. */
export function neat<T extends { system: string; user: string }>(call: T): T {
  const once = (value: string) => value.replace(/(?<!\.)\.\.(?!\.)/g, '.');
  return { ...call, system: once(call.system), user: once(call.user) };
}

/** The end of a text, from where a sentence begins if one does near by, and never from the middle of a word. */
export function tail(value: string, max: number): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(-max), sentence = cut.search(/[.!?…»]\s+(?=[—«¿¡"“]*\p{Lu})/u);
  return sentence >= 0 && sentence < max * 0.4 ? cut.slice(sentence + 1).trim() : cut.slice(cut.indexOf(' ') + 1);
}

export function clip(value: string, max: number): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.7)).trimEnd()}…`;
}

export function clock(at: number, lang: 'es' | 'en' = 'es'): string {
  const minutes = ((Math.round(at) % 1440) + 1440) % 1440;
  const text = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return lang === 'en' ? text : text.replace(/^0(\d)/, '$1');
}
