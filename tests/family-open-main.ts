import { isIpcChannelAllowedForRole } from '../electron/security';
import { buildRecall, familyOpenInHub, familyRecall, parseOpenDelivery, type FamilyHubDeps, type HubReply } from '../electron/familyOpen';
import { readFileSync } from 'node:fs';
import { WRITER_ITEMS, familyOpenTarget, findFamilyUris, isOwnFamilyApp, parseFamilyUri } from '../src/services/familyOpen/targets';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

interface Seen { method: string; url: string; headers: Record<string, string>; body: string }

function deps(answer: (seen: Seen) => HubReply | Promise<HubReply>, extra: Partial<FamilyHubDeps> = {}): FamilyHubDeps {
  return {
    hubUrl: () => 'http://127.0.0.1:8810', token: async () => 'test-token',
    send: async (method, url, headers, body) => answer({ method, url: url.href, headers, body }), ...extra,
  };
}
const json = (status: number, value: unknown): HubReply => ({ status, body: JSON.stringify(value) });

/** Family URIs in the main process: what may arrive, where it lands, and what may be asked of the hub. */
export async function runFamilyOpenMainTests(): Promise<string[]> {
  const passed: string[] = [];

  for (const channel of ['family:pendingOpen', 'family:open', 'family:recall']) {
    assert(isIpcChannelAllowedForRole(channel, 'main'), `the main window lacks ${channel}`);
    assert(!isIpcChannelAllowedForRole(channel, 'quick-note'), `the quick-note window has ${channel}`);
  }
  passed.push('Family open: the three channels belong to the main window only');

  // ---- the grammar and the table ---------------------------------------------
  const parsed = parseFamilyUri('hoard://borges/document/41#unit/3/chunk/7');
  assert(parsed && parsed.uri === 'hoard://borges/document/41' && parsed.app === 'borges' && parsed.kind === 'document' && parsed.id === '41' && parsed.locator === 'unit/3/chunk/7', 'a URI with a fragment is taken apart');
  assert(parseFamilyUri('hoard://borges/document/41', 'unit/2')?.locator === 'unit/2', 'a given locator wins over no fragment');
  for (const bad of [null, 7, '', 'http://127.0.0.1/x', 'hoard://borges', 'hoard://borges/document', 'hoard://borges/document/', 'hoard://Borges/document/1', 'hoard://borges/doc ument/1', `hoard://borges/document/${'9'.repeat(2100)}`, 'file:///etc/passwd', '/project/abc']) {
    assert(parseFamilyUri(bad) === null, `not a family URI, yet parsed: ${String(bad).slice(0, 40)}`);
  }
  assert(parseFamilyUri('hoard://borges/document/1', 'x'.repeat(600)) === null, 'an oversized locator is refused');
  assert(isOwnFamilyApp('borges') && isOwnFamilyApp('writer') && !isOwnFamilyApp('links'), 'own apps are the host and its guests');

  const doc = familyOpenTarget('hoard://borges/document/41');
  assert(doc?.kind === 'library-document' && doc.route === '/publishing' && doc.hash === '#/biblioteca/41' && doc.exact, 'a library document opens its page');
  const passage = familyOpenTarget('hoard://borges/document/41', 'unit/3/chunk/7');
  assert(passage?.kind === 'library-document' && passage.hash === '#/biblioteca/41?ordinal=3', 'a passage locator becomes the unit ordinal');
  assert(familyOpenTarget('hoard://borges/document/41#unit/5')?.kind === 'library-document' && (familyOpenTarget('hoard://borges/document/41#unit/5') as { hash: string }).hash.endsWith('?ordinal=5'), 'a fragment works as the locator');
  assert((familyOpenTarget('hoard://borges/document/41', 'page:9') as { hash: string }).hash === '#/biblioteca/41', 'an unknown locator opens the document, not a made-up place');
  const collection = familyOpenTarget('hoard://borges/collection/2');
  assert(collection?.kind === 'library-collections' && collection.exact === false, 'a collection opens the list and says it is not exact');
  const project = familyOpenTarget('hoard://writer/project/abc_DEF-123');
  assert(project?.kind === 'project' && project.route === '/project/abc_DEF-123' && project.exact, 'a project opens its page');
  const line = familyOpenTarget('hoard://writer/writing/w-1', 'quote/La lluvia%20cesó');
  assert(line?.kind === 'item' && line.table === 'writings' && line.id === 'w-1' && line.quote === 'La lluvia cesó' && line.exact, 'a passage of a chapter has a place');
  const section = familyOpenTarget('hoard://writer/writing/w-1#block/block-7');
  assert(section?.kind === 'item' && section.block === 'block-7' && section.quote === undefined, 'a received section has a place');
  const play = familyOpenTarget('hoard://writer/project/p1', 'engine/play');
  assert(play?.kind === 'project' && play.route === '/project/p1/play' && play.projectId === 'p1', 'a project opens at one of its engines');
  assert(familyOpenTarget('hoard://writer/project/p1', 'engine/beta-reading')?.route === '/project/p1/beta-reading', 'also at one without things of its own');
  assert(familyOpenTarget('hoard://writer/project/p1#book')?.route === '/project/p1/writings?press=1', 'and at the book as it is printed');
  assert(familyOpenTarget('hoard://writer/project/p1#drawer')?.route === '/project/p1/writings?drawer=1', 'and at the drawer of what was taken out');
  const elsewhere = familyOpenTarget('hoard://writer/project/p1', 'engine/nothing-like-it');
  assert(elsewhere?.kind === 'project' && elsewhere.route === '/project/p1', 'an engine it does not have opens the project');
  const chapter = familyOpenTarget('hoard://writer/project/p1', 'writing/w-1');
  assert(chapter?.kind === 'item' && chapter.id === 'w-1', 'a delivery answer opens the chapter it made');
  const manifestKinds = new Set((JSON.parse(readFileSync('faustus-plugin.json', 'utf8')) as { 'x-family': { open: Array<{ uri: string }> } })['x-family'].open.map(row => /^hoard:\/\/writer\/([a-z]+)\//.exec(row.uri)?.[1]).filter(Boolean));
  for (const kind of Object.keys(WRITER_ITEMS)) {
    assert(familyOpenTarget(`hoard://writer/${kind}/a1`)?.kind === 'item', `${kind} opens`);
    assert(manifestKinds.has(kind), `the manifest declares ${kind}`);
  }
  assert(familyOpenTarget('hoard://scheherazade/world/w1')?.route === '/fiction', 'a story world opens the story engine');
  for (const none of ['hoard://links/link/5', 'hoard://borges/document/abc', 'hoard://borges/document/1/extra', 'hoard://borges/document/..', 'hoard://writer/project/a/b', 'hoard://writer/project/..%2F..', 'hoard://writer/codex/c/1', 'hoard://writer/codex/..', 'hoard://writer/secret/c1', 'hoard://borges/chunk/4', 'hoard://writer/project/%2e%2e']) {
    assert(familyOpenTarget(none) === null, `no place should exist for ${none}`);
  }
  passed.push('Family open: grammar, and a closed table of destinations (document, passage, collection, project, story world); nothing else has a place');

  const text = 'See hoard://links/link/12, then hoard://borges/document/7#unit/2/chunk/0. Not hoard://x or xhoard://a/b/c, but (hoard://kafka/document/3)!';
  const found = findFamilyUris(text);
  assert(found.length === 3, `three URIs in the text, found ${found.length}`);
  assert(found[0].uri === 'hoard://links/link/12' && text.slice(found[0].start, found[0].end) === 'hoard://links/link/12', 'trailing punctuation is not part of a URI');
  assert(found[1].uri === 'hoard://borges/document/7' && found[1].locator === 'unit/2/chunk/0', 'a fragment is the locator');
  assert(found[2].uri === 'hoard://kafka/document/3', 'brackets end a URI');
  assert(findFamilyUris('nothing here').length === 0 && findFamilyUris(null).length === 0, 'no URI, no span');
  passed.push('Family links: URIs are found in free text with their spans, without trailing punctuation');

  // ---- IN: what the bridge route accepts ---------------------------------------
  const focus = parseOpenDelivery({});
  assert('focusOnly' in focus && focus.focusOnly, 'an empty request only brings the window forward');
  const delivery = parseOpenDelivery({ uri: 'hoard://borges/document/41', locator: 'unit/3/chunk/7', path: '/settings/ai', url: 'http://evil.example/' });
  assert('focusOnly' in delivery && !delivery.focusOnly && delivery.uri === 'hoard://borges/document/41' && delivery.locator === 'unit/3/chunk/7' && delivery.exact, 'a known URI is accepted; a path or URL beside it is ignored');
  assert(!('path' in delivery) && !('url' in delivery), 'nothing but the URI and the locator is carried on');
  for (const bad of [null, [], 'hoard://borges/document/1', { uri: 7 }, { uri: 'hoard://links/link/5' }, { uri: 'hoard://borges/document/abc' }, { uri: 'http://127.0.0.1:5174/#/project/x' }, { uri: '/project/x' }, { uri: '#/settings/ai' }, { locator: 'unit/1' }, { uri: 'hoard://borges/document/1', locator: 5 }, { uri: 'hoard://writer/project/..' }]) {
    assert('error' in parseOpenDelivery(bad), `delivery should have been refused: ${JSON.stringify(bad)}`);
  }
  passed.push('Family open (in): only a URI of this app with a known place is accepted; routes, URLs and other apps are refused');

  // ---- OUT: open in another app ---------------------------------------------
  const seen: Seen[] = [];
  const opened = await familyOpenInHub({ uri: 'hoard://links/link/12#p-1' }, deps(call => { seen.push(call); return json(200, { ok: true, opened: true, exact: true, app: 'links', app_name: 'Links Hoard' }); }));
  assert(opened.ok && opened.exact && opened.appName === 'Links Hoard', 'the hub answer is reduced to what the page needs');
  assert(seen[0].method === 'POST' && seen[0].url === 'http://127.0.0.1:8810/api/open' && seen[0].headers.Authorization === 'Bearer test-token', 'POST /api/open with the bridge token');
  const sent = JSON.parse(seen[0].body) as Record<string, unknown>;
  assert(sent.uri === 'hoard://links/link/12' && sent.locator === 'p-1' && sent.start === true && Object.keys(sent).length === 3, 'only uri, locator and start are sent; a stopped app is started without asking');
  const own = await familyOpenInHub({ uri: 'hoard://borges/document/1' }, deps(() => { throw new Error('must not be called'); }));
  assert(!own.ok && own.code === 'bad-request', 'this app\'s own items never go round through the hub');
  const notUri = await familyOpenInHub({ uri: 'http://example.com' }, deps(() => { throw new Error('must not be called'); }));
  assert(!notUri.ok && notUri.code === 'bad-request', 'anything that is not a family URI never reaches the network');
  const down = await familyOpenInHub({ uri: 'hoard://links/link/1' }, deps(() => ({ status: null, body: '', failure: 'refused', message: 'ECONNREFUSED' })));
  assert(!down.ok && down.code === 'hub_unreachable', 'a hub that is not running is named');
  const refused = await familyOpenInHub({ uri: 'hoard://links/link/1' }, deps(() => json(401, { ok: false })));
  assert(!refused.ok && refused.code === 'unauthorized', 'a refused token is surfaced');
  const unknown = await familyOpenInHub({ uri: 'hoard://nope/x/1' }, deps(() => json(404, { ok: false, error: 'unknown_app' })));
  assert(!unknown.ok && unknown.code === 'not_found', 'an unknown app is surfaced');
  const failed = await familyOpenInHub({ uri: 'hoard://links/link/1' }, deps(() => json(409, { ok: false, code: 'unavailable', error: 'links is not running and cannot be started here' })));
  assert(!failed.ok && failed.code === 'unavailable' && failed.error.includes('cannot be started'), 'an app that cannot be started is surfaced with the hub\'s reason');
  const noToken = await familyOpenInHub({ uri: 'hoard://links/link/1' }, deps(() => json(200, {}), { token: async () => { throw new Error('no file'); } }));
  assert(!noToken.ok && noToken.code === 'unauthorized', 'a missing token is surfaced, nothing is sent');
  passed.push('Family open (out): one POST /api/open with the bridge token; own URIs, non-URIs, hub down, 401, 404 and 409 are typed failures');

  // ---- OUT: the central memory -----------------------------------------------
  const built = buildRecall({ q: '  Suez   canal ', limit: 5 });
  assert('path' in built && built.path === '/api/open/recall?q=Suez+canal&limit=5&passages=0', 'the query is normalised and nothing else is added');
  const wider = buildRecall({ q: 'x', limit: 6, excludeApps: ['borges'], excludeUri: 'hoard://borges/document/3' });
  assert('path' in wider && wider.path.includes('limit=14') && wider.excludeUri === 'hoard://borges/document/3', 'leaving items out asks for a few more');
  for (const bad of [null, 'x', {}, { q: '' }, { q: 'a'.repeat(201) }, { q: 'x', limit: 0 }, { q: 'x', limit: 21 }, { q: 'x', limit: 2.5 }, { q: 'x', excludeApps: 'borges' }, { q: 'x', excludeApps: ['../x'] }, { q: 'x', excludeUri: 'http://x' }]) {
    assert('error' in buildRecall(bad), `recall should have been refused: ${JSON.stringify(bad)}`);
  }
  const hits = [
    { uri: 'hoard://borges/document/3', title: 'Itself', kind: 'document', open: { exact: true, app_name: 'Writer' } },
    { uri: 'hoard://borges/document/9', title: 'Own app', kind: 'document' },
    { uri: 'hoard://links/link/12', title: 'A saved page', snippet: 'about canals', kind: 'link', date: '2026-01-02T03:04:05Z', open: { exact: true, app_name: 'Links Hoard' } },
    { uri: 'hoard://links/link/12', title: 'Duplicate' },
    { uri: 'not a uri', title: 'Broken' },
    { uri: 'hoard://kafka/document/4', title: 'A letter', locator: 'page:2', open: { exact: false, app_name: 'Kafka', url: 'http://127.0.0.1:5200/' } },
  ];
  const calls: Seen[] = [];
  const related = await familyRecall({ q: 'Suez canal', limit: 6, excludeApps: ['borges'], excludeUri: 'hoard://borges/document/3' }, deps(call => { calls.push(call); return json(200, { ok: true, memory: 'up', hits }); }));
  assert(related.ok && related.memory === 'up' && related.hits.length === 2, 'the item itself, the excluded app, duplicates and broken rows are dropped');
  assert(related.ok && related.hits[0].appName === 'Links Hoard' && related.hits[0].exact && related.hits[1].locator === 'page:2' && !related.hits[1].exact, 'each hit keeps its app, locator and whether its place is exact');
  assert(related.ok && !JSON.stringify(related.hits).includes('127.0.0.1'), 'no address from the hub is handed to the page');
  assert(calls[0].method === 'GET' && calls[0].body === '' && calls[0].headers.Authorization === 'Bearer test-token', 'one GET with the bridge token and no body');
  const ownHit = await familyRecall({ q: 'x' }, deps(() => json(200, { ok: true, memory: 'up', hits: [{ uri: 'hoard://borges/document/5', title: 'T', open: { exact: false } }] })));
  assert(ownHit.ok && ownHit.hits[0].exact === true, 'whether one of this app\'s own items is exact is decided by its own table');
  const memoryDown = await familyRecall({ q: 'x' }, deps(() => json(200, { ok: true, memory: 'down', hits: [] })));
  assert(memoryDown.ok && memoryDown.memory === 'down' && memoryDown.hits.length === 0, 'a memory that is not running is said, not an error');
  const hubDown = await familyRecall({ q: 'x' }, deps(() => ({ status: null, body: '', failure: 'refused' })));
  assert(!hubDown.ok && hubDown.code === 'hub_unreachable', 'a hub that is not running is named');
  const slow = await familyRecall({ q: 'x' }, deps(() => ({ status: null, body: '', failure: 'timeout' })));
  assert(!slow.ok && slow.code === 'timeout', 'a silent hub times out');
  const html = await familyRecall({ q: 'x' }, deps(() => ({ status: 200, body: '<html>' })));
  assert(!html.ok && html.code === 'bad_response', 'a non-JSON answer is a bad response');
  const never = await familyRecall({ q: '' }, deps(() => { throw new Error('must not be called'); }));
  assert(!never.ok && never.code === 'bad-request', 'an empty query never reaches the network');
  passed.push('Family memory: one bounded GET /api/open/recall; exclusions, duplicates and broken rows dropped; memory down, hub down, timeout and bad JSON are typed');

  return passed;
}
