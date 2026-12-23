/** The same care for quotes, dashes and spaces the printed page gets, for text that flows (EPUB). The words are never touched. */
const NB = '\u00a0', THIN = '\u202f';
const ABBREVIATIONS = /\b(Sr|Sra|Srta|Sres|Dr|Dra|Dña|D|Ud|Uds|Vd|Vds|Sto|Sta|Fr|núm|pág|págs|cap|caps|vol|art|fig|St|Mr|Mrs|Ms|No|pp|ch) ?\. (?=\S)/g;

export function typeset(input: string, lang: string, previous = ''): string {
  let s = input.replace(/(\S)--(?=\S)/g, '$1—');
  if (/["']/.test(s)) {
    const [open, close, inner, innerClose] = lang === 'en' ? ['“', '”', '‘', '’'] : ['«', '»', '“', '”'];
    let out = '', last = previous;
    const chars = [...s];
    chars.forEach((c, i) => {
      if (c === '"' || c === "'") {
        const next = chars[i + 1] ?? '', opening = (last === '' || /[\s\u00a0([¿¡«“‘—–]/.test(last)) && next !== '' && next !== ' ';
        c = c === '"' ? (opening ? open : close) : opening ? inner : (lang !== 'en' && out.lastIndexOf(inner) > out.lastIndexOf(innerClose) && !/\p{L}/u.test(next) ? innerClose : '’');
      }
      out += c; last = c;
    });
    s = out;
  }
  s = s.replace(/\.{3,}/g, '…').replace(/ {2,}/g, ' ');
  if (!previous) s = s.replace(/^\s*(?:—|–|--|-)\s*(?=\S)/, '—');
  s = s.replace(/--/g, '—').replace(ABBREVIATIONS, `$1.${NB}`);
  return s.replace(/(\d) ?(%|€|km|cm|mm|kg|°C|ºC)(?=\b|$|[ ,.;:)])/g, `$1${THIN}$2`).replace(/(\d) (m|g|h|l|s|min|años|euros|a\. C\.|d\. C\.)(?=\b|$|[ ,.;:)])/g, `$1${NB}$2`)
    .replace(/\b([Ss]iglos?) (?=[IVXLCDM]+\b)/g, `$1${NB}`);
}
