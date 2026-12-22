// Where a chapter is left: the text the family compares, the spot and how it is found again after edits.
//   electron scripts/run-focused-browser-tests.cjs tests/writing-place.browser.ts testWritingPlace 60000
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { chapterOutlineText, findWritingSpot, writingSpot } from '@/engines/writings/useWritingPlace';
import { trackPlace, type PlaceOptions } from '@/services/familyGestures/place';

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }

export async function testWritingPlace(): Promise<string[]> {
  const host = document.createElement('div');
  document.body.append(host);
  const editor = new Editor({ element: host, extensions: [StarterKit], content: '<h2>La cocina</h2><p>Inés miente. La mentira cabía entera en la cocina.</p><h2>El muelle</h2><p>Marea baja.</p>' });
  try {
    const text = chapterOutlineText(editor.state.doc);
    assert(text === '## La cocina\nInés miente. La mentira cabía entera en la cocina.\n## El muelle\nMarea baja.', `The outline keeps the headings: ${text}`);

    const words = 'La mentira cabía';
    let at = 0;
    editor.state.doc.descendants((node, pos) => { if (node.isText && node.text?.includes(words)) at = pos + node.text.indexOf(words) + words.length; });
    editor.commands.setTextSelection(at);
    const spot = writingSpot(editor);
    assert(spot.from === at && spot.near.endsWith(words), `The spot has the words before it: ${JSON.stringify(spot)}`);
    assert(JSON.parse(JSON.stringify(spot)).near === spot.near, 'It travels as JSON');

    editor.commands.insertContentAt(1, 'Otra vez en ');
    const moved = findWritingSpot(editor.state.doc, spot);
    assert(editor.state.doc.textBetween(moved.from - words.length, moved.from) === words, `After an edit above, the same words: ${moved.from}`);
    const lost = findWritingSpot(editor.state.doc, { from: 9999, to: 9999, near: 'esto ya no está' });
    assert(lost.from <= editor.state.doc.content.size && lost.from >= 1, 'Without the words, a position inside the text');

    // Noted through the family's module, whenever it arrives, and ended once.
    const seen: string[] = [];
    delete window.hoardPlace;
    const early = trackPlace('hoard://writer/writing/uno', { title: 'Uno' });
    early();
    const stop = trackPlace('hoard://writer/writing/dos', { title: 'Dos' });
    window.hoardPlace = { card: async () => ({}), track: (uri: string, options: PlaceOptions) => { seen.push(`${uri} ${String(options.title)}`); return () => seen.push('fin'); } };
    await new Promise(resolve => window.setTimeout(resolve, 700));
    assert(seen.join() === 'hoard://writer/writing/dos Dos', `Only what is still open is tracked: ${seen}`);
    stop();
    assert(seen.at(-1) === 'fin', 'Leaving it ends it');
    delete window.hoardPlace;
  } finally {
    editor.destroy();
    host.remove();
  }
  return ['A chapter says where it is left: its outline, the words before the cursor and the same spot after edits'];
}
