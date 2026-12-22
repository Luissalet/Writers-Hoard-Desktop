// Orders at the margin: the passage an order is about, how the answer is read
// and what it becomes in the chapter. The model and the proposals are simulated.

import { db } from '@/db';
import { askFor, readAnswer } from '@/services/marginOrders/ask';
import { answerOrder, attendNow, dropOrder, isOrder, leaveForTonight, leaveOrder, ordersOf, sayAgain, takeAlong, takeOrder, unsent } from '@/services/marginOrders/orders';
import { t } from '@/i18n/useTranslation';
import { MARGIN_ORDER_HANDLERS } from '@/services/marginOrders/bridge';
import { changesOf, passageAt } from '@/services/marginOrders/passage';
import { comments } from '@/engines/annotations/readState';
import { getAnnotationsForProject } from '@/engines/annotations/operations';
import { diffText } from '@/engines/writings/proposals/diff';
import type { ProposalRequest } from '@/services/proposals/protocol';
import { setProposalPort } from '@/services/proposals/store';
import { useAiRuntimeStore } from '@/stores/aiRuntimeStore';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const CHAPTER = ['La puerta estaba *mal cerrada*.', 'Nadia empujó. Dentro olía a cera.', 'Nadie contestó.', '—¿Hay alguien? —dijo Nadia.', 'Nadie contestó.'].join('\n\n');
const anchor = (selectedText: string, body = CHAPTER.replaceAll('*', '').replaceAll('\n\n', '\n')) => { const start = body.indexOf(selectedText); return { type: 'text_range' as const, start, end: start + selectedText.length, selectedText, contextBefore: body.slice(Math.max(0, start - 40), start), contextAfter: body.slice(start + selectedText.length, start + selectedText.length + 40) }; };
const applied = (changes: ReadonlyArray<{ quote: string; after: string }>) => changes.reduce((text, change) => { assert(text.split(change.quote).length === 2, `Not one place for «${change.quote}»`); return text.replace(change.quote, () => change.after); }, CHAPTER);

export async function testMarginOrders(): Promise<string[]> {
  const passed: string[] = [];

  const words = passageAt(CHAPTER, anchor('Dentro olía a cera.')), two = passageAt(CHAPTER, anchor('mal cerrada.\nNadia empujó.')), whole = passageAt(CHAPTER, { type: 'entity' });
  assert(words?.pieces.length === 1 && words.first === 1 && words.words === 'Dentro olía a cera.', 'Words inside a paragraph lose their paragraph');
  assert(two?.pieces.length === 2 && two.pieces[0].includes('*mal cerrada*') && two.words === null, 'A selection over two paragraphs is not both, with their italics');
  assert(whole?.pieces.length === 5 && whole.whole, 'An order without a passage is not about the chapter');
  assert(passageAt(CHAPTER, { ...anchor('Dentro olía a cera.'), selectedText: 'Esto nunca estuvo en el capítulo de nadie', contextBefore: '', contextAfter: '' }) === null, 'A passage that is gone is guessed');
  passed.push('the passage is whole paragraphs with their emphasis, and none when it is gone');

  const asked = askFor({ passage: words, title: 'La casa', words: 'Más seco', tries: [{ said: 'Más corto', text: 'Empujó.' }], notes: [{ title: 'Nadia', type: 'character', summary: 'Zurda.' }], style: 'Frases cortas', taste: '' });
  assert(asked.user.includes('[1] Nadia empujó.') && asked.user.includes('ALREADY TRIED AND NOT WANTED\nOrder: Más corto') && asked.user.trimEnd().endsWith('THE ORDER\nMás seco') && asked.user.includes('Nadia (character): Zurda.'), 'The model does not get the passage, the card, what failed and the order');
  const read = readAnswer('Claro:\n<change n="1">\n<why>Fuera el olor.</why>\n<text>—«Empujó» —dijo.\n\nY *nada* más.</text>\n</change>\n<change n="9"><why>x</why><text>y</text></change>\n<change n="1"><why>cortado</why><text>Se quedó a me', 1);
  assert(read.changes.length === 1 && read.changes[0].text === '—«Empujó» —dijo.\n\nY *nada* más.' && read.changes[0].why === 'Fuera el olor.', 'Prose with quotation marks, a number that is not there or a cut answer is misread');
  assert(readAnswer('<note>Lleva muerto nueve años.</note>', 1).note === 'Lleva muerto nueve años.', 'An answer in words is lost');
  passed.push('the answer is read as it comes, and what is cut or out of place is left out');

  const last = passageAt(CHAPTER, anchor('Nadie contestó.', '—¿Hay alguien? —dijo Nadia.\nNadie contestó.'))!, repeated = { ...last, first: 4, pieces: ['Nadie contestó.'] };
  assert(applied(changesOf(repeated, [{ n: 1, text: 'Nadie contestó. Ni entonces.', why: '' }])).endsWith('Nadia.\n\nNadie contestó. Ni entonces.'), 'A paragraph that is twice in the chapter changes in the wrong place');
  assert(applied(changesOf(words, [{ n: 1, text: '', why: 'Sobra.' }])) === CHAPTER.replace('Nadia empujó. Dentro olía a cera.\n\n', ''), 'A removed paragraph leaves its break behind');
  assert(applied(changesOf(repeated, [{ n: 1, text: '', why: '' }])) === CHAPTER.slice(0, CHAPTER.lastIndexOf('\n\n')), 'The last paragraph is not removed with the break before it');
  assert(changesOf(words, [{ n: 1, text: words.pieces[0], why: '' }]).length === 0, 'The same text is a change');
  const grown = diffText('Uno acaba.', 'Uno acaba.\n\nDos acaba.');
  assert(grown.length === 1 && grown[0].start === 10 && grown[0].text === '\n\nDos acaba.', 'A new paragraph starts at the full stop of the one before');
  passed.push('each paragraph changes in its own place, comes and goes with its break');

  const projectId = `orders-${crypto.randomUUID()}`, writingId = `${projectId}-w`, now = Date.now(), calls: ProposalRequest[] = [];
  await db.projects.add({ id: projectId, title: 'Prueba', createdAt: now, updatedAt: now } as never);
  await db.writings.add({ id: writingId, projectId, title: 'La casa', content: '<p>La puerta estaba <em>mal cerrada</em>.</p><p>Nadia empujó. Dentro olía a cera.</p><p>Nadie contestó.</p>', status: 'draft', wordCount: 12, tags: [], createdAt: now, updatedAt: now } as never);
  setProposalPort({ onChanged: () => () => {}, call: async request => { calls.push(request); return request.op === 'open' ? { ok: true, id: 'p1' } : { ok: true }; } });
  try {
    const id = await leaveOrder({ projectId, writingId, anchor: anchor('Dentro olía a cera.'), words: 'Más seco', when: 'later' });
    const listed = (await MARGIN_ORDER_HANDLERS.wh_margin_orders({ writingId })).orders;
    assert(listed.length === 1 && 'passage' in listed[0] && listed[0].passage?.[0].text === 'Nadia empujó. Dentro olía a cera.' && listed[0].about === 'Dentro olía a cera.', 'An agent does not get the order with its passage');
    const made = await MARGIN_ORDER_HANDLERS.wh_margin_order_answer({ id, agent: 'claude', changes: [{ n: 1, text: 'Nadia empujó.', why: 'El olor frena.' }] });
    const added = calls.find(call => call.op === 'add');
    assert(made.proposal === 'p1' && calls.map(call => call.op).join() === 'open,add,ready' && added?.op === 'add' && added.changes[0].quote === 'Nadia empujó. Dentro olía a cera.' && added.changes[0].reason === 'El olor frena.', 'The answer is not a proposal over its paragraph');
    assert((await db.writings.get(writingId))?.content.includes('Dentro olía a cera'), 'An answer writes in the chapter');
    const answered = (await ordersOf(writingId))[0];
    assert(!answered.order.waiting && answered.order.tries[0].text === 'Nadia empujó.', 'The order does not keep its answer');
    const kept = await getAnnotationsForProject(projectId);
    assert(kept.length === 1 && comments(kept).length === 0, 'An order counts as a comment to be read');
    await sayAgain(id, 'Que se oiga la cera', 'later');
    const again = await takeOrder(id);
    assert(again.row.order.waiting && again.row.replies?.at(-1)?.body === 'Que se oiga la cera' && again.row.order.tries.length === 1, '«Not like this» forgets the first attempt');
    let refused = false; try { await MARGIN_ORDER_HANDLERS.wh_margin_order_answer({ id, changes: [{ n: 4, text: 'x', why: '' }] }); } catch { refused = true; }
    assert(refused && isOrder(again.row), 'A paragraph that is not in the passage is accepted');

    // Tonight, with nobody there to take it; and later, when there is.
    const nightly = await leaveOrder({ projectId, writingId, anchor: anchor('Nadie contestó.'), words: 'Que no se repita', when: 'tonight' }), real = window.fetch;
    const night = async () => (await ordersOf(writingId)).find(row => row.id === nightly)!, asked: string[] = [];
    let there: 'nobody' | 'faustus' | 'away' = 'away';
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (!path.includes('/api/night/')) return real(input, init);
      asked.push(`${path.slice(path.indexOf('/api/night'))} ${String(init?.body)}`);
      if (there === 'nobody') throw new TypeError('Failed to fetch');
      return there === 'away' ? Response.json({ ok: false, code: 'faustus_unavailable', error: 'away' }, { status: 503 }) : Response.json({ ok: true, mark: { id: 'm1' } });
    }) as typeof fetch;
    try {
      for (const none of ['away', 'nobody'] as const) { there = none; await leaveForTonight(nightly); assert(unsent(await night()) && !(await night()).order.error, `Left for tonight with ${none}, it is a failure and not something that waits`); }
      assert(await takeAlong() === 0 && unsent(await night()), 'It counts as taken with nobody there');
      there = 'faustus'; assert(await takeAlong() === 1 && (await night()).order.mark === 'm1' && !unsent(await night()), 'It is not taken along once there is somebody');
      const before = asked.length; await takeAlong(); assert(asked.length === before && asked.at(-1)!.includes('Que no se repita'), 'It goes to the list twice');
      await dropOrder(nightly); assert(asked.at(-1)!.startsWith('/api/night/queue/m1/remove'), 'Taken back, it stays in the night list');
    } finally { window.fetch = real; }

    // Now, with no model on: said in words, and the order stays to be asked again.
    const soon = await leaveOrder({ projectId, writingId, anchor: anchor('Nadie contestó.'), words: 'Más corto', when: 'later' }), bridge = window.electronAPI, runtime = useAiRuntimeStore.getState();
    Object.assign(window, { electronAPI: { ...bridge, ai: { ...bridge?.ai, complete: async () => ({ ok: false, code: 'no-model', error: 'llm unavailable: nothing is resident' }) } } });
    useAiRuntimeStore.setState({ defaults: { ...runtime.defaults, chat: { connectionId: 'hub', modelId: 'family' } } });
    try {
      await attendNow(soon);
      const { order } = (await ordersOf(writingId)).find(row => row.id === soon)!;
      assert(order.waiting && order.error === t('ai.noModelOn'), `With no model on, the margin says «${order.error}»`);
    } finally { Object.assign(window, { electronAPI: bridge }); useAiRuntimeStore.setState({ defaults: runtime.defaults }); await dropOrder(soon); }
  } finally {
    setProposalPort(undefined);
    await db.annotations.where('projectId').equals(projectId).delete(); await db.writings.delete(writingId); await db.projects.delete(projectId);
  }
  passed.push('an order is left, listed for any agent, answered with a proposal and asked again with what failed');
  passed.push('with no model on, an order asked for now says so and stays');
  passed.push('an order for tonight waits when nobody can take it, goes along once when somebody can, and leaves the list when it is taken back');
  return passed;
}
