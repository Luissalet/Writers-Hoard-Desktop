// Everything the rules see in the book, the wrong before the doubtful.
import { toast } from '@/components/common/toast';
import type { Book, BookChapter } from '@/services/translation/book';
import { allowKey, type Finding } from '@/services/translation/checks';
import * as edit from '@/services/translation/edit';
import { plainOf } from '@/services/translation/markup';
import { editSegment } from '@/services/translation/store';
import { errorText, findingText, saved, useSay, type Pending } from './shared';

export default function Checks({ book, rows, onGo }: { book: Book; rows: ReadonlyArray<{ chapter: BookChapter; pending: Pending[] }>; onGo: (writingId: string, key: string) => void }) {
  const { say, number } = useSay();
  const all = rows.flatMap(({ chapter, pending }) => pending.flatMap((item) => item.findings.map((finding) => ({ chapter, item, finding }))));
  const fine = (writingId: string, segmentId: string, finding: Finding) => void saved(() => editSegment(book.translation.id, writingId, segmentId, (s) => edit.allow(s, allowKey(finding))), say('tr.find.allowed'), say).catch((e: unknown) => toast.error(errorText(e)));
  if (!all.length) return <div className="h-vacio"><b>{say('tr.checks.none')}</b></div>;
  return (
    <div className="wh-tr-checks">{(['wrong', 'look'] as const).map((level) => {
      const list = all.filter((x) => x.finding.level === level);
      return list.length > 0 && <section key={level}><h3>{say(`tr.checks.${level}`)} <small>{number(list.length)}</small></h3>
        <table className="h-tabla"><tbody>{list.map(({ chapter, item, finding }) => (
          <tr key={`${finding.id}`} onClick={() => onGo(chapter.writing.id, item.key)}>
            <td><button type="button" className="wh-tr-link" onClick={(e) => { e.stopPropagation(); onGo(chapter.writing.id, item.key); }}>{findingText(finding, say)}</button></td>
            <td className="wh-tr-quote" lang={book.translation.target}>{plainOf(item.cell.segment?.target || item.cell.sentence?.text || '')}</td>
            <td className="wh-tr-wide">{chapter.writing.title}</td>
            <td><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={(e) => { e.stopPropagation(); fine(chapter.writing.id, item.cell.segment!.id, finding); }}>{say('tr.find.fine')}</button></td>
          </tr>
        ))}</tbody></table></section>;
    })}</div>
  );
}
