// ============================================================================
// «Sources and deliveries», beside the chapter
// ============================================================================
//
// The sections this chapter received with their quotes, in the order they are
// in now: open a quote's source, move a section, take or leave the newer
// wording that arrived for a paragraph already edited. Below, the way out: the
// chapter as a presentation or into the archive, and what came of each.

import { useEffect, useId, useState } from 'react';
import { liveQuery } from 'dexie';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Quote } from 'lucide-react';
import FamilyLink from '@/components/family/FamilyLink';
import { familyAppName, fill } from '@/components/family/useFamilyOpen';
import { db } from '@/db';
import { notifyDataChanged } from '@/engines/_shared/dataChanged';
import { useTranslation } from '@/i18n/useTranslation';
import { dropPending, moveSection, takePending, viewDraft, type BlockView } from '@/services/evidenceDraft/edit';
import { atlasProjects, kafkaDossiers, refreshSent, sendChapter, type AtlasProject, type KafkaDossier } from '@/services/evidenceDraft/send';
import { DeliveryProblem } from '@/services/evidenceDraft/types';
import { parseFamilyUri } from '@/services/familyOpen/targets';
import type { Writing } from '@/types';

const button = 'inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-text-primary hover:border-accent-gold hover:text-accent-gold focus-visible:outline focus-visible:outline-accent-gold disabled:opacity-50';
const field = 'w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-text-primary outline-none focus:border-accent-gold';
const NEW = '__new__';

interface Props {
  writingId: string;
  /** The chapter as it is in the editor, unsaved words included. */
  content: string;
  /** Save what is on screen before the stored chapter is changed or sent. */
  prepare: () => Promise<boolean>;
  onOpen: (writingId: string, quote: string) => void;
}

export default function EvidenceDraftPanel({ writingId, content, prepare, onOpen }: Props) {
  const { t, locale } = useTranslation();
  const ids = useId();
  const [open, setOpen] = useState<boolean | null>(null);
  const [row, setRow] = useState<Writing | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [destination, setDestination] = useState<'cicero' | 'kafka'>('cicero');
  const [projects, setProjects] = useState<AtlasProject[] | null>(null);
  const [dossiers, setDossiers] = useState<KafkaDossier[] | null>(null);
  const [project, setProject] = useState('');
  const [dossier, setDossier] = useState('');
  const [newDossier, setNewDossier] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const subscription = liveQuery(() => db.writings.get(writingId)).subscribe({ next: setRow, error: () => setRow(undefined) });
    return () => subscription.unsubscribe();
  }, [writingId]);

  const received = row?.evidenceDraft?.blocks.length ?? 0;
  const shown = open ?? received > 0;
  const [sections, setSections] = useState<BlockView[]>([]);
  useEffect(() => {
    if (!shown || !row?.evidenceDraft) return;
    // Reading the document costs an editor: wait until the typing pauses.
    const timer = setTimeout(() => setSections(viewDraft(row, content)), 350);
    return () => clearTimeout(timer);
  }, [shown, row, content]);
  const visible = row?.evidenceDraft ? sections : [];
  const waiting = visible.reduce((sum, section) => sum + section.parts.filter(part => part.pending).length, 0);

  const say = (problem: unknown) => {
    const code = problem instanceof DeliveryProblem ? problem.code : 'failed';
    const key = `evidenceDraft.error.${code}`;
    const words = t(key);
    setError(words === key ? fill(t('evidenceDraft.error.other'), { code }) : words);
  };
  const run = async (work: () => Promise<string | void>) => {
    setBusy(true); setError(''); setStatus('');
    try {
      if (!await prepare()) { setError(t('evidenceDraft.error.unsaved')); return; }
      setStatus(await work() ?? '');
    } catch (problem) { say(problem); } finally { setBusy(false); }
  };
  /** A change to the stored chapter, announced so the editor beside shows it. */
  const change = (work: () => Promise<unknown>) => void run(async () => {
    await work();
    notifyDataChanged({ source: 'other', table: 'writings', entityId: writingId });
  });
  const choose = async (next: 'cicero' | 'kafka') => {
    setDestination(next); setSending(true); setError('');
    try {
      const all = projects ?? await atlasProjects();
      setProjects(all);
      const came = row?.evidenceDraft?.blocks.map(block => block.project.uri) ?? [];
      setProject(current => current || (all.find(item => came.includes(item.ref.uri)) ?? (all.length === 1 ? all[0] : undefined))?.id || '');
      if (next === 'kafka') {
        const files = await kafkaDossiers();
        setDossiers(files);
        setDossier(current => current || files[0]?.ref.uri || NEW);
      }
    } catch (problem) { say(problem); }
  };
  const send = () => run(async () => {
    const sent = await sendChapter(writingId, {
      destination, atlasProject: project || undefined,
      ...(destination === 'kafka' ? dossier === NEW ? { newDossier: newDossier.trim() || row?.title } : { dossier } : {}),
    });
    if (sent.status === 'failed') throw new DeliveryProblem(sent.code ?? 'failed');
    setNewDossier('');
    return fill(t(sent.status === 'done' ? 'evidenceDraft.sent' : 'evidenceDraft.sentPending'), { app: familyAppName(destination) });
  });

  const move = (section: BlockView, before: BlockView | null) => change(() => moveSection(writingId, section.id, before?.id ?? null));
  const present = visible.filter(section => section.present);
  const history = [...(row?.familySent ?? [])].reverse();

  return (
    <section aria-label={t('evidenceDraft.title')} data-testid="evidence-draft-panel" className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg shadow-black/10">
      <button type="button" onClick={() => setOpen(!shown)} aria-expanded={shown} className="flex w-full items-center gap-2 border-b border-border px-3 py-2.5 text-left">
        {shown ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        <Quote size={15} className="text-accent-gold" aria-hidden="true" />
        <h2 className="flex-1 text-xs font-bold text-text-primary">{t('evidenceDraft.title')}</h2>
        {waiting > 0 && <span className="rounded-full bg-amber-500/20 px-1.5 text-[10px] font-semibold text-amber-300">{waiting}</span>}
      </button>
      {shown && (
        <div className="space-y-3 p-3 text-xs">
          {error && <p role="alert" className="break-words text-danger">{error}</p>}
          <p role="status" aria-live="polite" className={status ? 'break-words text-text-secondary' : 'sr-only'}>{status}</p>
          {received === 0 && <p className="text-text-secondary">{t('evidenceDraft.empty')}</p>}
          <ol className="m-0 list-none space-y-3 p-0">
            {visible.map(section => {
              const at = present.indexOf(section);
              const edited = section.parts.filter(part => part.state === 'edited').length;
              const app = familyAppName(parseFamilyUri(section.origin.uri)?.app ?? '');
              return (
                <li key={section.id} data-testid="evidence-section" data-section-key={section.key} className="space-y-2 rounded-lg border border-border p-2">
                  <div className="flex items-start gap-1">
                    <button type="button" className="min-w-0 flex-1 break-words text-left font-medium text-text-primary hover:text-accent-gold" disabled={!section.present} onClick={() => onOpen(writingId, section.opening)}>{section.heading}</button>
                    {section.present && <>
                      <button type="button" className={button} disabled={busy || at <= 0} aria-label={fill(t('evidenceDraft.up'), { title: section.heading })} onClick={() => move(section, present[at - 1])}><ArrowUp size={12} aria-hidden="true" /></button>
                      <button type="button" className={button} disabled={busy || at === present.length - 1} aria-label={fill(t('evidenceDraft.down'), { title: section.heading })} onClick={() => move(section, present[at + 2] ?? null)}><ArrowDown size={12} aria-hidden="true" /></button>
                    </>}
                  </div>
                  <p className="text-[11px] text-text-dim">
                    {section.present ? edited ? fill(t(edited === 1 ? 'evidenceDraft.edited1' : 'evidenceDraft.edited'), { n: String(edited) }) : t('evidenceDraft.asDelivered') : t('evidenceDraft.removed')}
                    {' · '}{new Date(section.receivedAt).toLocaleDateString(locale)}
                  </p>
                  {section.parts.filter(part => part.pending).map(part => (
                    <div key={part.id} data-testid="evidence-pending" className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2">
                      <p className="text-[11px] text-text-secondary">{t('evidenceDraft.pending')}</p>
                      <p className="whitespace-pre-wrap break-words text-text-primary">{part.pending}</p>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={button} disabled={busy} onClick={() => change(() => takePending(writingId, section.id, part.id))}>{t('evidenceDraft.take')}</button>
                        <button type="button" className={button} disabled={busy} onClick={() => change(() => dropPending(writingId, section.id, part.id))}>{t('evidenceDraft.keep')}</button>
                      </div>
                    </div>
                  ))}
                  <ul className="m-0 list-none space-y-1.5 p-0">
                    {section.citations.map(citation => (
                      <li key={citation.id} data-testid="evidence-citation" className="space-y-0.5">
                        <p className="line-clamp-3 break-words text-text-secondary"><span className="text-accent-gold">{citation.label}</span> {citation.excerpt}</p>
                        <FamilyLink uri={citation.source.uri} locator={citation.source.locator} title={t(citation.present ? 'evidenceDraft.openQuote' : 'evidenceDraft.openQuoteGone')} />
                      </li>
                    ))}
                    {section.parts.filter(part => part.file && part.state !== 'removed').map(part => (
                      <li key={part.id}><FamilyLink uri={part.file!.uri} locator={part.file!.locator} title={t('evidenceDraft.figure')} /></li>
                    ))}
                  </ul>
                  <FamilyLink uri={section.origin.uri} locator={section.origin.locator} title={fill(t('evidenceDraft.origin'), { app })} />
                </li>
              );
            })}
          </ol>
          <div className="space-y-2 border-t border-border pt-3">
            <h3 className="text-[11px] font-semibold text-text-primary">{t('evidenceDraft.sendTitle')}</h3>
            <div className="flex flex-wrap gap-1.5">
              {(['cicero', 'kafka'] as const).map(app => (
                <button key={app} type="button" className={button} aria-pressed={sending && destination === app} disabled={busy} onClick={() => void choose(app)}>{t(`evidenceDraft.to.${app}`)}</button>
              ))}
            </div>
            {sending && projects && (
              <form className="space-y-2" onSubmit={event => { event.preventDefault(); void send(); }}>
                <label className="block space-y-1" htmlFor={`${ids}-project`}><span className="text-text-secondary">{t('evidenceDraft.project')}</span>
                  <select id={`${ids}-project`} className={field} required value={project} onChange={event => setProject(event.target.value)}>
                    <option value="">{t('evidenceDraft.choose')}</option>
                    {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                {destination === 'kafka' && dossiers && <>
                  <label className="block space-y-1" htmlFor={`${ids}-dossier`}><span className="text-text-secondary">{t('evidenceDraft.dossier')}</span>
                    <select id={`${ids}-dossier`} className={field} value={dossier} onChange={event => setDossier(event.target.value)}>
                      {dossiers.map(item => <option key={item.ref.uri} value={item.ref.uri}>{item.title}</option>)}
                      <option value={NEW}>{t('evidenceDraft.newDossier')}</option>
                    </select>
                  </label>
                  {dossier === NEW && <input className={field} aria-label={t('evidenceDraft.newDossierTitle')} placeholder={row?.title} value={newDossier} onChange={event => setNewDossier(event.target.value)} />}
                </>}
                <button type="submit" className={button} disabled={busy || !project}>{busy ? t('evidenceDraft.sending') : t('evidenceDraft.send')}</button>
              </form>
            )}
            {history.length > 0 && (
              <ul className="m-0 list-none space-y-1.5 p-0" aria-label={t('evidenceDraft.history')}>
                {history.map(item => (
                  <li key={item.requestId} data-testid="evidence-sent" className="flex flex-wrap items-center gap-1.5">
                    {item.result ? <FamilyLink uri={item.result.uri} locator={item.result.locator} title={item.title} />
                      : <button type="button" className={button} disabled={busy} onClick={() => void run(async () => { await refreshSent(writingId, item.requestId); })}>{fill(t('evidenceDraft.check'), { app: familyAppName(item.destination) })}</button>}
                    <span className="text-[11px] text-text-dim">{new Date(item.at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
