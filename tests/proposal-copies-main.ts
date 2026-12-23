// The proposals still to be decided, out of one store and into another, with the family's own engine at both ends.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
// @ts-expect-error Upstream ships pure JavaScript without TypeScript declarations.
import { createProposals } from '../electron/vendor/hoard-commons/fam-proposals.js';
import { bringProposals, waitingProposals } from '../electron/aibridge/proposalCopies';

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }
type Json = Record<string, unknown>;

export async function testProposalCopies(): Promise<string[]> {
  const folders = [0, 1].map(() => mkdtempSync(path.join(tmpdir(), 'wh-copies-')));
  const page = () => ({ title: 'Las siete', text: 'Nieves contó las siete piedras del muro antes de entrar.\n\nEn la cocina olía a pan.' });
  const shelves = [{ uno: page(), dos: page() }, { uno: page(), dos: page() }] as Array<Record<string, Json>>;
  const engines = folders.map((dataDir, i) => {
    const made = createProposals({ app: 'writer', dataDir, emit: () => {} }) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    made.kind('writing', { load: async (id: string) => shelves[i][id], apply: async (ref: { id: string; path: string }, value: unknown) => { shelves[i][ref.id] = { ...shelves[i][ref.id], [ref.path]: value }; } });
    return made;
  });
  const [here, there] = engines, uno = 'hoard://writer/writing/uno', dos = 'hoard://writer/writing/dos';
  const known = { thing: (uri: string) => uri === uno || uri === dos, tool: (name: string) => name === 'wh_move_chapter' };
  try {
    const open = async (uri: string, changes: Json[]) => { const { id } = await here.open(uri, 'Revisar', { agent: 'corrector' }); await here.add(id, changes); await here.ready(id, 'Dos cosas'); return id as string; };
    const half = await open(uno, [{ path: 'title', after: 'Las ocho', reason: 'Son ocho' }, { path: 'text', after: String(page().text).replace('siete', 'ocho'), reason: 'Son ocho en el muro' }]);
    const whole = await open(dos, [{ path: 'title', after: 'Otro', reason: 'Prueba' }]), decided = await open(dos, [{ path: 'title', after: 'Nunca', reason: 'Prueba' }]);
    await here.decide(half, { keep: [`${half}-1`] }); await here.decide(decided, { discard: 'all' });
    const copies = JSON.parse(JSON.stringify(waitingProposals(here.db)));
    assert(copies.map((copy: { proposal: Json }) => copy.proposal.id).sort().join() === [half, whole].sort().join(), 'Only what is still to be decided is copied');

    shelves[1].uno.title = 'Las ocho';
    assert(bringProposals(there.db, copies, known).length === 2, 'Both come back');
    const [back] = (await there.list({ uri: uno, check: true })).proposals, seen = await there.get(back.id);
    assert(back.id === half && back.agent === 'corrector' && back.counts.pending === 1 && back.counts.kept === 1 && back.counts.stale === 0, `As it was: ${JSON.stringify(back)}`);
    assert(seen.changes[1].reason === 'Son ocho en el muro' && seen.changes[1].anchor, 'With its reason and its place in the text');
    await there.decide(half, { keep: 'all' });
    assert(String(shelves[1].uno.text).startsWith('Nieves contó las ocho piedras'), `And it can be kept: ${shelves[1].uno.text}`);
    assert(bringProposals(there.db, copies, known).length === 2 && (await there.get(half)).counts.stale === 1, 'Brought again, it is as in the copy, and what is already in the text is not proposed as new');

    const twist = (change: (copy: { proposal: Json; changes: Json[] }) => void) => { const copy = structuredClone(copies.find((one: { proposal: Json }) => one.proposal.id === whole)); change(copy); return bringProposals(there.db, [copy], known).length; };
    assert(twist(() => {}) === 1, 'The untouched one gets in');
    assert(twist(copy => { copy.proposal.id = '../x'; }) === 0 && twist(copy => { copy.changes[0].uri = 'hoard://writer/writing/otro'; }) === 0 && twist(copy => { copy.changes[0].after = '{'; }) === 0
      && twist(copy => { Object.assign(copy.changes[0], { op: 'call', tool: 'rm' }); }) === 0 && twist(copy => { copy.changes[0].n = 2; }) === 0 && bringProposals(there.db, [null, 3, {}], known).length === 0, 'What does not fit stays out');
    return ['The proposals still to be decided go into a copy and come back with their reasons, their places and what had been decided of them', 'What a file brings about other things, with other tools or badly made stays out'];
  } finally { for (const engine of engines) engine.close(); for (const folder of folders) rmSync(folder, { recursive: true, force: true }); }
}
