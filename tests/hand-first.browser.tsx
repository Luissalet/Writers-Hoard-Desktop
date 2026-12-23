// The author's click and keys go before whatever the app is about to do to the caret.
//   electron scripts/run-focused-browser-tests.cjs tests/hand-first.browser.tsx testHandFirst 60000
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { MemoryRouter } from 'react-router-dom';
import type { Editor } from '@tiptap/react';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import TiptapEditor from '@/components/editor/TiptapEditor';
import { keepWritingSpot, useWritingPlace } from '@/engines/writings/useWritingPlace';

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }
const wait = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms));
const PAGE = '<p>El papel decía lo contrario.</p><p>Nadie habló en la cocina.</p><p>Treinta y cinco minutos de pista.</p>';

/** The browser tells of a new caret in an event of its own; here it takes as long as on a loaded computer. */
function lateNews(ms: number): () => void {
  const hold = (event: Event) => { if (!event.isTrusted) return; event.stopImmediatePropagation(); window.setTimeout(() => document.dispatchEvent(new Event('selectionchange')), ms); };
  window.addEventListener('selectionchange', hold, true);
  return () => window.removeEventListener('selectionchange', hold, true);
}
/** What a click does: the button goes down, the page takes the focus and the caret moves; the editor hears of it later. */
function click(editor: Editor, paragraph: number, offset: number): number {
  const line = editor.view.dom.querySelectorAll('p')[paragraph], text = line.firstChild!, range = document.createRange();
  range.setStart(text, offset); range.collapse(true);
  const at = range.getBoundingClientRect(), where = { bubbles: true, cancelable: true, clientX: at.left, clientY: at.top + 4, view: window };
  line.dispatchEvent(new MouseEvent('mousedown', where));
  editor.view.dom.focus({ preventScroll: true });
  getSelection()!.collapse(text, offset);
  line.dispatchEvent(new MouseEvent('mouseup', where));
  return editor.view.posAtDOM(text, offset);
}
const type = (text: string) => { document.execCommand('insertText', false, text); };

export async function testHandFirst(): Promise<string[]> {
  const host = document.createElement('div'), done: string[] = [];
  document.body.append(host);
  let editor: Editor | null = null, content = PAGE, spot = '', typed = '', lagging = false;
  const root = createRoot(host);
  const Place = () => { useWritingPlace(spot || undefined, editor); return null; };
  const draw = (key: string) => flushSync(() => root.render(<MemoryRouter><TiptapEditor key={key} content={content} onChange={html => { typed = html; if (!lagging) { content = html; draw(key); } }} onEditorReady={made => { editor = made; }} /><Place /></MemoryRouter>));
  const open = async (key: string) => {
    (document.activeElement as HTMLElement | null)?.blur(); getSelection()?.removeAllRanges();
    content = PAGE; draw(key); await wait(80); assert(editor, 'The page opens'); return editor as Editor;
  };
  const text = () => editor!.state.doc.textContent;
  const fresh = lateNews(400);
  try {
    // ---- the editor's own check after taking the focus, twenty milliseconds later -----------------------
    let page = await open('focus'), at = click(page, 2, 12);
    await wait(60);
    type('XYZ'); await wait(20);
    assert(text().includes('Treinta y ciXYZnco'), `Typed where it was clicked, not at the start: ${text()}`);
    done.push('What is typed just after a click falls where the click was, however late the browser tells of it');

    // ---- something that repaints the page between the click and the news of it -------------------------
    page = await open('plugin'); at = click(page, 1, 6);
    page.registerPlugin(new Plugin({ props: { decorations: state => DecorationSet.create(state.doc, [Decoration.inline(1, 9, { class: 'x' })]) } }));
    assert(page.state.selection.from === at, `A plugin put in between leaves the caret: ${page.state.selection.from} and not ${at}`);
    page = await open('write'); at = click(page, 2, 8);
    page.view.dispatch(page.state.tr.insertText('Ya. ', 1));
    type('XYZ'); await wait(20);
    assert(text().startsWith('Ya. El papel') && text().includes('Treinta XYZy'), `Something written above moves the caret with its words: ${text()}`);
    page = await open('asked'); page.commands.focus('start'); at = click(page, 1, 6); await wait(60);
    assert(page.state.selection.from === at, `A focus asked for before the click does not win: ${page.state.selection.from} and not ${at}`);
    page = await open('enter'); click(page, 1, 5);
    page.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true, cancelable: true }));
    assert(page.view.dom.querySelectorAll('p')[1].textContent === 'Nadie', `Intro at once splits where it was clicked: ${page.getHTML()}`);
    done.push('Names, plugins, texts and focuses that come between a click and the news of it leave the caret where the author put it');

    // ---- going back to where the chapter was left ----------------------------------------------------------
    keepWritingSpot('uno', { from: 40, to: 40, near: 'Nadie habló' }); spot = '';
    page = await open('left'); at = click(page, 2, 12);
    spot = 'uno'; draw('left'); await wait(60);
    assert(page.state.selection.from === at, `The place it was left at does not take the caret from who is already in it: ${page.state.selection.from} and not ${at}`);
    page = await open('back'); draw('back'); await wait(60);
    assert(page.state.doc.textBetween(page.state.selection.from - 5, page.state.selection.from) === 'habló', `Nobody in it yet: back to where it was left (${page.state.selection.from})`);
    spot = '';
    done.push('A chapter goes back to where it was left only if the author is not in it yet');

    // ---- the text that comes from outside, and the one that comes back late ----------------------------------
    fresh(); page = await open('outside'); click(page, 1, 11); await wait(30);
    content = `<p>Un párrafo nuevo.</p>${PAGE}`; draw('outside'); await wait(30);
    type('XYZ'); await wait(20);
    assert(text().includes('Nadie hablóXYZ en la cocina'), `The caret stays by its words when the text is read again: ${text()}`);
    page = await open('echo'); click(page, 1, 5); await wait(30);
    lagging = true; type('a'); await Promise.resolve(); const first = typed; type('b'); await Promise.resolve(); const second = typed;
    assert(first !== second, 'Two letters, two texts');
    content = first; draw('echo'); await wait(10);
    assert(text().includes('Nadieab habló'), `The text of a letter ago does not take the next one away: ${text()}`);
    content = second; draw('echo'); await wait(10); type('c'); await wait(10); lagging = false;
    assert(text().includes('Nadieabc habló'), `And the caret goes on: ${text()}`);
    done.push('A text read again keeps the caret beside its words, and the echo of what was typed takes nothing away');
  } finally { fresh(); lagging = false; root.unmount(); host.remove(); localStorage.removeItem('writers-hoard:writing:places'); }
  return done;
}
