// A rehearsal with a real model, to be read and measured: every scene of the
// fixtures, several takes each, with what everybody thought, what was sent back
// and why, the figures, a blind test by the model itself, and the pages.
//   node scripts/run-rehearsal-session.mjs --url http://HOST:PORT/v1 --model NAME --out DIR
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cardOf } from '../src/engines/writings/rehearsal/cards';
import { play, readOpening, type Ask, type AskOptions, type Craft } from '../src/engines/writings/rehearsal/engine';
import { apart, figuresOf, type TakeFigures } from '../src/engines/writings/rehearsal/measure';
import { narrate, proseGroup } from '../src/engines/writings/rehearsal/narrate';
import { readObject } from '../src/engines/writings/rehearsal/parse';
import type { Message } from '../src/engines/writings/rehearsal/prompts';
import { styleOf } from '../src/engines/writings/rehearsal/style';
import { hash, randomFrom, wordsIn } from '../src/engines/writings/rehearsal/text';
import { keptBeats, pathTo, turnsOf, selfOf } from '../src/engines/writings/rehearsal/tree';
import type { Beat, Setup } from '../src/engines/writings/rehearsal/types';
import { deed } from '../src/engines/writings/rehearsal/wall';
import { SCENES, type Scene } from './fixtures/rehearsalScenes';

export interface SessionOptions { url: string; model: string; out: string; scenes?: string[]; takes: number; turns?: number; pages: boolean; baseline: boolean; /** Ways of each turn tried at once, and whether an ear chooses between them. */ drafts?: number; pick?: boolean; /** Leave out the talk from the book. */ mute?: boolean; /** Ways of working to hold against each other. */ variants?: string[]; ask?: Ask }

export const VARIANTS: Record<string, { drafts: number; pick: boolean; mute?: boolean }> = { mute: { drafts: 2, pick: true, mute: true }, one: { drafts: 1, pick: false }, few: { drafts: 2, pick: false }, ear: { drafts: 2, pick: true }, many: { drafts: 3, pick: true } };
interface Tally { calls: number; seconds: number; prompt: number; completion: number; failed: number }

function overHttp({ url, model }: SessionOptions, tally: Tally): Ask {
  return async (messages, { kind, temperature, maxTokens }) => {
    const started = Date.now(), json = kind === 'director' || kind === 'setup';
    for (let tries = 0; ; tries++) {
      try {
        const answer = await fetch(`${url.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hoard-App': 'writer', 'X-Hoard-For': 'scene-rehearsal', 'X-Hoard-Fresh': '1' }, signal: AbortSignal.timeout(240_000),
          body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens ?? 600, chat_template_kwargs: { enable_thinking: false, thinking: false }, ...(json ? { response_format: { type: 'json_object' } } : {}) }),
        });
        if (!answer.ok) throw new Error(`${answer.status} ${(await answer.text()).slice(0, 200)}`);
        const body = await answer.json() as { choices: Array<{ message: { content: string | null } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
        tally.calls++; tally.seconds += (Date.now() - started) / 1000; tally.prompt += body.usage?.prompt_tokens ?? 0; tally.completion += body.usage?.completion_tokens ?? 0;
        return body.choices[0].message.content ?? '';
      } catch (error) { tally.failed++; if (tries >= 2) throw error; await new Promise((done) => setTimeout(done, 1500 * (tries + 1))); }
    }
  };
}

/** The model with the voices on one side and the lines without names on the other. */
async function blindByModel(ask: Ask, setup: Setup, lines: Array<{ role: string; text: string }>): Promise<number | null> {
  const cast = setup.roles.filter(({ id }) => lines.some(({ role }) => role === id)), judged = lines.filter(({ text }) => wordsIn(text).length >= 2);
  if (cast.length < 2 || judged.length < 4) return null;
  const es = setup.lang === 'es', voices = cast.map((role) => `${role.name}: ${role.speech.description}\n${role.speech.samples.slice(0, 6).map((line) => `— ${line}`).join('\n')}`).join('\n\n');
  const messages: Message[] = [
    { role: 'system', content: es ? 'Reconoces a los personajes de una novela por su manera de hablar. Contestas solo con un objeto JSON.' : 'You recognise the characters of a novel by the way they speak. You answer only with a JSON object.' },
    { role: 'user', content: `${voices}\n\n${es ? 'Frases sueltas, desordenadas. ¿Quién dice cada una? Contesta {"1": "nombre", …}' : 'Loose lines, shuffled. Who says each one? Answer {"1": "name", …}'}\n${shuffled(judged).map(({ text }, k) => `${k + 1}. ${text}`).join('\n')}` },
  ];
  const answer = readObject(await ask(messages, { kind: 'setup', temperature: 0, maxTokens: 900 })) ?? {};
  const right = shuffled(judged).filter(({ role }, k) => String(answer[String(k + 1)] ?? '').toLowerCase().includes(setup.roles.find(({ id }) => id === role)!.name.toLowerCase())).length;
  return right / judged.length;
}
const shuffled = <T extends { text: string }>(rows: readonly T[]): T[] => [...rows].sort((a, b) => hash(a.text) - hash(b.text));

/** A strict reader of the same language: what would make somebody close the book. */
async function worst(ask: Ask, setup: Setup, script: string): Promise<string[]> {
  const es = setup.lang === 'es';
  const answer = readObject(await ask([
    { role: 'system', content: es ? 'Eres el corrector más duro de una editorial literaria. Detectas al vuelo el diálogo escrito por una máquina. Contestas solo con un objeto JSON.' : 'You are the harshest copy-editor of a literary publisher. You spot machine-written dialogue at once. You answer only with a JSON object.' },
    { role: 'user', content: `${script}\n\n${es ? 'Las cinco peores réplicas o gestos, copiados tal cual, y por qué en seis palabras: {"peores": [{"texto": "", "porque": ""}]}' : 'The five worst lines or gestures, copied as they are, and why in six words: {"worst": [{"text": "", "why": ""}]}'}` },
  ], { kind: 'setup', temperature: 0.2, maxTokens: 700 }));
  const rows = (answer?.peores ?? answer?.worst) as Array<Record<string, string>> | undefined;
  return (Array.isArray(rows) ? rows : []).map((row) => `«${row.texto ?? row.text}» ${row.porque ?? row.why}`);
}

/** Two ways of the same scene, side by side and both ways round: which one a person wrote. 1 the first, 0 the second. */
async function prefer(ask: Ask, setup: Setup, a: string, b: string): Promise<{ share: number; why: string[] }> {
  const es = setup.lang === 'es', why: string[] = [];
  const once = async (first: string, second: string): Promise<number | null> => {
    const answer = readObject(await ask([
      { role: 'system', content: es ? 'Eres lector de una editorial literaria. Distingues el diálogo de un novelista del de una máquina. Contestas solo con un objeto JSON.' : 'You read for a literary publisher. You can tell a novelist\'s dialogue from a machine\'s. You answer only with a JSON object.' },
      { role: 'user', content: `${setup.opening}\n\nUNO\n${first}\n\nDOS\n${second}\n\n${es ? 'Una la ha escrito un novelista. No premies el ingenio ni las frases redondas: mira si hablan como personas distintas, si callan, si se desvían, si alguna frase no la diría nadie. {"novelista": 1 o 2, "porque": "doce palabras, con una frase de ejemplo"}' : 'One was written by a novelist. Do not reward wit or neat lines: look at whether they talk like different people, keep quiet, go off, whether there is a line nobody would say. {"novelist": 1 or 2, "why": "twelve words, with a line as example"}'}` },
    ], { kind: 'setup', temperature: 0, maxTokens: 160 }));
    const said = Number(answer?.novelista ?? answer?.novelist);
    if (answer?.porque ?? answer?.why) why.push(`${said}: ${String(answer?.porque ?? answer?.why)}`);
    return said === 1 ? 1 : said === 2 ? 0 : null;
  };
  const [x, y] = await Promise.all([once(a, b), once(b, a)]);
  return { share: ((x ?? 0.5) + (y === null ? 0.5 : 1 - y)) / 2, why };
}

const names = (setup: Setup) => Object.fromEntries(setup.roles.map(({ id, name }) => [id, name]));
function transcript(setup: Setup, beats: readonly Beat[], inner: boolean): string {
  const who = names(setup);
  let n = 0;
  return beats.flatMap((beat) => {
    if (beat.kind === 'cut') return [`\n— CORTE (${beat.why}; se queda hasta ${beats.filter(({ kind }) => kind === 'turn').findIndex(({ id }) => id === beat.keep) + 1})`];
    if (beat.kind !== 'turn') return [`   [${beat.kind} ${who[beat.role ?? ''] ?? ''}] ${beat.text ?? ''}`];
    n++;
    const rows = [`${String(n).padStart(2)}. ${who[beat.role!].toUpperCase()}${beat.does ? `  ${beat.does}` : ''}${beat.says ? `\n    —${beat.says}${beat.unsaid !== undefined ? `— [iba a decir: ${beat.unsaid}]` : ''}` : ''}`];
    for (const [id, row] of Object.entries(beat.others ?? {})) if (row.does) rows.push(`    ${deed(who[id], row.does)}`);
    if (inner) {
      rows.push(`      · nota: ${beat.inner?.noticed ?? '—'} | guarda: ${beat.inner?.kept ?? '—'} | busca: ${beat.inner?.move ?? '—'} | ganas ${beat.inner?.urge ?? '—'}${beat.card ? ` | carta: ${cardOf(beat.card)?.name.es}` : ''}${beat.tension !== undefined ? ` | tensión ${beat.tension}` : ''}`);
      for (const back of beat.returned ?? []) rows.push(`      × ${back.says || back.does}  ← ${back.faults.map(({ id, quote }) => `${id} «${quote}»`).join(', ')}`);
    }
    return rows;
  }).join('\n');
}

export interface TakeReport { scene: string; take: number; figures: TakeFigures; blindByModel: number | null; seconds: number; faults: Record<string, number>; cut?: string; worst: string[]; tally: Tally }

async function oneTake(scene: Scene, given: Setup, take: number, options: SessionOptions): Promise<{ report: TakeReport; beats: Beat[]; text: string; heard: string }> {
  const setup: Setup = options.mute ? { ...given, roles: given.roles.map((role) => ({ ...role, speech: { ...role.speech, exchange: undefined } })) } : given;
  const tally: Tally = { calls: 0, seconds: 0, prompt: 0, completion: 0, failed: 0 }, ask = options.ask ?? overHttp(options, tally), beats: Beat[] = [], faults: Record<string, number> = {}, started = Date.now();
  let n = 0, leaks = 0;
  const craft: Craft = { ask, drafts: options.drafts, pick: options.pick, random: randomFrom(hash(`${setup.seed}:${take}`)), id: () => `${scene.id}-${take}-${++n}`, leaked: () => { leaks++; }, watch: (event) => { if (event.type === 'returned') for (const id of event.faults) faults[id] = (faults[id] ?? 0) + 1; } };
  for await (const step of play(setup, [], craft, { turns: options.turns })) {
    if (step.type === 'beats') beats.push(...step.beats);
    else if (step.type === 'direction') Object.assign(beats.find(({ id }) => id === step.beatId)!, { ...(step.direction.tension !== undefined ? { tension: step.direction.tension } : {}), ...(step.direction.room ? { room: step.direction.room } : {}), ...(step.direction.push ? { push: step.direction.push } : {}) });
    else beats.push(step.beat);
  }
  const seconds = (Date.now() - started) / 1000, trail = pathTo(beats, beats.at(-1)?.id ?? null), figures = figuresOf(setup, trail), lines = turnsOf(trail).flatMap((beat) => beat.says ? [{ role: beat.role!, text: beat.says }] : []);
  if (leaks) console.error(`!! ${scene.id} ${take}: ${leaks} calls stopped by the wall`);
  const [guessed, bad] = await Promise.all([blindByModel(ask, setup, lines), worst(ask, setup, transcript(setup, trail, false))]);
  const report: TakeReport = { scene: scene.id, take, figures, blindByModel: guessed, seconds, faults, cut: trail.find(({ kind }) => kind === 'cut')?.why, worst: bad, tally };
  let text = `# ${scene.id}, toma ${take}\n${scene.about}\n\n${transcript(setup, trail, false)}\n\n## Por dentro\n${transcript(setup, trail, true)}\n\n## Lo peor, según el corrector\n${bad.map((row) => `- ${row}`).join('\n')}\n`;
  if (options.pages) {
    const kept = keptBeats(trail), style = styleOf(scene.pages.join('\n')), draft = await narrate('t', { setup, kept, path: trail }, { pages: scene.pages, style, before: setup.opening, after: '' }, craft);
    text += (draft.versions ?? []).map((version) => `\n## Páginas: ${version.manner} (a ${version.distance} del autor)\n\n${version.paragraphs.map(({ text: row, faults: left }) => `${row}${left?.length ? `\n   ⟵ ${left.map(({ id, quote }) => `${proseGroup(id).name.es}: ${quote}`).join('; ')}` : ''}`).join('\n\n')}\n`).join('');
  }
  return { report, beats, text, heard: transcript(setup, keptBeats(trail), false) };
}

/** The usual way, to compare: one prompt that writes everybody's part. */
async function inOneGo(scene: Scene, setup: Setup, options: SessionOptions): Promise<{ figures: TakeFigures; blind: number | null; text: string }> {
  const tally: Tally = { calls: 0, seconds: 0, prompt: 0, completion: 0, failed: 0 }, ask = options.ask ?? overHttp(options, tally);
  const answer = readObject(await ask([{ role: 'user', content: `${setup.lang === 'es' ? 'Escribe el diálogo de esta escena, unos 14 turnos.' : 'Write the dialogue of this scene, about 14 turns.'}\n${setup.opening}\n\n${setup.roles.map((role) => `${role.name}: ${role.self} ${role.speech.description} ${setup.lang === 'es' ? 'Quiere' : 'Wants'}: ${role.wants}. ${setup.lang === 'es' ? 'Oculta' : 'Hides'}: ${role.hides}.`).join('\n')}\n\nJSON: {"turns": [{"who": "", "does": "", "says": ""}]}` }], { kind: 'setup', temperature: 0.9, maxTokens: 2500 } as AskOptions));
  const rows = Array.isArray(answer?.turns) ? answer.turns as Array<Record<string, string>> : [];
  const beats: Beat[] = rows.map((row, k) => ({ id: `o${k}`, parent: k ? `o${k - 1}` : null, at: k, kind: 'turn', role: setup.roles.find(({ name }) => String(row.who).toLowerCase().includes(name.toLowerCase()))?.id ?? setup.roles[0].id, says: row.says ?? '', does: row.does ?? '' }));
  return { figures: figuresOf(setup, beats), blind: await blindByModel(ask, setup, beats.flatMap((beat) => beat.says ? [{ role: beat.role!, text: beat.says }] : [])), text: transcript(setup, beats, false) };
}

/** The same scenes worked several ways, and each way against the others and against the usual one. */
export async function compareWays(options: SessionOptions): Promise<string> {
  mkdirSync(options.out, { recursive: true });
  const ways = options.variants!, score: Record<string, { won: number; of: number }> = {}, lines: string[] = [], reasons: string[] = [], figures: Record<string, TakeReport[]> = {};
  const chosen = SCENES.filter(({ id }) => !options.scenes?.length || options.scenes.includes(id)), tally: Tally = { calls: 0, seconds: 0, prompt: 0, completion: 0, failed: 0 }, ask = options.ask ?? overHttp(options, tally);
  await Promise.all(chosen.map(async (scene) => {
    const notes = await readOpening(scene.setup.opening, scene.setup.roles, scene.setup.lang, { ask, random: randomFrom(1), id: () => 'x' }, selfOf(scene.setup));
    const setup: Setup = { ...scene.setup, place: notes.place, things: notes.things, roles: scene.setup.roles.map((role) => ({ ...role, at: role.at ?? notes.roles[role.id].at, saw: notes.roles[role.id].saw })) };
    for (let take = 1; take <= options.takes; take++) {
      const made = await Promise.all([...ways.map(async (way) => { const done = await oneTake(scene, setup, take, { ...options, ...VARIANTS[way], pages: false }); (figures[way] ??= []).push(done.report); writeFileSync(path.join(options.out, `${scene.id}-${way}-${take}.md`), done.text); return { way, heard: done.heard }; }), inOneGo(scene, setup, options).then(({ text }) => ({ way: 'de una vez', heard: text }))]);
      await Promise.all(made.flatMap((a, k) => made.slice(k + 1).map(async (b) => {
        const { share: won, why } = await prefer(ask, setup, a.heard, b.heard), key = `${a.way} / ${b.way}`, row = score[key] ??= { won: 0, of: 0 };
        row.won += won; row.of++;
        reasons.push(`${scene.id} ${take} ${key} ${won}: ${why.join(' | ')}`);
      })));
    }
  }));
  for (const [key, { won, of }] of Object.entries(score).sort()) lines.push(`${key}: ${Math.round((100 * won) / of)} % para el primero (${of} escenas)`);
  const mean = (rows: Array<number | null | undefined>) => { const known = rows.filter((x): x is number => typeof x === 'number'); return known.length ? Math.round((100 * known.reduce((a, b) => a + b, 0)) / known.length) / 100 : '—'; };
  for (const [way, rows] of Object.entries(figures)) lines.push(`${way}: ${rows.length} tomas, ${mean(rows.map(({ seconds, figures: f }) => seconds / Math.max(1, f.turns)))} s por turno, a ciegas ${mean(rows.map(({ figures: f }) => f.blind?.accuracy))}, el modelo ${mean(rows.map(({ blindByModel: g }) => g))}, saben de más ${mean(rows.map(({ figures: f }) => f.leaks.length))}, repite ${mean(rows.map(({ figures: f }) => f.repeated))}, contestan ${mean(rows.map(({ figures: f }) => f.answered))}, callan ${mean(rows.map(({ figures: f }) => f.silent))}, se mueven ${mean(rows.map(({ figures: f }) => f.moving))}, devueltas ${mean(rows.map(({ figures: f }) => f.returned))}`);
  const summary = [...lines, '', ...reasons.sort()].join('\n');
  writeFileSync(path.join(options.out, 'comparacion.txt'), summary);
  return summary;
}

export async function runRehearsalSession(options: SessionOptions): Promise<string> {
  mkdirSync(options.out, { recursive: true });
  const chosen = SCENES.filter(({ id }) => !options.scenes?.length || options.scenes.includes(id)), rows: string[] = [], reports: TakeReport[] = [];
  await Promise.all(chosen.map(async (scene) => {
    try {
      const tally: Tally = { calls: 0, seconds: 0, prompt: 0, completion: 0, failed: 0 }, ask = options.ask ?? overHttp(options, tally), notes = await readOpening(scene.setup.opening, scene.setup.roles, scene.setup.lang, { ask, random: randomFrom(1), id: () => 'x' });
      const setup: Setup = { ...scene.setup, place: notes.place, things: notes.things, roles: scene.setup.roles.map((role) => ({ ...role, at: role.at ?? notes.roles[role.id].at, saw: notes.roles[role.id].saw })) };
      writeFileSync(path.join(options.out, `${scene.id}-0.json`), JSON.stringify(notes, null, 1));
      const takes = await Promise.all(Array.from({ length: options.takes }, (_, k) => oneTake(scene, setup, k + 1, options)));
      for (const { report, text } of takes) { reports.push(report); writeFileSync(path.join(options.out, `${scene.id}-${report.take}.md`), text); }
      const far = takes.length > 1 ? apart(takes.flatMap(({ beats }) => beats), takes[0].beats.at(-1)!.id, takes[1].beats.at(-1)!.id) : null;
      const base = options.baseline ? await inOneGo(scene, setup, options) : null;
      if (base) writeFileSync(path.join(options.out, `${scene.id}-de-una-vez.md`), base.text);
      const pct = (x: number | null | undefined) => x === null || x === undefined ? '—' : `${Math.round(x * 100)} %`;
      for (const { report: { take, figures, blindByModel: guessed, seconds, cut, tally: used } } of takes) rows.push(`${scene.id} ${take}: ${figures.turns} turnos en ${Math.round(seconds)} s, ${used.calls} llamadas; a ciegas ${pct(figures.blind?.accuracy)} (azar ${pct(figures.blind?.chance)}), el modelo ${pct(guessed)}; saben de más ${figures.leaks.length}; repite ${pct(figures.repeated)}; contestan ${pct(figures.answered)}; seguidas ${figures.pingPong}; cortas seguidas ${figures.clipped}; ${Math.round(figures.words / Math.max(1, figures.turns))} palabras por turno; callan ${pct(figures.silent)}; se mueven ${pct(figures.moving)}; cortes ${figures.cutIns}; devueltas ${figures.returned}; ${cut ?? 'sin corte'}`);
      if (far !== null) rows.push(`${scene.id}: las dos tomas, ${pct(far)} distintas`);
      if (base) rows.push(`${scene.id} de una vez: a ciegas ${pct(base.figures.blind?.accuracy)}, el modelo ${pct(base.blind)}; saben de más ${base.figures.leaks.length}; contestan ${pct(base.figures.answered)}; seguidas ${base.figures.pingPong}; cortas seguidas ${base.figures.clipped}; callan ${pct(base.figures.silent)}`);
    } catch (error) { rows.push(`${scene.id}: ${error instanceof Error ? error.message : String(error)}`); }
  }));
  const total: Record<string, number> = {};
  for (const { faults } of reports) for (const [id, n] of Object.entries(faults)) total[id] = (total[id] ?? 0) + n;
  const summary = [...rows.sort(), '', `Devuelto por: ${Object.entries(total).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${proseGroup(id).name.es} ${n}`).join(', ')}`, '', ...reports.flatMap((report) => report.worst.map((row) => `${report.scene} ${report.take}: ${row}`))].join('\n');
  writeFileSync(path.join(options.out, 'resumen.txt'), summary);
  return summary;
}
