// The take told as pages of the book, in the author's own narration: three
// ways of telling it, paragraph by paragraph, before anything goes to the
// chapter.
import { useMemo, useState } from 'react';
import { faultName } from '@/engines/writings/rehearsal/narrate';
import { wordsIn } from '@/engines/writings/rehearsal/text';
import { keptBeats, markOf } from '@/engines/writings/rehearsal/tree';
import type { Draft, DraftParagraph } from '@/engines/writings/rehearsal/types';
import { editRehearsal } from '@/services/rehearsal/store';
import type { RehearsalCopy } from './copy';
import type { OpenRehearsal } from './useRehearsal';

interface Props { open: OpenRehearsal; copy: RehearsalCopy; locale: 'es' | 'en'; onTell: () => void; onRetell: (index: number, why: string) => void; onSend: (paragraphs: string[]) => void; sending: boolean; onBack: () => void }

export default function PagesView({ open, copy, locale, onTell, onRetell, onSend, sending, onBack }: Props) {
  const { rehearsal, live, session } = open, { draft } = rehearsal, telling = live.phase === 'telling' && live.paragraph === null;
  const [out, setOut] = useState<ReadonlySet<number>>(new Set()), [chosen, setChosen] = useState<number | null>(null);
  const kept = useMemo(() => draft?.paragraphs.filter((_, index) => !out.has(index)) ?? [], [draft, out]);
  if (!draft || telling) return (
    <div className="wh-reh-page"><article className="wh-reh-paper wh-reh-telling">{telling ? <p role="status"><span className="h-carga">{copy.telling}</span></p> : <button type="button" className="h-btn h-btn-1" onClick={onTell}>{copy.tell}</button>}
      <p>{telling ? <button type="button" className="h-btn h-btn-s" onClick={() => void session.stop()}>{copy.pause}</button> : <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={onBack}>{copy.backToScene}</button>}</p></article></div>
  );
  const old = draft.of !== undefined && draft.of !== markOf(keptBeats(open.path, open.take));
  const pick = (version: NonNullable<Draft['versions']>[number]) => { setOut(new Set()); setChosen(null); void editRehearsal(rehearsal.id, (row) => row.draft ? { draft: { ...row.draft, manner: version.manner, paragraphs: version.paragraphs, distance: version.distance, versions: row.draft.versions?.map((other) => other.manner === row.draft!.manner ? { ...other, paragraphs: row.draft!.paragraphs } : other) } } : {}); };
  const write = (index: number, text: string) => void editRehearsal(rehearsal.id, (row) => row.draft ? { draft: { ...row.draft, paragraphs: row.draft.paragraphs.map((paragraph, at) => at === index ? { ...paragraph, text, faults: undefined } : paragraph) } } : {});
  const toggle = (index: number) => setOut((now) => { const next = new Set(now); if (next.has(index)) next.delete(index); else next.add(index); return next; });
  return (
    <div className="wh-reh-page">
      <div className="wh-reh-versions">
        <div className="h-seg" role="group">
          {(draft.versions ?? []).map((version) => <button key={version.manner} type="button" aria-pressed={version.manner === draft.manner} onClick={() => pick(version)}>{copy.manners[version.manner]}</button>)}
        </div>
        <small>{copy.words(kept.reduce((sum, { text }) => sum + wordsIn(text).length, 0))}{draft.distance !== undefined && `, ${copy.near(Math.round((1 - draft.distance) * 100))}`}</small>
        <span className="h-crece" />
        {old && <small role="status">{copy.oldPages}</small>}
        <button type="button" className="h-btn h-btn-0" disabled={live.phase !== 'idle'} onClick={onTell}>{copy.tellAgain}</button>
        <button type="button" className="h-btn h-btn-1" disabled={!kept.length || sending || live.phase !== 'idle'} onClick={() => onSend(kept.map(({ text }) => text))}>{copy.toChapter}</button>
      </div>
      <article className="wh-reh-paper wh-reh-prose" aria-label={copy.toChapter}>
        {draft.paragraphs.map((paragraph, index) => <Paragraph key={`${draft.manner}:${index}:${paragraph.text.length}`} {...{ paragraph, copy, locale }} out={out.has(index)} chosen={chosen === index} busy={live.phase === 'telling' && live.paragraph === index}
          onChoose={() => setChosen(chosen === index ? null : index)} onOut={() => toggle(index)} onWrite={(text) => write(index, text)} onRetell={(why) => onRetell(index, why)} />)}
      </article>
    </div>
  );
}

function Paragraph({ paragraph, out, chosen, busy, copy, locale, onChoose, onOut, onWrite, onRetell }: { paragraph: DraftParagraph; out: boolean; chosen: boolean; busy: boolean; onChoose: () => void; onOut: () => void; onWrite: (text: string) => void; onRetell: (why: string) => void } & Pick<Props, 'copy' | 'locale'>) {
  const [mode, setMode] = useState<'write' | 'why' | null>(null), [text, setText] = useState('');
  const send = () => { const said = text.trim(); setMode(null); if (mode === 'write') { if (said) onWrite(said); } else onRetell(said); };
  return (
    <div className="wh-reh-para" data-chosen={chosen || undefined} data-out={out || undefined} data-faults={paragraph.faults?.length || undefined}>
      <button type="button" className="wh-reh-text" data-look="content" aria-expanded={chosen} onClick={onChoose}>{paragraph.text}</button>
      {(chosen || busy) && <aside className="wh-reh-margin">
        {paragraph.faults?.map((fault) => <p key={`${fault.id}${fault.quote}`}><i>{faultName(fault, locale)}</i> «{fault.quote}»</p>)}
        {busy ? <p role="status"><span className="h-carga">{copy.telling}</span></p> : mode ? (
          <form className="wh-reh-ask" onSubmit={(event) => { event.preventDefault(); send(); }}>
            <label>{mode === 'write' ? copy.edit : copy.how}<textarea className="h-campo" rows={mode === 'write' ? 7 : 2} autoFocus value={text} placeholder={mode === 'why' ? copy.howHint : ''} onChange={(event) => setText(event.target.value)} /></label>
            <span><button type="submit" className="h-btn h-btn-s">{mode === 'write' ? copy.save : copy.mendThis}</button><button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => setMode(null)}>{copy.cancel}</button></span>
          </form>
        ) : <div className="wh-reh-do">
          <button type="button" className="h-btn h-btn-s" onClick={() => { setText(''); setMode('why'); }}>{copy.mendThis}</button>
          <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={() => { setText(paragraph.text); setMode('write'); }}>{copy.edit}</button>
          <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={onOut}>{out ? copy.putBack : copy.leaveOut}</button>
        </div>}
      </aside>}
    </div>
  );
}
