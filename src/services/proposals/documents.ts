// ============================================================================
// Reading and writing this app's things for the family's proposals
// ============================================================================
//
// A chapter is { title, synopsis, text }; a card is { title, aliases, fields,
// text }. `text` is what the bridge gives to read: paragraphs separated by a
// blank line, with *italics* and **bold**. Writing goes through the operations
// the screens use, so a kept change leaves the usual version behind, and
// through the open editor when the chapter is on screen.

import { db } from '@/db';
import { updateCodexEntry } from '@/db/operations';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { PROPOSAL_WRITE } from '@/components/editor/proposals/meta';
import { eraWritingOperations } from '@/services/worldEras/writings';
import { markdownToTiptapHtml } from '@/services/aiBridge/markdown';
import { BridgeError, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { isAliasField, readAliases, replaceAliases } from '@/services/codexReference/aliases';
import { applyOverMeanwhile, forgetReadings, MeanwhileError, nearestReading, rememberReading } from '@/engines/writings/proposals/meanwhile';
import { changedChapterHtml, chapterRichText, parseChapter } from '@/engines/writings/proposals/chapterText';
import { liveChapter, liveTitle } from '@/engines/writings/proposals/liveChapters';
import { richTextOf } from '@/engines/writings/proposals/richText';
import { PARAGRAPH_BREAK } from '@/engines/writings/proposals/textMap';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import { countWords } from '@/utils/text';
import type { CodexEntry } from '@/types';

type Doc = Record<string, unknown>;
const CODEX = new Set(['character', 'place', 'codex']);

function chapterText(id: string, html: string): string {
  const live = liveChapter(id);
  if (!live) return chapterRichText(html);
  const range = live.range?.() ?? undefined, { text } = richTextOf(live.editor.state.doc, range);
  rememberReading(id, live.editor, text, range);
  return text;
}

// A card is written whole too: what was read of it lately, to notice that the author has saved it meanwhile.
const cardsRead = new Map<string, Array<{ text: string; at: number }>>();
function cardText(id: string, html: string): string {
  const text = chapterRichText(html), now = Date.now();
  cardsRead.set(id, [...(cardsRead.get(id) ?? []).filter(read => read.text !== text && now - read.at < 120_000).slice(-5), { text, at: now }]);
  return text;
}
const MEANWHILE = 'The author has written there while the change was being made.';

export async function loadProposalDocument(kind: string, id: string): Promise<Doc | null> {
  if (kind === 'writing') {
    const row = await db.writings.get(id);
    return row ? { title: liveTitle(id)?.read() ?? row.title, synopsis: row.synopsis ?? '', text: chapterText(id, row.content) } : null;
  }
  // A game changes nothing of its own: what comes out of it is proposed for chapters and cards.
  if (kind === 'play') { const game = await db.playGames.get(id); return game ? { title: game.title } : null; }
  if (CODEX.has(kind)) {
    const entry = await db.codexEntries.get(id);
    if (!entry) return null;
    const fields = Object.fromEntries(Object.entries(entry.fields ?? {}).filter(([key, value]) => !isAliasField(key) && typeof value === 'string'));
    return { title: entry.title, aliases: readAliases(entry.fields).join(', '), fields, text: cardText(id, entry.content) };
  }
  return null;
}

/** Which chapters and cards those ids are, and when each was made (milliseconds). */
export async function proposalThings(ids: string[]): Promise<Array<{ uri: string; at: number }>> {
  const uri = (kind: string, id: string) => `hoard://writer/${kind}/${encodeURIComponent(id)}`;
  const [writings, entries] = await Promise.all([db.writings.bulkGet(ids), db.codexEntries.bulkGet(ids)]);
  return ids.flatMap((id, i) => {
    const writing = writings[i], entry = entries[i];
    if (writing) return [{ uri: uri('writing', id), at: writing.createdAt }];
    return entry ? [{ uri: uri(entry.type === 'character' ? 'character' : entry.type === 'location' ? 'place' : 'codex', id), at: entry.createdAt }] : [];
  });
}

const told = (table: string, entityId: string, projectId: string) => notifyDataChanged({ source: 'ai', tool: 'proposal_decide', table, entityId, projectId });

async function writeChapter(id: string, path: string, value: string): Promise<void> {
  const row = await db.writings.get(id);
  if (!row) throw new BridgeError('not-found', 'The chapter no longer exists.');
  const ops = eraWritingOperations({ projectId: row.projectId });
  if (path === 'text') {
    const live = liveChapter(id);
    if (live) {
      let tr;
      try { tr = applyOverMeanwhile(id, live.editor, value, live.range?.() ?? undefined); } catch (error) { throw error instanceof MeanwhileError ? new BridgeError('conflict', MEANWHILE) : error; }
      // Not a step of the author's own history: it is taken back from the proposal, whole.
      if (!tr) return;
      live.editor.view.dispatch(tr.setMeta(PROPOSAL_WRITE, true).setMeta('addToHistory', false));
      forgetReadings(id, live.editor);
      chapterText(id, row.content);
      // «Kept» is said once it is in the library too, not only on the page.
      await new Promise(resolve => setTimeout(resolve, 40));
      await live.save?.();
      return;
    }
    const content = changedChapterHtml(row.content, value, 'rich');
    if (content === null) return;
    const clean = sanitizeRichHtml(content);
    const done = await ops.replaceWritingWithSnapshot(id, { content: clean, wordCount: countWords(clean) }, row.updatedAt);
    if (done.status !== 'applied') throw new BridgeError('conflict', 'The chapter changed while the proposal was being written.');
  } else if (path === 'title') {
    const live = liveTitle(id);
    if (live) { live.write(value); return; }
    await ops.updateWriting(id, { title: value }, row.updatedAt);
  } else if (path === 'synopsis') await ops.updateWriting(id, { synopsis: value }, row.updatedAt);
  else throw new BridgeError('bad-args', `A chapter has no «${path}».`);
  told('writings', id, row.projectId);
}

async function writeCard(id: string, parts: string[], value: unknown, remove: boolean): Promise<void> {
  const entry = await db.codexEntries.get(id);
  if (!entry) throw new BridgeError('not-found', 'The card no longer exists.');
  const text = remove ? '' : String(value ?? ''), changes: Partial<CodexEntry> = {};
  if (parts[0] === 'title' && text.trim()) changes.title = text.trim();
  else if (parts[0] === 'aliases') changes.fields = replaceAliases(entry.fields, text.split(',').map(alias => alias.trim()).filter(Boolean));
  else if (parts[0] === 'fields' && parts.length === 2) { const fields = { ...entry.fields }; if (remove) delete fields[parts[1]]; else fields[parts[1]] = text; changes.fields = fields; }
  else if (parts[0] === 'text') {
    const read = nearestReading(cardsRead.get(id) ?? [], text);
    if (read && read.text !== chapterRichText(entry.content)) throw new BridgeError('conflict', MEANWHILE);
    const content = changedChapterHtml(entry.content, text, 'rich'); if (content === null) return; changes.content = sanitizeRichHtml(content);
  }
  else throw new BridgeError('bad-args', `A card has no «${parts.join('/')}».`);
  await updateCodexEntry(id, changes);
  cardsRead.delete(id);
  told('codexEntries', id, entry.projectId);
}

export async function applyProposalChange(kind: string, id: string, parts: string[], value: unknown, remove: boolean): Promise<null> {
  if (kind === 'writing') await writeChapter(id, parts.join('/'), remove ? '' : String(value ?? ''));
  else if (CODEX.has(kind)) await writeCard(id, parts, value, remove);
  else throw new BridgeError('bad-args', `Nothing is known about «${kind}».`);
  return null;
}

/**
 * What a normal call means as changes, for an agent working in propose mode:
 * `{ uri, changes }`, or null when the call has to wait whole.
 */
export async function proposeFromCall(name: string, args: ToolArgs): Promise<{ uri: string; changes: Doc[] } | null> {
  const id = typeof args.id === 'string' ? args.id : '';
  if (!id || args.eraId) return null;
  const known = Object.keys(args).filter(key => args[key] !== undefined && key !== 'id' && key !== 'projectId');
  if (name === 'wh_update_writing' || name === 'wh_append_writing') {
    const allowed = new Set(['title', 'synopsis', 'content']);
    if (known.some(key => !allowed.has(key))) return null;
    const doc = await loadProposalDocument('writing', id);
    if (!doc) return null;
    const changes: Doc[] = [];
    if (typeof args.title === 'string') changes.push({ path: 'title', after: args.title });
    if (typeof args.synopsis === 'string') changes.push({ path: 'synopsis', after: args.synopsis });
    if (typeof args.content === 'string') {
      const current = String(doc.text), next = richTextOf(parseChapter(sanitizeRichHtml(markdownToTiptapHtml(args.content)))).text;
      changes.push({ path: 'text', after: name === 'wh_append_writing' ? [current, next].filter(Boolean).join(PARAGRAPH_BREAK) : next });
    }
    return { uri: `hoard://writer/writing/${encodeURIComponent(id)}`, changes };
  }
  if (name === 'wh_update_codex_entry') {
    const allowed = new Set(['title', 'content', 'fields', 'aliases']);
    if (known.some(key => !allowed.has(key))) return null;
    const entry = await db.codexEntries.get(id);
    if (!entry) return null;
    const changes: Doc[] = [];
    if (typeof args.title === 'string') changes.push({ path: 'title', after: args.title });
    if (Array.isArray(args.aliases)) changes.push({ path: 'aliases', after: args.aliases.join(', ') });
    if (args.fields && typeof args.fields === 'object') for (const [key, value] of Object.entries(args.fields)) if (!isAliasField(key)) changes.push({ path: `fields/${key.replaceAll('%', '%25').replaceAll('/', '%2F')}`, after: String(value) });
    if (typeof args.content === 'string') changes.push({ path: 'text', after: richTextOf(parseChapter(sanitizeRichHtml(markdownToTiptapHtml(args.content)))).text });
    const kind = entry.type === 'character' ? 'character' : entry.type === 'location' ? 'place' : 'codex';
    return { uri: `hoard://writer/${kind}/${encodeURIComponent(id)}`, changes };
  }
  return null;
}
