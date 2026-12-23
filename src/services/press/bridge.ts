// AI bridge handlers for the book.
import { assertEngineEnabled, BridgeError, optBoolean, optNumber, optString, resolveProjectId, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { sanitizeFilename } from '@/engines/writings/manuscriptExport';
import { BOOK_DESIGNS, type ProofFinding } from '@/engines/writings/press/types';
import { db } from '@/db';
import { buildBook, chapterIdOf, keepAdjust, loadManuscript, picturesOf, wordingProofs, type PressScope } from './book';
import { mustPress } from './client';
import { buildEpub } from './epub';
import { correctChapters, savePress } from './ops';
import { pictureProofs } from './pictures';
import { TRIMS, type PressSettings } from './settings';

const asBridge = async <T>(work: Promise<T>): Promise<T> => { try { return await work; } catch (error) { throw error instanceof BridgeError ? error : new BridgeError('bad-args', error instanceof Error ? error.message : String(error)); } };
const scopeOf = (args: ToolArgs): PressScope => ({ projectId: resolveProjectId(args), eraId: optString(args, 'eraId'), manuscriptId: optString(args, 'manuscriptId') ?? 'main' });
async function load(args: ToolArgs) {
  const scope = scopeOf(args), manuscript = await asBridge(loadManuscript(scope));
  return { scope, manuscript };
}
async function written(args: ToolArgs) {
  const found = await load(args);
  if (!found.manuscript.rows.length) throw new BridgeError('bad-args', 'This manuscript has no chapters with text for a book.');
  return found;
}
const view = ({ adjust, ...settings }: PressSettings) => ({ ...settings, ...(adjust ? { adjustedParagraphs: Object.keys(adjust).length } : {}) });
const wanted = (args: ToolArgs) => {
  const writingId = optString(args, 'writingId'), kinds = Array.isArray(args.kinds) ? new Set(args.kinds as string[]) : null;
  return (f: ProofFinding): boolean => (!writingId || (!!f.block && chapterIdOf(f.block) === writingId)) && (!kinds || kinds.has(f.kind));
};

export const PRESS_HANDLERS = {
  async wh_book_settings(args: ToolArgs) {
    const { scope, manuscript } = await load(args), pictures = picturesOf(buildBook(manuscript));
    const maps = (await db.worldMaps.where('projectId').equals(scope.projectId).toArray()).filter(map => map.backgroundImage);
    return {
      projectId: scope.projectId, manuscriptId: scope.manuscriptId, title: manuscript.project.title, author: manuscript.project.author ?? null, chapters: manuscript.rows.length,
      settings: view(manuscript.settings), designs: BOOK_DESIGNS.map(design => ({ design, trim: TRIMS[design] })),
      ...(pictures.length ? { pictures: pictures.map(({ key, block }) => ({ key, writingId: chapterIdOf(block), block })) } : {}), ...(maps.length ? { maps: maps.map(({ id, title }) => ({ id, title })) } : {}),
    };
  },

  async wh_book_set(args: ToolArgs) {
    const { projectId, manuscriptId } = scopeOf(args);
    await assertEngineEnabled(projectId, 'writings');
    if (!args.settings || typeof args.settings !== 'object' || Array.isArray(args.settings)) throw new BridgeError('bad-args', 'settings is an object.');
    const next = args.settings as Record<string, unknown>;
    if (next.design !== undefined && !BOOK_DESIGNS.includes(next.design as typeof BOOK_DESIGNS[number])) throw new BridgeError('bad-args', `design is one of ${BOOK_DESIGNS.join(', ')}.`);
    const receipt = await asBridge(savePress(projectId, manuscriptId, current => ({
      ...current, ...next,
      ...(next.imprint && typeof next.imprint === 'object' ? { imprint: { ...current?.imprint, ...next.imprint } } : {}),
      ...(next.pictures && typeof next.pictures === 'object' ? { pictures: { ...current?.pictures, ...next.pictures } } : {}),
      ...(next.cover && typeof next.cover === 'object' ? { cover: { ...current?.cover, ...next.cover } } : {}),
    })));
    return withAudit({ manuscriptId, settings: view(receipt.after!) }, { projectId, entityId: projectId, kind: 'update', summary: 'Changed how the book is set', before: { __press: receipt } });
  },

  async wh_book_proofs(args: ToolArgs) {
    const { manuscript } = await written(args), book = buildBook(manuscript);
    const made = await asBridge(mustPress({ action: 'set', book, proofs: true }));
    const titles = new Map(manuscript.rows.map(row => [row.id, row.title])), all = [...(made.findings ?? []), ...(made.info ? await pictureProofs(book, made.info) : []), ...wordingProofs(manuscript.rows, book.lang)].filter(wanted(args));
    const pages = new Map(made.info?.places.map(([id, , page]) => [id, page]) ?? []);
    const pageOf = (f: ProofFinding) => f.page ?? pages.get(f.block ?? '') ?? pages.get((f.block ?? '').replace(/\.[^:]*$/, ''));
    const limit = optNumber(args, 'limit') ?? 150;
    return {
      pages: made.pages, language: book.lang, total: all.length, serious: all.filter(f => f.weight === 3).length, correctable: all.filter(f => f.fix).length,
      marks: all.sort((a, b) => b.weight - a.weight || (a.page ?? 1e6) - (b.page ?? 1e6)).slice(0, limit).map(f => ({
        kind: f.kind, weight: f.weight, ...(pageOf(f) ? { page: pageOf(f) } : {}), ...(f.block ? { writingId: chapterIdOf(f.block), chapter: titles.get(chapterIdOf(f.block)) ?? null, block: f.block } : {}), text: f.text, ...(f.count === undefined ? {} : { count: f.count }), ...(f.fix ? { fix: { from: f.fix.from, to: f.fix.to } } : {}),
      })),
    };
  },

  async wh_book_compose(args: ToolArgs) {
    const { scope, manuscript } = await written(args);
    await assertEngineEnabled(scope.projectId, 'writings');
    const save = (adjust: PressSettings['adjust']) => asBridge(savePress(scope.projectId, scope.manuscriptId, current => ({ ...current, adjust })));
    if (optBoolean(args, 'release')) {
      const receipt = await save(undefined);
      return withAudit({ released: Object.keys(receipt.before?.adjust ?? {}).length }, { projectId: scope.projectId, entityId: scope.projectId, kind: 'update', summary: 'Removed the adjustments of the book', before: { __press: receipt } });
    }
    const book = buildBook(manuscript), was = await asBridge(mustPress({ action: 'set', book, proofs: true })), made = await asBridge(mustPress({ action: 'compose', book }));
    const adjust = { ...manuscript.settings.adjust, ...keepAdjust(book, made.adjust ?? {}) };
    const receipt = await save(Object.keys(adjust).length ? adjust : undefined);
    const count = (findings: readonly ProofFinding[] = []) => findings.reduce<Record<string, number>>((sum, f) => ({ ...sum, [f.kind]: (sum[f.kind] ?? 0) + 1 }), {});
    return withAudit({ pages: { before: was.pages, after: made.pages }, marks: { before: count(was.findings), after: count(made.findings) }, adjustedParagraphs: Object.keys(adjust).length }, { projectId: scope.projectId, entityId: scope.projectId, kind: 'update', summary: 'Adjusted the lines and pages of the book', before: { __press: receipt } });
  },

  async wh_book_correct(args: ToolArgs) {
    const { scope, manuscript } = await written(args);
    await assertEngineEnabled(scope.projectId, 'writings');
    const findings = wordingProofs(manuscript.rows, buildBook(manuscript).lang).filter(f => f.fix).filter(wanted(args));
    const receipts = await asBridge(correctChapters({ projectId: scope.projectId, eraId: scope.eraId }, findings));
    const corrected = receipts.reduce((sum, row) => sum + row.corrected, 0);
    return withAudit({ corrected, left: findings.length - corrected, chapters: receipts.map(({ writingId, title, corrected: n }) => ({ writingId, title, corrected: n })) }, { projectId: scope.projectId, entityId: receipts[0]?.writingId ?? scope.projectId, kind: 'update', summary: `Corrected ${corrected} marks of the proof`, before: { __pressCorrections: receipts } });
  },

  async wh_book_export(args: ToolArgs) {
    const { manuscript } = await written(args), outputs = [...new Set(args.outputs as string[])], stem = sanitizeFilename(manuscript.project.title);
    const files: Record<string, unknown>[] = [];
    let pages: number | undefined;
    const keep = async (output: string, name: string, bytes: Uint8Array, more: Record<string, unknown> = {}) => {
      const kept = await window.electronAPI!.press!.keep(name, bytes);
      if (!kept.ok) throw new BridgeError('failed', kept.error);
      files.push({ output, path: kept.path, bytes: bytes.length, ...more });
    };
    for (const output of outputs) {
      if (output === 'epub') { await keep(output, `${stem}.epub`, new Uint8Array(await (await asBridge(buildEpub(manuscript))).arrayBuffer())); continue; }
      if (output === 'cover') {
        pages ??= (await asBridge(mustPress({ action: 'set', book: buildBook(manuscript), proofs: false }))).pages;
        const made = await asBridge(mustPress({ action: 'cover', book: buildBook(manuscript, 'print'), pages }));
        await keep(output, `${stem} - cover.pdf`, made.pdf, { mm: made.cover, pages });
        continue;
      }
      const made = await asBridge(mustPress({ action: 'set', book: buildBook(manuscript, output === 'print' ? 'print' : 'screen'), proofs: false }));
      pages = made.pages;
      await keep(output, output === 'print' ? `${stem} - print.pdf` : `${stem}.pdf`, made.pdf, { pages });
    }
    return { title: manuscript.project.title, files };
  },
};
