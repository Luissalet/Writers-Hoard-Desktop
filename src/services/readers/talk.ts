// Asking a reader. They answer from the page they were on: what they remember,
// what they wrote then and the pages they can turn back to, never the next one.
import type { Giveaway, StoryPast } from '@/services/upTo';
import { mindAfter, recall } from './memory';
import { findWords } from './note';
import { parseJsonFromModel } from '@/services/aiText';
import { describeReader, describeRecall, promptWords, type ChatMessage } from './prompt';
import { LeakedPage, type AskModel, type LeakCheck } from './reading';
import { overlap, topicOf } from './topic';
import type { Reader, ReaderTalk, ReadingEntry, ReadingLocale } from './types';

const SAY = {
  es: {
    system: `Has leído una novela hasta cierta página y alguien te pregunta por ella. Contestas tú, de palabra, como quien lo cuenta en un café: corto, en primera persona, con lo que te pasó al leer y por qué.

- Solo sabes lo que has leído hasta ahí. Si la pregunta da por hecho algo que no has leído, di que hasta ahí no has llegado y no adivines por quedar bien.
- Si no te acuerdas, di que no te acuerdas. Si no te fijaste, dilo.
- No das consejos de escritura, no corriges, no elogias y no pones nota. Si te los piden, di qué te pasó a ti y nada más.
- No le das la razón a quien pregunta si no la tiene.
- Cuando te apoyes en el texto, copia las palabras tal cual y di el número de la línea.

Contesta solo con JSON: {"answer": "lo que dices, de una a cinco frases", "quotes": [{"n": 1, "quote": "palabras de esa línea"}]}`,
    who: 'Quién eres', upTo: 'Hasta dónde has leído', chapter: (title: string) => `Hasta el final de esta escena del capítulo «${title}».`, memory: 'Lo que recuerdas', notes: 'Lo que apuntaste', pages: 'Páginas a las que puedes volver', before: 'Ya habéis hablado', you: 'Tú', they: 'Te preguntaron',
    unread: (words: string) => `Esto que nombran no lo has leído todavía: ${words}.`, question: 'La pregunta', again: 'Tu respuesta no sirve: solo el JSON, sin nada que no hayas leído y dicho como hablas tú.', nothing: 'No apuntaste nada.',
  },
  en: {
    system: `You have read a novel up to a certain page and somebody asks you about it. You answer yourself, out loud, as you would over coffee: short, in the first person, with what happened to you while reading and why.

- You only know what you have read up to there. If the question takes for granted something you haven't read, say you haven't got that far, and don't guess to look good.
- If you don't remember, say so. If you didn't notice, say so.
- You give no writing advice, no corrections, no praise and no marks. If they ask for them, say what happened to you and nothing else.
- You don't agree with whoever is asking if they are wrong.
- When you lean on the text, copy the words exactly and give the number of the line.

Answer only with JSON: {"answer": "what you say, one to five sentences", "quotes": [{"n": 1, "quote": "words of that line"}]}`,
    who: 'Who you are', upTo: 'How far you have read', chapter: (title: string) => `To the end of this scene of the chapter "${title}".`, memory: 'What you remember', notes: 'What you wrote', pages: 'Pages you can turn back to', before: 'You have already talked', you: 'You', they: 'They asked',
    unread: (words: string) => `You haven't read this that they mention: ${words}.`, question: 'The question', again: 'Your answer won\'t do: only the JSON, nothing you haven\'t read, and said the way you talk.', nothing: 'You wrote nothing.',
  },
} as const;

export interface Asking {
  reader: Reader;
  /** The book up to where they had read. */
  past: StoryPast;
  /** Their notes up to there, in order. */
  entries: readonly ReadingEntry[];
  question: string;
  /** What was said before, oldest first. */
  history?: readonly Pick<ReaderTalk, 'question' | 'answer'>[];
  leaks: LeakCheck;
}
export interface Answer { answer: string; quotes: ReaderTalk['quotes']; model: string }

const NOTES = 14, PAGES = 16;

export function askMessages({ reader, past, entries, question, history = [], leaks }: Asking, locale: ReadingLocale): { messages: ChatMessage[]; lines: Array<{ writingId: string; paragraph: number; text: string }> } {
  const say = SAY[locale], scene = past.scenes.at(-1)!, about = topicOf(question);
  const known = [...promptWords(reader, locale), JSON.stringify(say)];
  const unread = leaks(question, known).filter(({ certain }) => certain).map(({ text }) => text);
  const titles = new Map(past.scenes.map((row) => [row.writingId, row.title]));
  const written = entries.flatMap((entry, i) => {
    const { note } = entry, line = (text: string, spot: { paragraph: number; quote: string }) => ({ text, ...spot, writingId: entry.writingId, i, score: overlap(about, topicOf(`${text} ${spot.quote}`)) + (i === entries.length - 1 ? 0.3 : 0) });
    return [...note.felt.map((m) => line(m.text, m)), ...note.lost.map((m) => line(m.text, m)), ...note.doubts.map((m) => line(`${m.who}: ${m.text}`, m)), ...note.guesses.map((m) => line(m.text, m)), ...note.questions.map((m) => line(m.text, m))];
  }).sort((a, b) => b.score - a.score || b.i - a.i).slice(0, NOTES).sort((a, b) => a.i - b.i);
  // What they can look up again: what they had marked and what the question is about.
  const pages = past.scenes.flatMap((row) => row.paragraphs.map((p) => ({ writingId: row.writingId, paragraph: p.index, text: p.text, order: row.order })));
  const marked = new Set(written.filter(({ score }) => score > 0).map(({ writingId, paragraph }) => `${writingId}:${paragraph}`));
  const lines = pages.map((row, i) => ({ ...row, i, score: overlap(about, topicOf(row.text)) * 2 + (marked.has(`${row.writingId}:${row.paragraph}`) ? 1 : 0) + (row.order === scene.order ? 0.2 : 0) }))
    .filter(({ score }) => score > 0.15).sort((a, b) => b.score - a.score || b.i - a.i).slice(0, PAGES).sort((a, b) => a.i - b.i).map(({ writingId, paragraph, text }) => ({ writingId, paragraph, text }));
  const remembered = recall(reader, mindAfter(entries), question);
  const content = [
    `# ${say.who}\n${describeReader(reader, locale)}`, `# ${say.upTo}\n${say.chapter(scene.title)}`, `# ${say.memory}\n${describeRecall(remembered, false, locale)}`,
    `# ${say.notes}\n${written.length ? written.map(({ writingId, quote, text }) => `- «${titles.get(writingId) ?? ''}»${quote ? `, «${quote}»` : ''}: ${text}`).join('\n') : say.nothing}`,
    `# ${say.pages}\n${lines.map(({ text }, n) => `[${n + 1}] ${text}`).join('\n')}`,
    history.length > 0 && `# ${say.before}\n${history.slice(-4).map((row) => `${say.they}: ${row.question}\n${say.you}: ${row.answer}`).join('\n')}`,
    `# ${say.question}\n${question.trim()}${unread.length ? `\n(${say.unread(unread.join(', '))})` : ''}`,
  ].filter(Boolean).join('\n\n');
  const found = certain(leaks(content, [...known, question, ...history.flatMap((row) => [row.question, row.answer])]));
  if (found.length) throw new LeakedPage(found);
  return { messages: [{ role: 'system', content: say.system }, { role: 'user', content }], lines };
}
const certain = (list: readonly Giveaway[]) => list.filter((item) => item.certain).map(({ text }) => text);

export async function askReader(asking: Asking, ask: AskModel, { locale, signal, machine }: { locale: ReadingLocale; signal?: AbortSignal; machine?: (text: string) => boolean }): Promise<Answer> {
  const { messages, lines } = askMessages(asking, locale), known = [...promptWords(asking.reader, locale), asking.question];
  let turn = messages, model = '';
  for (let i = 0; i < 2; i++) {
    const reply = await ask(turn, { maxTokens: 700, signal });
    model = reply.model;
    let value: { answer?: unknown; quotes?: unknown } = {};
    try { value = parseJsonFromModel(reply.text); } catch { if (i && reply.text.trim() && !/^[[{]/.test(reply.text.trim())) value = { answer: reply.text }; }
    const answer = typeof value.answer === 'string' ? value.answer.trim().slice(0, 1600) : '';
    if (answer && !certain(asking.leaks(answer, known)).length && !(i === 0 && machine?.(answer))) {
      const quotes = (Array.isArray(value.quotes) ? value.quotes : []).flatMap((row: { n?: unknown; quote?: unknown }): ReaderTalk['quotes'] => {
        if (typeof row?.quote !== 'string') return [];
        for (const line of [lines[Number(row.n) - 1], ...lines]) { const words = line && findWords(line.text, row.quote); if (words) return [{ writingId: line.writingId, paragraph: line.paragraph, quote: words }]; }
        return [];
      }).slice(0, 5);
      return { answer, quotes, model };
    }
    turn = [...messages, { role: 'assistant', content: reply.text.slice(0, 2000) || '{}' }, { role: 'user', content: SAY[locale].again }];
  }
  throw new Error('unreadable_answer');
}

