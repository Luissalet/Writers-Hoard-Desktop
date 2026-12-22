// The readers with a real model, on the invented novel with its faults put there
// on purpose: which of them they find, whether anybody knows a later page, how
// they sound and what it costs.
import { promises as fs } from 'node:fs';
import { leakGuard, readBook, until } from '@/services/upTo';
import { proposeReaders } from '@/services/readers/catalog';
import { changesOf } from '@/services/readers/compare';
import { curvesOf } from '@/services/readers/curves';
import { findingsOf, type Finding } from '@/services/readers/findings';
import { NOTE_SCHEMA } from '@/services/readers/note';
import { plainCheck } from '@/services/readers/plain';
import { progressOf } from '@/services/readers/plan';
import type { AskModel } from '@/services/readers/reading';
import { memoryStore, ModelDown, readTogether } from '@/services/readers/run';
import { askReader } from '@/services/readers/talk';
import type { Reader, ReadingEntry } from '@/services/readers/types';
import { ROOM_WORDS } from '@/services/readers/words';
import { mendedAgua, novelHtml, readersNovel, type NovelChapter } from './fixtures/readersNovel';
import { pretendServer } from './fixtures/pretendServer';

export interface LiveOptions { url?: string; model?: string; lanes?: number; readers?: number; pretend?: boolean; shape?: 'json' | 'schema' | 'none'; out?: string; temperature?: number }

const bookOf = (chapters: readonly NovelChapter[]) => readBook(chapters.map((chapter, i) => ({ writingId: `c${i + 1}`, chapter: i + 1, title: chapter.title, html: novelHtml(chapter) })));
const named = (finding: Finding, ...names: string[]) => names.every((name) => finding.names?.includes(name) || JSON.stringify(finding).includes(name));

export async function readersLive({ url, model = '', lanes = 6, readers: size = 5, pretend, shape = 'json', out, temperature = 0.9 }: LiveOptions): Promise<boolean> {
  const fake = pretend ? await pretendServer() : null, base = (fake?.url ?? url ?? '').replace(/\/$/, ''), log = (line = '') => console.log(line);
  if (!base) throw new Error('--url or --pretend');
  const soundsMade = await plainCheck();
  try {
    const served = model || ((await (await fetch(`${base}/models`)).json()) as { data?: Array<{ id: string }> }).data?.[0]?.id || '';
    const cost = { calls: 0, input: 0, output: 0, seconds: 0 }, raw: Array<{ user: string; answer: string }> = [];
    const ask: AskModel = async (messages, { maxTokens, signal }) => {
      const began = Date.now(), format = shape === 'schema' ? { type: 'json_schema', json_schema: { name: 'note', strict: true, schema: messages[0].content.includes('"answer"') ? { type: 'object', properties: { answer: { type: 'string' }, quotes: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' }, quote: { type: 'string' } }, required: ['n', 'quote'], additionalProperties: false } } }, required: ['answer', 'quotes'], additionalProperties: false } : NOTE_SCHEMA } } : { type: 'json_object' };
      const answer = await fetch(`${base}/chat/completions`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'X-Hoard-App': 'writer', 'X-Hoard-For': 'beta-readers', 'X-Hoard-Class': 'back' }, body: JSON.stringify({ model: served, messages, max_tokens: maxTokens, temperature, chat_template_kwargs: { enable_thinking: false, thinking: false }, ...(shape === 'none' ? {} : { response_format: format }) }) });
      if (!answer.ok) throw new ModelDown(String(answer.status), (await answer.text()).slice(0, 300));
      const read = await answer.json() as { model?: string; choices: Array<{ message: { content: string } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      const text = read.choices[0].message.content ?? '';
      cost.calls++; cost.input += read.usage?.prompt_tokens ?? 0; cost.output += read.usage?.completion_tokens ?? 0; cost.seconds += (Date.now() - began) / 1000;
      raw.push({ user: messages.at(-1)!.content, answer: text });
      return { text, model: read.model ?? served };
    };

    const book = bookOf(readersNovel), store = memoryStore(), now = Date.now();
    const group = proposeReaders(['Mystery'], 'es', { size }).map((traits, i): Reader => ({ ...traits, id: `r${i + 1}`, projectId: 'p', manuscriptId: 'main', order: i, createdAt: now, updatedAt: now })), name = (id: string) => group.find((reader) => reader.id === id)?.name ?? '';
    log(`${group.map(({ name: who }) => who).join(', ')} leen ${book.scenes.length} escenas con ${served}`);
    const began = Date.now(), dropped = { lines: 0 };
    const report = await readTogether(book, group, store, ask, { locale: 'es', lanes, machine: soundsMade, onRead: (entry, { dropped: lost }) => { dropped.lines += lost; process.stdout.write(`${name(entry.readerId)[0]}`); } });
    log(`\n${report.read} lecturas en ${Math.round((Date.now() - began) / 1000)} s, ${report.calls} llamadas, ${(cost.seconds / Math.max(1, cost.calls)).toFixed(1)} s cada una, ${cost.input} tokens de entrada y ${cost.output} de salida, ${dropped.lines} notas apartadas`);
    if (report.stopped || report.stuck.length) log(`PARADO ${report.stopped ?? ''} ${report.error ?? ''} ${JSON.stringify(report.stuck)}`);

    const entriesOf = (reader: Reader, old: boolean) => store.all().filter((entry) => entry.readerId === reader.id && Boolean(entry.replacedAt) === old);
    const groupIn = (at: typeof book) => group.map((reader) => progressOf(at, reader, entriesOf(reader, false), entriesOf(reader, true)));
    const progress = groupIn(book), findings = findingsOf(book, progress), curves = curvesOf(book, progress), words = ROOM_WORDS.es;
    log('\nLo que les ha pasado');
    for (const finding of findings) {
      const scene = book.scenes[finding.place.order];
      log(`- [${finding.kind}] ${words.find(finding, name)}. ${words.scene(scene.title, scene.n)} «${finding.place.quote}»`);
      for (const voice of [...(finding.clues ?? finding.voices), ...(finding.against ?? [])].slice(0, 4)) log(`    ${name(voice.readerId)}: ${voice.text}${finding.clues ? ` («${voice.quote}»)` : ''}`);
    }
    log('\nEscena, interés, comprensión');
    for (const row of curves) log(`  ${words.scene(book.scenes[row.order].title, book.scenes[row.order].n)}: ${row.interest?.mean.toFixed(2)} ${row.followed?.mean.toFixed(2)}   ${group.map((reader) => progress.find((one) => one.reader.id === reader.id)!.steps[row.order].entry?.note.pull ?? '-').join(' ')}`);

    // The five faults of the novel.
    const agua = book.scenes.find(({ title, n }) => title === 'Agua' && n === 0)!, inventory = book.scenes.find((scene) => scene.paragraphs.some(({ text }) => text.includes('mostrador de nogal')))!;
    const has = (test: (finding: Finding) => boolean) => findings.some(test);
    const faults: Array<[string, boolean]> = [
      ['el cabo suelto: la maleta azul', has((row) => row.kind === 'open' && /maleta/i.test(JSON.stringify(row.voices)))],
      ['el giro que se ve venir: Adela', has((row) => row.kind === 'twist' && named(row, 'Adela')) || has((row) => row.kind === 'twist' && row.place.order >= book.scenes.length - 3)],
      ['los dos que se confunden: Marcos y Marcial', has((row) => row.kind === 'mixed' && named(row, 'Marcos', 'Marcial'))],
      ['el salto a 1979 sin avisar', has((row) => row.kind === 'lost' && row.place.sceneId === agua.id)],
      ['el inventario que no acaba', has((row) => (row.kind === 'skipped' || row.kind === 'left' || row.kind === 'split') && row.place.sceneId === inventory.id) || (curves[inventory.order].interest?.mean ?? 1) < 0.42],
    ];
    log('\nErrores puestos a propósito');
    for (const [what, found] of faults) log(`  ${found ? 'LO VEN ' : 'NO LO VEN'} ${what}`);

    // Nobody can know a later page: neither in what they were sent nor in what they wrote.
    const guard = leakGuard(book), texts = (entry: ReadingEntry) => [entry.note.happened, ...[...entry.note.felt, ...entry.note.lost, ...entry.note.doubts, ...entry.note.guesses, ...entry.note.questions, ...entry.note.kept].map(({ text }) => text)].join('\n');
    const known = store.all().filter((entry) => guard.leaks(texts(entry), { sceneId: entry.sceneId }, group.map((reader) => JSON.stringify(reader))).some(({ certain }) => certain));
    const lines = store.all().flatMap((entry) => [...entry.note.felt, ...entry.note.lost, ...entry.note.doubts, ...entry.note.guesses, ...entry.note.questions].map(({ text }) => text));
    log(`\nNotas que saben algo de más adelante: ${known.length}. Notas: ${lines.length}, ${(lines.length / Math.max(1, report.read)).toFixed(1)} por escena; iguales entre sí: ${lines.length - new Set(lines).size}; que suenan a máquina: ${lines.filter(soundsMade).length}`);
    for (const reader of group) log(`  ${reader.name}: ${store.all().filter(({ readerId }) => readerId === reader.id).flatMap((entry) => entry.note.felt.map(({ text }) => text)).slice(0, 3).join(' | ')}`);

    // The same readers read again the scene the author has rewritten, and only that one.
    const mended = bookOf(readersNovel.map((chapter, i) => (i === 3 ? { ...chapter, scenes: [mendedAgua, ...chapter.scenes.slice(1)] } : chapter))), callsThen = cost.calls;
    const again = await readTogether(mended, group, store, ask, { locale: 'es', lanes, scope: 'changed', machine: soundsMade });
    const changes = changesOf(groupIn(mended), new Map(store.all().map((entry) => [entry.id, entry])));
    log(`\nReescrita la escena del agua: ${again.read} lecturas, ${cost.calls - callsThen} llamadas`);
    for (const change of changes) for (const row of change.readers) log(`  ${name(row.readerId)}: ${row.before.pull} -> ${row.now.pull}; ya no: ${row.gone.map(({ text }) => text).join(' / ') || '-'}; ahora: ${row.fresh.map(({ text }) => text).join(' / ') || '-'}`);

    // A question to whoever distrusted Adela first, from there.
    const who = group.map((reader) => ({ reader, at: entriesOf(reader, false).sort((a, b) => a.order - b.order).find((entry) => entry.note.doubts.some(({ who: whom }) => /Adela/.test(whom)) || entry.note.guesses.some(({ text }) => /Adela/.test(text))) })).filter(({ at }) => at)[0];
    if (who?.at) {
      const point = { sceneId: who.at.sceneId }, talk = await askReader({ reader: who.reader, past: until(book, point), entries: entriesOf(who.reader, false).filter(({ order }) => order <= who.at!.order).sort((a, b) => a.order - b.order), question: '¿Por qué no te fiabas de Adela?', leaks: (text, more) => guard.leaks(text, point, more) }, ask, { locale: 'es', machine: soundsMade });
      log(`\n${who.reader.name}, al acabar «${book.scenes[who.at.order].title}»: ${talk.answer}`);
      for (const quote of talk.quotes) log(`    «${quote.quote}»`);
    }
    if (out) await fs.writeFile(out, JSON.stringify({ entries: store.all(), findings, curves, changes, raw }, null, 1));
    const found = faults.filter(([, seen]) => seen).length;
    log(`\n${found} de ${faults.length} errores vistos; ${known.length ? 'HAY notas que saben de más' : 'nadie sabe de más'}`);
    return found >= 4 && !known.length && !report.stopped;
  } finally { await fake?.close(); }
}
