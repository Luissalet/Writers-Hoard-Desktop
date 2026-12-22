// The author's own voice: which chapters it comes from, how the open one stands
// next to it and what is told to whoever writes for them. It is worked out here
// and only with the button.

import { useEffect, useMemo, useState } from 'react';
import type { Project, Writing } from '@/types';
import { chapterText, distanceFrom, forgetVoice, isSure, learnVoice, MIN_CHAPTER_WORDS, SURE_WORDS, voiceBrief, voiceOf } from '@/services/prose/voice';
import type { VoiceDistance } from '@/services/prose/shared';
import { PROSE_COPY } from '@/components/editor/prose/copy';
import { AUTHOR_VOICE_COPY } from './authorVoiceCopy';
import '@/components/editor/prose/prose.css';

const PAUSE_MS = 900;

export default function AuthorVoicePanel({ project, writings, writingId, content, hidden, locale }: { project: Project | null | undefined; writings: readonly Writing[]; writingId: string; content: string; hidden: boolean; locale: 'es' | 'en' }) {
  const copy = AUTHOR_VOICE_COPY[locale], voice = voiceOf(project), known = project?.authorVoice;
  const [choosing, setChoosing] = useState(false), [out, setOut] = useState<ReadonlySet<string>>(new Set()), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const [far, setFar] = useState<{ of: string; is: VoiceDistance | null } | null>(null), [habits, setHabits] = useState<string[] | null>(null);
  const chapters = useMemo(() => writings.map(row => ({ id: row.id, title: row.title, words: row.wordCount ?? 0 })).filter(row => row.words >= MIN_CHAPTER_WORDS), [writings]);
  const chosen = chapters.filter(row => !out.has(row.id)), words = chosen.reduce((sum, row) => sum + row.words, 0);

  useEffect(() => {
    if (hidden || !voice) return;
    let on = true;
    const timer = window.setTimeout(() => { void distanceFrom(voice, chapterText({ content })).then(is => { if (on) setFar({ of: writingId, is }); }); }, PAUSE_MS);
    return () => { on = false; window.clearTimeout(timer); };
  }, [content, hidden, voice, writingId]);

  if (!project) return null;
  const learn = () => {
    setBusy(true);
    setProblem('');
    // One frame for the button to say so: a whole book takes a few seconds.
    window.setTimeout(() => { void learnVoice(project.id, chosen.map(row => row.id), project.title).then(() => { setChoosing(false); setHabits(null); }).catch(error => setProblem(error instanceof Error ? error.message : String(error))).finally(() => setBusy(false)); }, 30);
  };
  const open = () => { const own = new Set(known?.chapters ?? []); setOut(new Set(known ? chapters.filter(row => !own.has(row.id)).map(row => row.id) : [])); setChoosing(true); };
  const show = () => { if (habits) setHabits(null); else void voiceBrief(project.id, '', { examples: 0 }).then(text => setHabits(text.split('\n').filter(line => line.startsWith('- ')).map(line => line.slice(2)))); };
  const here = far?.of === writingId ? far.is : null;
  const flip = (id: string) => setOut(before => { const next = new Set(before); if (!next.delete(id)) next.add(id); return next; });

  return <section className="wh-author-voice" aria-label={copy.title}>
    <div className="wh-author-voice-head">
      <h2>{copy.title}</h2>
      {voice && !choosing && <small>{copy.from(known!.chapters.length, voice.words, locale)}</small>}
    </div>
    {voice && !choosing && <>
      {here && here.verdict !== 'short' && isSure(voice) && <p className="wh-author-voice-says" data-far={here.verdict}><b>{PROSE_COPY[locale].voice[here.verdict]}</b></p>}
      {here && !isSure(voice) && here.traits.length > 0 && <p>{copy.differs}</p>}
      {here && (here.verdict !== 'near' || !isSure(voice)) && here.traits.length > 0 && <ul>{here.traits.slice(0, 5).map(trait => <li key={trait.id}>{trait.why}</li>)}</ul>}
      {!voice.enough && <p>{copy.few}</p>}
      {habits && <ul>{habits.map(line => <li key={line}>{line}</li>)}</ul>}
      <div className="wh-author-voice-acts">
        <button type="button" className="h-btn h-btn-s" aria-expanded={!!habits} onClick={show}>{habits ? copy.hide : copy.habits}</button>
        <button type="button" className="h-btn h-btn-s h-btn-0" onClick={open}>{copy.again}</button>
        <button type="button" className="h-btn h-btn-s h-btn-0" onClick={() => void forgetVoice(project.id)}>{copy.forget}</button>
      </div>
    </>}
    {!voice && !choosing && <button type="button" className="h-btn h-btn-s" disabled={!chapters.length} onClick={open}>{chapters.length ? copy.learn : copy.none}</button>}
    {choosing && <>
      <div className="wh-author-voice-list">{chapters.map(row => <label key={row.id}><input type="checkbox" className="h-cas" checked={!out.has(row.id)} onChange={() => flip(row.id)} /><span className="h-crece">{row.title || copy.untitled}</span><small>{row.words.toLocaleString(locale)}</small></label>)}</div>
      <p>{copy.only}{words < SURE_WORDS ? ` ${copy.better(SURE_WORDS, locale)}` : ''}</p>
      {problem && <p role="alert" className="h-error">{problem}</p>}
      <div className="wh-author-voice-acts">
        <button type="button" className="h-btn h-btn-s" disabled={busy || !chosen.length} onClick={learn}>{busy ? copy.working : copy.work(words, locale)}</button>
        <button type="button" className="h-btn h-btn-s h-btn-0" disabled={busy} onClick={() => setChoosing(false)}>{copy.cancel}</button>
      </div>
    </>}
  </section>;
}

