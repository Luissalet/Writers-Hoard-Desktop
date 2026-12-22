import type { ProseMark, ProseReview } from './useProse';

export interface ProseGroup { mark: ProseMark; more: number; active: boolean }
/** The marks of each paragraph, told by the one in hand or the first. */
export function groupMarks(prose: ProseReview): ProseGroup[] {
  const blocks = new Map<number, ProseMark[]>();
  for (const mark of prose.marks) blocks.set(mark.block, [...blocks.get(mark.block) ?? [], mark]);
  return [...blocks.values()].map(list => { const own = list.find(mark => mark.id === prose.active?.id); return { mark: own ?? list[0], more: list.length - 1, active: !!own }; });
}
