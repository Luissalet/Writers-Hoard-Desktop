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
  /** `engine` is the one the address names: opening it turns it on in a project that had it off. */
  | { kind: 'project'; route: string; projectId: string; engine?: string; exact: true }
  /** One item of a project. Its project is looked up when it is opened: a URI names the item, not where it is kept. */
  | { kind: 'item'; table: WriterItemPlace['table']; engine: string; param: string; id: string; quote?: string; block?: string; route: '/'; exact: true }
  /** The story engine has no address for one world: its home opens. */
  | { kind: 'story-world'; route: '/fiction'; exact: false };

export interface WriterItemPlace {
  table: 'writings' | 'codexEntries' | 'notes' | 'worldMaps' | 'boards' | 'timelines' | 'timelineEvents' | 'relationships' | 'scenes' | 'generatedWorlds' | 'outlines' | 'storyboards' | 'biographies' | 'seeds' | 'citations' | 'rehearsals' | 'translations' | 'playGames';
  engine: string;
  /** The query parameter that engine reads to open one item. */
  param: string;
}

/** `hoard://writer/<kind>/<id>`: where each kind of item lives in a project. The manifest's `x-family.open` lists the same kinds. */
export const WRITER_ITEMS: Readonly<Record<string, WriterItemPlace>> = {
  writing: { table: 'writings', engine: 'writings', param: 'writing' },
  chapter: { table: 'writings', engine: 'writings', param: 'writing' },
  codex: { table: 'codexEntries', engine: 'codex', param: 'entry' },
  character: { table: 'codexEntries', engine: 'codex', param: 'entry' },
  place: { table: 'codexEntries', engine: 'codex', param: 'entry' },
  note: { table: 'notes', engine: 'notes', param: 'note' },
  map: { table: 'worldMaps', engine: 'maps', param: 'map' },
  board: { table: 'boards', engine: 'board', param: 'board' },
  timeline: { table: 'timelines', engine: 'timeline', param: 'entity' },
  event: { table: 'timelineEvents', engine: 'timeline', param: 'entity' },
  relationship: { table: 'relationships', engine: 'relationships', param: 'entity' },
  scene: { table: 'scenes', engine: 'dialog-scene', param: 'entity' },
  world: { table: 'generatedWorlds', engine: 'worldgen', param: 'world' },
  outline: { table: 'outlines', engine: 'outline', param: 'outline' },
  storyboard: { table: 'storyboards', engine: 'storyboard', param: 'entity' },
  biography: { table: 'biographies', engine: 'biography', param: 'bio' },
  seed: { table: 'seeds', engine: 'seeds', param: 'seed' },
  play: { table: 'playGames', engine: 'play', param: 'play' },
  citation: { table: 'citations', engine: 'overview', param: 'citation' },
  rehearsal: { table: 'rehearsals', engine: 'writings', param: 'rehearsal' },
  translation: { table: 'translations', engine: 'translation', param: 'translation' },
};

/** The engines a project address can name with `engine/<name>`. */
const PROJECT_ENGINES: ReadonlySet<string> = new Set([...Object.values(WRITER_ITEMS).map((item) => item.engine), 'beta-reading', 'character-arc', 'compendium', 'genealogy', 'pov-audit', 'radar', 'writing-stats']);

const ITEM_ID = /^(?!\.+$)[A-Za-z0-9_.:-]{1,160}$/;

/** What a chapter's locator names: `quote/<words>` (the passage itself) or `block/<id>` (a section received with its sources). */
export function chapterPlace(locator: string | null): { quote?: string; block?: string } {
  const named = /^(quote|block)\/(.+)$/s.exec(locator ?? '');
  if (!named) return {};
  const value = decode(named[2]).trim();
  return named[1] === 'quote' ? { quote: value } : { block: value };
}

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
    const chapter = /^writing\/([^/]+)$/.exec(parsed.locator ?? '')?.[1];
    if (chapter && ITEM_ID.test(chapter)) return { kind: 'item', ...WRITER_ITEMS.writing, id: chapter, route: '/', exact: true };
    if (parsed.locator === 'book') return { kind: 'project', route: `/project/${parsed.id}/writings?press=1`, projectId: parsed.id, engine: 'writings', exact: true };
    if (parsed.locator === 'drawer') return { kind: 'project', route: `/project/${parsed.id}/writings?drawer=1`, projectId: parsed.id, engine: 'writings', exact: true };
    const engine = /^engine\/([a-z][a-z0-9-]{0,39})$/.exec(parsed.locator ?? '')?.[1];
    if (engine && PROJECT_ENGINES.has(engine)) return { kind: 'project', route: `/project/${parsed.id}/${engine}`, projectId: parsed.id, engine, exact: true };
    return { kind: 'project', route: `/project/${parsed.id}`, projectId: parsed.id, exact: true };
  }
  // What a group of beta readers has read: `<project>:<manuscript>`.
  const reading = parsed.app === 'writer' && parsed.kind === 'reading' ? /^([A-Za-z0-9_-]{1,80}):([A-Za-z0-9_-]{1,80})$/.exec(parsed.id) : null;
  if (reading) return { kind: 'project', route: `/project/${reading[1]}/beta-reading?tab=reading&book=${reading[2]}`, projectId: reading[1], engine: 'beta-reading', exact: true };
  const item = parsed.app === 'writer' && Object.prototype.hasOwnProperty.call(WRITER_ITEMS, parsed.kind) ? WRITER_ITEMS[parsed.kind] : undefined;
  if (item && ITEM_ID.test(parsed.id)) {
    return { kind: 'item', ...item, id: parsed.id, ...(item.table === 'writings' ? chapterPlace(parsed.locator) : {}), route: '/', exact: true };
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
