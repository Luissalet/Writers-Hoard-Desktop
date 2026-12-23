// What an agent proposes for an open chapter: drawn in the text, never in the
// document, and written without moving the caret or losing formatting.
//   electron scripts/run-focused-browser-tests.cjs tests/chapter-proposals.browser.ts testChapterProposals 120000
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import type { ProposalChange } from '../src/services/proposals/protocol';

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }

const HTML = '<h2>Uno</h2><p>La noche en que se <em>apagó</em> el faro, Inés llevaba once días sin hablar.</p><p>Esperó. La luz se movió dos veces.</p><p>Decía: «No abrir la despensa».</p>';
const URI = 'hoard://writer/writing/w1';

function change(n: number, text: string, quote: string, after: string): ProposalChange {
  const start = text.indexOf(quote);
  assert(start >= 0, `no está: ${quote}`);
  return { id: `p-${n}`, n, uri: URI, op: 'set', path: 'text', label: '', anchor: { quote, prefix: text.slice(Math.max(0, start - 40), start), suffix: text.slice(start + quote.length, start + quote.length + 40), start }, before: quote, after, reason: `motivo ${n}`, depends_on: [], status: 'pending', stale_reason: null, current: null, undoable: true };
}

export async function testChapterProposals(): Promise<string[]> {
  const { createProposalMarks, placedProposals, proposalMarksKey, showProposals, passageHunks } = await import('@/components/editor/proposals/ProposalMarks');
  const { PROPOSAL_WRITE } = await import('@/components/editor/proposals/meta');
  const { applyTextChange } = await import('@/engines/writings/proposals/applyText');
  const { textMapOf } = await import('@/engines/writings/proposals/textMap');
  const { richTextOf } = await import('@/engines/writings/proposals/richText');
  const out: string[] = [];
  const host = document.createElement('div');
  document.body.append(host);
  const editor = new Editor({ element: host, extensions: [StarterKit], content: HTML });
  const text = () => richTextOf(editor.state.doc).text, html = editor.getHTML(), whole = text();
  const selected: string[] = [];
  let undone = 0;
  editor.registerPlugin(createProposalMarks({ range: null, onSelect: id => selected.push(id), onUndo: () => { undone += 1; return true; } }), (own, others) => [own, ...others]);
  const changes = [
    change(1, whole, 'Inés llevaba once días sin hablar.', 'Inés llevaba once días callada.'),
    change(2, whole, 'Esperó. ', ''),
    change(3, whole, '«No abrir la despensa»', '«No abrir *nunca* la despensa»'),
  ];
  showProposals(editor, { changes, active: 'p-1' });

  assert(editor.getHTML() === html && text() === whole, 'la propuesta no puede entrar en el documento');
  assert(placedProposals(editor).map(item => item.change.id).join() === 'p-1,p-2,p-3', 'en orden de lectura');
  const dom = editor.view.dom;
  assert([...dom.querySelectorAll('del')].map(node => node.textContent).join('|') === 'sin hablar|Esperó. ', [...dom.querySelectorAll('del')].map(node => node.textContent).join('|'));
  assert(dom.querySelector('ins[data-proposal-change="p-3"] em')?.textContent === 'nunca', 'la cursiva propuesta se lee en cursiva');
  assert(dom.querySelector('ins.is-active')?.getAttribute('data-proposal-change') === 'p-1', 'la que se está mirando');
  dom.querySelector<HTMLElement>('ins[data-proposal-change="p-3"]')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  out.push('se ve en su sitio, en orden y sin tocar el documento');

  // The author writes above and inside: the rest follows its words, and an edited sentence lets its mark go.
  editor.commands.insertContentAt(5, 'Nuevo párrafo. ');
  assert(placedProposals(editor).length === 3, 'las marcas siguen a sus palabras');
  const at = textMapOf(editor.state.doc);
  assert(at.text.includes('Esperó.'), at.text);
  let spot = 0;
  editor.state.doc.descendants((node, position) => { if (node.isText && node.text?.includes('once días')) spot = position + node.text.indexOf('once días'); });
  editor.commands.insertContentAt(spot, 'casi ');
  assert(placedProposals(editor).map(item => item.change.id).join() === 'p-2,p-3', 'la frase que el autor cambia suelta su marca');
  out.push('las marcas siguen al texto y se sueltan cuando el autor cambia la frase');

  // Keeping one: a transaction outside the author's own history, with the caret where it was.
  editor.state.doc.descendants((node, position) => { if (node.isText && node.text?.includes('dos veces')) spot = position + node.text.indexOf('dos veces'); });
  editor.commands.setTextSelection(spot);
  const before = text(), tr = applyTextChange(editor.state, before.replace('«No abrir la despensa»', '«No abrir *nunca* la despensa»'), undefined, 'rich');
  assert(tr, 'hay algo que escribir');
  editor.view.dispatch(tr.setMeta(PROPOSAL_WRITE, true).setMeta('addToHistory', false));
  assert(editor.getHTML().includes('«No abrir <em>nunca</em> la despensa»'), editor.getHTML());
  assert(editor.getHTML().includes('se <em>apagó</em> el faro'), 'el formato de alrededor sigue');
  assert(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.from + 9) === 'dos veces', 'el cursor sigue donde estaba');
  assert(proposalMarksKey.getState(editor.state)?.fresh.length, 'lo recién escrito se enciende un momento');
  dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
  assert(undone === 1, 'Ctrl+Z deshace la decisión');
  editor.commands.insertContent('X');
  dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
  assert(undone === 1, 'después de escribir, Ctrl+Z vuelve a ser del autor');
  out.push('conservar escribe con formato, sin mover el cursor, y Ctrl+Z lo deshace');

  // The decision is worked out from a reading, and the author goes on writing until it comes back.
  const { rememberReading, applyOverMeanwhile, forgetReadings, MeanwhileError } = await import('@/engines/writings/proposals/meanwhile');
  const typed = (where: string, letters: string) => { editor.state.doc.descendants((node, position) => { if (node.isText && node.text?.includes(where)) spot = position + node.text.indexOf(where) + where.length; }); for (const letter of letters) { editor.commands.insertContentAt(spot, letter); spot += letter.length; } };
  editor.commands.setContent(HTML);
  const read = text(); rememberReading('w1', editor, read);
  typed('Esperó.', ' Contó hasta diez: ñ, á, 🙂.');
  const kept = applyOverMeanwhile('w1', editor, read.replace('La luz se movió dos veces.', 'La luz *no* se movió más.').replace('once días', 'doce días'));
  assert(kept, 'hay algo que escribir'); editor.view.dispatch(kept.setMeta('addToHistory', false));
  assert(text() === read.replace('Esperó.', 'Esperó. Contó hasta diez: ñ, á, 🙂.').replace('La luz se movió dos veces.', 'La luz *no* se movió más.').replace('once días', 'doce días'), text());
  // Two readings, one before and one after some words: the change goes with the one it was made from.
  const first = text(); rememberReading('w1', editor, first); typed('Decía:', ' otra vez,'); rememberReading('w1', editor, text()); typed('Decía:', ' ay,');
  const again = applyOverMeanwhile('w1', editor, first.replace('El', 'El')); assert(!again || again.steps.length === 0, 'nada que cambiar no quita nada');
  const back = applyOverMeanwhile('w1', editor, first.replace('doce días', 'once días')); assert(back, 'vuelve'); editor.view.dispatch(back);
  assert(text().includes('Decía: ay, otra vez,') && text().includes('once días'), text());
  // Taken back a moment after it was kept: the old words are written again, and what was typed in between stays.
  const old = text(); rememberReading('w1', editor, old);
  editor.view.dispatch(applyOverMeanwhile('w1', editor, old.replace('once días', 'trece días'))!); forgetReadings('w1', editor); rememberReading('w1', editor, text());
  const newer = text(); typed('Decía:', ' eh,');
  const undone2 = applyOverMeanwhile('w1', editor, newer.replace('trece días', 'once días')); assert(undone2?.docChanged, 'se deshace'); editor.view.dispatch(undone2);
  assert(text() === old.replace('Decía:', 'Decía: eh,'), text());
  // Inside the very words it takes out: it is not written, and the page stays as it is.
  const same = text(); rememberReading('w1', editor, same); typed('No abrir', ' jamás'); const now = text();
  let refused = false; try { applyOverMeanwhile('w1', editor, same.replace('No abrir la despensa', 'Cierra')); } catch (error) { refused = error instanceof MeanwhileError; }
  assert(refused && text() === now && now.includes('No abrir jamás la despensa'), `${refused} ${text()}`);
  out.push('lo que se teclea mientras se conserva una propuesta no se pierde');

  const small = passageHunks('Inés subió despacio la escalera.', 'Inés subió la escalera.');
  assert(small.length === 1 && small[0].text === '' && small[0].end - small[0].start === 'despacio '.length, JSON.stringify(small));
  const other = passageHunks('El perro ladraba en la plaza.', 'Nadie supo nunca quién había sido.');
  assert(other.length === 1 && other[0].start === 0, 'dos frases distintas se enseñan enteras');
  out.push('una frase retocada se marca palabra a palabra; una frase nueva, entera');

  editor.destroy();
  host.remove();
  return out;
}
