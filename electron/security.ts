import path from 'node:path';
import { promises as fs } from 'node:fs';

export type InternalRendererRole = 'main' | 'quick-note';

const IPC_CHANNEL_ROLES: Readonly<Record<string, readonly InternalRendererRole[]>> = Object.freeze({
  'faustus:getInfo': ['main'],
  'faustus:request': ['main'],
  'faustus:cancel': ['main'],
  'window:openMenu': ['main'],
  'window:look': ['main'],
  'media:saveTeleprompterMp4': ['main'],
  'media:compressAsset': ['main'],
  'media:cancelCompress': ['main'],
  'media:downloaderHealth': ['main'],
  'media:detectDownloadPlatform': ['main'],
  'media:downloadToFile': ['main'],
  'media:cancelFileDownload': ['main'],
  'media:downloadToLibrary': ['main'],
  'media:cancelDownload': ['main'],
  'media:deleteLibraryFile': ['main'],
  'media:listLibraryFiles': ['main'],
  'media:readLibraryFile': ['main'],
  'media:relocateLibrary': ['main'],
  'media:voiceStatus': ['main'],
  'media:setupVoice': ['main'],
  'media:startVoiceTranscript': ['main'],
  'media:voiceTranscriptStatus': ['main'],
  'media:cancelVoiceTranscript': ['main'],
  'export:scriptToPdf': ['main'],
  'export:writeBetaPackage': ['main'],
  'export:writeEdition': ['main'],
  // Automatic backup. The main window builds the archive from the database it
  // owns and hands main the finished bytes; main owns the directory, the file
  // name and the rotation, and is the only side that touches the disk. The
  // quick-note window holds no data and must never be able to write an
  // archive — or to learn where the archives live.
  'backup:writeArchive': ['main'],
  'backup:revealFolder': ['main'],
  'capture:page': ['main'],
  'document-image:capture': ['main'],
  'projectDuplicate:inspect': ['main'],
  'projectDuplicate:stage': ['main'],
  'projectDuplicate:finalize': ['main'],
  'projectDuplicate:discard': ['main'],
  'visual-search:status': ['main'],
  'entity-detection:status': ['main'],
  'entity-detection:prepare': ['main'],
  'entity-detection:detect': ['main'],
  'visual-search:prepare': ['main'],
  'visual-search:image': ['main'],
  'visual-search:text': ['main'],
  'capture:cancel': ['main'],
  'ig:login': ['main'],
  'ig:status': ['main'],
  'ig:logout': ['main'],
  'ig:listCollection': ['main'],
  'ig:cancelListCollection': ['main'],
  'quick-note:set-context': ['main'],
  'quick-note:get-context': ['quick-note'],
  'quick-note:open': ['main'],
  'quick-note:submit': ['quick-note'],
  // The main window is the only Dexie writer, so it is the only side that can
  // truthfully say a relayed capture was persisted. `quick-note:ack` closes a
  // request main opened with `webContents.send('quick-note:add')` and is what
  // resolves the floating window's pending `quick-note:submit`. The floating
  // window must never be able to acknowledge its own note — that is exactly
  // the "Saved" that lost them.
  'quick-note:ack': ['main'],
  'quick-note:close': ['quick-note'],
  'updates:check': ['main'],
  'updates:getState': ['main'],
  'updates:download': ['main'],
  'updates:openReleases': ['main'],
  'updates:quitAndInstall': ['main'],
  // Real atlas geocoding: the one place the app queries OpenStreetMap's
  // Nominatim, opt-in per project. Only the main window holds the atlas.
  'atlas:geocode': ['main'],
  // Wikidata lookups for investigation enrichment: one polite, serial, bounded
  // request per call, only ever to wikidata.org. Only the main window holds the codex.
  'wikidata:request': ['main'],
  // Library search in the user's other local apps, through the hub: one call per
  // request, two apps, one tool each (electron/familySearch.ts).
  'family:search': ['main'],
  // Handing a character, a storyboard or a story world to another family app
  // through the hub, and recording the link: four allowed tools (electron/familyCall.ts).
  'family:call': ['main'],
  'family:job': ['main'],
  // The audio of the reading with a cast, and starting the app that speaks it (electron/readingAudio.ts).
  'family:readingAudio': ['main'],
  'family:readingStart': ['main'],
  // What the other apps have made of a card, through the hub: a few fixed routes (electron/familyWorld.ts).
  'family:world': ['main'],
  'family:worldPicture': ['main'],
  // The manuscript set as a book (electron/press).
  'press:run': ['main'],
  'press:keep': ['main'],
  'press:show': ['main'],
  'fiction:status': ['main'],
  'fiction:setModule': ['main'],
  'fiction:request': ['main'],
  'publishing:status': ['main'],
  'publishing:setModule': ['main'],
  'publishing:request': ['main'],
  'family:link': ['main'],
  // A URI the hub asked this window to show, another app's item opened through
  // the hub, and a question to the family's central memory (electron/familyOpen.ts).
  // Only the main window navigates and only it shows results.
  'family:pendingOpen': ['main'],
  'family:open': ['main'],
  'family:recall': ['main'],
  // An agent's proposed changes to the open chapter or card, kept or discarded
  // by the author (electron/aibridge/familyProposals.ts).
  'proposals:call': ['main'],
  // Closing the window. `beforeunload` cannot ask this question in Electron —
  // its preventDefault silently cancels the close and shows nothing — so main
  // owns the veto and asks the renderer that owns the unsaved text.
  // `shutdown:setWarning` is how main learns there is anything at risk at all
  // (and, since main has no `t()`, the already-translated words to say about
  // it); `shutdown:reply` answers the `shutdown:request` push. Only the main
  // window holds documents: the quick-note window must never be able to hold
  // the app's window open, nor to hand main the words it would show.
  'shutdown:setWarning': ['main'],
  'shutdown:reply': ['main'],
  'ollama:getStatus': ['main'],
  'ollama:start': ['main'],
  'ollama:downloadRuntime': ['main'],
  'ollama:cancelRuntimeDownload': ['main'],
  'ollama:pullModel': ['main'],
  'ollama:cancelPull': ['main'],
  'ollama:deleteModel': ['main'],
  'ollama:chat': ['main'],
  // AI bridge: the main window answers tool calls the local HTTP port relays
  // from external models. `aibridge:reply` closes a request main opened with
  // `webContents.send('aibridge:request')`; the quick-note window owns no data
  // and must never be able to serve or observe them.
  'aibridge:ready': ['main'],
  'aibridge:reply': ['main'],
  'aibridge:getInfo': ['main'],
  'documents:call': ['main'],
  'proofing:check': ['main', 'quick-note'],
  'aibridge:setEnabled': ['main'],
  'aibridge:setWritesEnabled': ['main'],
  'aibridge:regenerateToken': ['main'],
  'aibridge:readAudit': ['main'],
  'aibridge:undo': ['main'],
  // Named bridge keys: only the main window manages them; the token of a new key is
  // returned once, to that window, and never stored in the clear.
  'aibridge:listKeys': ['main'],
  'aibridge:createKey': ['main'],
  'aibridge:renameKey': ['main'],
  'aibridge:revokeKey': ['main'],
  // AI runtime: connections by IP/URL, model discovery, streaming inference
  // and the in-app copilot. Main owns every URL and key; the renderer only
  // ever names a connection id. Push channels (ai:stream, ai:image-done,
  // faustus:event) go main → renderer and need no entry here.
  'ai:subscriptionLogin': ['main'],
  'ai:listConnections': ['main'],
  'ai:saveConnection': ['main'],
  'ai:deleteConnection': ['main'],
  'ai:setSecret': ['main'],
  'ai:probe': ['main'],
  'ai:listModels': ['main'],
  'ai:discoverLocal': ['main'],
  'ai:hardware': ['main'],
  'ai:getDefaults': ['main'],
  'ai:setDefault': ['main'],
  'ai:setModelOverride': ['main'],
  'ai:legacyMigrated': ['main'],
  'ai:chat': ['main'],
  'ai:complete': ['main'],
  'ai:cancel': ['main'],
  'ai:generateImage': ['main'],
  // Managed local image runtime (stable-diffusion.cpp). Push channels
  // sd:status and sd:progress go main → renderer and need no entry here.
  'sd:status': ['main'],
  'sd:installRuntime': ['main'],
  'sd:cancelInstall': ['main'],
  'sd:removeRuntime': ['main'],
  'sd:downloadModel': ['main'],
  'sd:cancelDownload': ['main'],
  'sd:deleteModel': ['main'],
  'sd:downloadCompanion': ['main'],
  'sd:cancelCompanionDownload': ['main'],
  'sd:deleteCompanion': ['main'],
  'sd:stop': ['main'],
  'forge:spawn': ['main'],
  // The shared preload requests this synchronously while both trusted windows
  // initialize. The quick-note renderer does not use the value afterwards.
  'forge:memory': ['main', 'quick-note'],
});

/** Fail-closed channel policy: an unlisted channel has no trusted renderer. */
export function isIpcChannelAllowedForRole(
  channel: string,
  role: InternalRendererRole,
): boolean {
  return IPC_CHANNEL_ROLES[channel]?.includes(role) ?? false;
}

/** Native path atoms are deliberately ASCII and never navigation markers. */
export function isSafeNativeSegment(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value !== '.' &&
    value !== '..' &&
    /^[A-Za-z0-9._-]+$/.test(value)
  );
}

/**
 * True when `candidate` is lexically contained by `root`. `path.relative`
 * handles drive letters and separator boundaries without unsafe prefix tests.
 */
export function isPathContainedBy(root: string, candidate: string, allowRoot = false): boolean {
  const resolvedRoot = path.resolve(root);
  const resolvedCandidate = path.resolve(candidate);
  const relative = path.relative(resolvedRoot, resolvedCandidate);
  if (relative === '') return allowRoot;
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Resolve a managed relative path only when every atom and the result are safe. */
export function resolveContainedNativePath(root: string, relativePath: unknown): string | null {
  if (typeof relativePath !== 'string' || !relativePath || path.isAbsolute(relativePath)) {
    return null;
  }
  const segments = relativePath.split(/[\\/]/);
  if (segments.length === 0 || segments.some((segment) => !isSafeNativeSegment(segment))) {
    return null;
  }
  const candidate = path.resolve(root, ...segments);
  return isPathContainedBy(root, candidate) ? candidate : null;
}

/** Resolve an existing managed item through realpath so symlinks cannot escape. */
export async function resolveExistingContainedNativePath(
  root: string,
  relativePath: unknown,
): Promise<string | null> {
  const lexical = resolveContainedNativePath(root, relativePath);
  if (!lexical) return null;
  try {
    const [realRoot, realTarget] = await Promise.all([
      fs.realpath(root),
      fs.realpath(lexical),
    ]);
    return isPathContainedBy(realRoot, realTarget) ? realTarget : null;
  } catch {
    return null;
  }
}

/**
 * Resolve a future managed write and prove its nearest existing ancestor is
 * still inside the real root. Existing and broken symlinks fail closed.
 */
export async function resolveWritableContainedNativePath(
  rootPath: string,
  relativePath: unknown,
): Promise<string | null> {
  const lexical = resolveContainedNativePath(rootPath, relativePath);
  if (!lexical) return null;
  const root = path.resolve(rootPath);
  await fs.mkdir(root, { recursive: true });
  const realRoot = await fs.realpath(root);
  let cursor = lexical;
  while (isPathContainedBy(root, cursor, true)) {
    try {
      await fs.lstat(cursor);
      let realCursor: string;
      try {
        realCursor = await fs.realpath(cursor);
      } catch {
        return null;
      }
      return isPathContainedBy(realRoot, realCursor, cursor === root) ? lexical : null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return null;
    }
    if (cursor === root) break;
    cursor = path.dirname(cursor);
  }
  return null;
}

/**
 * Match one exact renderer document while allowing its client-side hash route.
 * Search parameters, sibling files, prefix lookalikes and other origins fail.
 */
export function isExactRendererDocumentUrl(actual: string, expected: string): boolean {
  try {
    const actualUrl = new URL(actual);
    const expectedUrl = new URL(expected);
    actualUrl.hash = '';
    expectedUrl.hash = '';
    return actualUrl.href === expectedUrl.href;
  } catch {
    return false;
  }
}

/**
 * The response wh-media:// hands back for a library file. `forcedType` pins a
 * type the file:// fetch gets wrong (see MEDIA_CONTENT_TYPES in main). An
 * HTML document — an archived page, scripts and all — also carries
 * `Content-Security-Policy: sandbox`: the viewer's `<iframe sandbox="">`
 * already strips it of scripts and origin, and the header keeps that true for
 * any other way the page is ever opened. Everything else passes untouched.
 */
export function mediaProtocolResponse(res: Response, forcedType?: string): Response {
  const type = forcedType ?? res.headers.get('Content-Type') ?? '';
  const isDocument = /^\s*(?:text\/html|application\/xhtml\+xml)\s*(?:;|$)/i.test(type);
  if (!forcedType && !isDocument) return res;
  const headers = new Headers(res.headers);
  if (forcedType) headers.set('Content-Type', forcedType);
  if (isDocument) headers.set('Content-Security-Policy', 'sandbox');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
