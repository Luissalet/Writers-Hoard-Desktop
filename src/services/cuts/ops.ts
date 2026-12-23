// What the screens and the agents can do with what was cut. Everything that
// touches a chapter goes through the operations the app already has, as a
// proposal the author keeps or discards.

import { EditorState } from '@tiptap/pm/state';
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { applyTextChange } from '@/engines/writings/proposals/applyText';
import { changedChapterHtml, chapterPlainText, parseChapter, serializeChapter } from '@/engines/writings/proposals/chapterText';
import { PARAGRAPH_BREAK } from '@/engines/writings/proposals/textMap';
import { createWriting } from '@/engines/writings/operations';
import { createParallelDraft, listParallelDraftMeta, loadPaneDocument } from '@/engines/writings/parallelDrafts';
import { eraWritingOperations } from '@/services/worldEras/writings';
import { readAliases } from '@/services/codexReference/aliases';
import { useLocaleStore } from '@/stores/localeStore';
import { generateId } from '@/utils/idGenerator';
import { countWords } from '@/utils/text';
import type { Writing } from '@/types';
import { cutsWorker, tellCuts } from './client';
import { finderOf, mannerOf, toneOf, type Finder, type Manner, type Named, type Tone } from './colour';
import { senseOf } from './senses';
import { cutsDb, ownerOf, readDraftBody, type Cut, type Draft } from './store';
import { inlineHtml, plain, sentencesOf } from './text';
import { scenesOf, type Version } from './versions';

export interface Leaf extends Cut { text: string; people: string[]; places: string[]; tone: Tone | null; manner: Manner }
export interface BookNames { names: Map<string, Named>; finder: Finder }

export const textOfCut = (cut: Pick<Cut, 'paragraphs'>): string => cut.paragraphs.map(paragraph => paragraph.t).join(PARAGRAPH_BREAK);
export const htmlOfCut = (cut: Pick<Cut, 'paragraphs'>): string => cut.paragraphs.map(({ t, k, m }) => k === 'h' ? `<h2>${inlineHtml(t, m)}</h2>` : k === 'q' ? `<blockquote><p>${inlineHtml(t, m)}</p></blockquote>` : `<p>${inlineHtml(t, m)}</p>`).join('');

export async function namesOf(projectId: string): Promise<BookNames> {
  const named: Named[] = [];
  await db.codexEntries.where('projectId').equals(projectId).each(entry => {
    if (entry.type === 'character' || entry.type === 'location') named.push({ id: entry.id, kind: entry.type === 'character' ? 'character' : 'place', name: entry.title, aliases: readAliases(entry.fields) });
  });
  return { names: new Map(named.map(item => [item.id, item])), finder: finderOf(named) };
}

export function leafOf(cut: Cut, { names, finder }: BookNames): Leaf {
  const text = textOfCut(cut), named = finder.find(text);
  // «Ella cerró la puerta» is about whoever the lines around it name.
  const near = named.some(id => names.get(id)?.kind === 'character') ? [] : finder.find(`${cut.before}\n${cut.after}`).filter(id => names.get(id)?.kind === 'character').slice(0, 1);
  const all = [...new Set([...named, ...near])];
  return { ...cut, text, people: all.filter(id => names.get(id)?.kind === 'character'), places: all.filter(id => names.get(id)?.kind === 'place'), tone: toneOf(text), manner: mannerOf(cut.paragraphs) };
}

export interface CutFilter { writingId?: string; person?: string; place?: string; tone?: Tone; manner?: Manner; starred?: boolean; returned?: boolean; dropped?: boolean; since?: number; until?: number; kinds?: readonly Cut['kind'][]; by?: 'author' | 'agent' }
export const fits = (leaf: Leaf, filter: CutFilter): boolean => !!leaf.dropped === !!filter.dropped
  && (!filter.writingId || leaf.writingId === filter.writingId) && (!filter.person || leaf.people.includes(filter.person)) && (!filter.place || leaf.places.includes(filter.place))
  && (!filter.tone || leaf.tone === filter.tone) && (!filter.manner || leaf.manner === filter.manner) && (!filter.starred || !!leaf.star) && (filter.returned === undefined || !!leaf.returned === filter.returned)
  && (!filter.since || leaf.at >= filter.since) && (!filter.until || leaf.at <= filter.until) && (!filter.kinds?.length || filter.kinds.includes(leaf.kind)) && (!filter.by || (filter.by === 'agent') === (leaf.by === 'agent'));

export async function readDrawer(projectId: string): Promise<{ leaves: Leaf[]; names: BookNames }> {
  const [cuts, names] = await Promise.all([cutsDb().cuts.where('projectId').equals(projectId).toArray(), namesOf(projectId)]);
  return { leaves: cuts.sort((a, b) => b.at - a.at).map(cut => leafOf(cut, names)), names };
}

/** Ids of what has to do with some words, by the words and, if the encoder answers, by their sense. */
export async function searchDrawer(projectId: string, text: string): Promise<{ ids: string[]; sense: boolean }> {
  const has = await cutsDb().vectors.where('projectId').equals(projectId).first(), sense = has ? await senseOf(text) : null;
  const matches = await cutsWorker.search(projectId, text, sense && sense.model === has!.model ? sense.vector : undefined);
  return { ids: matches.map(match => match.id), sense: !!sense && sense.model === has!.model };
}

async function change(projectId: string, id: string, patch: Partial<Cut>): Promise<Cut> {
  const store = cutsDb(), old = await store.cuts.get([projectId, id]);
  if (!old) throw new Error('cut_missing');
  const next: Cut = { ...old, ...patch };
  for (const key of Object.keys(patch) as Array<keyof Cut>) if (patch[key] === undefined) delete next[key];
  await store.cuts.put(next);
  await cutsWorker.renew(projectId, [id]).catch(() => undefined);
  tellCuts({ projectId, writingId: next.writingId, cuts: [id], turns: 0, draft: false, returned: [] });
  return old;
}
export const starCut = (projectId: string, id: string, on: boolean) => change(projectId, id, { star: on ? 1 : undefined });
export const noteCut = (projectId: string, id: string, note: string) => change(projectId, id, { note: note.trim() || undefined });
export const dropCut = (projectId: string, id: string, on: boolean) => change(projectId, id, { dropped: on ? Date.now() : undefined });
export const quietCut = (projectId: string, id: string) => change(projectId, id, { quiet: 1 });
export const returnCut = (projectId: string, id: string, writingId: string | undefined) => change(projectId, id, { returned: writingId ? { writingId, at: Date.now() } : undefined });
/** Put a passage back exactly as it was before a change. */
export async function restoreCut(cut: Cut): Promise<void> {
  await cutsDb().cuts.put(cut);
  await cutsWorker.renew(cut.projectId, [cut.id]).catch(() => undefined);
  tellCuts({ projectId: cut.projectId, writingId: cut.writingId, cuts: [cut.id], turns: 0, draft: false, returned: [] });
}

const openingOf = (text: string): string => { const words = text.replace(/^[\s—–"“«¿¡-]+/u, '').split(/\s+/).slice(0, 6).join(' ').replace(/[,;:.…]+$/u, ''); return words ? words[0].toUpperCase() + words.slice(1) : ''; };

/** Something new that begins with what was thrown away: an idea with those passages in it. */
export async function beginWith(projectId: string, ids: readonly string[], title?: string): Promise<Writing> {
  const cuts = (await cutsDb().cuts.bulkGet(ids.map(id => [projectId, id] as [string, string]))).filter((cut): cut is Cut => !!cut);
  if (!cuts.length) throw new Error('cut_missing');
  const content = cuts.map(htmlOfCut).join('<hr>'), now = Date.now();
  const writing: Writing = { id: generateId('writing'), projectId, title: title?.trim() || openingOf(textOfCut(cuts[0])), status: 'idea', content, wordCount: countWords(content), tags: [], createdAt: now, updatedAt: now };
  await createWriting(writing);
  notifyDataChanged({ source: 'other', table: 'writings', entityId: writing.id, projectId });
  for (const cut of cuts) await returnCut(projectId, cut.id, writing.id);
  return writing;
}

/** Where a passage goes when it comes back: beside the lines that were beside it, wherever they are now. */
export function textWithCut(text: string, cut: Pick<Cut, 'before' | 'after' | 'paragraphs' | 'kind' | 'place' | 'own'>, near?: string): string {
  const piece = textOfCut(cut), paragraphs = text ? text.split(PARAGRAPH_BREAK) : [];
  const join = (index: number, value: string) => [...paragraphs.slice(0, index), value, ...paragraphs.slice(index)].join(PARAGRAPH_BREAK);
  if (near) { const wanted = plain(near), at = paragraphs.findIndex(paragraph => plain(paragraph) === wanted); if (at >= 0) return join(at + 1, piece); }
  // A line of dialogue is never the end of another paragraph.
  const inline = !cut.own && !/^[—–]/.test(piece) && (cut.kind === 'sentence' || cut.kind === 'clause');
  const lastOf = (context: string) => sentencesOf(context.replace(/^…/, '')).at(-1)?.t, firstOf = (context: string) => sentencesOf(context.replace(/…$/, ''))[0]?.t;
  const find = (sentence: string | undefined): { index: number; from: number; to: number } | null => {
    if (!sentence || plain(sentence).length < 8) return null;
    const wanted = plain(sentence);
    for (let index = 0; index < paragraphs.length; index++) for (const { t, s, e } of sentencesOf(paragraphs[index])) if (plain(t) === wanted || (wanted.length > 24 && plain(t).endsWith(wanted))) return { index, from: s, to: e };
    return null;
  };
  const previous = find(lastOf(cut.before));
  if (previous) {
    const paragraph = paragraphs[previous.index];
    if (inline) { paragraphs[previous.index] = `${paragraph.slice(0, previous.to)} ${piece}${paragraph.slice(previous.to)}`; return paragraphs.join(PARAGRAPH_BREAK); }
    return join(previous.index + 1, piece);
  }
  const next = find(firstOf(cut.after));
  if (next) {
    const paragraph = paragraphs[next.index];
    if (inline) { paragraphs[next.index] = `${paragraph.slice(0, next.from)}${piece} ${paragraph.slice(next.from)}`; return paragraphs.join(PARAGRAPH_BREAK); }
    return join(next.index, piece);
  }
  return join(Math.round(cut.place * paragraphs.length), piece);
}

export type Offered = { as: 'proposal'; id: string } | { as: 'draft'; id: string; name: string } | { as: 'same' };
export interface Offer { projectId: string; writingId: string; eraId?: string; /** The whole chapter as it would read. */ text: string; request: string; reason: string; name: string }

type ProposalsPort = { call: (request: unknown) => Promise<unknown> };
/** Leave a change waiting in the chapter for the author to keep or discard. Where proposals cannot be shown, as an alternative draft beside it. */
export async function offer({ projectId, writingId, eraId, text, request, reason, name }: Offer): Promise<Offered> {
  const row = await eraWritingOperations({ projectId, eraId }).getWriting(writingId);
  if (!row) throw new Error('writing_missing');
  if (chapterPlainText(row.content) === text) return { as: 'same' };
  const port = typeof window === 'undefined' || eraId ? undefined : (window as unknown as { electronAPI?: { proposals?: ProposalsPort } }).electronAPI?.proposals;
  if (port) {
    const uri = `hoard://writer/writing/${encodeURIComponent(writingId)}`;
    const answer = await port.call({ op: 'make', uri, request, summary: request, agent: 'cuts', items: [{ uri, path: 'text', after: text, reason }] }).catch(() => null) as { ok?: boolean; id?: string } | null;
    if (answer?.ok && answer.id) return { as: 'proposal', id: answer.id };
  }
  const html = changedChapterHtml(row.content, text);
  if (html === null) return { as: 'same' };
  const document = await loadPaneDocument(projectId, { writingId }, eraId), taken = new Set((await listParallelDraftMeta(projectId, writingId, eraId)).map(draft => draft.draftName?.toLocaleLowerCase()));
  let title = name.slice(0, 90);
  for (let n = 2; taken.has(title.toLocaleLowerCase()); n++) title = `${name.slice(0, 90)} ${n}`;
  const draft = await createParallelDraft({ ...document, content: html }, title);
  notifyDataChanged({ source: 'other', table: 'writingSnapshots', entityId: draft.id, projectId });
  return { as: 'draft', id: draft.id, name: title };
}

const spanish = () => useLocaleStore.getState().locale === 'es';

/** Bring a passage back to its chapter, or to another one, as a proposal. */
export async function bringBack(projectId: string, id: string, to?: { writingId: string; near?: string }): Promise<Offered & { writingId: string }> {
  const cut = await cutsDb().cuts.get([projectId, id]);
  if (!cut) throw new Error('cut_missing');
  const writingId = to?.writingId ?? cut.writingId, row = await db.writings.get(writingId);
  if (!row || row.projectId !== projectId) throw new Error('writing_missing');
  const es = spanish(), month = new Date(cut.at).toLocaleDateString(es ? 'es-ES' : 'en-GB', { month: 'long', year: 'numeric' });
  const text = textWithCut(chapterPlainText(row.content), writingId === cut.writingId ? cut : { ...cut, before: '', after: '', place: 1 }, to?.near);
  return { writingId, ...await offer({ projectId, writingId, text, request: es ? `Recuperar lo que quitaste en ${month}` : `Bring back what you took out in ${month}`, reason: es ? `Lo quitaste en ${month}` : `You took it out in ${month}`, name: es ? 'Con lo recuperado' : 'With the passage back' }) };
}

// --- The life of a scene ----------------------------------------------------

export async function listDrafts(projectId: string, writingId: string, eraId?: string): Promise<Draft[]> {
  return (await cutsDb().drafts.where('owner').equals(ownerOf(projectId, writingId, eraId)).toArray()).sort((a, b) => b.at - a.at);
}
const versions = new Map<string, Version>();
export async function readVersion(draft: Draft): Promise<Version | null> {
  const known = versions.get(draft.key);
  if (known) return { ...known, name: draft.name };
  const html = await readDraftBody(cutsDb(), draft.key);
  if (html === null) return null;
  const version: Version = { key: draft.key, at: draft.at, words: draft.words, title: draft.title, scenes: scenesOf(html), ...(draft.name ? { name: draft.name } : {}) };
  if (versions.size > 60) versions.delete(versions.keys().next().value!);
  versions.set(draft.key, version);
  return version;
}
export async function readVersions(projectId: string, writingId: string, eraId?: string): Promise<Version[]> {
  return (await Promise.all((await listDrafts(projectId, writingId, eraId)).map(readVersion))).filter((version): version is Version => !!version);
}
export const versionNow = (html: string, title: string, at: number): Version => ({ key: 'now', at, title, words: countWords(html), scenes: scenesOf(html), now: true });
export async function nameDraft(key: string, name: string): Promise<void> { await cutsDb().drafts.update(key, { name: name.trim() || undefined }); }

/** The chapter with one of its scenes reading as `paragraphs`. The rest is not touched, breaks and formatting included. */
export function chapterWithScene(html: string, n: number, paragraphs: readonly string[]): { text: string; html: string } | null {
  const doc = parseChapter(html), scenes = scenesOf(html), scene = scenes[n];
  if (!scene) return null;
  // The same paragraphs, found in the document by order: a scene is a run of text between two breaks.
  const wanted = scene.paragraphs.filter(paragraph => paragraph.k !== 'note').map(paragraph => plain(paragraph.t)), skip = scenes.slice(0, n).flatMap(before => before.paragraphs.filter(paragraph => paragraph.k !== 'note').map(paragraph => plain(paragraph.t)));
  const blocks: Array<{ from: number; to: number; text: string }> = [];
  doc.descendants((node, pos) => { if (!node.isTextblock) return true; const text = plain(node.textContent); if (text) blocks.push({ from: pos, to: pos + node.nodeSize, text }); return false; });
  let at = 0;
  for (const text of skip) { const found = blocks.findIndex((block, index) => index >= at && block.text === text); if (found >= 0) at = found + 1; }
  const first = blocks.findIndex((block, index) => index >= at && block.text === wanted[0]);
  if (first < 0) return null;
  const last = Math.min(blocks.length - 1, first + wanted.length - 1);
  const state = EditorState.create({ doc }), tr = applyTextChange(state, paragraphs.join(PARAGRAPH_BREAK), { from: blocks[first].from, to: blocks[last].to });
  const next = tr ? tr.doc : doc, out = serializeChapter(next);
  return { text: chapterPlainText(out), html: out };
}

/** A scene made from two of its drafts, waiting in the chapter as a proposal. */
export async function offerMix(scope: { projectId: string; writingId: string; eraId?: string }, n: number, text: string, first: string, second: string): Promise<Offered> {
  const row = await eraWritingOperations(scope).getWriting(scope.writingId);
  if (!row) throw new Error('writing_missing');
  const next = chapterWithScene(row.content, n, text.split(PARAGRAPH_BREAK).map(paragraph => paragraph.trim()).filter(Boolean));
  if (!next) throw new Error('scene_missing');
  const what = spanish() ? `Mezcla: ${first} y ${second}` : `Mix: ${first} and ${second}`;
  return offer({ ...scope, text: next.text, request: what, reason: what, name: what });
}
/** Put a sentence of the chapter back to how it read before. */
export async function offerReading(scope: { projectId: string; writingId: string; eraId?: string }, sentence: string, reading: string): Promise<Offered> {
  const row = await eraWritingOperations(scope).getWriting(scope.writingId);
  if (!row) throw new Error('writing_missing');
  const text = chapterPlainText(row.content), at = text.indexOf(sentence);
  if (at < 0) throw new Error('sentence_missing');
  const es = spanish();
  return offer({ ...scope, text: text.slice(0, at) + reading + text.slice(at + sentence.length), request: es ? 'Volver a una lectura anterior de la frase' : 'Go back to an earlier reading of the sentence', reason: es ? 'Así decía antes' : 'It used to read like this', name: es ? 'Con la frase de antes' : 'With the earlier sentence' });
}
