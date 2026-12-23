// The model, only for what the rules leave in doubt: who says a line, and
// whether a line really gives away something. It proposes; the author decides.
import type { MarkedFinding } from '@/services/continuity/knowledgeReport';
import type { ChapterReading } from './chapter';
import type { SpeakerChange } from './ops';

async function ask(system: string, user: string): Promise<unknown> {
  const { callAi } = await import('@/services/aiService');
  const { useAiStore } = await import('@/stores/aiStore');
  const answer = await callAi(system, user, useAiStore.getState().config);
  const body = /\[[\s\S]*\]/.exec(answer.replace(/```(?:json)?/g, ''))?.[0];
  if (!body) throw new Error('The model did not answer with a list.');
  return JSON.parse(body) as unknown;
}

const SPEAKERS = `You attribute lines of dialogue in a novel. You get the characters with their ids and numbered passages; each passage has the paragraphs around one line, and the line is marked with >>>.
Answer only with a JSON array, one item per passage: {"n": number, "id": "character id" or "narration" or null, "sure": number from 0 to 1}.
Use null when the text does not let a careful reader know. Never invent an id.`;

const AROUND = 5, BATCH = 12;

/** Paragraphs whose speaker is not known, with who the model says it is. */
export async function proposeSpeakers(reading: ChapterReading, limit = 48): Promise<SpeakerChange[]> {
  const doubtful = reading.paragraphs.filter(({ line }) => line && !line.speakerId && line.attribution !== 'author').slice(0, limit);
  const characters = reading.characters.map((c) => `${c.id}: ${c.name}${c.aliases.length ? ` (${c.aliases.join(', ')})` : ''}`).join('\n');
  const known = new Set(reading.characters.map((c) => c.id));
  const out: SpeakerChange[] = [];
  for (let from = 0; from < doubtful.length; from += BATCH) {
    const batch = doubtful.slice(from, from + BATCH);
    const passages = batch.map((paragraph, n) => {
      const at = reading.paragraphs.indexOf(paragraph);
      const around = reading.paragraphs.slice(Math.max(0, at - AROUND), at + 3).map((p) => {
        const who = p !== paragraph && p.line?.speakerId ? ` [${reading.names[p.line.speakerId]}]` : '';
        return `${p === paragraph ? '>>> ' : ''}${p.text.slice(0, 500)}${who}`;
      }).join('\n');
      return `Passage ${n + 1}\n${around}`;
    }).join('\n\n');
    const rows = await ask(SPEAKERS, `Characters:\n${characters}\n\n${passages}`);
    if (!Array.isArray(rows)) continue;
    for (const row of rows as Array<{ n?: unknown; id?: unknown; sure?: unknown }>) {
      const paragraph = typeof row.n === 'number' ? batch[row.n - 1] : undefined;
      if (!paragraph || typeof row.id !== 'string' || (row.id !== 'narration' && !known.has(row.id))) continue;
      const sure = typeof row.sure === 'number' ? Math.min(0.95, Math.max(0, row.sure)) : 0.6;
      if (sure < 0.55) continue;
      out.push({ paragraph: paragraph.index, speakerId: row.id === 'narration' ? null : row.id, by: 'model', confidence: Math.max(0.6, sure) });
    }
  }
  return out;
}

const KNOWS = `You check the continuity of a novel. For each case you get a line a character says, and an earlier passage they did not witness. Decide whether the line really uses information from that passage that the character could not have.
Answer only with a JSON array, one item per case: {"n": number, "gives_away": true or false, "why": "at most twenty words, in the language of the line"}.
False when the words only coincide, when anybody there would know it, or when the character is guessing or asking.`;

export interface Opinion { givesAway: boolean; why: string }

/** What the model makes of the findings the rules are not sure about, by finding id. */
export async function reviewFindings(findings: readonly MarkedFinding[], names: Readonly<Record<string, string>>): Promise<Record<string, Opinion>> {
  const out: Record<string, Opinion> = {};
  for (let from = 0; from < findings.length; from += BATCH) {
    const batch = findings.slice(from, from + BATCH);
    const rows = await ask(KNOWS, batch.map((f, n) => `Case ${n + 1}\nCharacter: ${names[f.characterId] ?? f.characterId}\nLine: ${f.quote.slice(0, 600)}\nPassage (there: ${f.source.present.map((id) => names[id] ?? id).join(', ') || 'nobody named'}): ${f.source.quote.slice(0, 600)}`).join('\n\n'));
    if (!Array.isArray(rows)) continue;
    for (const row of rows as Array<{ n?: unknown; gives_away?: unknown; why?: unknown }>) {
      const finding = typeof row.n === 'number' ? batch[row.n - 1] : undefined;
      if (finding && typeof row.gives_away === 'boolean') out[finding.id] = { givesAway: row.gives_away, why: typeof row.why === 'string' ? row.why.trim().slice(0, 240) : '' };
    }
  }
  return out;
}
