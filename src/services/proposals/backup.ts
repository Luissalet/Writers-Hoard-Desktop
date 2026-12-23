// What other apps propose and nobody has decided yet travels with its book in a backup, although it lives in
// `proposals.db`, outside this library. Only the desktop has them; a backup made without any simply brings none.

import Dexie from 'dexie';
import { db } from '@/db';
import { readJson, registerBackupStrategy, type ImportContext } from '@/engines/_shared/backupRegistry';
import type { ProposalCopy } from './protocol';
import { proposalPort } from './store';

interface Portable { v: 1; proposals: ProposalCopy[] }
const pathOf = (projectDir: string) => `${projectDir}/proposals/waiting.json`;
const idOf = (uri: unknown): string => { const found = /^hoard:\/\/writer\/[^/]+\/([^/?#]+)$/.exec(String(uri)); try { return found ? decodeURIComponent(found[1]) : ''; } catch { return ''; } };

/** The chapters, cards and games of a project: what a proposal can be about. */
async function thingsOf(projectId: string): Promise<Set<unknown>> {
  return new Set((await Promise.all([db.writings, db.codexEntries, db.playGames].map(table => table.where('projectId').equals(projectId).primaryKeys()))).flat());
}
const about = (copy: ProposalCopy, things: ReadonlySet<unknown>): boolean => things.has(idOf(copy.proposal?.uri)) && Array.isArray(copy.changes) && copy.changes.every(change => things.has(idOf(change?.uri)));

export async function exportProposals(projectId: string): Promise<Portable | null> {
  const answer = await proposalPort()?.call({ op: 'copy' }) as { ok: boolean; error?: string; copies?: ProposalCopy[] } | undefined;
  if (!answer) return null;
  if (!answer.ok) throw new Error(answer.error || 'The proposals could not be read.');
  if (!answer.copies?.length) return null;
  const things = await thingsOf(projectId), proposals = answer.copies.filter(copy => about(copy, things));
  return proposals.length ? { v: 1, proposals } : null;
}

/** Only what is about this project gets in, whatever the file says. */
export async function importProposals(projectId: string, raw: unknown): Promise<void> {
  const data = raw as Partial<Portable> | null, port = proposalPort();
  if (!port || !data || data.v !== 1 || !Array.isArray(data.proposals)) return;
  const things = await thingsOf(projectId), copies = data.proposals.filter(copy => copy && about(copy, things));
  if (!copies.length) return;
  const answer = await port.call({ op: 'bring', copies }) as { ok: boolean; error?: string };
  if (!answer.ok) throw new Error(answer.error || 'The proposals could not be put back.');
}

registerBackupStrategy({
  engineId: 'proposals',
  tables: [],
  exportProject: async ({ zip, projectId, projectDir }) => {
    // A store that cannot be read must not cost anybody the backup of the book.
    const data = await exportProposals(projectId).catch(error => { console.warn('[proposals] they are not in this backup', error); return null; });
    if (data) zip.file(pathOf(projectDir), JSON.stringify(data));
  },
  inspectImport: async () => [],
  importProject: async ({ zip, projectId, projectDir }: ImportContext) => {
    const data = await readJson<Portable>(zip, pathOf(projectDir));
    if (!data) return;
    const write = () => Dexie.ignoreTransaction(() => { void importProposals(projectId, data).catch(error => console.warn('[proposals] the ones in this backup could not be put back', error)); });
    // They are about chapters and cards: they go in once those are safely in.
    let transaction = Dexie.currentTransaction;
    if (!transaction) { write(); return; }
    while (transaction.parent) transaction = transaction.parent;
    transaction.on('complete', write);
  },
});
