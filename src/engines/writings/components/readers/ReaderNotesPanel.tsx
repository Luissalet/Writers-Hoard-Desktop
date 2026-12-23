// The beta readers beside the chapter being written: what each one noted here
// and what people wrote about it. While it is open their words are underlined
// on the page; a note takes there and a mark brings its note up.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronRight, Users } from 'lucide-react';
import { db } from '@/db';
import { toast } from '@/components/common/toast';
import { createReaderMarks, readerMarksKey, showReaderMarks } from '@/components/editor/readers/readerMarks';
import { writingManuscriptId } from '@/engines/writings/manuscripts';
import { mapManuscript, rangeIn } from '@/engines/writings/voice/navigation';
import { setCommentResolved } from '@/services/betaReading/store';
import { notesOf, type MarginNote } from '@/services/readers/marginNotes';
import { isPerson, nameOf, personId } from '@/services/readers/people';
import { readingGroup, type ReadingGroup } from '@/services/readers/store';
import { useRoomWords } from '@/services/readers/words';
import type { ChapterContext } from '../extras/types';
import { field, small } from '../ui';

const KEY = 'writers-hoard:chapter:readers';
const kept = () => { try { return window.localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** The place of a note in the text of now: its words, or its paragraph when it has none. */
function placeOf(map: ReturnType<typeof mapManuscript>, note: MarginNote): { from: number; to: number } | null {
  const paragraph = map.paragraphs[note.paragraph];
  if (!paragraph) return null;
  const column = note.quote ? paragraph.text.normalize('NFC').indexOf(note.quote.normalize('NFC')) : -1, start = map.positions[paragraph.offset];
  return (column >= 0 ? rangeIn(map, { paragraph: note.paragraph, column, quote: paragraph.text.slice(column, column + note.quote.length) }) : null) ?? (start === undefined ? null : { from: start, to: start });
}

export default function ReaderNotesPanel({ chapter }: { chapter: ChapterContext }) {
  const { projectId, writing, editor, navigate } = chapter, words = useRoomWords(), writingId = writing.id, manuscriptId = writingManuscriptId(writing);
  const [open, setOpen] = useState(kept), [only, setOnly] = useState(''), [active, setActive] = useState<string | null>(null), list = useRef<HTMLUListElement>(null);
  const read = useLiveQuery(() => Promise.all([db.betaReadings.where('writingId').equals(writingId).count(), db.betaComments.where('writingId').equals(writingId).filter(({ resolved }) => !resolved).count()]).then(([notes, comments]) => notes + comments), [writingId]) ?? 0;
  const on = open && read > 0;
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
  useLayoutEffect(() => { pick.current = (id) => { setActive(id); requestAnimationFrame(() => list.current?.querySelector(`[data-reader-note="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' })); }; });
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || !on) return;
    editor.registerPlugin(createReaderMarks((id) => pick.current(id)));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(readerMarksKey); };
  }, [editor, on]);
  useEffect(() => { if (editor && on) showReaderMarks(editor, { marks: found.map(({ note, from, to }) => ({ id: note.id, from, to, kind: note.kind })), active }); }, [editor, on, found, active]);

  if (!read) return null;
  const name = (id: string) => nameOf(group?.readers ?? [], id);
  const readers = group ? [...group.group.map(({ reader }) => ({ id: reader.id, name: reader.name })), ...[...new Set(group.people.flatMap((row) => (row.writingId === writingId ? [row.name] : [])))].map((each) => ({ id: personId(each), name: each }))] : [];
  const solve = (note: MarginNote) => void setCommentResolved(note.entryId, true).then(() => toast.withAction('success', words.solvedNote(name(note.readerId)), { label: words.undo, onAction: async () => { await setCommentResolved(note.entryId, false); } }));
  const show = (id: string, from: number) => {
    setActive(active === id ? null : id);
    if (active === id || !editor || editor.isDestroyed) return;
    try { const { node } = editor.view.domAtPos(from); (node instanceof Element ? node : node.parentElement)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* the page moved on */ }
  };
  return (
    <section aria-label={words.inChapter} data-testid="chapter-readers" className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg shadow-black/10">
      <button type="button" aria-expanded={open} className="flex w-full items-center gap-2 border-b border-border px-3 py-2.5 text-left"
        onClick={() => { const next = !open; setOpen(next); setActive(null); try { window.localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* kept for now */ } }}>
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        <Users size={15} className="text-accent-gold" aria-hidden="true" />
        <h2 className="flex-1 text-xs font-bold text-text-primary">{words.inChapter}</h2>
        {on && found.length > 0 && <span className="rounded-full bg-elevated px-1.5 text-[10px] font-semibold text-text-muted">{found.length}</span>}
      </button>
      {open && (
        <div className="space-y-2 p-3">
          {readers.length > 1 && <select className={field} aria-label={words.filter} value={only} onChange={(event) => setOnly(event.target.value)}><option value="">{words.everybody}</option>{readers.map((reader) => <option key={reader.id} value={reader.id}>{reader.name}</option>)}</select>}
          {!found.length && group && <p className="text-[10px] text-text-dim">{words.nothing}</p>}
          <ul ref={list} className="max-h-96 divide-y divide-border overflow-y-auto">
            {found.map(({ note, sceneId, from }) => (
              <li key={note.id} data-reader-note={note.id} className="py-1.5 text-[11px]">
                <button type="button" aria-current={active === note.id || undefined} className={`block w-full rounded px-1.5 py-1 text-left leading-4 hover:bg-elevated ${active === note.id ? 'bg-elevated text-text-primary' : 'text-text-muted'}`} onClick={() => show(note.id, from)}>
                  <b className="font-semibold text-text-primary">{name(note.readerId)}</b> <span className="text-text-dim">{note.lead}</span>{note.text ? `. ${note.text}` : ''}
                </button>
                {active === note.id && (
                  <div className="px-1.5 pt-1">
                    {isPerson(note.readerId)
                      ? <button type="button" className={small} data-testid="readers-comment-solved" onClick={() => solve(note)}>{words.solved}</button>
                      : <button type="button" className={small} data-testid="readers-ask-here" onClick={() => navigate(`/project/${encodeURIComponent(projectId)}/beta-reading?${new URLSearchParams({ scene: sceneId, reader: note.readerId })}`)}>{words.askHere}</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
