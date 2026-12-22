// The marks of the other language, set by rule once the words are settled:
// curly quotes at the right level, real dashes and ellipses, French spaces.
// The words are never touched.
import { baseOf, QUOTES } from './languages';
import type { DialogueStyle } from './types';

const LETTER = /[\p{L}\p{N}]/u;

/** One paragraph, given as its sentences: a quotation can open in one and close in another. */
export function setMarks(sentences: readonly string[], tag: string, style: DialogueStyle): string[] {
  const { open, close, innerOpen, innerClose } = QUOTES[style], curly = style === 'double' || style === 'single';
  const depth: string[] = [];
  const whole = sentences.join('\ue000');
  // Outer marks of the wrong kind, all through the paragraph: “…” where the house uses ‘…’.
  const swap = curly && new RegExp(`^[\\s*_]*${open === '‘' ? '“' : '‘(?=\\p{Lu}.*’[ ,.])'}`, 'u').test(whole) && !whole.includes(open === '‘' ? '‘' : '“');
  let out = '';
  const chars = [...whole];
  chars.forEach((char, i) => {
    const before = chars[i - 1] ?? ' ', after = chars[i + 1] ?? ' ';
    const starts = /[\s\ue000([{—–«“‘*]/.test(before) && !/[\s\ue000]/.test(after);
    if (char === '"' || (swap && (char === '“' || char === '”'))) {
      if (!curly && style !== 'dash' && style !== 'guillemets') { out += depth.length ? close : open; if (depth.length) depth.pop(); else depth.push(char); return; }
      const opening = char === '“' || (char === '"' && starts);
      if (opening) { out += depth.length ? innerOpen : open; depth.push(char); } else { depth.pop(); out += depth.length ? innerClose : close; }
      return;
    }
    if (char === "'" || char === '´' || char === '`') {
      if (LETTER.test(before) && LETTER.test(after)) { out += '’'; return; }
      if (starts && LETTER.test(after) && !/^(?:tis|twas|em|til|cause|bout|\d)/i.test(chars.slice(i + 1, i + 6).join(''))) { out += '‘'; return; }
      out += '’';
      return;
    }
    out += char;
  });
  let text = out.replace(/(?<![.\\])\.\.\.(?!\.)/g, '…').replace(/(\S?)\s?--\s?(?=\S)/g, (_, left: string) => `${left}—`).replace(/ {2,}/g, ' ').replace(/ +(?=[,.](?:\s|$|\ue000))/g, '');
  if (baseOf(tag) === 'fr') text = text.replace(/[ \u00a0\u202f]*([;!?])/g, '\u202f$1').replace(/(\p{L})[ \u00a0\u202f]*:(?=\s|$)/gu, '$1\u00a0:').replace(/«[ \u00a0\u202f]*/g, '«\u00a0').replace(/[ \u00a0\u202f]*»/g, '\u00a0»').replace(/([!?])\u202f(?=[!?])/g, '$1');
  return text.split('\ue000');
}
