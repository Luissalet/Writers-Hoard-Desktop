// Orders at the margin with a real model: an invented chapter, ten orders a
// novelist would write beside it, and what can be checked without reading.
// scripts/margin-orders-live.mjs runs it; --pretend answers without a model.

import { promises as fs } from 'node:fs';
import { askFor, readAnswer, type OrderAnswer, type Turn } from '../src/services/marginOrders/ask';
import { changesOf, type Passage } from '../src/services/marginOrders/passage';

const CHAPTER = [
  'Inés subió los ciento doce escalones con el farol apagado. No le hacía falta. Los había contado de niña, de noche, con su padre delante.',
  'Arriba olía a sal y a gasóleo. La lente giraba despacio, sin luz, y cada vuelta sonaba como un cajón que se cierra.',
  'Mateo Lira esperaba junto al cuaderno de guardias. Tenía las botas mojadas y las manos en los bolsillos.',
  '—No deberías estar aquí —dijo Mateo.',
  '—Es mi faro.',
  '—Es del *puerto*. Y tu padre lo sabía.',
  'Inés se quedó en silencio, sintiendo cómo la rabia, la tristeza y el miedo se mezclaban en su interior como un torbellino de emociones que amenazaba con desbordarla. Era como si todo lo que había callado durante nueve años quisiera salir a la vez. Y comprendió, por fin, que hay silencios que pesan más que las palabras.',
  'Abrió el cuaderno por la última página. La letra era la de su padre: *Relevo hecho. Todo en orden. No abrir la despensa.*',
  'Debajo, con otra tinta, alguien había escrito la fecha de ayer.',
];
const NOTES = [
  { title: 'Inés Varela', type: 'character', summary: 'Zurda. Farera por herencia. No llora delante de nadie. Su padre murió hace nueve años.' },
  { title: 'Mateo Lira', type: 'character', summary: 'Guarda del puerto. Miente mal: se mete las manos en los bolsillos.' },
];
const STYLE = 'Tercera persona, pasado. Frases cortas. Nada de comparaciones seguidas. Los sentimientos se ven en lo que hacen las manos.';

interface Case {
  name: string; words: string; at: number[]; tries?: Turn[];
  /** Paragraphs of the passage (from 1) that may change; none when it is a question. */
  may: number[];
  check?: (answer: OrderAnswer, passage: Passage) => string | null;
}
const count = (text: string) => text.split(/\s+/).filter(Boolean).length;
const after = (answer: OrderAnswer, passage: Passage) => passage.pieces.map((piece, index) => answer.changes.find(change => change.n === index + 1)?.text ?? piece).filter(Boolean).join('\n\n');
const has = (words: RegExp, why: string) => (answer: OrderAnswer, passage: Passage) => words.test(after(answer, passage)) ? null : why;
const WORN = 'Inés sintió una oleada de emociones. La rabia la quemaba por dentro como un fuego.';
const CASES: Case[] = [
  { name: 'más corto', words: 'Más corto', at: [6], may: [1], check: (answer, passage) => count(after(answer, passage)) <= count(passage.pieces[0]) * .7 ? null : 'no es más corto' },
  { name: 'un gesto', words: 'No me digas lo que siente: que se vea en un gesto con el cuaderno', at: [6], may: [1], check: (answer, passage) => /\b(rabia|tristeza|miedo|torbellino|emociones)\b/i.test(after(answer, passage)) ? 'sigue nombrando lo que siente' : null },
  { name: 'así no', words: 'Sigue sonando a frase hecha. Una sola acción, seca', at: [6], may: [1], tries: [{ said: 'Que se note la rabia', text: WORN }], check: (answer, passage) => count(after(answer, passage)) <= 30 && !/oleada|fuego|emociones/i.test(after(answer, passage)) ? null : 'repite lo que ya no valía, o se alarga' },
  { name: 'diálogo más tenso', words: 'Más tensión, que Mateo no conteste a lo que ella dice', at: [3, 4, 5], may: [1, 2, 3], check: (answer, passage) => answer.changes.every(change => !change.text || change.text.split('\n\n').every(line => /^[—–A-ZÁÉÍÓÚÑ*]/.test(line))) && /—/.test(after(answer, passage)) ? null : 'pierde la raya de diálogo' },
  { name: 'conserva la cursiva', words: 'Que huela a algo más concreto, sin tocar lo que escribió el padre', at: [7], may: [1], check: has(/\*Relevo hecho\. Todo en orden\. No abrir la despensa\.\*/, 'cambia o pierde la cursiva del padre') },
  { name: 'quitar', words: 'Quita la frase de la lente', at: [1], may: [1], check: (answer, passage) => /lente|giraba/i.test(after(answer, passage)) || !/gasóleo/.test(after(answer, passage)) ? 'no quita solo esa frase' : null },
  { name: 'añadir después', words: 'Añade un párrafo después: qué ve por la ventana', at: [8], may: [1], check: (answer, passage) => answer.changes[0]?.text.includes('\n\n') && answer.changes[0].text.startsWith(passage.pieces[0]) ? null : 'no añade debajo dejando igual lo que había' },
  { name: 'pregunta', words: '¿Se entiende que el padre está muerto?', at: [7, 8], may: [], check: answer => answer.note.length > 20 ? null : 'no contesta' },
  { name: 'ficha', words: 'Que abra el cuaderno con la mano que le toca', at: [7], may: [1], check: has(/izquierda|zurda/i, 'no mira la ficha: es zurda') },
  { name: 'todo el capítulo', words: 'Que Mateo tenga las botas secas en todo el capítulo', at: CHAPTER.map((_, index) => index), may: [3], check: has(/botas/i, 'se lleva las botas por delante') },
];

const passageOf = (at: number[]): Passage => ({ all: CHAPTER, first: at[0], pieces: at.map(index => CHAPTER[index]), words: null, whole: at.length === CHAPTER.length } as unknown as Passage);

function faults(test: Case, raw: string, answer: OrderAnswer, passage: Passage): string[] {
  const out: string[] = [];
  if (test.may.length && !answer.changes.length) out.push(answer.note ? 'contesta con una nota en vez de cambiarlo' : 'no se lee la respuesta');
  if (!test.may.length && answer.changes.length) out.push('era una pregunta y cambia el texto');
  const beyond = answer.changes.filter(change => !test.may.includes(change.n) && change.text !== passage.pieces[change.n - 1]).map(change => change.n);
  if (beyond.length) out.push(`toca también ${beyond.join(', ')}`);
  for (const change of answer.changes) {
    if (!change.why) out.push('sin motivo');
    else if (count(change.why) > 30) out.push('motivo largo');
    if (/\b(the|and|with|paragraph)\b/i.test(`${change.why} ${change.text}`)) out.push('en inglés');
  }
  if (/^\s*(claro|por supuesto|aquí tienes|desde luego)/i.test(raw)) out.push('saluda');
  try { changesOf(passage, answer.changes); } catch (error) { out.push(`no se puede llevar al capítulo: ${String(error)}`); }
  const own = test.check?.(answer, passage); if (own) out.push(own);
  return [...new Set(out)];
}

/** Answers in the right form without a model, so that the rest can be tried. */
function pretend(test: Case, passage: Passage): string {
  if (!test.may.length) return '<note>Sí: la nota dice que hace nueve años que murió, y la fecha de ayer lo contradice a propósito.</note>';
  const n = test.may[0], was = passage.pieces[n - 1];
  const text = ({ 'más corto': 'Inés no dijo nada. Pasó la página con el pulgar.', 'un gesto': 'Inés apretó el canto del cuaderno hasta doblarlo.', 'así no': 'Inés cerró el cuaderno de un golpe.', 'conserva la cursiva': was.replace('Abrió', 'Olía a petróleo. Abrió'), quitar: 'Arriba olía a sal y a gasóleo.', 'añadir después': `${was}\n\nPor la ventana, una barca sin luces.`, ficha: was.replace('Abrió', 'Con la izquierda abrió'), 'todo el capítulo': was.replace('mojadas', 'secas') } as Record<string, string>)[test.name] ?? was;
  return `<change n="${n}">\n<why>Lo cuenta con un gesto.</why>\n<text>${text}</text>\n</change>`;
}

export async function marginOrdersLive(options: { url?: string; model?: string; pretend?: boolean; times?: number; temperature?: number; out?: string }): Promise<number> {
  const base = options.url?.replace(/\/$/, '');
  if (!base && !options.pretend) { console.error('--url http://<server>:<port>/v1, or --pretend'); return 2; }
  const model = options.model ?? (base ? (await (await fetch(`${base}/models`)).json() as { data: { id: string }[] }).data[0]?.id : 'pretend');
  const page: string[] = [`# Peticiones al margen — ${model}`], rows: { name: string; ok: number; of: number; ms: number; faults: string[] }[] = [];
  for (const test of CASES) {
    const passage = passageOf(test.at), question = askFor({ passage, title: 'La luz de guardia', words: test.words, tries: test.tries ?? [], notes: NOTES, style: STYLE, taste: '' });
    const row = { name: test.name, ok: 0, of: options.times ?? 2, ms: 0, faults: [] as string[] };
    page.push(`\n## ${test.name}\n\n**Se pide:** ${test.words}\n\n${passage.whole ? '(el capítulo entero)' : passage.pieces.map(piece => `> ${piece}`).join('\n>\n')}`);
    for (let turn = 0; turn < row.of; turn++) {
      const started = Date.now();
      let raw = '';
      try {
        if (options.pretend) raw = pretend(test, passage);
        else {
          const reply = await fetch(`${base}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(300_000), body: JSON.stringify({ model, max_tokens: 4096, temperature: options.temperature ?? .7, messages: [{ role: 'system', content: question.system }, { role: 'user', content: question.user }] }) });
          if (!reply.ok) throw new Error(`HTTP ${reply.status}: ${(await reply.text()).slice(0, 200)}`);
          raw = String((await reply.json() as { choices: { message: { content: string } }[] }).choices[0].message.content ?? '').replace(/^[\s\S]*<\/think>/, '');
        }
      } catch (error) { row.faults.push(String(error)); page.push(`\nIntento ${turn + 1}: ${String(error)}`); continue; }
      const answer = readAnswer(raw, passage.pieces.length), wrong = faults(test, raw, answer, passage);
      row.ms += Date.now() - started; if (!wrong.length) row.ok++; row.faults.push(...wrong);
      page.push(`\n### Intento ${turn + 1}${wrong.length ? ` — ${wrong.join('; ')}` : ''}\n`, answer.note ? `Nota: ${answer.note}` : answer.changes.map(change => `[${change.n}] _${change.why}_\n\n${change.text || '(se quita)'}`).join('\n\n') || raw.slice(0, 600));
    }
    rows.push(row); console.log(`${row.ok}/${row.of}  ${String(Math.round(row.ms / row.of)).padStart(6)} ms  ${row.name.padEnd(20)} ${[...new Set(row.faults)].join('; ')}`);
  }
  const good = rows.reduce((sum, row) => sum + row.ok, 0), all = rows.reduce((sum, row) => sum + row.of, 0);
  console.log(`\n${good} de ${all} bien`);
  if (options.out) { await fs.writeFile(options.out, `${page.join('\n')}\n`, 'utf8'); console.log(options.out); }
  return good >= all * .85 ? 0 : 1;
}
