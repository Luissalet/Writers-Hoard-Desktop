// ============================================================================
// Family URIs: what this app can open, and where
// ============================================================================
//
// Every item the family's central memory keeps has a URI,
// `hoard://<app>/<type>/<id>` (a passage adds a locator). This module is the one
// table that turns such a URI into a place inside this app. It is pure and is
// shared by the main process (which validates what arrives on the bridge) and
// the renderer (which navigates). Nothing outside ever supplies a route: the
// URI comes in, the destination is decided here.

/** The family's own grammar for a URI: app, body, optional `#locator`. */
export const FAMILY_URI = /^hoard:\/\/([a-z0-9][a-z0-9_-]{0,63})\/([^#\s]+)(?:#(.*))?$/;
export const MAX_FAMILY_URI = 2048;
export const MAX_FAMILY_LOCATOR = 512;

/** Apps whose items live inside this one: their URIs are opened here, never sent round through the hub. */
export const OWN_FAMILY_APPS = ['writer', 'borges', 'scheherazade', 'gutenberg'] as const;

export interface ParsedFamilyUri {
  /** The URI without its `#fragment`. */
  uri: string;
  app: string;
  /** First path segment, decoded. */
  kind: string;
  /** The rest of the path, decoded. */
  id: string;
  /** The passage locator (argument, else the fragment), or null. */
  locator: string | null;
}

function decode(text: string): string {
  try { return decodeURIComponent(text); } catch { return text; }
}

/** A family URI taken apart, or null when it is not one (needs `hoard://<app>/<type>/<id>`). */
export function parseFamilyUri(uri: unknown, locator?: unknown): ParsedFamilyUri | null {
  const text = typeof uri === 'string' ? uri.trim() : '';
  if (!text || text.length > MAX_FAMILY_URI) return null;
  const match = FAMILY_URI.exec(text);
  if (!match) return null;
  const body = match[2];
  const slash = body.indexOf('/');
  if (slash <= 0 || slash === body.length - 1) return null;
  const given = typeof locator === 'string' ? locator.trim() : '';
  if (given.length > MAX_FAMILY_LOCATOR || [...given].some(char => char.charCodeAt(0) < 32)) return null;
  const fragment = match[3] ? decode(match[3]) : '';
  if (fragment.length > MAX_FAMILY_LOCATOR) return null;
  return {
    uri: `hoard://${match[1]}/${body}`,
    app: match[1],
    kind: decode(body.slice(0, slash)),
    id: decode(body.slice(slash + 1)),
    locator: given || fragment || null,
  };
}

export function isOwnFamilyApp(app: string): boolean {
  return (OWN_FAMILY_APPS as readonly string[]).includes(app);
}

export type FamilyOpenTarget =
  /** A document of the reference library, at a unit when the locator names one. */
  | { kind: 'library-document'; route: '/publishing'; module: 'library'; hash: string; exact: true }
  /** The library has no page per collection: the list opens. */
  | { kind: 'library-collections'; route: '/publishing'; module: 'library'; hash: '#/colecciones'; exact: false }
  | { kind: 'project'; route: string; projectId: string; exact: true }
  /** The story engine has no address for one world: its home opens. */
  | { kind: 'story-world'; route: '/fiction'; exact: false };

const LIBRARY_ID = /^\d{1,12}$/;
const LIBRARY_UNIT = /^unit\/(\d{1,9})(?:\/chunk\/\d{1,9})?$/;
const PROJECT_ID = /^[A-Za-z0-9_-]{1,80}$/;

/**
 * Where a URI opens inside this app, or null when it has no place here
 * (another app's URI, an unknown type, an id of the wrong shape).
 */
export function familyOpenTarget(uri: unknown, locator?: unknown): FamilyOpenTarget | null {
  const parsed = parseFamilyUri(uri, locator);
  if (!parsed) return null;
  if (parsed.app === 'borges' && parsed.kind === 'document' && LIBRARY_ID.test(parsed.id)) {
    const unit = parsed.locator ? LIBRARY_UNIT.exec(parsed.locator) : null;
    return { kind: 'library-document', route: '/publishing', module: 'library', hash: `#/biblioteca/${parsed.id}${unit ? `?ordinal=${Number(unit[1])}` : ''}`, exact: true };
  }
  if (parsed.app === 'borges' && parsed.kind === 'collection' && LIBRARY_ID.test(parsed.id)) {
    return { kind: 'library-collections', route: '/publishing', module: 'library', hash: '#/colecciones', exact: false };
  }
  if (parsed.app === 'writer' && parsed.kind === 'project' && PROJECT_ID.test(parsed.id)) {
    return { kind: 'project', route: `/project/${parsed.id}`, projectId: parsed.id, exact: true };
  }
  if (parsed.app === 'scheherazade' && parsed.kind === 'world' && parsed.id.length <= 120) {
    return { kind: 'story-world', route: '/fiction', exact: false };
  }
  return null;
}

export interface FamilyUriSpan { uri: string; locator: string | null; start: number; end: number }

const SEG = '[^\\s/#<>"\'`()\\[\\]{}|\\\\^«»“”]+';
const TEXT_URI = new RegExp(`(?<![A-Za-z0-9_.+-])hoard://([a-z0-9][a-z0-9_-]{0,63})/(${SEG}(?:/${SEG})+)(?:#([^\\s<>"'\`()\\[\\]{}|\\\\^«»“”]*))?`, 'g');
const TRAILING = /[.,;:!?…*~]+$/;

/**
 * Every family URI written in a text, with its span. Same expression as the
 * family's own link script: trailing `.,;:!?…*~` is not part of a URI, and a URI
 * needs `<app>/<type>/<id>`.
 */
export function findFamilyUris(text: unknown): FamilyUriSpan[] {
  const value = typeof text === 'string' ? text : '';
  const out: FamilyUriSpan[] = [];
  if (!value.includes('hoard://')) return out;
  TEXT_URI.lastIndex = 0;
  for (let match = TEXT_URI.exec(value); match; match = TEXT_URI.exec(value)) {
    let raw = match[0].replace(TRAILING, '');
    if (raw.endsWith('#')) raw = raw.slice(0, -1);
    if (raw.length > MAX_FAMILY_URI) continue;
    const parsed = parseFamilyUri(raw);
    if (!parsed) continue;
    out.push({ uri: parsed.uri, locator: parsed.locator, start: match.index, end: match.index + raw.length });
  }
  return out;
}

// ---- What crosses the process boundary -------------------------------------

/** What main hands the renderer when the family asks this window to open something. */
export interface FamilyOpenDelivery { seq: number; uri: string; locator: string | null }

export const FAMILY_RECALL_MAX_QUERY = 200;
export const FAMILY_RECALL_MAX_LIMIT = 20;

export interface FamilyRecallRequest {
  /** What is asked of the memory: typed by the user, or a title or a name. Never manuscript, codex or note text. */
  q: string;
  limit?: number;
  /** Passages (the exact place) instead of whole documents. */
  passages?: boolean;
  /** Apps whose hits are left out (a view that already shows them). */
  excludeApps?: string[];
  /** The item on screen, left out of its own related list. */
  excludeUri?: string;
}

export interface FamilyRecallHit {
  uri: string;
  title: string;
  snippet: string;
  app: string;
  appName: string;
  kind: string;
  locator: string | null;
  date: string;
  exact: boolean;
}

export type FamilyHubFailure = 'bad-request' | 'hub_unreachable' | 'timeout' | 'unauthorized' | 'too-large' | 'bad_response' | 'unavailable';

export type FamilyRecallResponse =
  | { ok: true; memory: 'up' | 'down' | 'error'; hits: FamilyRecallHit[] }
  | { ok: false; code: FamilyHubFailure; error: string };

export interface FamilyOpenRequest { uri: string; locator?: string | null }

export type FamilyOpenResponse =
  | { ok: true; opened: boolean; exact: boolean; app: string; appName: string; started: boolean }
  | { ok: false; code: FamilyHubFailure | 'not_found'; error: string };
