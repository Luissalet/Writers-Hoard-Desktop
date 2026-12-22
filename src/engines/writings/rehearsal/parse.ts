// What comes back from a call, turned into something the rehearsal can use.
// Models forget colons, add quotes, dress a line with its own stage direction:
// the reading is forgiving, and what cannot be read is said so.
import { fold, shortName } from './text';
import { fromOutside } from './outside';
import type { Inner, Lang } from './types';

export interface Reaction extends Inner { says: string; does: string; to?: string }

const LABELS: Array<[keyof Raw, RegExp]> = [
  ['noticed', /^(?:noto|me fijo(?: en)?|notice|i notice)$/],
  ['kept', /^(?:me guardo|callo|pienso|me callo|keep|kept|i keep|to myself)$/],
  ['move', /^(?:busco|voy a|intento|aim|move|i want to)$/],
  ['urge', /^(?:ganas|prisa|urge)$/],
  ['does', /^(?:se ve|hago|gesto|cuerpo|seen|do|body)$/],
  ['says', /^(?:se oye|digo|heard|say)$/],
  ['quiet', /^(?:se oye (?:solo|bajo|en voz baja)|bajo a|heard only by|whisper to)$/],
];
interface Raw { noticed: string; kept: string; move: string; urge: string; does: string; says: string; quiet: string }

const NOTHING = /^(?:nada|ninguna?|no (?:digo|hago|dice|hace|dices|haces|contesto|contesta) nada|silencio|calla|callo|nothing|none|silence|no|-|—|–|\.+|…|n\/a)?[.\s]*$/;
const isNothing = (text: string, whole: boolean): boolean => {
  const plain = fold(text).replace(/[«»"“”()*[\]]/g, '').trim();
  // «No.» is an answer; a bare «no» after a gesture label is not.
  return NOTHING.test(plain) && !(whole && /^no\.?$/.test(plain));
};

const unwrap = (text: string): string => {
  let out = text.trim().replace(/^\*+|\*+$/g, '').replace(/^_+|_+$/g, '').trim();
  for (const [open, close] of [['«', '»'], ['“', '”'], ['"', '"'], ['‘', '’']]) {
    if (out.startsWith(open) && out.endsWith(close) && out.length > 1 && !out.slice(1, -1).includes(open)) out = out.slice(1, -1).trim();
  }
  return out;
};

/** Only what is heard: the dash, the name in front and the narrator's asides come off, and what they told goes to the body. */
export function onlySpeech(text: string, name = ''): { says: string; told: string } {
  let out = unwrap(text.replace(/\s+/g, ' ')), told = '';
  const label = name && new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`, 'iu');
  if (label) out = out.replace(label, '');
  out = unwrap(out.replace(/^[—–-]\s*/, ''));
  out = out.replace(/[([*]([^)\]*]{1,160})[)\]*]\s*/g, (_, inside: string) => { told ||= inside.trim(); return ' '; });
  // «No —dice sin levantarse—. Vete»: between dashes speaks the narrator.
  const parts = out.split(/\s*[—–]\s*/);
  if (parts.length > 1) {
    const aside = /^(?:dij|dic|respond|contest|pregunt|susurr|murmur|anad|replic|insist|said|says|asks|asked|whisper|repl)/;
    if (parts.length > 2 || aside.test(fold(parts[1]))) { told ||= parts.filter((_, k) => k % 2).join(', '); out = parts.filter((_, k) => k % 2 === 0).join(' '); }
  }
  return { says: out.replace(/\s+([.,;:!?…])/g, '$1').replace(/([.!?…])\s*[.,](?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim(), told };
}

/** The labels, when they all come in one line. */
const INLINE = /(?<=\S)[ \t]*(?=(?:NOTO|ME GUARDO|BUSCO|GANAS|SE VE|SE OYE|NOTICE|KEEP|AIM|URGE|SEEN|HEARD)\s*\*{0,2}\s*:)/g;
/** «1. NOTO:», numbered as if it were a list. */
const COUNTED = /(^|\n)[ \t]*\d+[.)-][ \t]*(?=\*{0,2}(?:NOTO|ME GUARDO|BUSCO|GANAS|SE VE|SE OYE|NOTICE|KEEP|AIM|URGE|SEEN|HEARD)(?!\p{L}))/gu;
/** The same answer given as an object, line by line. */
function asLines(text: string): string {
  if (!/^\s*\{/.test(text)) return text;
  const row = readObject(text);
  return row ? Object.entries(row).map(([key, value]) => `${key.replace(/_/g, ' ')}: ${textOf(value)}`).join('\n') : text;
}

/** The assistant declining, which is nobody's line. */
export const declines = (answer: string): boolean => {
  const text = fold(answer.trim().slice(0, 220));
  return /^\W*(?:lo siento|lo lamento|lamento|disculpa|perdona|i'?m sorry|i am sorry|sorry|i apologi[sz]e)[,.\s]+(?:pero |but )?(?:no puedo|no me es posible|i can'?t|i cannot|i'?m (?:not able|unable) to) (?:ayudar(?:te|le)? con|continuar con|seguir con|escribir|generar|cumplir|crear|help|assist|continue|write|create|comply|fulfil)(?!\p{L})/u.test(text)
    || /^\W*(?:no puedo|i can'?t|i cannot) (?:\p{L}+ ){1,3}(?:esta|esa|este|ese|this|that|your) (?:peticion|solicitud|contenido|escena|conversacion|request|content|scene|conversation)(?!\p{L})/u.test(text);
};

export function readReaction(answer: string, name: string, lang?: Lang): Reaction | null {
  const raw: Partial<Raw> = {};
  let current: keyof Raw | null = null, whom = '', over = false;
  for (const line of asLines(answer.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').replace(/```\w*/g, '').replace(COUNTED, '$1')).replace(INLINE, '\n').split(/\r?\n/)) {
    // What is said ends with its paragraph: what comes after is the assistant offering to go on, or the next turn.
    const spoke = current === 'says' && Boolean(raw.says);
    if (spoke && (!line.trim() || /^\s*\[.*\]\s*$/.test(line))) over = true;
    if (/^\s*[[(*].*[\])*]\s*$/.test(line) && !/:/.test(line)) continue;
    const match = /^[\s>*_#-]*([\p{L}][\p{L} ]{1,40}?)(?:\s+(?:a|para|to|by)\s+([\p{L}][\p{L} .'-]{0,40}?))?[*_\s]*[:：][*_\s]*(.*)$/iu.exec(line);
    const key = match && LABELS.find(([, test]) => test.test(fold(match[1].trim())))?.[0];
    if (match && key) {
      if (raw[key] !== undefined && raw.says !== undefined) break;
      current = key;
      if (key === 'quiet') { whom = match[2]?.trim() ?? ''; }
      raw[key] = match[3].trim();
    } else if (current === 'says' && /^\s*\p{Lu}[\p{L} .]{1,30}:\s/u.test(line)) break; // somebody else's turn, which is not theirs to write
    else if (current && !(over && current === 'says') && line.trim()) raw[current] = `${raw[current] ?? ''} ${line.trim().replace(/^[—–-]\s*/, '')}`.trim();
  }
  if (raw.says === undefined && raw.quiet === undefined && raw.does === undefined) return null;
  const spoken = raw.says && !isNothing(raw.says, true) ? raw.says : raw.quiet && !isNothing(raw.quiet, true) ? raw.quiet : '';
  const { says, told } = onlySpeech(spoken, name);
  const body = raw.does && !isNothing(raw.does, false) ? unwrap(raw.does) : told;
  const tidy = (text: string | undefined) => text && !isNothing(text, false) ? unwrap(text).slice(0, 400) : undefined;
  const urge = Number(/\d+(?:[.,]\d+)?/.exec(raw.urge ?? '')?.[0].replace(',', '.'));
  return {
    says, does: fromOutside(onlyDeed(body, name), lang), ...(raw.quiet && spoken === raw.quiet && whom ? { to: whom } : {}),
    ...(tidy(raw.noticed) ? { noticed: tidy(raw.noticed) } : {}), ...(tidy(raw.kept) ? { kept: tidy(raw.kept) } : {}),
    ...(tidy(raw.move) ? { move: tidy(raw.move)!.replace(/[.\s]+$/, '').split(/[,;.(]/)[0].toLowerCase().slice(0, 40) } : {}),
    ...(Number.isFinite(urge) ? { urge: Math.max(0, Math.min(10, urge)) } : {}),
  };
}

/** A turn the author writes for somebody: what goes in brackets is done, the rest is said. */
export function writtenTurn(text: string, name = ''): { says: string; does: string } {
  const { says, told } = onlySpeech(text, name);
  return { says, does: onlyDeed(told, name) };
}

/** The movement alone: without the name in front, and at most two things done. */
export function onlyDeed(text: string, name = ''): string {
  let out = text.replace(/\s+/g, ' ').replace(/["«»“”*]/g, '').trim();
  if (name) out = out.replace(new RegExp(`^(?:${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|él|ella|he|she|they)\\s+`, 'iu'), '');
  const steps = out.split(/[;,]|\.(?=\s)|\s(?:luego|después|mientras|entonces|then|while)\s/u).map((s) => s.replace(/^\s*(?:y|and|luego|después|then)\s/iu, '').trim()).filter(Boolean);
  out = steps.slice(0, 2).map((step, k) => k ? step.charAt(0).toLowerCase() + step.slice(1) : step).join(', ').replace(/[.\s]+$/, '');
  return out.slice(0, 220);
}

/** The first JSON object in an answer, mended where models usually break it. */
export function readObject(answer: string): Record<string, unknown> | null {
  const text = answer.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').replace(/```(?:json)?/g, '');
  const from = text.indexOf('{');
  if (from < 0) return null;
  let depth = 0, quoted = false, escaped = false, end = -1;
  for (let k = from; k < text.length; k++) {
    const c = text[k];
    if (escaped) { escaped = false; continue; }
    if (c === '\\') { escaped = true; continue; }
    if (c === '"') quoted = !quoted;
    else if (!quoted && c === '{') depth++;
    else if (!quoted && c === '}' && --depth === 0) { end = k + 1; break; }
  }
  const body = end > 0 ? text.slice(from, end) : `${text.slice(from)}${quoted ? '"' : ''}${'}'.repeat(Math.max(1, depth))}`;
  for (const attempt of [body, body.replace(/,\s*([}\]])/g, '$1'), body.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"').replace(/\n/g, ' ')]) {
    try { const value = JSON.parse(attempt) as unknown; if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>; } catch { /* try the next mending */ }
  }
  return null;
}
export const textOf = (value: unknown): string => typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
export const listOf = (value: unknown): string[] => Array.isArray(value) ? value.map(textOf).filter(Boolean) : typeof value === 'string' ? value.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : [];

/** A value by character name, however the model spelled the key. */
export function byName<T>(value: unknown, names: Readonly<Record<string, string>>, read: (row: unknown) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  if (!value || typeof value !== 'object') return out;
  const rows = Array.isArray(value) ? value.map((row) => [textOf((row as Record<string, unknown>)?.nombre ?? (row as Record<string, unknown>)?.name), row] as const) : Object.entries(value);
  for (const [key, row] of rows) {
    const wanted = fold(key).trim();
    const id = Object.entries(names).find(([own, name]) => own === key || fold(name) === wanted)?.[0] ?? Object.entries(names).find(([, name]) => wanted && fold(shortName(name)) === fold(shortName(key)))?.[0];
    const got = id ? read(row) : undefined;
    if (id && got !== undefined) out[id] = got;
  }
  return out;
}
