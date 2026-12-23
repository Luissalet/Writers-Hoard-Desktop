// Everything the rules see in the book, the wrong before the doubtful.
import { toast } from '@/components/common/toast';
import type { Book, BookChapter } from '@/services/translation/book';
import { allowKey, type Finding } from '@/services/translation/checks';
import * as edit from '@/services/translation/edit';
import { plainOf } from '@/services/translation/markup';
import { editSegment } from '@/services/translation/store';
import { errorText, findingText, saved, useSay, type Pending } from './shared';
import { card, label, small } from './ui';

export default function Checks({ book, rows, onGo }: { book: Book; rows: ReadonlyArray<{ chapter: BookChapter; pending: Pending[] }>; onGo: (writingId: string, key: string) => void }) {
  const { say, number } = useSay();
  const all = rows.flatMap(({ chapter, pending }) => pending.flatMap((item) => item.findings.map((finding) => ({ chapter, item, finding }))));
  const fine = (writingId: string, segmentId: string, finding: Finding) => void saved(() => editSegment(book.translation.id, writingId, segmentId, (s) => edit.allow(s, allowKey(finding))), say('tr.find.allowed'), say).catch((e: unknown) => toast.error(errorText(e)));
  if (!all.length) return <p className="py-10 text-center text-sm text-text-dim">{say('tr.checks.none')}</p>;
  return (
    <div className="space-y-4" data-testid="tr-checks">{(['wrong', 'look'] as const).map((level) => {
      const list = all.filter((x) => x.finding.level === level);
      return list.length > 0 && <section key={level} className="space-y-2"><h3 className="text-sm font-semibold text-text-primary">{say(`tr.checks.${level}`)} ({number(list.length)})</h3>
        <ul className={`${card} divide-y divide-border`}>{list.map(({ chapter, item, finding }) => (
          <li key={finding.id} className="flex items-start gap-3 p-3">
            <button type="button" className="group min-w-0 flex-1 text-left" onClick={() => onGo(chapter.writing.id, item.key)}>
              <span className="block text-sm text-text-primary group-hover:text-accent-gold">{findingText(finding, say)}</span>
              <span className="block truncate font-serif text-sm text-text-muted" lang={book.translation.target}>{plainOf(item.cell.segment?.target || item.cell.sentence?.text || '')}</span>
              <span className={label}>{chapter.writing.title}</span>
            </button>
            <button type="button" className={`${small} shrink-0`} onClick={() => fine(chapter.writing.id, item.cell.segment!.id, finding)}>{say('tr.find.fine')}</button>
          </li>
        ))}</ul></section>;
    })}</div>
  );
}
