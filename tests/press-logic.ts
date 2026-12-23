// The press on a novel of its own: what comes out is read back from the PDF.
import { inflateSync, constants } from 'node:zlib';
import JSZip from 'jszip';
import { PressPdf } from '../electron/press/pdfLines';
import { proofParagraph } from '../electron/press/proofs';
import { PressRuntime } from '../electron/press/runtime';
import type { PressRequest, PressResult } from '../electron/press/protocol';
import { epubFiles } from '../src/engines/writings/press/epub';
import type { BookBlock, BookGeometry, PressBook } from '../src/engines/writings/press/types';
import { typeset } from '../src/engines/writings/press/typeset';
import { proofWords } from '../src/engines/writings/press/wording';

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }
const equal = (a: unknown, b: unknown, message: string): void => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

const SENTENCES = ['El agua tenía ese color de estaño que anuncia temporal', 'Nadie en el pueblo recordaba quién había puesto allí la campana', 'La torre olía a salitre, a petróleo viejo y a gato', 'De la escalera faltaban cuatro peldaños, siempre los mismos',
  'Las gaviotas se habían quedado con la linterna', 'Era una casa hecha para que se oyera el mar desde cualquier cuarto', 'En los papeles del archivo el faro constaba como desmantelado', 'Se acostumbró a dormir con la ventana abierta, incomprensiblemente tranquila',
  'La carretera terminaba en una barandilla oxidada y, más allá, en nada', 'El inventario ocupaba diecinueve páginas y no mencionaba las lentes', 'La respuesta tardó en llegar lo que tarda en hervir un cazo de leche', 'Dijeron que había sido el viento, porque al viento no se le pueden pedir cuentas'];
const TALK = ['—¿Vas a ir? —preguntó Tomás desde la puerta.', '—No lo sé.', '—Eso es que sí —dijo él, y se puso a fregar una taza que ya estaba limpia—. Cuando no vas a ir a un sitio lo sabes enseguida.', '—Aquí no hay nada que ver —dijo el hombre del bar—. Lo que había se lo llevaron.'];
let seed = 11;
const random = (n: number): number => { seed = (seed * 16807) % 2147483647; return seed % n; };
function novel(chapters: number, blocks: number): PressBook {
  return {
    v: 1, title: 'La luz de la punta', author: 'A. Prueba', lang: 'es', design: 'aldina', colophon: true, imprint: { publisher: 'Editorial de Prueba', isbn: '978-84-376-0494-7', copyright: '© A. Prueba' },
    chapters: Array.from({ length: chapters }, (_, c) => ({
      id: `w${c}`, kind: 'chapter' as const, number: c + 1, title: `Capítulo de prueba ${c + 1}`,
      blocks: Array.from({ length: blocks + random(9) }, (_x, i): BookBlock => ({ t: 'p', id: `w${c}:${i}`, c: random(3) ? Array.from({ length: 1 + random(6) }, () => `${SENTENCES[random(SENTENCES.length)]}.`).join(' ') : TALK[random(TALK.length)] })),
    })),
  };
}
const inflate = (bytes: Uint8Array): Uint8Array => inflateSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH });

export async function runPressTests(paths: { templates: string; worker: string }): Promise<string[]> {
  const done: string[] = [], runtime = new PressRuntime(paths.templates, paths.worker);
  const run = async (request: PressRequest): Promise<PressResult> => { const answer = await runtime.request(request); if (!answer.ok) throw Error(answer.error); return answer; };
  try {
    const book = novel(8, 60);
    const set = await run({ action: 'set', book });
    const places = set.info!.places;
    equal(places.filter(([, kind]) => kind === 'p').length, book.chapters.reduce((n, c) => n + c.blocks.length, 0), 'every paragraph has a place');
    for (const [, , page] of places.filter(([, kind]) => kind === 'chapter')) assert(page % 2 === 1, 'chapters open on a right-hand page');
    done.push(`a book of ${set.pages} pages is set in ${set.tookMs} ms and every paragraph knows its page`);

    const pdf = new PressPdf(set.pdf, inflate), page = places.find(([id]) => id === 'w0:0')![2];
    const lines = pdf.lines(page - 1).filter(line => line.size > 11 && line.size < 12 && line.y > 60 && line.y < 520);
    assert(lines.length > 8, 'the lines of a page can be read back');
    for (let i = 1; i < lines.length; i += 1) { const step = (lines[i].y - lines[0].y) / 14.2; assert(Math.abs(step - Math.round(step)) < 0.02, 'every line stands on the grid'); }
    const file = Buffer.from(set.pdf).toString('latin1'), touched = file.slice(Number(/\/Prev (\d+)>>/.exec(file)?.[1] ?? 0));
    assert(touched.includes('begincmap') && !/<(?=[0-9A-Fa-f]{8})(?:[0-9A-Fa-f]{4})*2060(?:[0-9A-Fa-f]{4})*>/.test(touched), 'a dash is searched and copied with its word');
    done.push('the lines read back from the file stand on one grid, and its words can be searched');

    const opening = async (word: string) => {
      const one = await run({ action: 'set', proofs: false, book: { ...book, chapters: [{ id: 'q', kind: 'chapter', number: 1, blocks: [{ t: 'p', id: 'q:0', c: `${word} ${SENTENCES.join('. ')}.` }] }] } });
      const read = new PressPdf(one.pdf, inflate), all = read.pages.flatMap((_, i) => read.lines(i)), lines = all.filter(line => line.size === 11.5 && line.page === one.info!.places.find(([id]) => id === 'q:0')![2] && line.y > 170);
      return { capital: all.find(line => line.text === word[0] && line.size > 30), third: lines[2].y };
    };
    // One that stands on the third line belongs to it and is not a line of its own.
    const [plain, tail] = [await opening('Había'), await opening('Quien')];
    assert(!plain.capital && tail.capital && tail.third - tail.capital.y > 2 && tail.third - tail.capital.y < 14.2 / 2, `a capital with a tail stands a little higher than the third line: ${JSON.stringify([plain, tail])}`);
    done.push('a drop capital with a tail is a little smaller, so that it does not tread on the line under it');

    const composed = await run({ action: 'compose', book });
    assert(composed.after! < composed.before! * 0.6, `composing removes most marks (${composed.before} → ${composed.after})`);
    assert(Object.values(composed.adjust!).every(a => Math.abs(a.tracking ?? 0) <= 0.012), 'no paragraph is stretched where it would show');
    const again = await run({ action: 'set', book: { ...book, adjust: composed.adjust } });
    equal(again.findings!.length, composed.findings!.length, 'the adjustments give the same pages again');
    done.push(`the compositor's pass takes the marks from ${composed.before} to ${composed.after} with ${Object.keys(composed.adjust!).length} paragraphs nudged`);

    const print = await run({ action: 'set', book: { ...book, print: { bleed: 3, marks: true, black: 'k' } }, proofs: false });
    const raw = Buffer.from(print.pdf).toString('latin1');
    equal((raw.match(/\/TrimBox\[/g) ?? []).length, print.pages, 'every page says where it is cut');
    const printed = new PressPdf(print.pdf, inflate);
    equal(printed.pages.length, print.pages, 'the file with its boxes opens');
    const inks = [...raw.matchAll(/stream\r?\n/g)].map(m => { try { return Buffer.from(inflate(print.pdf.subarray(m.index + m[0].length))).toString('latin1'); } catch { return ''; } }).join('');
    assert(/\b0 0 0 1 k\b/.test(inks) && !/ rg\b/.test(inks), 'text is black ink alone');
    done.push('the file for the printer has its boxes, its marks and one ink');

    const cover = await run({ action: 'cover', book: { ...book, cover: { paper: 'ahuesado80' } }, pages: 320 });
    assert(cover.cover!.spine > 15 && Math.abs(cover.cover!.width - 270 - cover.cover!.spine) < 0.01, 'the cover measures two boards and a spine');
    done.push(`the cover of 320 pages has a ${cover.cover!.spine} mm spine`);

    const bad = await runtime.request({ action: 'set', book: { ...book, chapters: [{ id: 'x', blocks: [{ t: 'image', src: 'no-esta.png' }] }] } });
    assert(!bad.ok && bad.error.length > 5, 'a broken book says so');
    assert((await runtime.request({ action: 'set', book: novel(1, 5) })).ok, 'and the next one is set');
    const [first, second] = await Promise.all([runtime.request({ action: 'set', book }, 'a'), runtime.request({ action: 'set', book }, 'b'), runtime.request({ action: 'set', book: novel(1, 4) }, 'b')]);
    assert(first.ok && !second.ok && second.code === 'superseded', 'a request overtaken by a newer one is dropped');
    done.push('a book that breaks leaves the press working, and a newer request overtakes the one waiting');

    const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAYAAAAECAIAAAAiZtkUAAAAFklEQVR4XmM8sWUaAypgQuMzMBApBACa4gIaM+ZRuwAAAABJRU5ErkJggg==', prose = novel(1, 6).chapters[0].blocks;
    for (const design of ['aldina', 'ensayo', 'lamina'] as const) {
      const drawn = await run({ action: 'set', book: { v: 1, title: 'Láminas', lang: 'es', design, front: { contents: 'none' }, chapters: [
        { id: 'm', kind: 'map', spread: true, image: { src: picture }, blocks: [] }, { id: 'h', title: 'Con cabecera', image: { src: picture, fit: 'top' }, blocks: prose },
        ...['width', 'top', 'page', 'spread'].map(fit => ({ id: fit, title: fit, blocks: [...prose, { t: 'image' as const, id: `${fit}:i`, src: picture, fit }, ...prose] }))] } });
      const at = new Map(drawn.info!.places.map(([id, , page]) => [id, page]));
      assert(at.get('m')! % 2 === 0 && at.get('spread:i')! % 2 === 0 && at.has('page:i'), `pictures without their size go where they are asked to (${design})`);
      await run({ action: 'cover', pages: 200, book: { v: 1, title: 'Láminas', lang: 'es', design, chapters: [], cover: { image: { src: picture }, layout: 'full' } } });
    }
    done.push('maps and pictures cross two pages, fill one, head one or stay in the text');

    const files = epubFiles({ ...book, epigraph: { text: 'Una cita', source: 'Alguien' }, chapters: [...book.chapters, { id: 'n', number: 9, title: 'Con "notas" & más', blocks: [{ t: 'p', c: ['Dice', { note: 'Nota al pie.' }, ' ', { em: 'algo' }] }, { t: 'verse', stanzas: [['uno', 'dos']] }] }] }, { identifier: 'urn:x', modified: new Date(0) });
    const zip = new JSZip(); for (const file of files) zip.file(file.path, file.data);
    equal(files[0].path, 'mimetype', 'mimetype comes first');
    const text = String(files.find(file => file.path === 'EPUB/c009.xhtml')!.data);
    assert(text.includes('Con «notas» &amp; más') && text.includes('epub:type="noteref"') && text.includes('id="c009-n1"') && !/<p[^>]*>[^<]*&(?!amp;|lt;|gt;|quot;|#)/.test(text), 'a chapter is well formed, with its notes linked');
    done.push('the EPUB carries chapters, notes and contents');
  } finally { runtime.close(); }

  equal(typeset('- "Hola", dijo... \'Sí\'  a 10 km', 'es'), '—«Hola», dijo… “Sí” a 10\u202fkm', 'Spanish signs');
  equal(typeset('"Don\'t," she said--"it\'s 5 kg"', 'en'), '“Don’t,” she said—“it’s 5\u202fkg”', 'English signs');
  const kinds = (s: string): string[] => proofWords(s, 'es', 'b').map(f => f.kind);
  equal(kinds('- Ven aquí.'), ['dash-hyphen'], 'a hyphen for a dash');
  equal(kinds('—Vale.— dijo Ana.'), ['dash-stop'], 'the stop goes after the dash');
  equal(kinds('Vino  tarde , de de noche.'), ['double-space', 'space-before', 'repeated-word'], 'spaces and repetitions');
  for (const fine of ['—Eso es que sí —dijo él—. Cuando no vas, lo sabes.', '¿Qué dices? ¡No puede ser! Eran las 3:45…', '(Lo dijo «así» (dos veces).)', 'Ja, ja, muy muy bien.', '¿Cómo te atreves!']) equal(kinds(fine), [], `nothing to mark in "${fine}"`);
  const g: BookGeometry = { width: 382, height: 595, slug: 0, top: 54, inside: 48, measure: 275, lines: 33, leading: 14.2, size: 11.5, indent: 14 };
  const line = (text: string, stretch = 1, right = 323) => ({ page: 1, y: 100, x: 48, right, size: 11.5, text, gaps: [80, 120, 160], stretch });
  const marks = proofParagraph({ block: 'b', kind: 'p', chapter: 'c', lines: [line('una casa vie-'), line('ja que tenía ven-', 2), line('tanas y nin-'), line('gún cristal en-'), line('tero.', 1, 70)] }, g).map(f => f.kind);
  assert(marks.includes('hyphens') && marks.includes('loose') && marks.includes('syllable-end'), `the marks of a bad paragraph: ${marks.join(', ')}`);
  done.push('signs and marks in Spanish and English');
  return done;
}
