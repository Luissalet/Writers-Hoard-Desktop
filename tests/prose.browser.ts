// Going over the prose of a chapter and the author's voice: where the marks are
// in the document, what they remember, what a book says about how it is written
// and what an agent gets back before it delivers.

import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { DOMParser as PmDomParser } from '@tiptap/pm/model';
import { db } from '@/db';
import { markKey, placeMarks } from '@/components/editor/prose/useProse';
import { distanceFrom, forgetVoice, learnVoice, leaveMark, quietKind, readProse, takeBackMark, voiceBrief, voiceOf } from '@/services/prose/voice';
import { PROSE_HANDLERS } from '@/services/prose/bridge';
import { authorContext } from '@/services/ghostText/ghostTextService';
import { leaveOrder } from '@/services/marginOrders/orders';
import { MARGIN_ORDER_HANDLERS } from '@/services/marginOrders/bridge';
import { setProposalPort } from '@/services/proposals/store';
import type { ProposalRequest } from '@/services/proposals/protocol';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

const PLAIN = ['El cartero llegó tarde y con el pantalón mojado.', 'Traía dos cartas. Una era del banco, la otra no llevaba remite.', '—Firme aquí —dijo.', 'Inés buscó un bolígrafo en el cajón de los cubiertos. Había tres y no pintaba ninguno.'];
const MACHINE = ['En un mundo donde todo cambia, el cartero no era solo un cartero, sino un puente entre dos orillas.', 'Es importante destacar que las cartas eran un testamento de amor, un tapiz de recuerdos, una sinfonía de emociones.', 'Inés sintió un escalofrío recorrer su espalda. Y en ese momento comprendió que nada volvería a ser igual.'];
const html = (lines: readonly string[]) => lines.map(line => `<p>${line}</p>`).join('');
/** A book long enough to have a voice: short sentences, dashes, no adverbs in -mente. */
const NAMES = ['Inés', 'el cartero', 'Ramón', 'la vecina', 'el perro', 'su madre'], THINGS = ['la llave', 'un cubo', 'el pan', 'la radio', 'una silla', 'el abrigo', 'las botas'], PLACES = ['la cocina', 'el portal', 'la huerta', 'el patio', 'la escalera'];
const pick = <T,>(list: readonly T[], n: number): T => list[n % list.length];
const book = (seed: number) => Array.from({ length: 60 }, (_, i) => { const n = seed * 31 + i * 7; return i % 5 === 3 ? `—¿Y ${pick(THINGS, n)}? —preguntó ${pick(NAMES, n + 1)}.` : `${pick(['Llovía.', 'Era martes.', 'Hacía frío.', 'Nadie habló.'], n)} ${pick(NAMES, n)[0].toUpperCase()}${pick(NAMES, n).slice(1)} dejó ${pick(THINGS, n + 2)} en ${pick(PLACES, n)} y salió. Volvió con ${pick(THINGS, n + 5)}, sin decir de dónde. ${pick(NAMES, n + 3)[0].toUpperCase()}${pick(NAMES, n + 3).slice(1)} miró ${pick(THINGS, n + 4)}.`; });

export async function testProse(): Promise<string[]> {
  const passed: string[] = [], schema = getSchema([StarterKit]);
  const doc = (lines: readonly string[]) => { const host = document.createElement('div'); host.innerHTML = html(lines); return PmDomParser.fromSchema(schema).parse(host); };

  const good = await readProse(PLAIN.join('\n\n'), { min: 'check' }), bad = await readProse(MACHINE.join('\n\n'), { min: 'check' });
  assert(!placeMarks(doc(PLAIN), good.findings, new Set(), new Set()).length, 'A plain page is marked');
  const page = doc(MACHINE), marks = placeMarks(page, bad.findings, new Set(), new Set());
  assert(marks.length >= 4, `A page full of commonplaces has ${marks.length} marks`);
  for (const mark of marks) assert(page.textBetween(mark.from, mark.to, '\n') === mark.quote, `«${mark.quote}» is marked over «${page.textBetween(mark.from, mark.to, '\n')}»`);
  for (const mark of marks) if (mark.fix) assert(mark.fix.from >= 0 && mark.fix.to >= mark.fix.from && mark.fix.to <= page.content.size, 'A fix is out of the page');
  assert(new Set(marks.map(mark => mark.block)).size === 3, 'The marks are not told apart by paragraph');
  passed.push('a plain page has no marks; each mark is over its own words and in its paragraph');

  const first = marks[0], fewer = placeMarks(page, bad.findings, new Set([first.id]), new Set()), silent = placeMarks(page, bad.findings, new Set(), new Set([first.kind]));
  assert(fewer.length === marks.length - 1 && !fewer.some(mark => mark.id === first.id), 'A discarded mark comes back');
  assert(silent.every(mark => mark.kind !== first.kind), 'A kind that is off is marked');
  const moved = doc(['Un párrafo nuevo delante.', ...MACHINE]), again = placeMarks(moved, (await readProse(['Un párrafo nuevo delante.', ...MACHINE].join('\n\n'), { min: 'check' })).findings, new Set(marks.slice(1).map(mark => mark.id)), new Set());
  assert(again.length <= 1 + marks.filter(mark => mark.from < 3).length, 'A mark is forgotten when the page moves');
  assert(markKey({ id: 'a', start: 3, quote: 'x' }, 'uno x') !== markKey({ id: 'b', start: 3, quote: 'x' }, 'uno x'), 'Two kinds on the same words are one');
  passed.push('what is discarded stays discarded when the page moves, and a kind can be turned off');

  const projectId = `prose-${crypto.randomUUID()}`, now = Date.now(), ids = [1, 2, 3].map(n => `${projectId}-${n}`), calls: ProposalRequest[] = [];
  await db.projects.add({ id: projectId, title: 'La estafeta', createdAt: now, updatedAt: now } as never);
  for (const [n, id] of ids.entries()) await db.writings.add({ id, projectId, title: `Capítulo ${n + 1}`, content: html(book(n + 1)), status: 'draft', wordCount: 900, tags: [], createdAt: now, updatedAt: now } as never);
  setProposalPort({ onChanged: () => () => {}, call: async request => { calls.push(request); return request.op === 'open' ? { ok: true, id: 'p1' } : { ok: true }; } });
  try {
    assert(!(await PROSE_HANDLERS.wh_author_voice({ projectId })).known, 'A voice nobody worked out is given');
    assert((await voiceBrief(projectId, '')) === '', 'There is a brief without a voice');
    const learnt = await learnVoice(projectId, ids, 'La estafeta'), voice = voiceOf(await db.projects.get(projectId));
    assert(voice && voice.words === learnt.profile.words && voice.words > 2000 && learnt.chapters.length === 3, `The voice is not kept with the book (${voice?.words})`);
    const own = await distanceFrom(voice, book(9).join('\n\n')), other = await distanceFrom(voice, Array.from({ length: 12 }, () => MACHINE.join(' ')).join('\n\n'));
    assert(own && other && own.total !== null && other.total !== null && own.total < other.total && other.verdict !== 'near', `Their page is at ${own?.total} and a strange one at ${other?.total}`);
    const told = await PROSE_HANDLERS.wh_author_voice({ projectId, about: 'Ramón vuelve con el cubo' });
    assert(told.known && 'brief' in told && String(told.brief).includes('<<<') && /palabras de media/.test(String(told.brief)), 'The brief has no measures or no passages');
    assert((await authorContext(projectId, 'Ramón vuelve')).style.includes('palabras de media'), 'Whoever writes at the margin is not told the voice');
    passed.push('a book gives a voice, tells its own page from a strange one and says how to write like it');

    const seen = await PROSE_HANDLERS.wh_prose_check({ text: MACHINE.join('\n\n'), projectId });
    assert(seen.findings.length >= 4 && seen.findings.every(item => item.quote && item.why && item.paragraph >= 1) && seen.advice && seen.authorVoice === undefined === (seen.words < 90), 'An agent does not get what to correct');
    assert((await PROSE_HANDLERS.wh_prose_check({ writingId: ids[0] })).title === 'Capítulo 1', 'A chapter cannot be checked by its id');

    const body = book(1).join('\n'), at = body.indexOf(book(1)[0]);
    const order = await leaveOrder({ projectId, writingId: ids[0], words: 'Más largo', when: 'later', anchor: { type: 'text_range', start: at, end: at + book(1)[0].length, selectedText: book(1)[0], contextBefore: '', contextAfter: body.slice(at + book(1)[0].length, at + book(1)[0].length + 40) } });
    const answer = (more: object = {}) => MARGIN_ORDER_HANDLERS.wh_margin_order_answer({ id: order, changes: [{ n: 1, text: MACHINE[1], why: 'Más largo.' }], ...more });
    const one = await answer(), two = await answer();
    assert('correct' in one && 'correct' in two && one.delivered === false && !calls.length, 'What reads as a machine reaches the author at once');
    const three = await answer();
    assert('proposal' in three && three.proposal === 'p1', 'The third time is not delivered');
    passed.push('an agent checks its text, is sent back twice at most and then delivers');

    await leaveMark(projectId, ids[0], 'k:1'); await leaveMark(projectId, ids[0], 'k:1'); await leaveMark(projectId, ids[0], 'k:2'); await quietKind(projectId, 'adverb', true);
    let kept = (await db.projects.get(projectId))?.proseChoices;
    assert(kept?.left?.[ids[0]].join() === 'k:1,k:2' && kept.quiet?.join() === 'adverb', 'What the author said of the marks is not kept');
    await takeBackMark(projectId, ids[0], 'k:1'); await quietKind(projectId, 'adverb', false);
    kept = (await db.projects.get(projectId))?.proseChoices;
    assert(kept?.left?.[ids[0]].join() === 'k:2' && !kept.quiet?.length, 'It cannot be taken back');
    await forgetVoice(projectId);
    assert(!voiceOf(await db.projects.get(projectId)), 'A forgotten voice is still there');
    passed.push('the choices go with the book and can be taken back; a voice can be forgotten');
  } finally {
    setProposalPort(undefined);
    await db.annotations.where('projectId').equals(projectId).delete(); await db.writings.bulkDelete(ids); await db.projects.delete(projectId);
  }
  return passed;
}
