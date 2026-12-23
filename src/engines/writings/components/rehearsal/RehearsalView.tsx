// Rehearsing a scene: the characters improvise from the author's opening, each
// knowing only what they have lived, and the author directs. The scene on the
// left; who is there and its takes beside it.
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
import type { CodexEntry, Writing } from '@/types';
import type { WritingsPageProps } from '../extras/types';
import { button, card, field, icon, iconOn, notice, quiet, small, tab as tabClass } from '../ui';
import { listed, type RehearsalCopy } from './copy';
import CastPanel from './CastPanel';
import ComparePage from './ComparePage';
import Composer from './Composer';
import NewRehearsal from './NewRehearsal';
import PagesView from './PagesView';
import RoleFile from './RoleFile';
import ScenePage from './ScenePage';
import TakesPanel from './TakesPanel';
import { troubleText, type Problem } from './trouble';
import { useCopy, useRehearsal, useSceneVoices } from './useRehearsal';

const NO_CARDS: CodexEntry[] = [];

export default function RehearsalView({ projectId, eraId, value, params, writingId = '', onClose, onGo }: WritingsPageProps) {
  const { copy, locale } = useCopy(), [problem, setProblem] = useState<Problem | null>(null), [first, setFirst] = useState<string | null>(null);
  const from = params.get('at'), at = from !== null && /^\d+$/.test(from) ? Number(from) : undefined;
  const open = (id: string, begin: boolean, chapter = writingId) => { setProblem(null); if (begin) setFirst(id); onGo({ rehearsal: id, ...(chapter ? { writing: chapter } : {}) }); };
  if (value !== 'new') return <Rehearsing key={value} {...{ projectId, copy, locale, onClose, writingId }} id={value} begin={first === value} onOpen={open} />;
  return (
    <div className="@container space-y-4" data-testid="rehearsal-new">
      <Back copy={copy} onClick={() => onClose(writingId || undefined)} />
      <h1 className="font-serif text-2xl font-bold text-text-primary">{copy.title}</h1>
      {problem && <Trouble problem={problem} projectId={projectId} copy={copy} onClose={() => setProblem(null)} />}
      <NewRehearsal key={writingId} {...{ projectId, eraId, copy, locale, writingId, at }} onOpen={open} onProblem={setProblem} />
    </div>
  );
}

const Back = ({ copy, onClick }: { copy: RehearsalCopy; onClick: () => void }) => <button type="button" className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-accent-gold" data-testid="rehearsal-back" onClick={onClick}><ArrowLeft size={15} aria-hidden="true" />{copy.back}</button>;

function Trouble({ problem, projectId, copy, onClose }: { problem: Problem; projectId: string; copy: RehearsalCopy; onClose: () => void }) {
  const { text, remote } = troubleText(problem.error, copy);
  return <div className={notice} role="alert"><span className="min-w-0 flex-1">{text}</span>
    {problem.retry && <button type="button" className={small} onClick={() => { if (remote) allowRemote(projectId); onClose(); problem.retry!(); }}>{remote ? copy.allow : copy.retry}</button>}
    <button type="button" className={quiet} onClick={onClose}>{copy.close}</button>
  </div>;
}

function Rehearsing({ projectId, writingId, id, begin, copy, locale, onOpen, onClose }: { projectId: string; writingId: string; id: string; begin: boolean; copy: RehearsalCopy; locale: 'es' | 'en'; onOpen: (id: string, start: boolean, writingId?: string) => void; onClose: WritingsPageProps['onClose'] }) {
  const open = useRehearsal(id), [problem, setProblem] = useState<Problem | null>(null), [side, setSide] = useState<'cast' | 'takes'>('cast'), [chosen, setChosen] = useState<string | null>(null), [picked, setPicked] = useState<readonly string[]>([]), [against, setAgainst] = useState<string | null>(null);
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
  if (open === undefined) return <p className="py-10 text-center text-sm text-text-muted" role="status"><span className="animate-pulse">{copy.loading}</span></p>;
  if (!open) return <div className="space-y-4"><Back copy={copy} onClick={() => onClose(writingId || undefined)} /><p className="text-sm text-text-muted">{copy.gone}</p></div>;

  const { rehearsal, session, live } = open, title = rehearsal.title || listed(rehearsal.setup.roles.map(({ name }) => name), copy.and);
  const leave = () => { void session.stop(); voices.quiet(); onClose(rehearsal.writingId || undefined); };
  const readPages = async (setup: Setup) => { const rows = eraId ? await listEraRows<Writing>({ projectId, eraId }, 'writings') : await db.writings.where('projectId').equals(projectId).toArray(), own = rows.find((row) => row.id === rehearsal.writingId); return pagesFor(rows, rehearsal.writingId, openingAt(own?.content ?? '', rehearsal.spot.paragraph, setup.lang)); };
  const tell = () => { setPages(true); act(async () => session.tell(await readPages(rehearsal.setup))); };
  const retell = (index: number, why: string) => act(async () => session.retell(index, why, await readPages(rehearsal.setup)));
  const send = (paragraphs: string[]) => {
    setSending(true); setProblem(null);
    void sendToChapter(rehearsal, paragraphs).then(() => { toast.success(copy.sent); leave(); }, (error: unknown) => { setSending(false); setProblem({ error, retry: () => send(paragraphs) }); });
  };
  const remove = () => void session.stop().then(() => removeRehearsal(id)).then((bundle) => { onClose(rehearsal.writingId || undefined); toast.withAction('info', copy.removed, { label: copy.undo, onAction: () => restoreRehearsal(bundle) }); });
  const telling = pages || live.phase === 'telling', other = against && against !== open.take.id && rehearsal.takes.some(({ id: take }) => take === against) ? against : null;
  const show = (beat: string) => { setChosen(beat); requestAnimationFrame(() => document.querySelector(`[data-beat="${CSS.escape(beat)}"]`)?.scrollIntoView({ block: 'nearest' })); };
  const move = (step: number) => { const rows = open.path.filter(({ kind }) => kind === 'turn'), at = rows.findIndex((beat) => beat.id === chosen), next = rows[at < 0 ? step > 0 ? 0 : rows.length - 1 : Math.max(0, Math.min(rows.length - 1, at + step))]; if (next) show(next.id); };

  return (
    <div className="@container space-y-4" data-testid="rehearsal" onKeyDown={(event) => {
      if ((event.target as Element).closest('input, textarea, select') || event.altKey || event.ctrlKey || event.metaKey || telling || other) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); move(event.key === 'ArrowDown' ? 1 : -1); }
    }}>
      <Back copy={copy} onClick={leave} />
      <header className="flex flex-wrap items-center gap-2">
        <textarea key={rehearsal.id} rows={1} className="min-w-40 flex-1 resize-none [field-sizing:content] border-none bg-transparent font-serif text-2xl font-bold text-text-primary outline-none" defaultValue={title} aria-label={copy.rename} data-testid="rehearsal-title" onBlur={(event) => { const next = event.target.value.replace(/\s+/g, ' ').trim(); if (next && next !== title) void editRehearsal(id, () => ({ title: next })); }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} />
        {past.length > 1 && <select className={`${field} max-w-48`} aria-label={copy.others} value={id} onChange={(event) => onOpen(event.target.value, false, rehearsal.writingId)}>{past.map((row) => <option key={row.id} value={row.id}>{row.title} ({copy.turns(row.turns)})</option>)}</select>}
        <button type="button" className={button} onClick={() => { void session.stop(); onOpen('new', false, rehearsal.writingId); }}><Plus size={13} aria-hidden="true" />{copy.again}</button>
        <button type="button" className={voices.on ? iconOn : icon} aria-pressed={voices.on} title={voices.on ? copy.silence : copy.aloud} aria-label={copy.aloud} onClick={voices.toggle}><Volume2 size={15} aria-hidden="true" /></button>
        <button type="button" className={icon} title={copy.remove} aria-label={copy.remove} onClick={remove}><Trash2 size={15} aria-hidden="true" /></button>
        <button type="button" className={button} aria-pressed={telling} data-testid="rehearsal-tell" disabled={!open.path.some(({ kind }) => kind === 'turn')} onClick={() => telling ? setPages(false) : rehearsal.draft?.takeId === open.take.id ? setPages(true) : tell()}>{telling ? copy.backToScene : copy.tell}</button>
      </header>
      {problem && <Trouble problem={problem} projectId={projectId} copy={copy} onClose={() => setProblem(null)} />}
      {voices.problem && <div className={notice} role="alert"><span className="min-w-0 flex-1">{voices.problem.closed ? copy.voicesClosed : voices.problem.message}</span>{voices.problem.closed && <button type="button" className={small} disabled={voices.opening} onClick={() => void voices.open()}>{voices.opening ? copy.openingBoltagon : copy.openBoltagon}</button>}</div>}
      <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 rounded-xl border border-border bg-surface">
          {telling ? <PagesView {...{ open, copy, locale, sending }} onTell={tell} onRetell={retell} onSend={send} onBack={() => setPages(false)} />
            : other ? <ComparePage {...{ open, copy, picked }} against={other} onPick={setPicked} onClose={() => setAgainst(null)} />
              : <ScenePage {...{ open, voices, copy, locale, chosen, act, picked }} onPick={setPicked} onChoose={setChosen} onTell={tell} />}
          {!telling && <Composer {...{ open, copy, act, note }} />}
        </div>
        <aside className={`${card} shadow-lg shadow-black/10 @3xl:sticky @3xl:top-4 @3xl:max-h-[calc(100vh-20rem)] @3xl:overflow-y-auto`}>
          {file ? <RoleFile key={file} {...{ open, held, copy, act }} roleId={file} onClose={() => setFile(null)} /> : <>
            <div role="tablist" className="m-3 mb-0 grid grid-cols-2 gap-1 rounded-lg bg-deep p-1">{(['cast', 'takes'] as const).map((tab) => <button key={tab} type="button" role="tab" aria-selected={side === tab} data-testid={`rehearsal-tab-${tab}`} className={tabClass(side === tab)} onClick={() => setSide(tab)}>{copy[tab]}</button>)}</div>
            {side === 'cast' ? <CastPanel {...{ open, copy, act }} onFile={setFile} onNote={(role) => { setPages(false); setNote({ role, n: (note?.n ?? 0) + 1 }); }} />
              : <TakesPanel {...{ open, copy, act }} against={other} onAgainst={(take) => { setPages(false); setAgainst(take); }} onChoose={(beat) => { setPages(false); setAgainst(null); show(beat); }} />}
          </>}
        </aside>
      </div>
    </div>
  );
}
