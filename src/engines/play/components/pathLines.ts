import type { PlayPage } from '../types';

interface Line { page: PlayPage; depth: number }
/** The tree of pages as an indented list: the way being read stays on the left, the others hang from where they parted. */
export function pathLines(pages: readonly PlayPage[], trail: readonly PlayPage[]): Line[] {
  const children = new Map<string | null, PlayPage[]>();
  for (const page of pages) children.set(page.parent, [...(children.get(page.parent) ?? []), page]);
  const own = new Set(trail.map((page) => page.id));
  const out: Line[] = [];
  const walk = (page: PlayPage, depth: number): void => {
    let now: PlayPage | undefined = page;
    while (now) {
      out.push({ page: now, depth });
      const next: PlayPage[] = [...(children.get(now.id) ?? [])].sort((x, y) => x.at - y.at);
      const main: PlayPage | undefined = next.find((row) => own.has(row.id)) ?? next[next.length - 1];
      for (const other of next) if (other !== main) walk(other, depth + 1);
      now = main;
    }
  };
  const roots = [...(children.get(null) ?? [])].sort((x, y) => Number(own.has(y.id)) - Number(own.has(x.id)) || x.at - y.at);
  for (const root of roots) walk(root, own.has(root.id) || roots.length === 1 ? 0 : 1);
  return out;
}
