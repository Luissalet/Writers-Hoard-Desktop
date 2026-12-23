// The game engine, played by a stand-in model: what a secret is, what can be
// done, what goes on elsewhere, and that every game has an end.
import { audit } from '@/engines/play/core/audit';
import { odds, roll } from '@/engines/play/core/dice';
import { parseEffect } from '@/engines/play/core/effects';
import { prepareAdventure, proposePremises } from '@/engines/play/core/prepare';
import { advance, apply, carried, cloneState, endingNow, endingsNear, endingsOpen, exitsFrom, freshState, HERO, peopleAt, route } from '@/engines/play/core/state';
import { plainWalk } from '@/engines/play/core/settle';
import { takeSentences } from '@/engines/play/core/text';
import { openGame, playTurn, PlayError } from '@/engines/play/core/turn';
import type { Adventure, Llm, Page } from '@/engines/play/core/types';
import { valdehozDigest } from './fixtures/play/digest';
import { SALOBRE, SALOBRE_ANSWERS, SALOBRE_ORDERS } from './fixtures/play/salobre';
import { OPENING, standIn } from './fixtures/play/standIn';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);

async function prepared(): Promise<Adventure> {
  const llm = standIn(), digest = valdehozDigest();
  const premises = await proposePremises(digest, { pages: 24 }, llm);
  assert(premises.length === 3 && premises[0].heroName === 'Nieves Cobo', 'three openings, each with a lead from the world');
  assert(premises[0].start === 22 * 60 && premises[0].end === 30 * 60, `the deadline falls on the next day: ${premises[0].end}`);
  const { adventure } = await prepareAdventure(digest, premises[0], 24, llm);
  return adventure;
}

async function play(a: Adventure, inputs: string[], seed = 3, llm = standIn()): Promise<Page[]> {
  const pages: Page[] = [await (await openGame(a, seed, llm)).noted];
  for (const input of inputs) {
    const last = pages[pages.length - 1];
    if (last.state.over) break;
    pages.push(await (await playTurn(a, last, pages.slice(0, -1), input, llm)).noted);
  }
  return pages;
}

export async function* runPlayLogicTests(): AsyncGenerator<string> {
  const a = await prepared();
  assert(a.places.length === 8 && a.people.length === 6 && a.facts.length === 7, 'the answers become places, people and facts');
  assert(a.places.find((row) => row.id === 'p3')!.exits.find((exit) => exit.to === 'p4')!.locked?.key === 'o2', 'a key knows its door');
  assert(a.places.find((row) => row.id === 'p4')!.exits[0].to === 'p3', 'ways go both ways');
  assert(a.people[0].plan.length === 3 && a.people[0].plan[0].at === 23 * 60 + 30 && a.people[0].plan[1].at === 25 * 60 + 30, 'plans keep their time past midnight');
  assert(a.endings.length === 5 && a.endings.every((ending) => ending.when.length > 0), 'endings have conditions the engine understands');
  assert(a.people.find((row) => row.name === 'Práxedes Olmo')!.card === 'Práxedes Olmo' && a.facts[0].source?.kind === 'card', 'people and facts keep where they come from');
  yield 'a world becomes an adventure that holds together';

  const broken = structuredClone(a);
  broken.places[7].exits = [];
  broken.places[1].exits = broken.places[1].exits.filter((exit) => exit.to !== 'p8');
  broken.places[0].exits.push({ to: 'nowhere', name: '?', minutes: 3 });
  broken.clues = broken.clues.filter((clue) => clue.fact !== 'f2');
  for (const person of broken.people) { person.knows = person.knows.filter((id) => id !== 'f2'); person.hides = person.hides.filter((id) => id !== 'f2'); }
  broken.endings = [{ id: 'e1', title: 'x', kind: 'good', when: [{ is: 'flag', flag: 'nobody-sets-this' }], sense: '' }];
  const mended = audit(broken);
  assert(!mended.fatal.length, 'nothing fatal');
  assert(route(mended.adventure, { ...freshState(mended.adventure, 1), visited: mended.adventure.places.map((row) => row.id) }, 'p8'), 'every place can be reached');
  assert(mended.adventure.people.some((person) => person.knows.includes('f2')), 'every secret is known by somebody or shown by something');
  assert(mended.adventure.endings.some((ending) => ending.kind === 'good' && ending.when.some((c) => c.is === 'knows')) && mended.adventure.endings.some((ending) => ending.kind === 'bad'), 'there is a good ending to earn and a bad one waiting');
  const hasty = audit({ ...structuredClone(a), endings: [{ id: 'e1', title: 'En el camión', kind: 'good', when: [{ is: 'at', who: HERO, place: 'p2' }], sense: '' }] });
  assert(hasty.adventure.endings[0].when.some((row) => row.is === 'time' && row.from > a.start + 60), 'crossing the square is not the end of the night');
  yield 'loose ends of a prepared game are mended';

  // -------------------------------------------------------------------------
  const secrets = a.facts.filter((fact) => fact.secret).map((fact) => fact.text);
  const llm = standIn();
  const pages = await play(a, ['Me siento en el pupitre de Tina y miro por la ventana', 'Voy a casa de Práxedes', '¿Dónde está Tina?', 'Registro la puerta de atrás y el barro', 'Vuelvo a la plaza', 'Hablo con el cabo del incendio', 'Voy a la iglesia', 'Pregunto a don Anselmo por el libro'], 11, llm);
  assert(pages[0].text === OPENING && pages[0].choices.length === 3, 'the first page and three ways on');
  const writer = llm.asked.filter((call) => call.name === 'play_page');
  for (const call of writer) {
    for (const secret of secrets) assert(!`${call.system}${call.user}`.includes(secret), `the one who writes was told a secret: ${secret}`);
    for (const clue of a.clues) assert(!call.user.includes(clue.how), 'the one who writes was told how a clue is found');
    assert(!/quiere:|calla:|cede si:/i.test(call.user), 'the one who writes was told what people want');
  }
  for (const call of llm.asked.filter((row) => row.name === 'play_mind')) {
    const person = a.people.find((row) => call.system.startsWith(`Eres ${row.name}.`));
    if (!person) continue;
    for (const fact of a.facts.filter((row) => row.secret && !person.knows.includes(row.id))) assert(!call.system.includes(fact.text), `${person.name} was told something they do not know: ${fact.text}`);
    for (const other of a.people.filter((row) => row !== person)) assert(!`${call.system}${call.user}`.includes(other.wants), `${person.name} was told what ${other.name} wants`);
  }
  assert(llm.asked.some((call) => call.name === 'play_mind'), 'somebody answered for themselves');
  yield 'each voice is told only what it may know';

  assert(pages[1].act?.roll && ['win', 'price', 'miss'].includes(pages[1].act.outcome), 'what can fail is rolled');
  const again = await play(a, ['Me siento en el pupitre de Tina y miro por la ventana', 'Voy a casa de Práxedes', '¿Dónde está Tina?'], 11);
  assert(again.every((page, index) => same(page.state.people, pages[index].state.people) && same(page.act?.roll, pages[index].act?.roll)), 'the same game with the same seed is the same game');
  const chances = odds(1);
  assert(Math.abs(chances.win + chances.price + chances.miss - 1) < 1e-9 && chances.win > odds(0).win, 'odds add up and a trait helps');
  const counts = { win: 0, price: 0, miss: 0 }, dice = freshState(a, 5);
  for (let i = 0; i < 6000; i += 1) counts[roll(dice, []).outcome] += 1;
  assert(Math.abs(counts.win / 6000 - odds(0).win) < 0.02 && Math.abs(counts.miss / 6000 - odds(0).miss) < 0.02, `the dice are fair: ${JSON.stringify(counts)}`);
  yield 'dice decide, and the same seed decides the same';

  // -------------------------------------------------------------------------
  const start = pages[0];
  const gun = (await playTurn(a, start, [], 'Saco la pistola y disparo al cabo', standIn())).page;
  assert(gun.act?.outcome === 'refused' && gun.act.why === 'assumes' && same(gun.state.things, start.state.things), 'nobody has a gun because the player says so');
  const phone = (await playTurn(a, start, [], 'Llamo por teléfono a la presa para que paren las compuertas', standIn())).page;
  assert(phone.act?.outcome === 'refused' && phone.act.why === 'law', 'the rules of the world hold');
  const far = (await playTurn(a, start, [], 'Voy al molino', standIn())).page;
  assert(far.act?.outcome === 'done' && far.state.place === 'p7' && far.act.minutes >= 23, 'whoever lives here walks as far as the open ways go, and it takes what it takes');
  const lost = structuredClone(a);
  for (const place of lost.places) for (const exit of place.exits) if (exit.to === 'p7') exit.hidden = true;
  const unknown = (await playTurn(lost, start, [], 'Voy al molino', standIn())).page;
  assert(unknown.act?.outcome === 'refused' && unknown.state.place === 'p1', 'one does not walk to a place without knowing the way');
  const church = await play(a, ['Voy a la plaza', 'Voy a la iglesia', 'Subo al campanario'], 2);
  assert(church[3].act?.why === 'shut' && church[3].state.place === 'p3', 'a door without its key is a door');
  const withKey = cloneState(church[2].state);
  assert(apply(a, withKey, { do: 'give', thing: 'o2', to: HERO }), 'the key changes hands');
  const up = (await playTurn(a, { ...church[2], state: withKey }, [], 'Subo al campanario', standIn())).page;
  assert(up.state.place === 'p4' && up.act?.events.some((event) => event.includes('la llave de la torre')), 'with the key it opens');
  yield 'what is not there cannot be used';

  // -------------------------------------------------------------------------
  const night = freshState(a, 1);
  night.place = 'p1';
  const passed = advance(a, night, 5 * 60 + 15);
  assert(night.people.c3.knows.includes('f2') && night.log.some((row) => !row.seen && /cavar/.test(row.text)), 'the corporal digs whether or not anyone is looking');
  assert(passed.noticed.some((text) => /ruido de pala/.test(text)) && passed.noticed.some((text) => /tres veces/.test(text)), 'from far away only the noise and the light are noticed');
  assert(!passed.noticed.some((text) => /cerillas/.test(text)), 'and never who does it');
  assert(night.people.c1.place === 'p6' && night.at === a.start + 315, 'people are where their plans have taken them');
  const watched = freshState(a, 1);
  watched.place = 'p6';
  advance(a, watched, 3 * 60 + 35);
  assert(watched.people.c1.place !== 'p6', 'what is done in secret waits while the lead is there');
  const given = advance(a, watched, 60);
  assert(given.lost.includes('c1'), 'and is given up after a while');
  yield 'everybody goes on with their own plans';

  const flood = freshState(a, 1);
  advance(a, flood, 7 * 60 - 10);
  assert(flood.flags.includes('full:m1') && exitsFrom(a, flood, 'p6', true).find((exit) => exit.to === 'p7')!.closed, 'the river cuts the way when nobody stops it');
  yield 'threats grow with time and change the map';

  // -------------------------------------------------------------------------
  const kitchen = freshState(a, 1);
  kitchen.place = 'p5'; kitchen.visited.push('p5');
  assert(!exitsFrom(a, kitchen, 'p5').some((exit) => exit.to === 'p7'), 'a hidden way is not offered');
  let searched: Page | undefined, missed: Page | undefined;
  for (let seed = 1; seed < 60 && !(searched && missed); seed += 1) {
    const at: Page = { ...pages[0], state: { ...cloneState(kitchen), dice: seed } };
    const next = (await playTurn(a, at, [], 'Registro la puerta de atrás y el barro', standIn())).page;
    if (next.act?.outcome === 'miss') missed ??= next; else searched ??= next;
  }
  assert(searched?.act?.found.length && 'f5' in searched.state.known, 'evidence strong enough settles the fact');
  assert(missed && !missed.act!.found.length && !('f5' in missed.state.known) && (missed.state.threats.m2 > kitchen.threats.m2 || missed.state.log.length > 1), 'failing finds nothing and something gets closer');
  const insist = (await playTurn(a, missed, [], 'Registro la puerta de atrás y el barro', standIn())).page;
  assert(insist.act?.outcome === 'refused' && insist.act.why === 'again', 'the same failed thing is not rolled again');
  yield 'clues are found by looking, and failing has a price';

  // -------------------------------------------------------------------------
  const frozen = JSON.stringify(pages[2].state);
  const branch = (await playTurn(a, pages[2], pages.slice(0, 2), 'Vuelvo a la plaza', standIn())).page;
  assert(JSON.stringify(pages[2].state) === frozen && branch.parent === pages[2].id && branch.state.place === 'p2', 'going back leaves the page as it was and opens another branch');
  yield 'a page can be returned to and played again';

  const won = freshState(a, 1);
  won.place = 'p2'; won.at = a.start + 300; won.people.c6.place = 'p2'; won.known.f5 = { at: won.at, how: 'found' };
  assert(endingNow(a, won)?.ending === 'e1', 'a good ending when it is earned');
  const late = freshState(a, 1);
  late.at = a.end;
  assert(endingNow(a, late)?.kind === 'bad', 'the deadline always ends it');
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const bot = ['Miro alrededor', 'Voy a la plaza', 'Hablo con el cabo', 'Voy a casa de Práxedes', 'Pregunto a Práxedes por Tina', 'Registro la puerta de atrás y el barro', 'Vuelvo a la plaza', 'Voy a la iglesia', 'Hablo con don Anselmo', 'Voy al cementerio', 'Miro la tierra de la sepultura', 'Espero'];
    const whole = await play(a, Array.from({ length: 60 }, (_, index) => bot[(index * (seed + 1) + seed) % bot.length]), seed);
    const last = whole[whole.length - 1];
    assert(last.state.over && last.last?.after.length, `game ${seed} never ended`);
    assert(whole.length >= 10 && whole.length <= 34, `game ${seed} lasted ${whole.length} pages, meant for ${a.pages}`);
    assert(last.state.at <= a.end + 60, `game ${seed} ran past its time`);
  }
  const over = await play(a, Array.from({ length: 60 }, () => 'Espero'), 9);
  let refused = false;
  try { await playTurn(a, over[over.length - 1], [], 'Sigo', standIn()); } catch (error) { refused = error instanceof PlayError && error.code === 'over'; }
  assert(refused, 'nothing is played after the end');
  yield 'every game ends, and in about the pages it was meant to';

  // -------------------------------------------------------------------------
  let failed = false;
  const silent = standIn({ change: (name, answer) => (name === 'play_read' ? {} : answer) });
  try { await playTurn(a, start, [], 'Miro alrededor', silent); } catch (error) { failed = error instanceof PlayError && error.code === 'model'; }
  assert(failed && silent.asked.filter((call) => call.name === 'play_read').length === 2, 'an unusable answer is asked for twice and then said');
  const mute = standIn({ change: (name, answer) => (name === 'play_mind' || name === 'play_note' ? {} : answer) });
  const alone = (await playTurn(a, pages[2], pages.slice(0, 2), '¿Dónde está Tina?', mute));
  assert(alone.page.text && (await alone.noted).choices.length === 0, 'without the lesser voices there is still a page');
  assert(parseEffect(a, freshState(a, 1), 'give "la llave de la torre" hero') === null && same(parseEffect(a, freshState(a, 1), 'give o2 hero'), { do: 'give', thing: 'o2', to: HERO }), 'effects name what exists');
  assert(parseEffect(a, freshState(a, 1), 'die hero') === null, 'the lead does not die in the middle of a page');
  assert(same(takeSentences('Fue a ver a D. Anselmo. No estaba.\n\n—¿Quién va? —dijo.').whole.length, 3), 'sentences end where they end');
  assert(carried(a, freshState(a, 1)).length === 2 && peopleAt(a, freshState(a, 1), 'p2').length === 2, 'the start is as it was prepared');
  yield 'a failure leaves the game where it was';

  // -------------------------------------------------------------------------
  const quick = standIn(), walked = await playTurn(a, start, [], 'Voy a la plaza.', quick);
  assert(walked.page.state.place === 'p2' && walked.page.act?.outcome === 'done' && !quick.asked.some((call) => call.name === 'play_read'), 'walking to the square is walking to the square');
  assert(['Voy a la plaza y me escondo', 'Voy al molino', 'Corro a la plaza gritando', 'Voy al bar', 'Voy a la escuela'].every((text) => plainWalk(a, start.state, text) === null), 'anything more than that is judged');
  assert(plainWalk(a, walked.page.state, 'Vuelvo a la escuela')?.to === 'p1' && plainWalk(a, walked.page.state, 'Go back to the school') === null, 'and back, by its own name');
  yield 'a walk by open ways waits for nobody';

  // -------------------------------------------------------------------------
  const last = 'Tocar la campana delante de todos', open: Adventure = { ...a, endings: [{ id: 'e9', title: 'La campana', kind: 'good', when: [{ is: 'at', who: HERO, place: 'p2' }], sense: 'Se enteran.', last }, ...a.endings.filter((row) => row.kind === 'bad')] };
  const square = await playTurn(open, start, [], 'Voy a la plaza', standIn());
  assert(!square.page.state.over && endingsOpen(open, square.page.state)[0]?.last === last && !endingsOpen(open, start.state).length, 'an ending within reach waits for the player');
  const closed = standIn(), rung = await playTurn(open, square.page, [start], last, closed);
  assert(rung.page.state.over?.ending === 'e9' && !closed.asked.some((call) => call.name === 'play_read') && closed.asked.some((call) => /ÚLTIMA PÁGINA/.test(call.user)), 'and comes when they take the last step');
  const told = await playTurn(open, square.page, [start], 'Toco la campana y que lo oigan todos', standIn({ change: (name, answer) => (name === 'play_read' ? { ...answer as object, kind: 'other', ends: 'e9', hard: 0 } : answer) }));
  assert(told.page.state.over?.ending === 'e9', 'in their own words too');
  assert(!(await playTurn(open, square.page, [start], 'Miro alrededor', standIn({ change: (name, answer) => (name === 'play_read' ? { ...answer as object, ends: 'e2' } : answer) }))).page.state.over, 'nothing else ends it');
  // What they do last may be what was missing: it ends if that brings it about, and later on if it does not yet.
  const ring = { change: (name: string, answer: unknown) => (name === 'play_read' ? { ...answer as object, kind: 'other', ends: 'e9', hard: 0 } : answer) };
  const cold: Adventure = { ...open, endings: open.endings.map((row) => (row.id === 'e9' ? { ...row, when: [...row.when, { is: 'knows' as const, who: HERO, fact: 'f2' }] } : row)) };
  const early = (await playTurn(cold, square.page, [start], 'Toco la campana', standIn(ring))).page;
  assert(!early.state.over && !endingsOpen(cold, early.state).length && !endingsNear(cold, early.state).length, 'the bell is rung and it is not enough');
  const found = { ...early, state: { ...early.state, known: { ...early.state.known, f2: { at: early.state.at, page: early.n } } } } as Page;
  assert((await playTurn(cold, found, [start], 'Miro alrededor', standIn())).page.state.over?.ending === 'e9', 'it ends once the rest is there, without ringing it twice');
  yield 'nobody ends the story for whoever is playing it';

  // -------------------------------------------------------------------------
  let next = 0;
  const hand = (name: string): unknown => { const answer = SALOBRE_ANSWERS[next]; next += 1; assert(answer !== undefined, `${name} asked for more than there is`); return answer; };
  const byHand: Llm = { json: async (call) => hand(call.name), prose: async (call, onText) => { const page = String(hand(call.name)); onText(page); return page; } };
  const salt = (await prepareAdventure(SALOBRE, (await proposePremises(SALOBRE, { pages: 12, hero: 'x1' }, byHand))[0], 12, byHand)).adventure;
  const game: Page[] = [await (await openGame(salt, 5, byHand)).noted];
  for (const order of SALOBRE_ORDERS) game.push(await (await playTurn(salt, game[game.length - 1], game.slice(0, -1), order, byHand)).noted);
  const said = (n: number) => game[n - 1].act!.events.join('\n'), end = game[game.length - 1];
  assert(next === SALOBRE_ANSWERS.length && game.length === 8 && end.state.over?.ending === 'e1' && end.last?.after.length === 4, 'the whole game, and no question more');
  assert(said(3).startsWith('Lo intenta y no le sale: ') && !('hero' in game[2].state.things.n1.at), 'what is tried is not told as done');
  assert('person' in game[3].state.things.n1.at && said(4).includes('se queda con esto'), 'people pick things up');
  assert('hero' in game[4].state.things.o2.at && said(5).includes('le da a Iria Cantero: la libreta de Orol') && said(5).includes('Y le cuesta esto: '), 'and hand them over');
  assert('f4' in game[5].state.known && game[6].act!.minutes === 5 && !game[6].state.over, 'the notebook, a short walk, and nobody ends it for her');
  yield 'a whole game answered by hand comes out as it did';
}
