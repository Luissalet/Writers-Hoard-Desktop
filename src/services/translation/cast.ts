// Who says each sentence and to whom, over the translator's own paragraphs.
// The reading of the dialogue is the manuscript's (engines/writings/voice).
import { calledIn, nameIndex, readChapter, type SpanKind, type VoiceCharacter } from '@/engines/writings/voice/dialogue';
import type { Writing } from '@/types';
import type { SourceBlock } from './source';

export interface SentenceCast { kind: SpanKind; speakerId?: string; toId?: string; sure?: boolean }
export interface CastLine { block: number; speakerId: string; toId?: string; /** They call the other by name. */ called?: boolean; /** The text, or the author, says whose line it is; otherwise it is a guess from the turns. */ sure: boolean; text: string; confidence: number }
export interface ChapterCast {
  /** By paragraph and sentence. */
  of: (block: number, sentence: number) => SentenceCast;
  lines: CastLine[];
  present: string[];
}

const EMPTY: SentenceCast = { kind: 'narration' };
const NEAR = 6, LIKELY = 0.6, SAID = 0.9;

export function castOf(blocks: readonly SourceBlock[], writing: Pick<Writing, 'id' | 'title' | 'chapter' | 'speakers' | 'narratorId'>, characters: readonly VoiceCharacter[], narratorId?: string): ChapterCast {
  const body = blocks.filter((block) => block.role === 'text');
  if (!body.length) return { of: () => EMPTY, lines: [], present: [] };
  const italics: Record<number, Array<[number, number]>> = {};
  body.forEach((block, index) => {
    let at = 0;
    for (const run of block.inline.runs) {
      if (run.kind === 'atom') continue;
      const length = run.kind === 'break' ? 1 : run.text.length;
      if (run.kind === 'text' && run.italic) { const list = italics[index] ??= [], last = list.at(-1); if (last && last[1] === at) last[1] = at + length; else list.push([at, at + length]); }
      at += length;
    }
  });
  const teller = writing.narratorId ?? narratorId;
  const names = nameIndex(characters);
  const read = readChapter({
    writingId: writing.id, chapter: writing.chapter ?? null, title: writing.title, text: body.map((block) => block.plain.replace(/\n/g, ' ')).join('\n'), italics,
    breaks: body.flatMap((block, i) => block.scene && i ? [i] : []), marks: writing.speakers, ...(teller && characters.some((c) => c.id === teller) ? { narratorId: teller } : {}),
  }, characters, names);
  const scenes = new Map<number, number>();
  let scene = 0;
  body.forEach((block, i) => { if (block.scene) scene++; scenes.set(i, scene); });
  const spoken = read.flatMap(({ index, line, text, spans }) => line && !line.thought ? [{ index, line, id: line.speakerId, sure: line.confidence, called: [...new Set(spans.filter((s) => s.kind === 'speech').flatMap((s) => calledIn(text.slice(s.start, s.end), names)))].filter((id) => id !== line.speakerId) }] : []);
  // «Te toca dar, Nuria», said by nobody in particular: whoever she was talking to.
  let talking = 0;
  const partner = new Map<string, string>();
  spoken.forEach((row, i) => {
    if (scenes.get(row.index) !== talking) { partner.clear(); talking = scenes.get(row.index)!; }
    if (!row.id && row.called.length === 1) { const other = partner.get(row.called[0]); if (other) { row.id = other; row.sure = LIKELY; } }
    const before = spoken[i - 1], other = row.called.length === 1 ? row.called[0] : before && before.id !== row.id && scenes.get(before.index) === talking && row.index - before.index <= NEAR ? before.id : null;
    if (row.id && other) { partner.set(row.id, other); partner.set(other, row.id); }
  });
  const said = spoken.filter((row): row is typeof row & { id: string } => Boolean(row.id));
  const lines = said.map(({ index, line, id, sure, called }, i): CastLine => {
    const near = (step: 1 | -1) => { for (let k = i + step; k >= 0 && k < said.length; k += step) { if (scenes.get(said[k].index) !== scenes.get(index) || Math.abs(said[k].index - index) > NEAR) return undefined; if (said[k].id !== id) return said[k].id; } return undefined; };
    const toId = called.length === 1 ? called[0] : near(-1) ?? near(1);
    return { block: body[index].index, speakerId: id, ...(toId ? { toId } : {}), ...(called.length === 1 ? { called: true } : {}), sure: sure >= SAID || called.length === 1, text: line.text, confidence: sure };
  });
  const byBlock = new Map(lines.map((line) => [line.block, line])), paragraphs = new Map(read.map((p) => [body[p.index]?.index, p]));
  const sentences = new Map(body.map((block) => [block.index, block]));
  return {
    lines, present: [...new Set(lines.flatMap(({ speakerId, toId }) => [speakerId, ...(toId ? [toId] : [])]))],
    of: (block, at) => {
      const paragraph = paragraphs.get(block), sentence = sentences.get(block)?.sentences[at];
      if (!paragraph?.line || !sentence) return EMPTY;
      const span = paragraph.spans.find((s) => s.kind !== 'narration' && s.start < sentence.end && sentence.start < s.end);
      if (!span) return EMPTY;
      const line = byBlock.get(block), speakerId = line?.speakerId ?? paragraph.line.speakerId;
      return { kind: span.kind, ...(speakerId ? { speakerId, sure: line ? line.sure : paragraph.line.confidence >= SAID } : {}), ...(line?.toId ? { toId: line.toId } : {}) };
    },
  };
}
