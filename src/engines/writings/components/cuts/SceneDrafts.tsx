// How a scene has read before: each draft worth keeping, what changed since,
// and the changes one wants back, which go to the chapter as a proposal.

import { useEffect, useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { Writing } from '@/types';
import { useTranslation } from '@/i18n/useTranslation';
import { toast } from '@/components/common/toast';
import { act, field, icon } from '@/components/editor/review/ui';
import { compareTexts, mergeTexts, type TextChange } from '@/services/cuts/compare';
import { nameDraft, offerMix, readVersions, versionNow } from '@/services/cuts/ops';
import { lifeOf, textOfScene, type Version } from '@/services/cuts/versions';
import { lookNow } from '@/services/cuts/watch';
import { asLang, CUTS_COPY, hour, longDate, type CutsCopy } from './copy';

type Lang = 'es' | 'en';
const nameOf = (version: Version, copy: CutsCopy, lang: Lang) => version.now ? copy.now : version.name ?? `${longDate(version.at, lang)}, ${hour(version.at, lang)}`;

function Changed({ change }: { change: TextChange }) {
  if (change.parts) return <>{change.parts.map(([kind, text], index) => kind === '=' ? text : kind === '-' ? <del key={index} className="wh-prop-del">{text}</del> : <ins key={index} className="wh-prop-ins">{text}</ins>)}</>;
  return <>{change.before && <del className="wh-prop-del">{change.before}</del>}{change.after && <ins className="wh-prop-ins">{change.after}</ins>}</>;
}

function OneDraft({ version, was, now, copy, busy, onTake, onName }: { version: Version; was: string; now: string; copy: CutsCopy; busy: boolean; onTake: (text: string) => void; onName: (name: string) => void }) {
  const [out, setOut] = useState<ReadonlySet<string>>(new Set()), [whole, setWhole] = useState(false), [naming, setNaming] = useState<string | null>(null);
  const comparison = useMemo(() => compareTexts(now, was), [now, was]), kept = comparison.changes.filter(change => !out.has(change.id)).map(change => change.id);
  return <div className="mt-3 space-y-3 border-t border-border pt-3">
    <div className="flex flex-wrap items-center gap-1.5">
      {([false, true] as const).map(value => <button key={String(value)} type="button" aria-pressed={whole === value} onClick={() => setWhole(value)} className={`rounded-lg px-2.5 py-1 text-xs transition ${whole === value ? 'bg-accent-gold/20 text-accent-gold' : 'text-text-muted hover:bg-elevated hover:text-text-primary'}`}>{value ? copy.read : copy.changes}</button>)}
      <span className="flex-1" />
      {naming === null ? <button type="button" className={icon} title={copy.name} aria-label={copy.name} onClick={() => setNaming(version.name ?? '')}><Pencil size={13} aria-hidden="true" /></button>
        : <form className="flex gap-1.5" onSubmit={event => { event.preventDefault(); onName(naming); setNaming(null); }}><input autoFocus value={naming} placeholder={copy.namePlaceholder} aria-label={copy.namePlaceholder} onChange={event => setNaming(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setNaming(null); } }} className={field} /><button type="submit" className={act}>{copy.save}</button></form>}
    </div>
    {whole ? <div className="space-y-2 font-serif text-sm text-text-primary">{was.split('\n\n').map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
      : comparison.same ? <p className="text-xs text-text-muted">{copy.same}</p>
        : <ul className="space-y-2">{comparison.changes.map(change => <li key={change.id}><label className="flex cursor-pointer gap-2 rounded-lg bg-elevated p-2.5"><input type="checkbox" className="mt-1 shrink-0 accent-accent-gold" checked={!out.has(change.id)} onChange={() => setOut(before => { const next = new Set(before); if (!next.delete(change.id)) next.add(change.id); return next; })} /><span className="min-w-0 break-words font-serif text-sm text-text-primary"><Changed change={change} /></span></label></li>)}</ul>}
    {!comparison.same && <button type="button" className={act} disabled={busy || !kept.length} onClick={() => onTake(mergeTexts(now, was, kept))}>{copy.mixGo}</button>}
  </div>;
}

export default function SceneDrafts({ projectId, eraId, writings, writingId, onChapter, onOpen }: { projectId: string; eraId?: string; writings: readonly Writing[]; writingId?: string; onChapter: (writingId: string) => void; onOpen: (writingId: string) => void }) {
  const { locale } = useTranslation(), lang = asLang(locale), copy = CUTS_COPY[lang];
  const chapters = writings.filter(row => !row.isGoogleDoc), chapter = chapters.find(row => row.id === writingId) ?? chapters[0];
  const [read, setRead] = useState<{ of: string; drafts: Version[] } | null>(null), [n, setN] = useState(0), [current, setCurrent] = useState<string | null>(null), [busy, setBusy] = useState(false), [turn, setTurn] = useState(0);
  const id = chapter?.id;
  useEffect(() => {
    if (!id) return;
    let live = true;
    void lookNow(projectId, id, eraId).catch(() => undefined).then(() => readVersions(projectId, id, eraId)).then(drafts => { if (live) setRead({ of: id, drafts }); }, error => { console.warn('[cuts]', error); if (live) setRead({ of: id, drafts: [] }); });
    return () => { live = false; };
  }, [eraId, id, projectId, turn]);
  if (!chapter) return <p className="py-10 text-center text-sm text-text-muted">{copy.noDrafts}</p>;
  const now = versionNow(chapter.content, chapter.title, chapter.updatedAt), scene = now.scenes[n] ?? now.scenes[0], ready = read?.of === chapter.id;
  const life = ready && scene ? lifeOf(scene, now, read.drafts).filter(step => !step.version.now) : [], select = 'min-w-0 max-w-full rounded-lg border border-border bg-elevated px-2 py-1.5 text-xs text-text-primary outline-none transition focus:border-accent-gold';
  const take = async (version: Version, text: string) => {
    setBusy(true);
    try {
      const done = await offerMix({ projectId, writingId: chapter.id, eraId }, scene.n, text, copy.now.toLocaleLowerCase(), nameOf(version, copy, lang));
      toast.withAction('success', done.as === 'proposal' ? copy.brought : done.as === 'draft' ? copy.broughtDraft(done.name) : copy.already, { label: copy.open, onAction: () => onOpen(chapter.id) });
    } catch (error) { console.warn('[cuts]', error); toast.error(copy.failed); } finally { setBusy(false); }
  };
  return <section data-testid="scene-drafts" aria-label={copy.life} className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <select aria-label={copy.chapters} value={chapter.id} onChange={event => { setN(0); setCurrent(null); onChapter(event.target.value); }} className={select}>{chapters.map(row => <option key={row.id} value={row.id}>{row.chapter != null ? `${row.chapter}. ` : ''}{row.title}</option>)}</select>
      {now.scenes.length > 1 && <select aria-label={copy.sceneLabel} value={scene.n} onChange={event => { setN(Number(event.target.value)); setCurrent(null); }} className={select}>{now.scenes.map(item => <option key={item.n} value={item.n}>{copy.scene(item.n + 1, now.scenes.length)}: {item.paragraphs[0].t.slice(0, 50)}</option>)}</select>}
    </div>
    {!ready ? <p role="status" className="py-8 text-center text-sm text-text-muted">{copy.loading}</p>
      : !life.length ? <div className="py-10 text-center"><p className="text-sm text-text-primary">{copy.noDrafts}</p><p className="text-xs text-text-muted">{copy.noDraftsHint}</p></div>
        : <ul className="space-y-2">{life.map(({ scene: then, version }) => {
          const open = current === version.key;
          return <li key={version.key} data-testid="scene-draft" className={`rounded-xl border bg-surface p-4 transition ${open ? 'border-accent-gold/40' : 'border-border hover:border-accent-gold/40'}`}>
            <button type="button" aria-expanded={open} onClick={() => setCurrent(open ? null : version.key)} className="w-full text-left">
              <span className="block text-sm font-semibold text-text-primary">{nameOf(version, copy, lang)}</span>
              <span className="block text-xs text-text-muted">{copy.words(then.words)}</span>
              {!open && <span className="mt-1 line-clamp-2 break-words font-serif text-sm text-text-muted">{then.paragraphs[0].t}</span>}
            </button>
            {open && <OneDraft key={version.key} version={version} was={textOfScene(then)} now={textOfScene(scene)} copy={copy} busy={busy} onTake={text => void take(version, text)} onName={name => void nameDraft(version.key, name).then(() => setTurn(value => value + 1))} />}
          </li>;
        })}</ul>}
  </section>;
}
