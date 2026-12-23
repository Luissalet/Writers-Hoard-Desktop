// The author's own voice, worked out from the chapters they choose, on this
// computer and only when they ask. It lives with the project (so it goes with
// its copy) and a second copy goes to the Hub, where any agent that writes for
// them can ask for it.

import { db } from '@/db';
import { updateProject } from '@/db/operations';
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import type { Project, Writing } from '@/types';
import { loadProse, loadVoice, type ProseCheck, type ProseGrade, type VoiceDistance, type WriterVoice } from './shared';

export interface AuthorVoice {
  profile: WriterVoice;
  /** The chapters it was worked out from. */
  chapters: string[];
  at: number;
}
/** What the author has said about the marks of this book. */
export interface ProseChoices {
  /** Kinds of mark that are not shown any more. */
  quiet?: string[];
  /** Marks discarded one by one, by chapter. */
  left?: Record<string, string[]>;
}

/** Under this a chapter says little about how somebody writes. */
export const MIN_CHAPTER_WORDS = 150;
const MOST_LEFT = 300;

export const chapterText = (writing: Pick<Writing, 'content'>): string => htmlToText(writing.content).replace(/\n+/g, '\n\n');

export function voiceOf(project: Pick<Project, 'authorVoice'> | null | undefined): WriterVoice | undefined {
  return project?.authorVoice?.profile;
}

export async function learnVoice(projectId: string, chapterIds: readonly string[], name: string): Promise<AuthorVoice> {
  const rows = (await db.writings.bulkGet([...chapterIds])).filter((row): row is Writing => !!row && row.projectId === projectId);
  const texts = rows.map(row => ({ text: chapterText(row), title: row.title, uri: `hoard://writer/writing/${encodeURIComponent(row.id)}` })).filter(row => row.text.trim());
  const { profile } = await loadVoice();
  const voice: AuthorVoice = { profile: profile(texts, { name, genre: 'novel' }), chapters: rows.map(row => row.id), at: Date.now() };
  await updateProject(projectId, { authorVoice: voice });
  void shareVoice(projectId, voice);
  return voice;
}

export async function forgetVoice(projectId: string): Promise<void> {
  await updateProject(projectId, { authorVoice: undefined });
  await hub(`/api/prose/voices/${encodeURIComponent(sharedId(projectId))}/delete`, {});
}

const sharedId = (projectId: string): string => `writer-${projectId}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 60);

/** The Hub's copy. Without a Hub the voice still works here: nothing to say. */
async function shareVoice(projectId: string, voice: AuthorVoice): Promise<void> {
  await hub('/api/prose/voices', { id: sharedId(projectId), profile: voice.profile, source: 'writer' });
}
async function hub(path: string, body: unknown): Promise<void> {
  try { await fetch(`/api/family/hub${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) }); }
  catch { /* the Hub is off */ }
}

/** With fewer words of theirs than this, the measures do not tell one writer from another: nobody says whose a page is. */
export const SURE_WORDS = 20_000;
export const isSure = (voice: WriterVoice | undefined): boolean => !!voice && voice.words >= SURE_WORDS;

/** How far a text is from the author's voice; null without a voice. */
export async function distanceFrom(voice: WriterVoice | undefined, text: string): Promise<VoiceDistance | null> {
  if (!voice || !text.trim()) return null;
  return (await loadVoice()).distance(text, voice);
}

/** What to tell whoever writes for the author about `about`; empty without a voice. */
export async function voiceBrief(projectId: string, about: string, options: { examples?: number; max?: number } = {}): Promise<string> {
  const voice = voiceOf(await db.projects.get(projectId));
  if (!voice) return '';
  return (await loadVoice()).brief(voice, { about: about.slice(0, 4000), examples: options.examples ?? 3, max: options.max ?? 4200 }).text;
}

export async function readProse(text: string, options: { voice?: WriterVoice; min?: ProseGrade; genre?: string } = {}): Promise<ProseCheck> {
  if (options.voice) await loadVoice();
  return (await loadProse()).check(text, { genre: options.genre ?? 'novel', voice: options.voice, min: options.min });
}

async function choose(projectId: string, change: (now: ProseChoices) => ProseChoices): Promise<void> {
  await db.transaction('rw', db.projects, async () => {
    const project = await db.projects.get(projectId);
    if (project) await updateProject(projectId, { proseChoices: change(project.proseChoices ?? {}) });
  });
}
export const leaveMark = (projectId: string, writingId: string, key: string): Promise<void> => choose(projectId, now => {
  const before = now.left?.[writingId] ?? [];
  return before.includes(key) ? now : { ...now, left: { ...now.left, [writingId]: [...before, key].slice(-MOST_LEFT) } };
});
export const takeBackMark = (projectId: string, writingId: string, key: string): Promise<void> => choose(projectId, now => ({ ...now, left: { ...now.left, [writingId]: (now.left?.[writingId] ?? []).filter(item => item !== key) } }));
export const quietKind = (projectId: string, kind: string, quiet: boolean): Promise<void> => choose(projectId, now => ({ ...now, quiet: quiet ? [...new Set([...now.quiet ?? [], kind])] : (now.quiet ?? []).filter(item => item !== kind) }));
