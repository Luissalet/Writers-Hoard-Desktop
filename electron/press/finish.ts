import { inflateSync } from 'node:zlib';

/** Letters a reader can find: the sign that keeps a dash with its word has a glyph of its own neighbour, and must not be read with it. */
function searchable(map: string): string {
  return map.replace(/<((?:[0-9A-Fa-f]{4}){2,})>/g, (whole, codes: string) => { const kept = codes.match(/.{4}/g)!.filter(code => code !== '2060'); return kept.length ? `<${kept.join('')}>` : whole; });
}

/**
 * The last touches to a file, added as an update at its end: on every page, where
 * the paper is cut (`TrimBox` and `BleedBox`, when there are marks), and in every
 * font, the letters as they are searched and copied.
 */
export function finishPdf(pdf: Uint8Array, slugMm: number, bleedMm: number): Uint8Array {
  const file = Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength), text = file.toString('latin1'), k = 72 / 25.4;
  const start = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(text), trailer = text.lastIndexOf('trailer');
  if (!start || trailer < 0) return pdf;
  let tail = '\n';
  const entries: [number, number][] = [];
  const update = (number: number, body: string): void => { entries.push([number, text.length + tail.length]); tail += `${number} 0 obj\n${body}\nendobj\n`; };
  if (slugMm) for (const m of text.matchAll(/(?:^|[\r\n])(\d+) 0 obj\s*<<(\s*\/Type\s*\/Page\b(?!s)[\s\S]*?)>>\s*endobj/g)) {
    const box = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(m[2]);
    if (!box || m[2].includes('/TrimBox')) continue;
    const rect = (d: number): string => `[${[d, d, Number(box[3]) - d, Number(box[4]) - d].map(v => v.toFixed(4)).join(' ')}]`;
    update(Number(m[1]), `<<${m[2]}/TrimBox${rect(slugMm * k)}/BleedBox${rect((slugMm - bleedMm) * k)}>>`);
  }
  for (const number of new Set([...text.matchAll(/\/ToUnicode\s+(\d+) 0 R/g)].map(m => Number(m[1])))) {
    const found = new RegExp(`(?:^|[\\r\\n])${number} 0 obj\\s*<<([\\s\\S]*?)>>\\s*stream\\r?\\n`).exec(text), length = found && /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(found[1]);
    if (!found || !length) continue;
    const from = found.index + found[0].length, bytes = file.subarray(from, from + Number(length[1]));
    let map: string;
    try { map = (found[1].includes('/FlateDecode') ? inflateSync(bytes) : bytes).toString('latin1'); } catch { continue; }
    const clean = searchable(map);
    if (clean !== map) update(number, `<</Length ${clean.length}>>\nstream\n${clean}\nendstream`);
  }
  if (!entries.length) return pdf;
  const at = text.length + tail.length, head = text.slice(trailer, start.index).trim();
  tail += `xref\n${entries.map(([n, offset]) => `${n} 1\n${String(offset).padStart(10, '0')} 00000 n\r\n`).join('')}`;
  tail += `${head.slice(0, head.lastIndexOf('>>'))}/Prev ${start[1]}>>\nstartxref\n${at}\n%%EOF\n`;
  return Buffer.concat([file, Buffer.from(tail, 'latin1')]);
}
