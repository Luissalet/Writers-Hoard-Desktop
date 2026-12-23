// The wall between characters. Each one is played by a call of its own that
// carries only their file and what they have seen and heard. This module says
// what that is, and checks it: nothing another character wants, hides, thinks,
// whispers or was about to say can be in the text that is sent.
import { fold, grams, meaning, wordsIn } from './text';
import { presenceAlong } from './tree';
import type { Beat, Role, Setup } from './types';

export interface Seen {
  beat: Beat;
  /** Their own turn, or what went through them while another had the floor. */
  own: boolean;
  /** For what the others do: as they take it in. */
  text: string;
}

const closed = (text: string): string => /[.!?…:»"”—-]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
const upper = (text: string): string => text.replace(/^(\P{L}*)(\p{L})/u, (_, lead: string, first: string) => lead + first.toUpperCase());

/** A line as it is written down: cut short by somebody it ends in a dash, left halfway in an ellipsis. */
export const lineAsWritten = ({ says = '', unsaid }: Pick<Beat, 'says' | 'unsaid'>): string => unsaid !== undefined ? `${says}—` : says && !/[.!?…—»"”]$/.test(says) ? `${says}…` : says;
/** What happens in the scene, as a sentence of its own. */
export const happening = (text: string): string => closed(upper(text.trim()));

/** «Julio deja las llaves en el frutero.», from what the actor wrote about their own body. */
export function deed(name: string, does: string): string {
  const text = does.trim();
  return closed(fold(text).startsWith(fold(name)) ? text : `${name} ${text.replace(/^(\p{Lu})(?=\p{Ll})/u, (c) => c.toLowerCase())}`);
}

/** A turn of somebody else, the way one listener takes it in. */
export function asHeard(beat: Beat, listener: string, names: Readonly<Record<string, string>>, lang: Setup['lang'], unanswered = false): string {
  const name = names[beat.role ?? ''] ?? '?';
  const lines: string[] = [];
  if (beat.does) lines.push(deed(name, beat.does) + (unanswered && !beat.says ? lang === 'es' ? ' No contesta.' : ' No answer.' : ''));
  if (beat.says) {
    if (beat.to?.length && !beat.to.includes(listener)) {
      const whom = beat.to.map((id) => names[id] ?? '?').join(lang === 'es' ? ' y ' : ' and ');
      lines.push(lang === 'es' ? `${name} le dice algo en voz baja a ${whom}. No lo oyes.` : `${name} says something under their breath to ${whom}. You do not catch it.`);
    } else lines.push(`${name}${beat.to?.length ? lang === 'es' ? ' (solo a ti)' : ' (to you alone)' : ''}: «${beat.says}${beat.unsaid ? '—' : ''}»`);
  }
  for (const [id, row] of Object.entries(beat.others ?? {})) if (id !== listener && row.does) lines.push(deed(names[id] ?? '?', row.does));
  if (!lines.length) lines.push(lang === 'es' ? `${name} no dice nada.` : `${name} says nothing.`);
  return lines.join('\n');
}

export const namesOf = (setup: Setup): Record<string, string> => Object.fromEntries(setup.roles.map((role) => [role.id, role.name]));

/** Everything one character has taken in along a take, in order. */
export function seenBy(setup: Setup, path: readonly Beat[], roleId: string): Seen[] {
  const names = namesOf(setup), here = presenceAlong(setup, path), es = setup.lang === 'es';
  return path.flatMap((beat, index): Seen[] => {
    const there = here[index].has(roleId);
    switch (beat.kind) {
      case 'turn':
        if (beat.role === roleId) return [{ beat, own: true, text: '' }];
        if (!there) return [];
        return [{ beat, own: false, text: asHeard(beat, roleId, names, setup.lang, Boolean(path[index - 1]?.says && path[index - 1].role !== beat.role)) }, ...(beat.others?.[roleId] ? [{ beat, own: true, text: '' }] : [])];
      case 'event':
        return beat.text && (beat.heard ? beat.heard.includes(roleId) : there) ? [{ beat, own: false, text: happening(beat.text) }] : [];
      case 'goal': {
        if (beat.role !== roleId) return [];
        const parts = [
          beat.wants !== undefined ? es ? `Lo que quieres ahora es otra cosa: ${beat.wants || 'nada en concreto'}` : `What you want now is something else: ${beat.wants || 'nothing in particular'}` : '',
          beat.hides !== undefined ? es ? `Lo que no vas a decir ahora: ${beat.hides || 'nada'}` : `What you will not say now: ${beat.hides || 'nothing'}` : '',
        ].filter(Boolean).map(closed);
        return parts.length ? [{ beat, own: false, text: `(${parts.join(' ')})` }] : [];
      }
      case 'enter':
        if (beat.role === roleId) return [{ beat, own: false, text: beat.text ? happening(beat.text) : es ? 'Entras.' : 'You come in.' }];
        return there ? [{ beat, own: false, text: beat.text ? happening(beat.text) : `${names[beat.role ?? '']} ${es ? 'entra.' : 'comes in.'}` }] : [];
      case 'exit':
        return there && beat.role !== roleId ? [{ beat, own: false, text: beat.text ? happening(beat.text) : `${names[beat.role ?? '']} ${es ? 'sale.' : 'leaves.'}` }] : [];
      default: return [];
    }
  });
}

/** What a character has in their head: their file, and what they have taken in. */
export function openTo(setup: Setup, path: readonly Beat[], role: Role): string[] {
  const own = [role.name, role.self, role.speech.description, ...role.speech.samples, ...(role.speech.exchange ?? []).map(({ text }) => text), ...(role.speech.corrected ?? []).flatMap(({ from, to }) => [from, to]), ...role.speech.habits, ...role.memory.map(({ text }) => text), ...Object.values(role.regards), role.wants, role.hides, role.saw, role.at ?? '',
    setup.place, ...setup.things, ...setup.roles.map(({ name }) => name)];
  for (const { beat, own: mine, text } of seenBy(setup, path, role.id)) {
    if (!mine) { own.push(text); continue; }
    if (beat.role === role.id) own.push(beat.says ?? '', beat.does ?? '', beat.unsaid ?? '', beat.inner?.kept ?? '', beat.inner?.noticed ?? '');
    else { const row = beat.others?.[role.id]; own.push(row?.kept ?? '', row?.noticed ?? '', row?.does ?? ''); }
  }
  for (const beat of path) {
    if (beat.kind === 'note' && (!beat.role || beat.role === role.id)) own.push(beat.text ?? '');
    if (beat.kind === 'goal' && beat.role === role.id) own.push(beat.wants ?? '', beat.hides ?? '');
  }
  return own.filter(Boolean);
}

export interface Secret { text: string; of: string; what: 'wants' | 'hides' | 'thinks' | 'unsaid' | 'whispered' | 'told' | 'unseen' | 'memory' }

/** What is in the author's hands and this character must not have. */
export function closedTo(setup: Setup, path: readonly Beat[], roleId: string): Secret[] {
  const out: Secret[] = [], here = presenceAlong(setup, path);
  const add = (text: string | undefined, of: string, what: Secret['what']) => { if (text?.trim()) out.push({ text, of, what }); };
  for (const other of setup.roles) {
    if (other.id === roleId) continue;
    add(other.wants, other.id, 'wants');
    add(other.hides, other.id, 'hides');
    for (const { text } of other.memory) add(text, other.id, 'memory');
    if (other.saw) add(other.saw, other.id, 'unseen');
  }
  path.forEach((beat, index) => {
    const mine = beat.role === roleId, there = here[index].has(roleId);
    if (beat.kind === 'turn') {
      if (!mine) {
        add(beat.inner?.kept, beat.role!, 'thinks');
        add(beat.inner?.noticed, beat.role!, 'thinks');
        add(beat.unsaid, beat.role!, 'unsaid');
        if (typeof beat.lie === 'string') add(beat.lie, beat.role!, 'hides');
        if (beat.says && beat.to && !beat.to.includes(roleId)) add(beat.says, beat.role!, 'whispered');
        else if (!there) { add(beat.says, beat.role!, 'unseen'); add(beat.does, beat.role!, 'unseen'); }
      }
      for (const [id, row] of Object.entries(beat.others ?? {})) if (id !== roleId) { add(row.kept, id, 'thinks'); add(row.noticed, id, 'thinks'); }
    }
    if (beat.kind === 'note' && beat.role && !mine) add(beat.text, beat.role, 'told');
    if (beat.kind === 'goal' && !mine) { add(beat.wants, beat.role!, 'wants'); add(beat.hides, beat.role!, 'hides'); }
    if (beat.kind === 'event' && (beat.heard ? !beat.heard.includes(roleId) : !there)) add(beat.text, '', 'unseen');
  });
  return out;
}

export interface Leak { words: string; of: string; what: Secret['what'] }

const RUN = 5;
/** Runs of words that come from something closed to this character. A clean call has none. `fixed` is what every call says to anybody, and what the author has just told this one: a thought in the same words is not taken from anyone. */
export function leaksIn(sent: string, setup: Setup, path: readonly Beat[], roleId: string, fixed = ''): Leak[] {
  const role = setup.roles.find(({ id }) => id === roleId);
  if (!role) return [];
  const open = [...openTo(setup, path, role), fixed], own = new Set(open.flatMap((text) => grams(wordsIn(text), RUN)));
  const there = new Set(grams(wordsIn(sent), RUN));
  const out: Leak[] = [];
  for (const { text, of, what } of closedTo(setup, path, roleId)) {
    const words = wordsIn(text);
    // A short secret counts whole: «la carta la quemó él» has no longer run to look for.
    const runs = words.length < RUN ? words.length >= 3 ? [words.join(' ')] : [] : grams(words, RUN);
    const mine = words.length < RUN ? ` ${open.map((t) => wordsIn(t).join(' ')).join(' | ')} ` : '';
    const all = words.length < RUN ? ` ${wordsIn(sent).join(' ')} ` : '';
    const hit = runs.find((run) => words.length < RUN ? all.includes(` ${run} `) && !mine.includes(` ${run} `) : there.has(run) && !own.has(run));
    if (hit) out.push({ words: hit, of, what });
  }
  return out;
}

/** Names anybody swears by. */
const SWORN = new Set(['dios', 'jesus', 'virgen', 'cristo', 'god', 'christ', 'lord']);
/** Words of a line that give away something closed to whoever says it, with whose it was. */
export function slipsIn(line: string, setup: Setup, path: readonly Beat[], roleId: string): Array<Leak & { names: boolean }> {
  const role = setup.roles.find(({ id }) => id === roleId);
  if (!role || !line.trim()) return [];
  const known = new Set(openTo(setup, path, role).flatMap(meaning)), said = new Map<string, string>();
  for (const word of line.match(/[\p{L}\p{N}]+/gu) ?? []) for (const stem of meaning(word)) if (!known.has(stem)) said.set(stem, word);
  if (!said.size) return [];
  return closedTo(setup, path, roleId).flatMap(({ text, of, what }) => {
    const theirs = new Set(meaning(text));
    const both = [...said].filter(([stem]) => theirs.has(stem)).map(([, word]) => word);
    // A name nobody has said in front of them is enough on its own.
    const names = both.some((word) => /^\p{Lu}/u.test(word) && !SWORN.has(fold(word)) && new RegExp(`\\p{L}[^.!?…]*\\s${word}(?!\\p{L})`, 'u').test(text));
    // Two words of a secret are no accident; two of some page the other one remembers often are.
    return both.length >= (what === 'memory' ? 3 : 2) || names ? [{ words: both.join(', '), of, what, names }] : [];
  });
}
