import { useState } from 'react';
import Modal from '@/components/common/Modal';
import { toast } from '@/components/common/toast';
import { downloadBlobFile } from '@/engines/writings/manuscriptExport';
import type { Book, BookChapter } from '@/services/translation/book';
import { composeEdition, EDITION_FORMATS, EDITION_MIME, EDITIONS, encodeEdition, extensionOf, type Edition, type EditionFormat } from '@/services/translation/edition';
import { errorText, useSay } from './shared';
import { button, field, label as labelClass, primary } from './ui';

const NAMES: Record<EditionFormat, string> = { epub: 'EPUB', docx: 'DOCX', pdf: 'PDF', html: 'HTML', markdown: 'Markdown' };
export default function ExportDialog({ open, onClose, book, chapter }: { open: boolean; onClose: () => void; book: Book; chapter?: BookChapter }) {
  const { say, number } = useSay();
  const [edition, setEdition] = useState<Edition>('translation'), [format, setFormat] = useState<EditionFormat>('epub'), [only, setOnly] = useState(false), [busy, setBusy] = useState(false);
  const chapters = book.chapters.filter((c) => c.cells.some((x) => x.segment?.target)), here = only && chapter && chapters.includes(chapter) ? chapter : undefined;
  const left = (here ? [here] : chapters).reduce((n, c) => n + c.cells.filter((x) => x.state === 'empty').length, 0);
  const go = async () => {
    setBusy(true);
    try {
      const made = composeEdition(book, { edition, ...(here ? { writingIds: [here.writing.id] } : {}) }), file = `${made.filename}.${extensionOf(format)}`;
      downloadBlobFile(new Blob([(await encodeEdition(made.document, format)) as BlobPart], { type: EDITION_MIME[format] }), file);
      toast.success(say('tr.export.done', { file })); onClose();
    } catch (error) { toast.error(say('tr.export.failed', { error: errorText(error) })); }
    setBusy(false);
  };
  const choice = <T extends string>(label: string, options: ReadonlyArray<{ id: T; name: string }>, value: T, set: (id: T) => void) => (
    <label className="block space-y-1"><span className={labelClass}>{label}</span><select className={`${field} w-full`} value={value} onChange={(e) => set(e.target.value as T)}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
  );
  return (
    <Modal open={open} onClose={onClose} title={say('tr.export.title')} busy={busy}>
      <form className="space-y-3" data-testid="tr-export" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        {choice(say('tr.export.edition'), EDITIONS.map((id) => ({ id, name: say(`tr.export.${id}`) })), edition, setEdition)}
        {choice(say('tr.export.format'), EDITION_FORMATS.map((id) => ({ id, name: NAMES[id] })), format, setFormat)}
        {chapter && chapters.includes(chapter) && chapters.length > 1 && choice(say('tr.export.what'), [{ id: 'book', name: say('tr.export.book') }, { id: 'chapter', name: chapter.writing.title }], here ? 'chapter' : 'book', (id) => setOnly(id === 'chapter'))}
        {left > 0 && <p className="text-sm text-text-muted">{say('tr.export.left', { count: number(left) })}</p>}
        <div className="flex justify-end gap-2 pt-2"><button type="button" className={button} onClick={onClose} disabled={busy}>{say('tr.cancel')}</button><button type="submit" className={primary} disabled={busy || !chapters.length}>{say(busy ? 'tr.export.going' : 'tr.export.go')}</button></div>
      </form>
    </Modal>
  );
}
