// A chapter as plain text and back: every edit made on the text lands in the
// document word for word, keeping formatting, notes and pictures.
//   electron scripts/run-focused-browser-tests.cjs tests/chapter-text.browser.ts testChapterText 120000
import { EditorState } from '@tiptap/pm/state';

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }

const NOTE = '<sup data-footnote-id="n1" data-footnote="Una nota">1</sup>';
const HTML = `<h2>Uno</h2><p>La noche en que se <em>apagó</em> el faro, <strong>Inés Varela</strong>${NOTE} llevaba once días sin hablar.</p><p>—No puede ser —dijo.</p><blockquote><p>Relevo hecho.</p></blockquote><ul><li><p>Una lista</p></li><li><p>con dos cosas</p></li></ul><p>Final del capítulo.</p>`;

export async function testChapterText(): Promise<string[]> {
  const { changedChapterHtml, chapterPlainText, parseChapter } = await import('@/engines/writings/proposals/chapterText');
  const { applyTextChange } = await import('@/engines/writings/proposals/applyText');
  const { textMapOf, offsetAt, positionAt } = await import('@/engines/writings/proposals/textMap');
  const { diffText } = await import('@/engines/writings/proposals/diff');
  const out: string[] = [];
  const text = chapterPlainText(HTML);
  assert(text.startsWith('Uno\n\nLa noche en que se apagó el faro, Inés Varela llevaba once días sin hablar.\n\n—No puede ser —dijo.'), text);
  const change = (from: string, to: string, html = HTML) => { const before = chapterPlainText(html); assert(before.includes(from), `no está: ${from}`); const next = before.replace(from, to); const changed = changedChapterHtml(html, next); assert(changed, 'sin cambio'); assert(chapterPlainText(changed) === next, `${from} → ${to}: ${JSON.stringify(chapterPlainText(changed))}`); return changed; };

  let html = change('apagó', 'encendió');
  assert(html.includes('<em>encendió</em>'), html);
  html = change('Inés Varela llevaba once días sin hablar', 'Inés llevaba doce días callada');
  assert(html.includes('<strong>Inés</strong>') && html.includes('data-footnote="Una nota"') && html.includes(' llevaba doce días callada'), html);
  html = change('once días ', '');
  assert(html.includes('data-footnote="Una nota"') && html.includes('<strong>Inés Varela</strong>'), html);
  out.push('las palabras nuevas toman el formato de las que sustituyen y las notas se quedan');

  html = change('—No puede ser —dijo.', '—No puede ser —dijo.\n\nY no podía.\n\nPero era.');
  assert(html.includes('<p>—No puede ser —dijo.</p><p>Y no podía.</p><p>Pero era.</p><blockquote>'), html);
  html = change('—No puede ser —dijo.\n\n', '');
  assert(html.includes('sin hablar.</p><blockquote><p>Relevo hecho.'), html);
  html = change('sin hablar.\n\n—No puede ser', 'sin hablar. —No puede ser');
  assert(!html.includes('hablar.</p><p>—No'), html);
  html = change('Uno\n\n', 'Primero\n\nSegundo\n\n');
  assert(html.startsWith('<h2>Primero</h2><p>Segundo</p>'), html);
  html = change('Relevo hecho.', 'Relevo hecho. Todo en orden.');
  assert(html.includes('<blockquote><p>Relevo hecho. Todo en orden.</p></blockquote>'), html);
  html = change('con dos cosas', 'con tres');
  assert(html.includes('<li><p>con tres</p></li>'), html);
  assert(chapterPlainText(changedChapterHtml('', 'Uno.\n\nDos.') ?? '') === 'Uno.\n\nDos.', 'capítulo vacío');
  assert(changedChapterHtml(HTML, text) === null, 'sin cambios no hay transacción');
  out.push('se añaden, se juntan y se parten párrafos sin tocar títulos, citas ni listas');

  // Recorded deletions are not text, and survive around a change.
  const tracked = '<p>Uno <span data-wh-revision-id="r" data-wh-revision-kind="deletion" data-wh-revision-author="a" data-wh-revision-source="s" data-wh-revision-created-at="1">dos </span>tres cuatro.</p>';
  assert(chapterPlainText(tracked) === 'Uno tres cuatro.', chapterPlainText(tracked));
  html = change('cuatro', 'cinco', tracked);
  assert(html.includes('dos ') && html.includes('data-wh-revision-kind="deletion"'), html);

  // With its emphasis written out, the text is what the bridge gives to read, and a proposal can quote it.
  const { chapterRichText } = await import('@/engines/writings/proposals/chapterText');
  const rich = chapterRichText(HTML);
  assert(rich.includes('se *apagó* el faro, **Inés Varela** llevaba'), rich);
  const again = (from: string, to: string, html = HTML) => { const before = chapterRichText(html); assert(before.includes(from), `no está: ${from}`); const changed = changedChapterHtml(html, before.replace(from, to), 'rich'); assert(changed, 'sin cambio'); assert(chapterRichText(changed) === before.replace(from, to), `${from} → ${to}: ${chapterRichText(changed)}`); return changed; };
  assert(again('*apagó*', 'encendió').includes('se encendió el faro'), 'sin la cursiva que se quita');
  const thought = again('Final del capítulo.', 'Final del *último* capítulo.');
  assert(thought.includes('<em>último</em>') && thought.includes('<em>apagó</em>') && thought.includes('data-footnote="Una nota"'), thought);
  assert(changedChapterHtml(thought, rich, 'rich') === changedChapterHtml(HTML + ' ', rich + '', 'rich') || chapterRichText(changedChapterHtml(thought, rich, 'rich') ?? '') === rich, 'y vuelve letra por letra');
  assert(again('**Inés Varela**', '*Inés* Varela').includes('<em>Inés</em> Varela'), 'cambia de negrita a cursiva');
  const literal = '<p>Nota * con <em>dos * astros</em> y 3 * 4 * 5.</p>';
  assert(chapterRichText(literal) === 'Nota * con dos * astros y 3 * 4 * 5.', chapterRichText(literal));
  assert(again('3 * 4', '3 por 4', literal).includes('<em>dos * astros</em>'), 'lo que no se puede escribir con estrellas se queda');
  out.push('la cursiva y la negrita se leen, se proponen y se deshacen letra por letra');

  // Random edits: the text afterwards is always the text asked for.
  let seed = 7; const random = (max: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % max; };
  const pieces = ['faro', ' ', 'la mar', '.\n\n', '—Dijo', ', ', 'él', '¿', '\n\n'];
  for (let round = 0; round < 300; round += 1) {
    let next = text;
    for (let edit = 0; edit <= random(4); edit += 1) { const at = random(next.length), end = Math.min(next.length, at + random(40)); next = next.slice(0, at) + (random(3) ? pieces[random(pieces.length)] : '') + next.slice(end); }
    next = next.replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
    const state = EditorState.create({ doc: parseChapter(HTML) }), tr = applyTextChange(state, next);
    const got = textMapOf((tr ?? state.tr).doc).text;
    // A single line break inside a paragraph and an empty paragraph read the same way back.
    assert(got === next, `ronda ${round}\npedido: ${JSON.stringify(next)}\nqueda:  ${JSON.stringify(got)}`);
    (tr ?? state.tr).doc.check();
  }
  out.push('300 ediciones al azar dejan exactamente el texto pedido');

  const doc = parseChapter(HTML), map = textMapOf(doc);
  for (let offset = 0; offset < text.length; offset += 1) if (text[offset] !== '\n') { const position = positionAt(map, offset); assert(doc.textBetween(position, position + 1) === text[offset] && offsetAt(map, position) === offset, `posición ${offset}`); }
  const hunks = diffText('Subió los escalones contándolos, como siempre.', 'Subió los escalones sin contarlos, como nunca.');
  assert(hunks.length === 2 && hunks[0].text === 'sin contarlos' && hunks[1].text === 'nunca', JSON.stringify(hunks));
  out.push('cada carácter sabe dónde vive y las diferencias son de palabra');
  return out;
}
