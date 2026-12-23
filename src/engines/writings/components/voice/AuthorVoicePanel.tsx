// The author's own voice: which chapters it comes from, how the open one stands
// next to it and what is told to whoever writes for them. It is worked out here
// and only with the button.

import { useEffect, useMemo, useState } from 'react';
import { Feather } from 'lucide-react';
import type { Project, Writing } from '@/types';
import { PROSE_COPY } from '@/components/editor/prose/copy';
import { SidePanel } from '@/components/editor/review/ReviewPanels';
import { act, plain } from '@/components/editor/review/ui';
import { chapterText, distanceFrom, forgetVoice, isSure, learnVoice, MIN_CHAPTER_WORDS, SURE_WORDS, voiceBrief, voiceOf } from '@/services/prose/voice';
import type { VoiceDistance } from '@/services/prose/shared';
import { AUTHOR_VOICE_COPY } from './authorVoiceCopy';

const PAUSE_MS = 900;
interface Props { project: Project; writings: readonly Writing[]; writingId: string; content: string; locale: 'es' | 'en' }

function AuthorVoice({ project, writings, writingId, content, locale }: Props) {
  const copy = AUTHOR_VOICE_COPY[locale], voice = voiceOf(project), known = project.authorVoice;
  const [choosing, setChoosing] = useState(false), [out, setOut] = useState<ReadonlySet<string>>(new Set()), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const [here, setHere] = useState<VoiceDistance | null>(null), [habits, setHabits] = useState<string[] | null>(null);
  const chapters = useMemo(() => writings.map(row => ({ id: row.id, title: row.title, words: row.wordCount ?? 0 })).filter(row => row.words >= MIN_CHAPTER_WORDS), [writings]);
  const chosen = chapters.filter(row => !out.has(row.id)), words = chosen.reduce((sum, row) => sum + row.words, 0);

  useEffect(() => {
    if (!voice) return;
    let on = true;
    const timer = window.setTimeout(() => { void distanceFrom(voice, chapterText({ content })).then(is => { if (on) setHere(is); }); }, PAUSE_MS);
    return () => { on = false; window.clearTimeout(timer); };
  }, [content, voice, writingId]);

  const learn = () => {
    setBusy(true);
    setProblem('');
    // One frame for the button to say so: a whole book takes a few seconds.
    window.setTimeout(() => { void learnVoice(project.id, chosen.map(row => row.id), project.title).then(() => { setChoosing(false); setHabits(null); }).catch(error => setProblem(error instanceof Error ? error.message : String(error))).finally(() => setBusy(false)); }, 30);
  };
  const open = () => { const own = new Set(known?.chapters ?? []); setOut(new Set(known ? chapters.filter(row => !own.has(row.id)).map(row => row.id) : [])); setChoosing(true); };
  const show = () => { if (habits) setHabits(null); else void voiceBrief(project.id, '', { examples: 0 }).then(text => setHabits(text.split('\n').filter(line => line.startsWith('- ')).map(line => line.slice(2)))); };
  const flip = (id: string) => setOut(before => { const next = new Set(before); if (!next.delete(id)) next.add(id); return next; });
  const list = 'list-disc space-y-0.5 pl-4 text-[11px] text-text-muted';

  if (choosing) return <>
    <ul className="max-h-60 space-y-0.5 overflow-auto">{chapters.map(row => <li key={row.id}><label className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-[11px] text-text-primary hover:bg-elevated"><input type="checkbox" className="accent-accent-gold" checked={!out.has(row.id)} onChange={() => flip(row.id)} /><span className="min-w-0 flex-1 truncate">{row.title || copy.untitled}</span><span className="text-[10px] text-text-dim">{row.words.toLocaleString(locale)}</span></label></li>)}</ul>
    <p className="text-[10px] text-text-dim">{copy.only}{words < SURE_WORDS ? ` ${copy.better(SURE_WORDS, locale)}` : ''}</p>
    {problem && <p role="alert" className="text-[10px] text-red-300">{problem}</p>}
    <div className="flex flex-wrap gap-1.5">
      <button type="button" className={act} disabled={busy || !chosen.length} onClick={learn}>{busy ? copy.working : copy.work(words, locale)}</button>
      <button type="button" className={plain} disabled={busy} onClick={() => setChoosing(false)}>{copy.cancel}</button>
    </div>
  </>;
  if (!voice) return chapters.length ? <button type="button" className={act} onClick={open}>{copy.learn}</button> : <p className="text-[10px] text-text-dim">{copy.none}</p>;
  return <>
    <p className="text-[10px] text-text-dim">{copy.from(known!.chapters.length, voice.words, locale)}</p>
    {here && here.verdict !== 'short' && isSure(voice) && <p className="text-xs font-semibold text-text-primary">{PROSE_COPY[locale].voice[here.verdict]}</p>}
    {here && !isSure(voice) && here.traits.length > 0 && <p className="text-[11px] text-text-primary">{copy.differs}</p>}
    {here && (here.verdict !== 'near' || !isSure(voice)) && here.traits.length > 0 && <ul className={list}>{here.traits.slice(0, 5).map(trait => <li key={trait.id}>{trait.why}</li>)}</ul>}
    {!voice.enough && <p className="text-[10px] text-text-dim">{copy.few}</p>}
    {habits && <ul className={list}>{habits.map(line => <li key={line}>{line}</li>)}</ul>}
    <div className="flex flex-wrap gap-1.5">
      <button type="button" className={act} aria-expanded={!!habits} onClick={show}>{habits ? copy.hide : copy.habits}</button>
      <button type="button" className={plain} onClick={open}>{copy.again}</button>
      <button type="button" className={plain} onClick={() => void forgetVoice(project.id)}>{copy.forget}</button>
    </div>
  </>;
}

export default function AuthorVoicePanel({ project, ...rest }: Omit<Props, 'project'> & { project: Project | undefined }) {
  return project ? <SidePanel title={AUTHOR_VOICE_COPY[rest.locale].title} icon={Feather} testId="author-voice-panel">{() => <AuthorVoice project={project} {...rest} />}</SidePanel> : null;
}
