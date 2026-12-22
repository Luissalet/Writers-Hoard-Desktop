import { db } from '@/db';
import { BridgeError, optString, resolveProjectId, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { loadProposalDocument } from '@/services/proposals/documents';
import { readEmphasis } from '@/engines/writings/proposals/emphasis';
import { buildVoiceReport } from '@/services/voice/report';
import { loadProse, loadVoice, type ProseGrade, type WriterVoice } from './shared';
import { distanceFrom, isSure, readProse, voiceOf } from './voice';

const MOST = 40;

async function subject(args: ToolArgs): Promise<{ text: string; projectId?: string; title?: string }> {
  const text = optString(args, 'text'), writingId = optString(args, 'writingId');
  if (text?.trim()) return { text, projectId: optString(args, 'projectId') };
  if (!writingId) throw new BridgeError('bad-args', 'Give a text or the writingId of a chapter.');
  const row = await db.writings.get(writingId), chapter = await loadProposalDocument('writing', writingId);
  if (!row || !chapter) throw new BridgeError('not-found', 'There is no such chapter.');
  return { text: String(chapter.text).split('\n\n').map(piece => readEmphasis(piece).text).join('\n\n'), projectId: row.projectId, title: row.title };
}

/** The lines a character says in the book, as a voice; null when they hardly speak. */
async function characterVoice(projectId: string, characterId: string): Promise<{ voice: WriterVoice; lines: number } | null> {
  const report = await buildVoiceReport(projectId), own = report.lines.filter(line => line.speakerId === characterId).map(line => line.text);
  if (own.length < 4) return null;
  return { voice: (await loadVoice()).profile([own.join('\n\n')], { name: report.titles[characterId] ?? characterId, genre: 'line' }), lines: own.length };
}

export const PROSE_HANDLERS = {
  async wh_prose_check(args: ToolArgs) {
    const { text, projectId, title } = await subject(args), project = projectId ? await db.projects.get(projectId) : undefined, voice = args.voice === false ? undefined : voiceOf(project);
    const min = (optString(args, 'min') ?? 'check') as ProseGrade, seen = await readProse(text, { voice, min, genre: optString(args, 'genre') });
    const far = await distanceFrom(voice, text), advice = (await loadProse()).advice(seen);
    return {
      title, words: seen.words, lang: seen.lang, verdict: seen.verdict, reasons: seen.reasons, counts: seen.counts,
      findings: seen.findings.slice(0, MOST).map(item => ({ kind: item.id, grade: item.grade, quote: item.quote, why: item.why, hint: item.hint || undefined, instead: item.fix ? item.fix.text : undefined, paragraph: text.slice(0, item.start).split(/\n{2,}/).length })),
      more: Math.max(0, seen.findings.length - MOST) || undefined, advice: advice || undefined,
      authorVoice: far && far.verdict !== 'short' ? { ...(isSure(voice) ? { verdict: far.verdict, total: far.total } : { note: `Only ${voice!.words} words of theirs: read the differences, not whose it is.` }), traits: far.traits.slice(0, 6).map(trait => trait.why) } : undefined,
    };
  },
  async wh_author_voice(args: ToolArgs) {
    const projectId = resolveProjectId(args), characterId = optString(args, 'characterId'), about = optString(args, 'about') ?? '';
    if (characterId) {
      const found = await characterVoice(projectId, characterId);
      if (!found) return { known: false, problem: 'This character says too little in the book to have a voice yet.' };
      return { known: true, character: characterId, lines: found.lines, brief: (await loadVoice()).brief(found.voice, { about }).text };
    }
    const project = await db.projects.get(projectId), voice = voiceOf(project);
    if (!voice) return { known: false, problem: 'The author has not worked out their voice. Only they can, in the Review panel of a chapter; read a few chapters for the tone instead.' };
    return { known: true, words: voice.words, chapters: project!.authorVoice!.chapters.length, enough: voice.enough, brief: (await loadVoice()).brief(voice, { about }).text };
  },
};
