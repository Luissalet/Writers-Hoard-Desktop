/** Says where the paper is cut: `TrimBox` and `BleedBox` on every page, added as an update at the end of the file. */
export function pageBoxes(pdf: Uint8Array, slugMm: number, bleedMm: number): Uint8Array {
  const text = Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength).toString('latin1'), k = 72 / 25.4;
  const start = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(text), trailer = text.lastIndexOf('trailer');
  if (!start || trailer < 0) return pdf;
  let tail = '\n';
  const entries: [number, number][] = [];
  for (const m of text.matchAll(/(?:^|[\r\n])(\d+) 0 obj\s*<<(\s*\/Type\s*\/Page\b(?!s)[\s\S]*?)>>\s*endobj/g)) {
    const box = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(m[2]);
    if (!box || m[2].includes('/TrimBox')) continue;
    const rect = (d: number): string => `[${[d, d, Number(box[3]) - d, Number(box[4]) - d].map(v => v.toFixed(4)).join(' ')}]`;
    entries.push([Number(m[1]), text.length + tail.length]);
    tail += `${m[1]} 0 obj\n<<${m[2]}/TrimBox${rect(slugMm * k)}/BleedBox${rect((slugMm - bleedMm) * k)}>>\nendobj\n`;
  }
  if (!entries.length) return pdf;
  const at = text.length + tail.length, head = text.slice(trailer, start.index).trim();
  tail += `xref\n${entries.map(([n, offset]) => `${n} 1\n${String(offset).padStart(10, '0')} 00000 n\r\n`).join('')}`;
  tail += `${head.slice(0, head.lastIndexOf('>>'))}/Prev ${start[1]}>>\nstartxref\n${at}\n%%EOF\n`;
  return Buffer.concat([pdf, Buffer.from(tail, 'latin1')]);
}
