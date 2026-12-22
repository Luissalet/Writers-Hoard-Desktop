/** The first whole JSON object in an answer, fenced or not. */
export function looseJson(text: string): unknown {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  try { return JSON.parse(clean); } catch { /* look for it inside */ }
  for (let at = clean.indexOf('{'); at >= 0; at = clean.indexOf('{', at + 1)) {
    let depth = 0, quoted = false;
    for (let to = at; to < clean.length; to += 1) {
      const char = clean[to];
      if (quoted) { if (char === '\\') to += 1; else if (char === '"') quoted = false; continue; }
      if (char === '"') quoted = true;
      else if (char === '{') depth += 1;
      else if (char === '}' && (depth -= 1) === 0) { try { return JSON.parse(clean.slice(at, to + 1)); } catch { break; } }
    }
  }
  return undefined;
}
