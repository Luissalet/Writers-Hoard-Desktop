// Beside the manuscript: what this chapter says of the characters, the places and the objects that their cards do not.
import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { momentLabel } from '@/engines/codex/traits/model';
import { askBook, askTraits, discardFinding, keepFinding } from '@/services/cardTraits/findings';
import { button, plain, say } from './copy';
import Findings from './Findings';
import { useActs, useFindings, useTraitContext } from './useCardStory';

export default function ChapterTraits({ projectId, eraId, writingId, stamp, titles, onOpen }: { projectId: string; eraId?: string; writingId: string; stamp?: unknown; titles: Record<string, string>; onOpen: (writingId: string, quote: string) => void }) {
  const { locale } = useTranslation(), lang = locale === 'en' ? 'en' : 'es', scope = { projectId, eraId };
  const context = useTraitContext(scope), book = useFindings(scope, {}, stamp), acts = useActs(projectId);
  const [asking, setAsking] = useState<'chapter' | 'book' | null>(null), [at, setAt] = useState<{ done: number; total: number } | null>(null), [heard, setHeard] = useState<{ writingId: string; text: string } | null>(null), [stopping, setStopping] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), [projectId, eraId]);
  const ask = async (what: 'chapter' | 'book') => {
    const tell = (text: string) => setHeard({ writingId, text });
    setAsking(what); setHeard(null); setAt(null); setStopping(false);
    await acts.run('', async () => {
      if (what === 'chapter') { if (!await askTraits(scope, writingId)) tell(say(locale, 'modelNothing')); return; }
      stop.current = new AbortController();
      const { unread } = await askBook(scope, { signal: stop.current.signal, onRead: (done, total) => setAt({ done, total }) });
      if (!unread) tell(say(locale, 'bookRead'));
    });
    setAsking(null);
  };
  const nameOf = (id: string) => momentLabel(context?.moments.find(row => row.writingId === id) ?? null, lang);
  const findings = book?.filter(row => row.writingId === writingId), others = [...new Set(book?.map(row => row.writingId))].filter(id => id !== writingId);
  return (
    <div className="space-y-2" data-testid="chapter-traits">
      {(acts.undo || acts.error) && <p role={acts.error ? 'alert' : 'status'} className="flex items-center justify-between gap-2 text-[11px] text-text-muted"><span className="truncate">{acts.error ?? acts.undo?.label}</span>{!acts.error && <button type="button" className={plain} onClick={() => void acts.undo?.run()}>{say(locale, 'undo')}</button>}</p>}
      {!findings || !context ? <p className="text-[11px] text-text-dim">{say(locale, 'reading')}</p> : !findings.length ? <p className="text-[11px] text-text-dim">{say(locale, 'noFindings')}</p>
        : <Findings findings={findings} busy={acts.busy} nameOf={id => titles[id] ?? id} chapterOf={() => ''} onOpen={finding => onOpen(finding.writingId, finding.quote)}
          onKeep={(finding, value) => void acts.run(`${finding.trait}: ${value || say(locale, 'gone')}`, () => keepFinding(scope, finding, value))} onDiscard={finding => void acts.run(finding.trait, () => discardFinding(scope, finding))} />}
      {findings && context && <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-dim">
        {asking !== 'book' && <button type="button" data-testid="traits-ask-model" disabled={!!asking} className={button} onClick={() => void ask('chapter')}>{asking && <LoaderCircle size={12} className="animate-spin" aria-hidden="true" />}{say(locale, 'askModel')}</button>}
        {asking === 'book' ? <button type="button" data-testid="traits-stop" disabled={stopping} className={button} onClick={() => { setStopping(true); stop.current?.abort(); }}><LoaderCircle size={12} className="animate-spin" aria-hidden="true" />{say(locale, 'stop')}</button>
          : <button type="button" data-testid="traits-ask-book" disabled={!!asking} className={plain} onClick={() => void ask('book')}>{say(locale, 'askBook')}</button>}
        <span role="status">{asking === 'chapter' ? say(locale, 'asking') : asking === 'book' ? (at ? say(locale, 'askingBook', { a: String(at.done + 1), b: String(at.total) }) : '') : heard?.writingId === writingId ? heard.text : ''}</span>
      </div>}
      {!!others.length && context && <div className="flex flex-wrap items-center gap-x-1 border-t border-border pt-2 text-[11px] text-text-dim" data-testid="traits-elsewhere">
        <span>{say(locale, 'elsewhere')}</span>
        {others.map(id => { const rows = book!.filter(row => row.writingId === id); return <button key={id} type="button" className={plain} onClick={() => onOpen(id, rows[0].quote)}>{nameOf(id)}<span className="tabular-nums text-text-dim">{rows.length}</span></button>; })}
      </div>}
    </div>
  );
}
