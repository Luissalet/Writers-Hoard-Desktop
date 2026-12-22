// ============================================================================
// Genealogy tree SVG view (W3) — pure string renderer, no DOM, no I/O, no
// mutation.
//
// renderTreeSvg(characters, links, opts) produces a standalone SVG string
// from the validated genealogy model:
//
//   - one <g data-id="..."> per character, holding a <rect> and a <text>
//     with the escaped name;
//   - one <line> per link: parent kinds get an arrow (marker-end) pointing
//     from parent to child, partner gets a dashed line without arrow;
//   - edge class carries the kind (edge biological_parent, edge adoptive_parent,
//     edge guardian, edge partner) so the view can style them;
//   - a link label (if any) is rendered as a small <text> at the edge midpoint;
//   - coordinates come from layoutGenealogyTree (row/col mapped to pixels via
//     cellW/cellH), so the SVG matches the pure layout exactly.
// ============================================================================

import type { GenealogyLink } from './validate.ts';
import { buildGenealogyTree } from './tree.ts';
import { layoutGenealogyTree } from './layout.ts';

/** Escape the five XML-significant characters for text content and attributes. */
function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export interface TreeSvgOptions {
  /** Horizontal cell size in SVG units (by default, the widest box and a gap). */
  cellW?: number;
  /** Vertical cell size in SVG units (default 60). */
  cellH?: number;
}

const NODE_H = 34;
/** Room for the longest name at 13px, within reason; longer ones end in an ellipsis. */
const LONGEST = 30;
const short = (name: string): string => { const letters = [...name]; return letters.length > LONGEST ? `${letters.slice(0, LONGEST - 1).join('')}…` : name; };
const nodeWidth = (names: readonly string[]): number => Math.max(100, ...names.map((name) => Math.ceil([...short(name)].length * 7.6) + 24));

export function renderTreeSvg(
  characters: ReadonlyArray<{ id: string; name: string }>,
  links: readonly GenealogyLink[],
  opts: TreeSvgOptions = {},
): string {
  const boxW = nodeWidth(characters.map((c) => c.name));
  const cellW = opts.cellW ?? boxW + 20;
  const cellH = opts.cellH ?? 60;

  const layout = layoutGenealogyTree(
    buildGenealogyTree(
      characters.map((c) => ({ id: c.id, name: c.name })),
      [...links],
    ),
  );

  const pos = (id: string): { x: number; y: number } => {
    const p = layout.positions.get(id);
    const col = p?.col ?? 0;
    const row = p?.row ?? 0;
    return { x: col * cellW, y: row * cellH };
  };

  const parts: string[] = [];
  const width = Math.max(1, layout.colCount) * cellW;
  const height = Math.max(1, layout.rowCount) * cellH;
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${width + 2} ${height + 2}" width="${width + 2}" height="${height + 2}">`,
  );
  parts.push(
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>`,
  );

  // Edges first so nodes paint over them.
  for (const link of links) {
    const a = pos(link.from);
    const b = pos(link.to);
    // From edge to edge, so that the arrow is seen: down to the next row, or across the same one.
    const down = Math.sign(b.y - a.y), across = down ? 0 : Math.sign(b.x - a.x);
    const x1 = a.x + boxW / 2 + (across * boxW) / 2;
    const y1 = a.y + NODE_H / 2 + (down * NODE_H) / 2;
    const x2 = b.x + boxW / 2 - (across * boxW) / 2;
    const y2 = b.y + NODE_H / 2 - (down * NODE_H) / 2;
    const isPartner = link.kind === 'partner';
    const arrow = isPartner ? '' : ' marker-end="url(#arrow)"';
    const dash = isPartner ? ' stroke-dasharray="4 3"' : '';
    parts.push(
      `<line class="edge ${esc(link.kind)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${dash}${arrow}/>`,
    );
    if (link.label) {
      parts.push(
        `<text class="edge-label" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 4}" text-anchor="middle">${esc(link.label)}</text>`,
      );
    }
  }

  for (const c of characters) {
    const p = pos(c.id);
    parts.push(
      `<g data-id="${esc(c.id)}"><rect x="${p.x}" y="${p.y}" width="${boxW}" height="${NODE_H}" rx="4"/><title>${esc(c.name)}</title><text x="${p.x + boxW / 2}" y="${p.y + NODE_H / 2 + 4}" text-anchor="middle">${esc(short(c.name))}</text></g>`,
    );
  }

  parts.push('</svg>');
  return parts.join('\n');
}
