// The outline as a tree: how it reads, and what changes when a line goes in,
// comes out, is put under another or is dragged over a neighbour.
import { db } from '@/db';
import { levelsInside, orderMoved, orderWithNew, readingOrder, stepIn, stepOut, stepUnder, type BeatRow } from '@/engines/outline/tree';
import { getBeats } from '@/engines/outline/operations';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import type { Project } from '@/types';

const assert: (value: unknown, message: string) => asserts value = (value, message) => { if (!value) throw new Error(message); };
const same = (got: unknown, want: unknown, message: string) => assert(JSON.stringify(got) === JSON.stringify(want), `${message}: ${JSON.stringify(got)}`);
const beat = (id: string, order: number, level: BeatRow['level'], parentId?: string): BeatRow => ({ id, order, level, parentId });
const read = (beats: readonly BeatRow[], folded?: ReadonlySet<string>) => readingOrder(beats, folded).map(row => '-'.repeat(row.depth) + row.beat.id).join(' ');
/** The plan once a step has been written down, the way the screen writes it. */
const apply = (beats: readonly BeatRow[], step: ReturnType<typeof stepIn>): BeatRow[] => {
  assert(step, 'there is a step to take');
  return beats.map(row => ({ ...row, ...step.moves.find(move => move.id === row.id)?.changes, order: step.order.indexOf(row.id) }));
};

export function testOutlineTree(): string[] {
  const out: string[] = [];
  const plan = [beat('A', 0, 'act'), beat('a1', 1, 'chapter', 'A'), beat('a1x', 2, 'scene', 'a1'), beat('a2', 3, 'chapter', 'A'), beat('B', 4, 'act'), beat('b1', 5, 'chapter', 'B')];
  same(read(plan), 'A -a1 --a1x -a2 B -b1', 'reads from top to bottom');
  same(read(plan, new Set(['a1', 'B'])), 'A -a1 -a2 B', 'what hangs from a folded line is not read');
  same(read([beat('x', 0, 'beat', 'gone'), beat('y', 1, 'beat', 'z'), beat('z', 2, 'beat', 'y')]), 'x y z', 'a line whose parent is gone, or two that hang from each other, are still in the plan');
  out.push('The plan reads in order, folds, and never loses a line that hangs from nothing');

  same(orderWithNew(plan, 'A', 'n', true), ['A', 'n', 'a1', 'a1x', 'a2', 'B', 'b1'], 'inside: the first of its children');
  same(orderWithNew(plan, 'a1', 'n', false), ['A', 'a1', 'a1x', 'n', 'a2', 'B', 'b1'], 'beside: after all that hangs from it');
  same(orderWithNew(plan, 'b1', 'n', false).at(-1), 'n', 'at the very end');
  out.push('A new line goes right under the one it was opened from, inside it or beside it');

  let next = apply(plan, stepIn(plan, 'a2'));
  same(read(next), 'A -a1 --a1x --a2 B -b1', 'one step in hangs from the line above of its own group, after what hangs there');
  assert(next.find(row => row.id === 'a2')!.level === 'scene' && stepIn(plan, 'a1') === null, 'its level follows, and the first of a group has nowhere to go in');
  next = apply(next, stepOut(next, 'a2'));
  same(read(next), 'A -a1 --a1x -a2 B -b1', 'one step out goes back beside what it hung from');
  next = apply(plan, stepOut(plan, 'a1'));
  same(read(next), 'A -a2 a1 -a1x B -b1', 'out with all that hangs from it, right after its parent');
  same([next.find(row => row.id === 'a1')!.level, next.find(row => row.id === 'a1x')!.level], ['act', 'chapter'], 'the levels under it move with it');
  assert(stepOut(plan, 'A') === null, 'the top is the top');
  const flat = [beat('p', 0, 'beat'), beat('q', 1, 'beat'), beat('r', 2, 'beat')];
  next = apply(flat, stepIn(flat, 'q'));
  same(next.map(row => row.level), ['act', 'chapter', 'beat'], 'a plain line something is hung from becomes a part');
  same(levelsInside(plan, 'a1x'), { own: 'scene', inside: 'beat' }, 'the last level goes no deeper');
  out.push('Tab and Shift+Tab move a line with all that hangs from it, and its level says where it stands');

  const under = (id: string, parent?: string, place?: number) => { const step = stepUnder(plan, id, parent, place); assert(step && step !== 'loop', `${id} can go there`); return apply(plan, step); };
  same(read(under('a1', 'B')), 'A -a2 B -b1 -a1 --a1x', 'under another part, the last one there');
  same(read(under('a1', 'B', 0)), 'A -a2 B -a1 --a1x -b1', 'or in the place that is asked for');
  same(read(under('a1', 'A', 1)), 'A -a2 -a1 --a1x B -b1', 'or after its own neighbour');
  same(read(under('b1', undefined, 0)), 'b1 A -a1 --a1x -a2 B', 'or at the top');
  assert(under('b1', undefined, 0).find(row => row.id === 'b1')!.level === 'act' && stepUnder(plan, 'A', 'a1x') === 'loop' && stepUnder(plan, 'A', 'A') === 'loop' && stepUnder(plan, 'A', 'nobody') === null, 'its level follows, and nothing hangs from itself');
  out.push('A line goes under any other with all that hangs from it, never under itself');

  same(read(plan.map(row => ({ ...row, order: orderMoved(plan, 'B', 'A')!.indexOf(row.id) }))), 'B -b1 A -a1 --a1x -a2', 'a part goes over another with its chapters');
  same(orderMoved(plan, 'A', 'b1')?.[0], 'B', 'dropped on a line inside a neighbour, the neighbour counts');
  assert(orderMoved(plan, 'a1', 'b1') === null && orderMoved(plan, 'A', 'A') === null, 'dragging does not change what a line hangs from');
  out.push('Dragging takes a line and all under it past its neighbours, and never changes what it hangs from');
  return out;
}

/** The same move, asked for by an agent, and taken back. */
export async function testOutlineMoveBridge(): Promise<string[]> {
  const P = `outline-move-${Date.now()}`, O = `${P}-o`;
  const reads = async () => read(await getBeats(O));
  try {
    await db.projects.put({ id: P, title: 'Plan', description: '', mode: 'custom', type: 'standalone', color: '#888888', status: 'draft', enabledEngines: ['outline'], createdAt: 1, updatedAt: 1 } satisfies Project);
    await db.outlines.put({ id: O, projectId: P, title: 'Plan', createdAt: 1, updatedAt: 1 } as never);
    for (const [id, order, level, parentId] of [['A', 0, 'act'], ['a1', 1, 'chapter', 'A'], ['a1x', 1, 'scene', 'a1'], ['B', 7, 'act']] as const) await db.outlineBeats.put({ id: id as string, outlineId: O, projectId: P, title: id, description: '', order, level, parentId, status: 'empty', createdAt: 1, updatedAt: 1 } as never);
    const moved = await runBridgeTool('wh_move_beat', { projectId: P, id: 'a1', parentId: 'B' });
    assert(moved.ok, `The bridge moves it: ${JSON.stringify(moved).slice(0, 200)}`);
    same(await reads(), 'A B -a1 --a1x', 'under B with its scene');
    const loop = await runBridgeTool('wh_move_beat', { projectId: P, id: 'B', parentId: 'a1x' });
    assert(!loop.ok && /hang from itself/.test(loop.error ?? '') && await reads() === 'A B -a1 --a1x', 'It says why it cannot go there, and nothing moves');
    const first = await runBridgeTool('wh_move_beat', { projectId: P, id: 'B', position: 1 });
    assert(first.ok && await reads() === 'B -a1 --a1x A', `First of its own: ${await reads()}`);
    const { __audit: receipt } = moved.result as { __audit: { entityId: string; before: unknown } }, last = (first.result as { __audit: { entityId: string; before: unknown } }).__audit;
    for (const one of [last, receipt]) { const back = await runBridgeTool('__undo', { entry: { tool: 'wh_move_beat', kind: 'update', entityId: one.entityId, projectId: P, before: JSON.parse(JSON.stringify(one.before)), summary: 'move' } }); assert(back.ok, `It is taken back: ${JSON.stringify(back).slice(0, 200)}`); }
    same([await reads(), (await db.outlineBeats.get('a1'))?.parentId], ['A -a1 --a1x B', 'A'], 'taken back, each line is where it was');
  } finally { await db.outlineBeats.where('outlineId').equals(O).delete(); await db.outlines.delete(O); await db.projects.delete(P); }
  return ['An agent moves a line with all that hangs from it, is told when it cannot, and the move is taken back whole'];
}
