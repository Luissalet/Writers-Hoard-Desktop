import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { DialogueAnchor } from './dialogue';

/** The manuscript paragraphs of a document, each with the position of every character. */
export interface ManuscriptMap { paragraphs: Array<{ text: string; offset: number }>; positions: number[] }

export function mapManuscript(doc: ProseMirrorNode): ManuscriptMap {
  let text = '';
  const positions: number[] = [];
  doc.descendants((node, position) => {
    if (node.isBlock || node.type.name === 'hardBreak') {
      text += '\n';
      positions.push(position);
    }
    if (!node.isText || !node.text) return;
    text += node.text.replace(/\u00a0/g, ' ');
    for (let i = 0; i < node.text.length; i++) positions.push(position + i);
  });
  const paragraphs: ManuscriptMap['paragraphs'] = [];
  let offset = text.length - text.trimStart().length;
  const parts = text.trim().split(/(\n+)/);
  for (let index = 0; index < parts.length; index += 2) {
    paragraphs.push({ text: parts[index], offset });
    offset += parts[index].length + (parts[index + 1]?.length ?? 0);
  }
  return { paragraphs, positions };
}

/** Where a quote of a paragraph is in the document; null when the words are not there any more. */
export function rangeIn(map: ManuscriptMap, anchor: DialogueAnchor): { from: number; to: number } | null {
  const paragraph = map.paragraphs[anchor.paragraph];
  if (!paragraph || !anchor.quote || paragraph.text.slice(anchor.column, anchor.column + anchor.quote.length) !== anchor.quote) return null;
  const from = map.positions[paragraph.offset + anchor.column];
  const last = map.positions[paragraph.offset + anchor.column + anchor.quote.length - 1];
  return from === undefined || last === undefined ? null : { from, to: last + 1 };
}

/** The paragraph and column of a document position. */
export function placeIn(map: ManuscriptMap, position: number): { paragraph: number; column: number } {
  for (let index = map.paragraphs.length - 1; index >= 0; index--) {
    const { text, offset } = map.paragraphs[index];
    const first = map.positions[offset];
    if (first === undefined || first > position) continue;
    let column = 0;
    while (column < text.length && map.positions[offset + column] < position) column++;
    return { paragraph: index, column };
  }
  return { paragraph: 0, column: 0 };
}

/** Project the manuscript paragraphs onto ProseMirror document positions. */
export function findDialogueRange(doc: ProseMirrorNode, anchor: DialogueAnchor) {
  return rangeIn(mapManuscript(doc), anchor);
}

export function navigateEditorToDialogue(editor: Editor, anchor: DialogueAnchor): boolean {
  const range = findDialogueRange(editor.state.doc, anchor);
  if (!range) return false;
  return editor.chain().focus().setTextSelection(range).scrollIntoView().run();
}
