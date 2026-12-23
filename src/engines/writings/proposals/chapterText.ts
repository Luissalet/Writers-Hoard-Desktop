// The plain text of a stored chapter, read with the chapter's own schema so it
// is letter for letter the text the editor shows.

import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { DOMParser as PmDomParser, DOMSerializer, type Node as PmNode, type Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { CodexLink } from '@/components/editor/codexBlocks/CodexLink';
import { FootnoteNode } from '@/components/editor/footnotes/FootnoteNode';
import { createAdvancedExtensions } from '@/components/editor/advanced/extensions';
import { createWritingBlockExtensions } from '@/components/editor/blocks/extensions';
import { WikiHidden, WikiHiddenBlock, WikiSpoiler } from '@/components/editor/wiki/marks';
import { CodexBlock } from '@/components/editor/codexBlocks/CodexBlock';
import { MediaBlock } from '@/components/editor/mediaBlocks/MediaBlock';
import { PrepCheck, PrepEncounter, PrepHandout } from '@/components/editor/prepBlocks/PrepNodes';
import { ToolDocumentBlock } from '@/components/editor/toolBlocks/ToolDocumentBlock';
import { SourceToolBlock } from '@/engines/local/blocks/SourceToolBlock';
import { createRevisionExtensions } from '../revisions';
import { createEditorialExtensions } from '../editorial';
import { applyTextChange } from './applyText';
import { richTextOf } from './richText';
import { textMapOf } from './textMap';

let schema: Schema | undefined;

/** Every node a chapter can hold, as the editor registers them: reading with fewer would drop blocks on the way back. */
export function chapterSchema(): Schema {
  schema ??= getSchema([
    StarterKit.configure({ link: false }), CodexLink.configure({ openOnClick: false }), Image.configure({ allowBase64: true }), FootnoteNode,
    ...createAdvancedExtensions(), ...createWritingBlockExtensions(), ...createRevisionExtensions(), ...createEditorialExtensions(),
    WikiHidden, WikiHiddenBlock, WikiSpoiler, CodexBlock, MediaBlock, PrepCheck, PrepEncounter, PrepHandout, ToolDocumentBlock, SourceToolBlock,
  ]);
  return schema;
}

export function parseChapter(html: string): PmNode {
  const host = document.createElement('div');
  host.innerHTML = html || '';
  return PmDomParser.fromSchema(chapterSchema()).parse(host);
}

export function serializeChapter(doc: PmNode): string {
  const host = document.createElement('div');
  host.appendChild(DOMSerializer.fromSchema(doc.type.schema).serializeFragment(doc.content));
  return host.innerHTML;
}

/** The same text with its *italics* and **bold**, as proposals quote it. */
export function chapterRichText(html: string): string {
  return html ? richTextOf(parseChapter(html)).text : '';
}

export function chapterPlainText(html: string): string {
  return html ? textMapOf(parseChapter(html)).text : '';
}

/** The chapter's HTML with its text changed to `next`, or null when it already reads that way. */
export function changedChapterHtml(html: string, next: string, how: 'plain' | 'rich' = 'plain'): string | null {
  const tr = applyTextChange(EditorState.create({ doc: parseChapter(html) }), next, undefined, how);
  return tr ? serializeChapter(tr.doc) : null;
}
