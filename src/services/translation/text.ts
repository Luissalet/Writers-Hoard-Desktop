// Any text, not only a chapter: an article, a letter, the back cover. The same
// passes over the same pieces, and nothing is kept.
import { markdownToTiptapHtml } from '@/services/aiBridge/markdown';
import { htmlToMarkdown } from '@/engines/writings/manuscriptExport';
import type { Project, Writing } from '@/types';
import { sanitizeRichHtml } from '@/utils/sanitizeRichHtml';
import { chapterOf, type Book } from './book';
import { proposeCharter } from './charter';
import { checkChapter, type Finding } from './checks';
import { renderChapter } from './edition';
import * as edit from './edit';
import { guessLanguage, normalizeTag, profileOf } from './languages';
import { segmentsFor } from './match';
import { translateUnit, type Ask, type Step } from './pipeline';
import { unitsOf } from './source';
import { TranslationError } from './store';
import type { Doubt, Segment, Term, Translation } from './types';

export interface TextRequest { text: string; source?: string; target: string; title?: string; notes?: string; terms?: Array<{ source: string; target: string }>; draftOnly?: boolean }
export interface TextResult { text: string; title?: string; source: string; target: string; doubts: Array<Doubt & { sentence: string }>; findings: Finding[]; terms: Array<{ source: string; target: string }> }

export async function translateText(request: TextRequest, how: { ask: Ask; locale: 'es' | 'en'; signal?: AbortSignal; onStep?: (step: Step, piece: number, pieces: number) => void }): Promise<TextResult> {
  const target = normalizeTag(request.target), source = request.source ? normalizeTag(request.source) : guessLanguage(request.text, how.locale);
  if (!target || !source) throw new TranslationError('bad-args', 'source and target are language tags such as «es» or «en-GB».');
  if (!request.text.trim()) throw new TranslationError('bad-args', 'There is no text to translate.');
  const writing = { id: 'text', projectId: 'text', title: request.title?.trim() ?? '', content: sanitizeRichHtml(markdownToTiptapHtml(request.text)), chapter: undefined } as unknown as Writing;
  let translation: Translation = { id: 'text', projectId: 'text', source, target, title: '', terms: [], createdAt: 0, updatedAt: 0, charter: { narrator: '', tense: '', units: '', keep: '', notes: request.notes?.trim() ?? '', dialogue: profileOf(target).dialogue, address: [], voices: [] } };
  let segments: Segment[] = [], n = 0;
  const chapter = () => chapterOf(writing, { id: 'text', projectId: 'text', translationId: 'text', writingId: 'text', segments, updatedAt: 0 }, translation, []);
  const proposal = proposeCharter({ chapters: [{ writing, blocks: chapter().blocks, cast: chapter().cast }], codex: [], profiles: [], descriptions: {}, source, target, locale: how.locale });
  const given = (request.terms ?? []).filter((t) => t.source.trim() && t.target.trim()).map((t, i): Term => ({ id: `given-${i}`, source: t.source.trim(), target: t.target.trim(), kind: 'other', rule: 'translate', by: 'author' }));
  translation = { ...translation, terms: [...given, ...proposal.terms.filter((t) => t.target && !given.some((g) => g.source.toLowerCase() === t.source.toLowerCase()))] };
  segments = segmentsFor(chapter().blocks, [], () => `s${++n}`);
  const book = (): Book => ({ project: { id: 'text', title: request.title ?? '', description: '' } as unknown as Project, translation, chapters: [chapter()], characters: [], names: {}, codex: [] });
  const units = unitsOf(chapter().blocks);
  for (const unit of units) {
    await translateUnit(book(), 'text', unit.n, {
      ask: how.ask, locale: how.locale, signal: how.signal, draftOnly: request.draftOnly, onStep: (step) => how.onStep?.(step, unit.n, units.length),
      save: async (lines, terms) => {
        const ids = new Map(chapter().cells.map((c) => [`${c.block}:${c.at}`, c.segment!.id])), next = new Map(segments.map((s) => [s.id, s]));
        for (const line of lines) {
          const id = ids.get(`${line.block}:${line.at}`)!, segment = next.get(id)!;
          next.set(id, line.joinTo ? edit.join(segment, ids.get(`${line.joinTo.block}:${line.joinTo.at}`)!, line.stage, 'model') : edit.write(segment, { text: line.text!, stage: line.stage, by: 'model', ...(line.doubts ? { doubts: line.doubts } : {}) }));
        }
        segments = segments.map((s) => next.get(s.id)!);
        const known = new Set(translation.terms.map((t) => t.source.toLowerCase()));
        translation = { ...translation, terms: [...translation.terms, ...terms.filter((t) => !known.has(t.source.toLowerCase())).map((t, i): Term => ({ id: `new-${unit.n}-${i}`, ...t, kind: 'other', rule: 'translate', by: 'model' }))] };
      },
    });
  }
  const done = chapter(), rendered = renderChapter({ translation }, done);
  return {
    text: htmlToMarkdown(rendered.html).trim(), ...(rendered.title ? { title: rendered.title } : {}), source, target,
    doubts: done.cells.flatMap((c) => (c.segment?.doubts ?? []).map((d) => ({ ...d, sentence: c.segment!.target }))),
    findings: checkChapter({ translation, blocks: done.blocks, cells: done.cells }), terms: translation.terms.filter((t) => t.by === 'model').map(({ source: a, target: b }) => ({ source: a, target: b })),
  };
}
