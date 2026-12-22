// Rehearsing a scene: the characters improvise from the author's opening, each
// knowing only what they have lived, and the author directs. One screen: who is
// there on the left, the scene on paper, the takes on the right.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Plus, Trash2, Volume2 } from 'lucide-react';
import { db } from '@/db';
import { toast } from '@/components/common/toast';
import type { Setup } from '@/engines/writings/rehearsal/types';
import { ownView, openingAt, pagesFor } from '@/services/rehearsal/brief';
import { sendToChapter } from '@/services/rehearsal/chapter';
import { allowRemote } from '@/services/rehearsal/model';
import { sessionFor } from '@/services/rehearsal/session';
import { editRehearsal, listRehearsals, removeRehearsal, restoreRehearsal } from '@/services/rehearsal/store';
import { listEraRows } from '@/services/worldEras/store';
import { useWorldEraScope } from '@/services/worldEras/hooks';
import type { CodexEntry, Writing } from '@/types';
import { listed, type RehearsalCopy } from './copy';
import CastPanel from './CastPanel';
import Composer from './Composer';
import NewRehearsal from './NewRehearsal';
import ComparePage from './ComparePage';
import PagesView from './PagesView';
import RoleFile from './RoleFile';
import ScenePage from './ScenePage';
import TakesPanel from './TakesPanel';
import { troubleText, type Problem } from './trouble';
import { usePaperTone } from '../chapterPage';
import { useCopy, useRehearsal, useRoom, useSceneVoices } from './useRehearsal';
import './rehearsal.css';

export interface RehearsalStart { writingId: string; /** A rehearsal, or a new one. */ id: string | 'new'; /** Paragraph the scene goes on from. */ at?: number }
interface Props { projectId: string; start: RehearsalStart; onOpen: (id: string, writingId: string) => void; /** `proposal`: what has just been sent to the chapter, to be shown there. */ onClose: (writingId: string, proposal?: string) => void }
const NO_CARDS: CodexEntry[] = [];

export default function RehearsalView({ projectId, start, onOpen, onClose }: Props) {
  const { copy, locale } = useCopy(), { eraId } = useWorldEraScope(projectId), [problem, setProblem] = useState<Problem | null>(null), [first, setFirst] = useState<string | null>(null);
  const open = (id: string, begin: boolean, writingId = start.writingId) => { setProblem(null); if (begin) setFirst(id); onOpen(id, writingId); };
  const root = useRef<HTMLDivElement>(null), [paper] = usePaperTone();
  useRoom(root);
  return <div ref={root} className="wh-chapter wh-reh" data-wh-paper={paper}>{start.id === 'new' ? (
    <div className="wh-reh-frame" data-testid="rehearsal-new">
      <header className="wh-chapter-top"><div className="wh-chapter-bar"><Back copy={copy} onClick={() => onClose(start.writingId)} /><b>{copy.title}</b></div></header>
      {problem && <Trouble problem={problem} projectId={projectId} copy={copy} onClose={() => setProblem(null)} />}
      <NewRehearsal key={start.writingId} {...{ projectId, eraId, copy, locale }} writingId={start.writingId} at={start.at} onOpen={open} onProblem={setProblem} />
    </div>
  ) : <Rehearsing key={start.id} {...{ projectId, copy, locale, onClose }} id={start.id} begin={first === start.id} writingId={start.writingId} onOpen={open} />}</div>;
}

const Back = ({ copy, onClick }: { copy: RehearsalCopy; onClick: () => void }) => <button type="button" className="h-btn h-btn-0" title={copy.back} aria-label={copy.back} onClick={onClick}><ArrowLeft size={15} aria-hidden="true" /></button>;

function Trouble({ problem, projectId, copy, onClose }: { problem: Problem; projectId: string; copy: RehearsalCopy; onClose: () => void }) {
  const { text, remote } = troubleText(problem.error, copy);
  return <div className="h-aviso" role="alert"><span className="h-crece">{text}</span>
    {remote && problem.retry && <button type="button" className="h-btn h-btn-s" onClick={() => { allowRemote(projectId); onClose(); problem.retry!(); }}>{copy.allow}</button>}
    {!remote && problem.retry && <button type="button" className="h-btn h-btn-s" onClick={() => { onClose(); problem.retry!(); }}>{copy.retry}</button>}
    <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={onClose}>{copy.close}</button>
  </div>;
}

type Side = 'scene' | 'cast' | 'takes';

function Rehearsing({ projectId, writingId, id, begin, copy, locale, onOpen, onClose }: { projectId: string; writingId: string; id: string; begin: boolean; copy: RehearsalCopy; locale: 'es' | 'en'; onOpen: (id: string, start: boolean, writingId?: string) => void; onClose: Props['onClose'] }) {
  const open = useRehearsal(id), [problem, setProblem] = useState<Problem | null>(null), [side, setSide] = useState<Side>('scene'), [chosen, setChosen] = useState<string | null>(null), [picked, setPicked] = useState<readonly string[]>([]), [against, setAgainst] = useState<string | null>(null);
  const [file, setFile] = useState<string | null>(null), [note, setNote] = useState<{ role: string; n: number } | null>(null), [pages, setPages] = useState(false), [sending, setSending] = useState(false);
  const eraId = open?.rehearsal.eraId, codex = useLiveQuery(() => eraId ? listEraRows<CodexEntry>({ projectId, eraId }, 'codexEntries') : db.codexEntries.where('projectId').equals(projectId).toArray(), [projectId, eraId]) ?? NO_CARDS;
  const chapter = open?.rehearsal.writingId || writingId, past = useLiveQuery(() => chapter ? listRehearsals(projectId, chapter) : [], [projectId, chapter]) ?? [], voices = useSceneVoices(open, codex);

  // What goes wrong is said once, with the way to try again beside it.
  const act = useCallback((work: () => Promise<unknown>) => { const go = () => { setProblem(null); void work().catch((error: unknown) => setProblem({ error, retry: go })); }; go(); }, []);

  // A scene just set up reads its opening and starts on its own.
  const begun = useRef(false);
  useEffect(() => {
    if (!begin || begun.current || !open || open.path.length) return;
    begun.current = true;
    act(() => sessionFor(id).play());
  }, [begin, id, open, act]);
  useEffect(() => () => { void sessionFor(id).stop(); }, [id]);

  const held = useMemo(() => { const entry = codex.find((row) => row.id === open?.rehearsal.setup.roles.find(({ id: own }) => own === file)?.characterId); return entry ? ownView(entry).kept : []; }, [codex, file, open]);
  if (open === undefined) return <p className="wh-reh-empty" role="status"><span className="h-carga">{copy.loading}</span></p>;
  if (!open) return <div className="wh-reh-empty"><p>{copy.gone}</p><button type="button" className="h-btn" onClick={() => onClose(writingId)}>{copy.back}</button></div>;

  const { rehearsal, session, live } = open, title = rehearsal.title || listed(rehearsal.setup.roles.map(({ name }) => name), copy.and);
  const leave = (proposal?: string) => { void session.stop(); voices.quiet(); onClose(rehearsal.writingId, proposal); };
  const readPages = async (setup: Setup) => { const rows = eraId ? await listEraRows<Writing>({ projectId, eraId }, 'writings') : await db.writings.where('projectId').equals(projectId).toArray(), own = rows.find((row) => row.id === rehearsal.writingId); return pagesFor(rows, rehearsal.writingId, openingAt(own?.content ?? '', rehearsal.spot.paragraph, setup.lang)); };
  const tell = () => { setPages(true); setSide('scene'); act(async () => session.tell(await readPages(rehearsal.setup))); };
  const retell = (index: number, why: string) => act(async () => session.retell(index, why, await readPages(rehearsal.setup)));
  const send = (paragraphs: string[]) => {
    setSending(true); setProblem(null);
    void sendToChapter(rehearsal, paragraphs).then((sent) => { toast.success(copy.sent); leave(sent.kind === 'proposal' ? sent.id : undefined); }, (error: unknown) => { setSending(false); setProblem({ error, retry: () => send(paragraphs) }); });
  };
  const remove = () => void session.stop().then(() => removeRehearsal(id)).then((bundle) => { onClose(rehearsal.writingId); toast.withAction('info', copy.removed, { label: copy.undo, onAction: () => restoreRehearsal(bundle) }); });
  const telling = pages || live.phase === 'telling';
  const show = (id: string) => { setChosen(id); requestAnimationFrame(() => document.querySelector(`[data-beat="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' })); };
  const move = (step: number) => { const rows = open.path.filter(({ kind }) => kind === 'turn'), at = rows.findIndex((beat) => beat.id === chosen), next = rows[at < 0 ? step > 0 ? 0 : rows.length - 1 : Math.max(0, Math.min(rows.length - 1, at + step))]; if (next) show(next.id); };

  return (
    <div className="wh-reh-frame" data-testid="rehearsal" data-side={side} onKeyDown={(event) => {
      if ((event.target as Element).closest('input, textarea, select, [role="menu"]') || event.altKey || event.ctrlKey || event.metaKey || telling) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); move(event.key === 'ArrowDown' ? 1 : -1); }
    }}>
      <header className="wh-chapter-top"><div className="wh-chapter-bar">
        <Back copy={copy} onClick={() => leave()} />
        <input key={rehearsal.id} className="wh-reh-title" defaultValue={title} aria-label={copy.rename} onBlur={(event) => { const next = event.target.value.trim(); if (next && next !== title) void editRehearsal(id, () => ({ title: next })); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        <span className="h-crece" />
        {past.length > 1 && <select className="h-sel wh-reh-pick" aria-label={copy.others} value={id} onChange={(event) => onOpen(event.target.value, false, rehearsal.writingId)}>{past.map((row) => <option key={row.id} value={row.id}>{row.title} ({copy.turns(row.turns)})</option>)}</select>}
        <button type="button" className="h-btn h-btn-0" aria-label={copy.again} title={copy.again} onClick={() => { void session.stop(); onOpen('new', false, rehearsal.writingId); }}><Plus size={15} aria-hidden="true" /><span className="wh-reh-wide">{copy.again}</span></button>
        <button type="button" className="h-btn h-btn-0 h-btn-i" aria-pressed={voices.on} title={voices.on ? copy.silence : copy.aloud} aria-label={copy.aloud} onClick={voices.toggle}><Volume2 size={15} aria-hidden="true" /></button>
        <button type="button" className="h-btn h-btn-0 h-btn-i" title={copy.remove} aria-label={copy.remove} onClick={remove}><Trash2 size={15} aria-hidden="true" /></button>
        <button type="button" className="h-btn" aria-pressed={telling} disabled={!open.path.some(({ kind }) => kind === 'turn')} onClick={() => telling ? setPages(false) : rehearsal.draft?.takeId === open.take.id ? setPages(true) : tell()}>{telling ? copy.backToScene : copy.tell}</button>
      </div></header>
      {problem && <Trouble problem={problem} projectId={projectId} copy={copy} onClose={() => setProblem(null)} />}
      {voices.problem && <div className="h-aviso" role="alert"><span className="h-crece">{voices.problem.closed ? copy.voicesClosed : voices.problem.message}</span>{voices.problem.closed && <button type="button" className="h-btn h-btn-s" disabled={voices.opening} onClick={() => void voices.open()}>{voices.opening ? copy.openingBoltagon : copy.openBoltagon}</button>}</div>}
      <nav className="h-tabs wh-reh-tabs" role="tablist">{(['scene', 'cast', 'takes'] as const).map((tab) => <button key={tab} type="button" role="tab" aria-selected={side === tab} onClick={() => setSide(tab)}>{copy[tab]}</button>)}</nav>
      <div className="wh-reh-body">
        <aside className="wh-reh-left" aria-label={copy.cast}><CastPanel {...{ open, copy, act }} onFile={(role) => { setFile(role); setSide('takes'); }} onNote={(role) => { setPages(false); setSide('scene'); setNote({ role, n: (note?.n ?? 0) + 1 }); }} /></aside>
        <main className="wh-reh-main">
          <div className="wh-reh-scroll">{telling ? <PagesView {...{ open, copy, locale, sending }} onTell={tell} onRetell={retell} onSend={send} onBack={() => setPages(false)} /> : against && against !== open.take.id && rehearsal.takes.some(({ id: other }) => other === against) ? <ComparePage {...{ open, against, copy, picked }} onPick={setPicked} onClose={() => setAgainst(null)} /> : <ScenePage {...{ open, voices, copy, locale, chosen, act, picked }} onPick={setPicked} onChoose={setChosen} onTell={tell} />}</div>
          {!telling && <Composer {...{ open, copy, act, note }} />}
        </main>
        <aside className="wh-reh-right" aria-label={file ? copy.file : copy.takes}>{file ? <RoleFile key={file} {...{ open, held, copy, act }} roleId={file} onClose={() => { setFile(null); if (window.innerWidth < 1024) setSide('cast'); }} /> : <TakesPanel {...{ open, copy, act, against }} onAgainst={(id) => { setPages(false); setSide('scene'); setAgainst(id); }} onChoose={(id) => { setPages(false); setAgainst(null); setSide('scene'); show(id); }} />}</aside>
      </div>
    </div>
  );
}
