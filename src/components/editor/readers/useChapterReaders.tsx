// The beta readers beside the chapter being written: their notes in the margin,
// level with the words, while it is being changed. Off until it is asked for.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Editor } from '@tiptap/core';
import { db } from '@/db';
import { writingManuscriptId } from '@/engines/writings/manuscripts';
import { mapManuscript, rangeIn } from '@/engines/writings/voice/navigation';
import type { MarginRow } from '@/components/editor/proposals/ProposalMargin';
import { notesOf, type MarginNote } from '@/services/readers/marginNotes';
import { readingGroup, type ReadingGroup } from '@/services/readers/store';
import { useRoomWords } from '@/services/readers/words';
import type { Writing } from '@/types';
import { createReaderMarks, readerMarksKey, showReaderMarks } from './readerMarks';

export interface ChapterReaders {
  /** Somebody has read this chapter. */
  available: boolean;
  on: boolean;
  setOn: (on: boolean) => void;
  readers: Array<{ id: string; name: string }>;
  only: string;
  setOnly: (readerId: string) => void;
  rows: MarginRow[];
  inHand: string | null;
}
const KEY = 'writers-hoard:chapter:readers';
const kept = () => { try { return window.localStorage.getItem(KEY) === '1'; } catch { return false; } };
const NONE: MarginRow[] = [];

/** The place of a note in the text of now: its words, or its paragraph when it has none. */
function placeOf(map: ReturnType<typeof mapManuscript>, note: MarginNote): { from: number; to: number } | null {
  const paragraph = map.paragraphs[note.paragraph];
  if (!paragraph) return null;
  const column = note.quote ? paragraph.text.normalize('NFC').indexOf(note.quote.normalize('NFC')) : -1, start = map.positions[paragraph.offset];
  return (column >= 0 ? rangeIn(map, { paragraph: note.paragraph, column, quote: paragraph.text.slice(column, column + note.quote.length) }) : null) ?? (start === undefined ? null : { from: start, to: start });
}

export function useChapterReaders({ projectId, writing, editor, onAsk }: { projectId: string; writing: Writing | null | undefined; editor: Editor | null; onAsk: (path: string) => void }): ChapterReaders {
  const words = useRoomWords(), writingId = writing?.id, manuscriptId = writing ? writingManuscriptId(writing) : '';
  const [wanted, setWanted] = useState(kept), [only, setOnly] = useState(''), [active, setActive] = useState<string | null>(null);
  const read = useLiveQuery(() => (writingId ? db.betaReadings.where('writingId').equals(writingId).count() : 0), [writingId]) ?? 0;
  const available = read > 0, on = available && wanted;
  const group = useLiveQuery(async (): Promise<ReadingGroup | null> => (on ? readingGroup({ projectId, manuscriptId }) : null), [on, projectId, manuscriptId]);
  const notes = useMemo(() => (on && group ? group.book.scenes.filter((scene) => scene.writingId === writingId).flatMap((scene) => notesOf(group, scene.order, words, only).map((note) => ({ note, sceneId: scene.id }))) : []), [on, group, writingId, words, only]);
  // The notes are of the saved text and the page may be a sentence ahead: a note
  // whose words are being rewritten stays at its paragraph.
  const found = useMemo(() => {
    if (!editor || editor.isDestroyed || !notes.length) return [];
    const map = mapManuscript(editor.state.doc);
    return notes.flatMap(({ note, sceneId }) => { const place = placeOf(map, note); return place ? [{ note, sceneId, ...place }] : []; });
  }, [editor, notes]);

  const pick = useRef<(id: string) => void>(() => undefined);
  useLayoutEffect(() => { pick.current = (id) => setActive(id); });
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !on) return;
    editor.registerPlugin(createReaderMarks((id) => pick.current(id)));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(readerMarksKey); };
  }, [editor, on]);
  useEffect(() => { if (editor && on) showReaderMarks(editor, { marks: found.map(({ note, from, to }) => ({ id: note.id, from, to, kind: note.kind })), active }); }, [editor, on, found, active]);

  const name = (id: string) => group?.readers.find((reader) => reader.id === id)?.name ?? '';
  const rows = !found.length ? NONE : found.map(({ note, sceneId, from }): MarginRow => {
    const now = active === note.id;
    return {
      id: `reader:${note.id}`, at: from, data: { 'data-reader-note': note.id, 'data-active': now || undefined, 'data-kind': note.kind },
      note: <>
        <button type="button" className="wh-note-text" aria-current={now || undefined} onClick={() => { setActive(now ? null : note.id); if (!now && editor && !editor.isDestroyed) try { (editor.view.domAtPos(from).node as Node).parentElement?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* the page moved on */ } }}>
          <span><b style={{ display: 'inline' }}>{name(note.readerId)}</b> {note.lead}{note.text ? `. ${note.text}` : ''}</span>
        </button>
        {now && <div className="wh-note-actions"><button type="button" className="h-btn h-btn-s h-btn-0" onClick={() => onAsk(`/project/${encodeURIComponent(projectId)}/beta-reading?scene=${encodeURIComponent(sceneId)}&reader=${encodeURIComponent(note.readerId)}`)}>{words.askHere}</button></div>}
      </>,
    };
  });
  return {
    available, on, only, setOnly, rows, inHand: active && `reader:${active}`,
    setOn: (next) => { setWanted(next); setActive(null); try { window.localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* kept for now */ } },
    readers: group?.group.map(({ reader }) => ({ id: reader.id, name: reader.name })) ?? [],
  };
}
