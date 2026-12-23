// The proposals nobody has decided yet, taken out of `proposals.db` for a backup and put back from one.
// Their rows travel as they are, so each change keeps its place in the text, its reason and what it depends on.
// The window says which things belong to the project (src/services/proposals/backup.ts).

import type { ProposalCopy } from '@/services/proposals/protocol';

type Row = Record<string, unknown>;
interface Rows { all: (sql: string, ...values: unknown[]) => Row[]; run: (sql: string, ...values: unknown[]) => unknown; tx: <T>(work: () => T) => T }

const MOST = 2000, LONGEST = 8_000_000;
const WAITING = `status IN ('open','ready') AND id IN (SELECT proposal_id FROM changes WHERE status IN ('pending','stale'))`;
// Name, whether it is text that may be missing, and what it is without it.
const PROPOSAL = { id: '', uri: '', title: '', revision: '', request: '', summary: '', agent: '', status: 'ready', url: '', created_ts: 0, updated_ts: 0, ready_ts: null } as const;
const CHANGE = { id: '', proposal_id: '', n: 0, uri: '', op: '', path: '', label: '', anchor: null, before: null, after: null, position: null, reason: '', depends_on: '[]', status: 'pending', stale_reason: null, current: null, tool: null, arguments: null, applied: null, decided_ts: null, decided_by: null, created_ts: 0, corrected: null, why: '' } as const;
const JSON_COLUMNS = new Set(['anchor', 'before', 'after', 'position', 'depends_on', 'current', 'arguments', 'applied', 'corrected']);

export function waitingProposals(db: Rows): ProposalCopy[] {
  return db.all(`SELECT ${Object.keys(PROPOSAL).join(', ')} FROM proposals WHERE uri <> '' AND ${WAITING} ORDER BY created_ts`).map(proposal => ({
    proposal, changes: db.all(`SELECT ${Object.keys(CHANGE).join(', ')} FROM changes WHERE proposal_id = ? ORDER BY n`, proposal.id),
  }));
}

/** A row with the columns of the table and nothing else, or null when a value is not what that column holds. */
function clean(raw: unknown, columns: Readonly<Record<string, unknown>>): Row | null {
  if (!raw || typeof raw !== 'object') return null;
  const row: Row = {};
  for (const [name, empty] of Object.entries(columns)) {
    const value = (raw as Row)[name] ?? empty;
    if (value === null) { row[name] = null; continue; }
    const number = name === 'n' || name.endsWith('_ts');
    if (number ? !Number.isFinite(value) : typeof value !== 'string' || value.length > LONGEST) return null;
    if (JSON_COLUMNS.has(name)) try { JSON.parse(value as string); } catch { return null; }
    row[name] = value;
  }
  return row;
}

/** Puts them back as they were when the copy was made. What does not fit is left out; how many came in. */
export function bringProposals(db: Rows, copies: readonly unknown[], known: { thing: (uri: string) => boolean; tool: (name: string) => boolean }): string[] {
  const back: string[] = [];
  for (const copy of copies.slice(0, MOST)) {
    const { proposal: said, changes: list } = (copy ?? {}) as Partial<ProposalCopy>;
    const proposal = clean(said, PROPOSAL), changes = Array.isArray(list) && list.length <= MOST ? list.map(row => clean(row, CHANGE)) : [];
    if (!proposal || !/^[0-9A-Z]{26}$/.test(String(proposal.id)) || !known.thing(String(proposal.uri)) || !changes.length) continue;
    const numbers = new Set<unknown>();
    const fine = changes.every(change => {
      if (!change || numbers.has(change.n) || change.proposal_id !== proposal.id || change.id !== `${String(proposal.id)}-${String(change.n)}` || !known.thing(String(change.uri))) return false;
      numbers.add(change.n);
      if (!['pending', 'stale', 'kept', 'discarded'].includes(String(change.status)) || !['set', 'insert', 'delete', 'call'].includes(String(change.op))) return false;
      if (change.op === 'call' && !known.tool(String(change.tool))) return false;
      // A call already made is not made again, nor undone, from a file.
      if (change.op === 'call' || change.status === 'pending' || change.status === 'stale') change.applied = null;
      return true;
    });
    if (!fine || !changes.some(change => change!.status === 'pending' || change!.status === 'stale')) continue;
    // Whoever was still writing it when the copy was made is not coming back.
    proposal.status = 'ready'; proposal.ready_ts ??= proposal.updated_ts; proposal.url = `/#/open?uri=${encodeURIComponent(String(proposal.uri))}`;
    const put = (table: string, row: Row) => db.run(`INSERT INTO ${table}(${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, ...Object.values(row));
    db.tx(() => {
      for (const [table, column] of [['decisions', 'proposal_id'], ['changes', 'proposal_id'], ['proposals', 'id']]) db.run(`DELETE FROM ${table} WHERE ${column} = ?`, proposal.id);
      put('proposals', proposal);
      for (const change of changes) put('changes', change!);
    });
    back.push(String(proposal.uri));
  }
  return back;
}
