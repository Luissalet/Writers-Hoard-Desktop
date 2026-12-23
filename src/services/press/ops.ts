// Writes of the press: the settings of a book, and the corrections of a proof in the manuscript.
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { ensureSnapshot } from '@/engines/writings/snapshots';
import { chapterIdOf } from './book';
import type { ProofFinding } from '@/engines/writings/press/types';
import { eraWritingOperations } from '@/services/worldEras/writings';
import { normalizePress, type PressSettings, type PressShelf } from './settings';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export interface PressReceipt { manuscriptId: string; before?: PressSettings; after?: PressSettings }

export async function savePress(projectId: string, manuscriptId: string, change: (current: PressSettings | undefined) => unknown): Promise<PressReceipt> {
  const receipt = await db.transaction('rw', [db.projects], async (): Promise<PressReceipt> => {
    const project = await db.projects.get(projectId);
    if (!project) throw Error('The project no longer exists.');
    const before = project.press?.[manuscriptId], after = normalizePress(change(before));
    if (!same(before, after)) await db.projects.update(projectId, { press: { ...project.press, [manuscriptId]: after } satisfies PressShelf });
    return { manuscriptId, before, after };
  });
  if (!same(receipt.before, receipt.after)) notifyDataChanged({ source: 'other', projectId, table: 'projects', entityId: projectId });
  return receipt;
}

export async function undoPress(projectId: string, receipt: PressReceipt): Promise<void> {
  const project = await db.projects.get(projectId);
  if (!project || !same(project.press?.[receipt.manuscriptId], receipt.after)) throw Error('The book settings changed again since; undo the later change first.');
  const rest = Object.fromEntries(Object.entries(project.press ?? {}).filter(([id]) => id !== receipt.manuscriptId));
  await db.projects.update(projectId, { press: receipt.before ? { ...rest, [receipt.manuscriptId]: receipt.before } : Object.keys(rest).length ? rest : undefined });
  notifyDataChanged({ source: 'other', projectId, table: 'projects', entityId: projectId });
}

/** Put corrections of the proof into a chapter's HTML. Each is checked against the words it expects; the ones that moved are left. */
export function correctHtml(html: string, writingId: string, findings: readonly ProofFinding[]): { html: string; done: ProofFinding[] } {
  const document = new DOMParser().parseFromString(html, 'text/html'), done: ProofFinding[] = [];
  const reach = (address: string): Node | undefined => {
    let nodes: Node[] = [...document.body.childNodes], node: Node | undefined;
    for (const step of address.slice(writingId.length + 1).split('.')) { nodes = nodes.filter(n => n.nodeType === 1 || (n.textContent ?? '').trim()); node = nodes[Number(step)]; if (!node) return undefined; nodes = [...node.childNodes]; }
    return node;
  };
  const places = findings.filter(f => f.fix && f.block && chapterIdOf(f.block) === writingId).sort((a, b) => b.fix!.at - a.fix!.at);
  for (const finding of places) {
    const node = reach(finding.block!), { at, from, to } = finding.fix!;
    if (!node || (node.textContent ?? '').slice(at, at + from.length) !== from) continue;
    // The correction may cross a change of style: the new text goes where the old began.
    const walker = document.createTreeWalker(node, 4);
    let offset = 0, left = from.length, written = false;
    for (let text = walker.nextNode() as Text | null; text && left > 0; text = walker.nextNode() as Text | null) {
      const start = Math.max(0, at - offset), size = text.data.length;
      offset += size;
      if (start >= size) continue;
      const cut = written ? Math.min(left, size) : Math.min(left, size - start), begin = written ? 0 : start;
      text.data = text.data.slice(0, begin) + (written ? '' : to) + text.data.slice(begin + cut);
      written = true; left -= cut;
    }
    if (written) done.push(finding);
  }
  return { html: done.length ? document.body.innerHTML : html, done };
}

export interface CorrectionReceipt { writingId: string; title: string; before: string; after: string; corrected: number; eraId?: string }

/** Correct saved chapters. The text before is kept in each chapter's history. */
export async function correctChapters(scope: { projectId: string; eraId?: string }, findings: readonly ProofFinding[]): Promise<CorrectionReceipt[]> {
  const ops = eraWritingOperations(scope), out: CorrectionReceipt[] = [];
  for (const writingId of new Set(findings.flatMap(f => f.fix && f.block ? [chapterIdOf(f.block)] : []))) {
    const row = await ops.getWriting(writingId);
    if (!row || row.projectId !== scope.projectId || row.content.includes('data-wh-revision-')) continue;
    const { html, done } = correctHtml(row.content, writingId, findings);
    if (!done.length) continue;
    if (!scope.eraId) await ensureSnapshot({ id: row.id, projectId: row.projectId, title: row.title, content: row.content }, 'pre-ai');
    await ops.updateWriting(writingId, { content: html });
    out.push({ writingId, title: row.title, before: row.content, after: html, corrected: done.length, ...(scope.eraId ? { eraId: scope.eraId } : {}) });
    notifyDataChanged({ source: 'other', projectId: scope.projectId, table: 'writings', entityId: writingId });
  }
  return out;
}

export async function undoCorrections(projectId: string, receipts: readonly CorrectionReceipt[]): Promise<void> {
  for (const receipt of receipts) {
    const ops = eraWritingOperations({ projectId, eraId: receipt.eraId }), row = await ops.getWriting(receipt.writingId);
    if (!row || row.content !== receipt.after) throw Error(`«${receipt.title}» changed since; its text before the corrections is in the chapter's history.`);
  }
  for (const receipt of receipts) {
    await eraWritingOperations({ projectId, eraId: receipt.eraId }).updateWriting(receipt.writingId, { content: receipt.before });
    notifyDataChanged({ source: 'other', projectId, table: 'writings', entityId: receipt.writingId });
  }
}
