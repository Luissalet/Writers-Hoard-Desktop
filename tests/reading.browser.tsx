// The reading with a cast and who knows what, over the real database, bridge and
// screen. Boltagon and the model are stand-ins; the audio is a real WAV.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import { exportProjectData, importProjectData } from '@/db/operations';
import CastEditor from '@/engines/writings/components/reading/CastEditor';
import KnowledgeTab from '@/engines/writings/components/reading/KnowledgeTab';
import SpeakerLines from '@/engines/writings/components/reading/SpeakerLines';
import { useChapterCast } from '@/engines/writings/components/reading/useChapterCast';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { undoAuditEntry } from '@/services/aiBridge/undo';
import { setFamilyTransport } from '@/services/familyBridge/client';
import type { FamilyCallRequest } from '@/services/familyBridge/protocol';
import { ReadAloudController, type ReadAloudSegment, type SpeechDriver, type SpeechRequest } from '@/services/readAloud';
import { setReadingAudio } from '@/services/reading/boltagon';
import { CastSpeechDriver } from '@/services/reading/speechDriver';
import { useAiStore } from '@/stores/aiStore';
import { useLocaleStore } from '@/stores/localeStore';
import type { CodexEntry, Project, Writing } from '@/types';
import { readingCards, readingHtml } from './fixtures/readingChapter';

const P = 'reading-check';
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const pause = (ms = 30) => new Promise((done) => setTimeout(done, ms));
async function until(check: () => unknown, what: string, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { let ok: unknown; await act(async () => { ok = await check(); await pause(20); }); if (ok) return; }
  throw new Error(`Timed out: ${what}`);
}

function wav(seconds: number): ArrayBuffer {
  const rate = 8000, frames = Math.round(rate * seconds), bytes = new ArrayBuffer(44 + frames * 2), v = new DataView(bytes);
  const text = (at: number, value: string) => [...value].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + frames * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, frames * 2, true);
  for (let i = 0; i < frames; i++) v.setInt16(44 + i * 2, Math.sin(i / 6) * 3000, true);
  return bytes;
}

const VOICES = ['clara', 'ines', 'remedios', 'damian', 'leo', 'ariel'].map((id) => ({ id, name: id, gender: 'female', age: 'adult', traits: ['calm'], traits_es: ['serena'] }));
const PROPOSAL: Record<string, string> = { remedios: 'remedios', teo: 'leo', irene: 'ines', gaspar: 'damian' };
const calls: FamilyCallRequest[] = [];
const spoken: Array<{ text: string; voice: string; delivery?: string }> = [];
let closed = false;
const clipOf = (line: { text: string; voice: string }) => [...`${line.voice}|${line.text}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(40, '0');

function boltagon(request: FamilyCallRequest) {
  calls.push(request);
  if (closed) return { ok: false as const, code: 'app_unavailable' as const, error: 'boltagon is not running' };
  const args = request.args as Record<string, never>;
  const reply = (result: unknown) => ({ ok: true as const, app: 'boltagon', tool: request.tool, result });
  if (request.tool === 'reading_voices') return reply({ voices: VOICES, engines: [{ id: 'cpu', available: true, reason: null }, { id: 'gpu', available: false, reason: 'disabled' }], formats: ['wav', 'mp3'], deliveries: [] });
  if (request.tool === 'reading_cast_suggest') return reply({ narrator: 'clara', cast: (args.characters as Array<{ id: string; voice?: string }>).map(({ id, voice }) => ({ id, voice: voice ?? PROPOSAL[id], kept: Boolean(voice), reasons: {} })) });
  if (request.tool === 'reading_prepare') return reply({ lines: (args.lines as typeof spoken).map((line, index) => { spoken.push(line); return { index, key: '', state: 'queued', clip: clipOf(line) }; }) });
  if (request.tool === 'reading_export') return reply({ export_id: 'e'.repeat(32), title: args.title, format: args.format, state: 'queued', done: 0, total: (args.lines as unknown[]).length, error: null });
  return reply({});
}

async function seed() {
  const project: Project = { id: P, title: 'Lectura', description: '', mode: 'custom', type: 'standalone', status: 'draft', color: '#000', enabledEngines: ['writings', 'codex'], engineOrder: ['writings', 'codex'], createdAt: 1, updatedAt: 1 } as Project;
  await db.projects.put(project);
  await db.codexEntries.bulkPut(readingCards.map((card) => ({ ...card, projectId: P, type: 'character', tags: [], relations: [], createdAt: 1, updatedAt: 1 }) as unknown as CodexEntry));
  const writing = (id: string, chapter: number, title: string, content: string): Writing => ({ id, projectId: P, title, status: 'draft', content, wordCount: 1, chapter, tags: [], createdAt: 1, updatedAt: 1 });
  await db.writings.bulkPut([writing('w1', 1, 'La llave', readingHtml),
    writing('w2', 2, 'El café', '<p>Irene, Gaspar y Remedios callaban.</p><p>—Alguien miente.</p><p>—Eso parece.</p><p>—Yo no he sido.</p>')]);
}

export async function testReading(): Promise<string[]> {
  const passed: string[] = [];
  useLocaleStore.setState({ locale: 'es' });
  setFamilyTransport(async (request) => boltagon(request));
  setReadingAudio(async (request) => ('clip' in request ? { ok: true, bytes: wav(0.12), type: 'audio/wav' } : { ok: false, code: 'failed', error: 'no' }));
  await seed();
  const run = async (name: string, args: Record<string, unknown> = {}) => { const reply = await runBridgeTool(name, { projectId: P, ...args }); assert(reply.ok, `${name}: ${reply.error}`); return reply as { result: unknown }; };
  const undo = (tool: string, reply: { result: unknown }) => undoAuditEntry({ entry: { ...(reply.result as { __audit: object }).__audit, tool } });

  // ---- The script and its corrections, through the bridge ----------------------------------------
  type Sentence = { paragraph: number; text: string; speakerId?: string | null; doubtful?: boolean; delivery?: string };
  const script = (await run('wh_reading_script', { writingId: 'w1' })).result as unknown as { sentences: Sentence[]; doubtful: number; language: string };
  assert(script.doubtful === 0 && script.language === 'es-ES', 'The chapter has lines in doubt or another language');
  assert(script.sentences.find((s) => s.text.startsWith('Baja la voz'))?.delivery === 'whisper', 'The whisper was lost');
  const doubts = (await run('wh_reading_script', { writingId: 'w2', onlyDoubtful: true })).result as unknown as { sentences: Sentence[] };
  equal(doubts.sentences.map((s) => s.paragraph), [1, 2, 3], 'Doubtful lines');
  const given = await run('wh_reading_set_speaker', { writingId: 'w2', lines: [{ paragraph: 1, characterId: 'irene' }, { paragraph: 2, characterId: 'gaspar' }] });
  const after = (await run('wh_reading_script', { writingId: 'w2' })).result as unknown as { sentences: Sentence[] };
  equal(after.sentences.slice(1).map((s) => s.speakerId), ['irene', 'gaspar', 'irene'], 'A correction did not reach its line, or the turn after it');
  const profile = (await run('wh_voice_profile', { characterId: 'gaspar', includeLines: true })).result as unknown as { dialogue: Array<{ text: string }> };
  assert(profile.dialogue.some((line) => line.text === 'Eso parece.'), 'The voice profile ignores the correction');
  await undo('wh_reading_set_speaker', given);
  assert(!(await db.writings.get('w2'))!.speakers, 'Undo left marks behind');
  passed.push('the script is read and corrected through the bridge, the voice profiles follow it, and undo leaves no trace');

  // ---- Voices on the cards ------------------------------------------------------------------------
  const cast = (await run('wh_reading_cast', { writingId: 'w1' })).result as unknown as { narrator: { voice: string; proposed?: boolean }; cast: Array<{ characterId: string; voice: string; proposed?: boolean }> };
  equal([cast.narrator.voice, cast.narrator.proposed, cast.cast.length, cast.cast.every((row) => row.proposed)], ['clara', true, 4, true], 'Proposed cast');
  const asked = calls.filter(({ tool }) => tool === 'reading_cast_suggest').at(-1)!.args.characters as Array<{ id: string; age?: string; gender?: string; about?: string; lines: number }>;
  const remedios = asked.find(({ id }) => id === 'remedios')!;
  assert(remedios.age === '78' && remedios.gender === 'Mujer' && remedios.about!.includes('gruñona') && remedios.lines > 3, 'The card did not reach the proposal');
  const kept = await run('wh_reading_set_voice', { characterId: 'gaspar', voice: 'clara', speed: 0.9 });
  equal((await db.codexEntries.get('gaspar'))!.readingVoice, { voice: 'clara', speed: 0.9 }, 'The voice is not on the card');
  await undo('wh_reading_set_voice', kept);
  assert(!(await db.codexEntries.get('gaspar'))!.readingVoice, 'Undo did not take the voice off');
  const narrator = await run('wh_reading_set_voice', { narrator: true, voice: 'ariel' });
  equal((await db.projects.get(P))!.readingCast, { narrator: { voice: 'ariel' } }, 'Narrator');
  await undo('wh_reading_set_voice', narrator);
  const job = (await run('wh_reading_export', { writingId: 'w1' })).result as unknown as { exportId: string; total: number };
  const sent = calls.at(-1)!.args as unknown as { lines: Array<{ text: string; voice: string; mark?: string; speaker?: string; pause_ms: number }> };
  assert(job.exportId.length === 32 && sent.lines[0].mark === 'La llave' && sent.lines.filter((l) => l.mark).length === 3 && sent.lines.some((l) => l.speaker === 'Gaspar Luna' && l.voice === 'damian'), 'The export lost its marks or its cast');
  passed.push('the cast is proposed from the cards, kept on them with undo, and the export carries voices, pauses and a mark per scene');

  // ---- Who knows what ------------------------------------------------------------------------------
  type Check = { findings: Array<{ id: string; characterId: string; certain: boolean; cleared?: string; givesAway: string[]; shownIn: { quote: string; present: string[] } }> };
  const check = async () => (await run('wh_knowledge_check')).result as unknown as Check;
  const [finding] = (await check()).findings;
  assert(finding?.characterId === 'gaspar' && finding.certain && finding.shownIn.present.includes('Teo'), 'Gaspar\'s slip was not found');
  const cleared = await run('wh_knowledge_clear', { findingId: finding.id, as: 'offpage', note: 'Se lo dijo el cartero' });
  assert((await check()).findings.length === 0, 'Clearing it did not reach the check');
  const line = (await db.codexEntries.get('gaspar'))!.continuity!.ledger![0];
  assert(line.kind === 'learns' && line.how === 'offpage' && line.text === 'Se lo dijo el cartero' && line.quote?.startsWith('Miente'), 'The ledger did not get it');
  await undo('wh_knowledge_clear', cleared);
  assert((await check()).findings.length === 1, 'Undo did not bring the finding back');
  const intended = await run('wh_knowledge_clear', { findingId: finding.id, as: 'intended', note: 'Es un farol' });
  assert((await check()).findings[0].cleared === 'Es un farol', 'The intended note was lost');
  await undo('wh_knowledge_clear', intended);
  const teo = (await run('wh_knowledge', { characterId: 'teo' })).result as unknown as { knows: Array<{ how: string; quote: string }>; cannotKnow: Array<{ quote: string }> };
  assert(teo.knows.some((row) => row.how === 'witnessed' && row.quote.startsWith('Remedios envolvió')) && teo.cannotKnow.some((row) => row.quote.startsWith('La perdí')), 'What Teo knows is wrong');
  passed.push('a line its speaker could not say is found, cleared into the state ledger or as intended, and undone');

  // ---- A copy of the project keeps it all ---------------------------------------------------------
  await run('wh_reading_set_speaker', { writingId: 'w2', lines: [{ paragraph: 1, characterId: 'irene' }] });
  const copyId = await importProjectData(await exportProjectData(P));
  const copy = await db.writings.where('projectId').equals(copyId).toArray(), copied = await db.codexEntries.where('projectId').equals(copyId).toArray();
  const mark = copy.find((w) => w.title === 'El café')!.speakers![0];
  assert(copied.some((card) => card.id === mark.speakerId && card.title === 'Irene Salas'), 'The copy points at the original character');
  await db.projects.delete(copyId);
  passed.push('a copy of the project keeps the corrected speakers on its own cards');

  // ---- The controller: pauses, holds and text that moves ------------------------------------------
  {
    const said: string[] = [];
    let current: SpeechRequest | null = null;
    const driver: SpeechDriver = { supported: true, boundaryEvents: false, speak: (r) => { said.push(r.text); current = r; r.onStart(); }, cancel: () => { current = null; }, pause: () => undefined, resume: () => undefined, getVoices: () => [] };
    const segment = (id: string, text: string, pauseMs = 0): ReadAloudSegment => ({ id, segmentId: id, sourceId: 'w', sourceKind: 'writing', kind: 'prose', text, blockIndex: Number(id), segmentIndex: Number(id), startOffset: 0, endOffset: text.length, pauseMs });
    const list = [segment('0', 'uno', 40), segment('1', 'dos'), segment('2', 'tres')];
    const held = new Set(['2']);
    const controller = new ReadAloudController({ driver, segments: list, holdBefore: (s) => held.delete(s.id) });
    controller.play();
    current!.onEnd();
    equal(said, ['uno'], 'The silence after a sentence was skipped');
    await pause(80);
    equal(said, ['uno', 'dos'], 'The reading did not go on after the silence');
    controller.replaceSegments([segment('0', 'cero'), segment('1', 'uno'), segment('2', 'dos'), segment('3', 'tres')], (a) => ['cero', 'uno', 'dos', 'tres'].indexOf(a.text));
    equal([controller.getSnapshot().activeIndex, controller.getSnapshot().status, said.length], [2, 'playing', 2], 'New text above stopped the sentence that was sounding');
    held.add('3');
    current!.onEnd();
    equal([controller.getSnapshot().status, controller.getSnapshot().held, said.length], ['paused', true, 2], 'It did not stop before the marked sentence');
    controller.resume();
    controller.repeat();
    equal(said, ['uno', 'dos', 'tres', 'tres'], 'Going on or repeating');
    controller.destroy();
  }
  {
    spoken.length = 0;
    const waits: boolean[] = [];
    const driver = new CastSpeechDriver('check', (w) => waits.push(w));
    driver.setPlan({ engine: 'cpu', stamp: 'a', line: (s) => ({ text: s.text, voice: 'clara', lang: 'es-ES' }) });
    const list = Array.from({ length: 40 }, (_, n): ReadAloudSegment => ({ id: `${n}`, segmentId: `${n}`, sourceId: 'w', sourceKind: 'writing', kind: 'prose', text: `Frase ${n}.`, blockIndex: n, segmentIndex: n, startOffset: 0, endOffset: 1 }));
    const controller = new ReadAloudController({ driver, segments: list });
    controller.play();
    await until(() => controller.getSnapshot().activeIndex >= 3, 'four phrases one after another', 6000);
    equal([spoken.length, spoken[0].text], [24, 'Frase 0.'], 'Phrases asked ahead');
    controller.jumpTo(30);
    await until(() => controller.getSnapshot().activeIndex >= 31, 'the reading after a jump', 6000);
    assert(spoken[24].text === 'Frase 30.', 'The jump did not ask for its own phrases');
    controller.destroy();
    driver.close();
  }
  passed.push('sentences follow each other with their silences, stop before a marked one, survive edits above and are asked for ahead');

  // ---- On screen -----------------------------------------------------------------------------------
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const opened: string[] = [];
  function Screen() {
    const state = useChapterCast(P, 'w1'), second = useChapterCast(P, 'w2');
    return (
      <>
        {state.problem ? <p data-testid="problem">{state.problem.message}</p> : <CastEditor projectId={P} writingId="w1" state={state} />}
        <SpeakerLines projectId={P} writingId="w2" state={second} onOpenLine={(_, anchor) => opened.push(anchor.quote)} />
        <KnowledgeTab projectId={P} writingId="w1" run={async (_, action) => { await action(); }} receiptUndo={() => async () => undefined} onOpen={(_, quote) => opened.push(quote)} />
      </>
    );
  }
  await act(async () => { root.render(<MemoryRouter><Screen /></MemoryRouter>); });
  const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector);
  await until(() => host.querySelectorAll('[data-testid="reading-cast-row"]').length === 5, 'the narrator and four characters');
  await act(async () => { $<HTMLButtonElement>('[data-testid="reading-keep-cast"]')!.click(); });
  await until(async () => (await db.codexEntries.get('remedios'))!.readingVoice?.voice === 'remedios' && (await db.projects.get(P))!.readingCast?.narrator?.voice === 'clara', 'the cast kept on the cards');
  await until(() => !$('[data-testid="reading-keep-cast"]'), 'nothing left to keep');
  await act(async () => { $<HTMLButtonElement>('[data-testid="reading-cast-undo"]')!.click(); });
  await until(async () => !(await db.codexEntries.get('remedios'))!.readingVoice, 'the cast undone');

  const originalFetch = globalThis.fetch;
  useAiStore.setState((s) => ({ config: { ...s.config, enabled: true, provider: 'proxy' } }));
  let prompt = '';
  globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
    prompt = String(init?.body ?? '');
    const content = '```json\n[{"n":1,"id":"remedios","sure":0.8},{"n":2,"id":"nadie","sure":0.9}]\n```';
    return new Response(JSON.stringify({ choices: [{ message: { content } }], content: [{ type: 'text', text: content }] }), { headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try {
    await act(async () => { $<HTMLButtonElement>('[data-testid="reading-ask-model"]')!.click(); });
    await until(async () => (await db.writings.get('w2'))!.speakers?.some((m) => m.by === 'model' && m.speakerId === 'remedios'), 'the model\'s proposal');
    assert(prompt.includes('>>>') && prompt.includes('Irene Salas'), 'The model did not get the passage and the characters');
    assert(!(await db.writings.get('w2'))!.speakers!.some((m) => m.speakerId === 'nadie'), 'An invented character was accepted');
  } finally { globalThis.fetch = originalFetch; }
  await until(() => host.textContent!.includes('Lo propone el modelo'), 'the proposal marked as such');

  await until(() => $('[data-testid="knows-finding"]'), 'the finding on screen');
  assert($('[data-testid="knows-finding"]')!.textContent!.includes('Gaspar Luna no podía saber esto'), 'The finding does not name who');
  await act(async () => { [...$('[data-testid="knows-finding"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Ir al pasaje')!.click(); });
  assert(opened.at(-1)!.startsWith('Remedios envolvió'), 'The passage does not open');
  await act(async () => { $<HTMLButtonElement>('[data-testid="knows-witnessed"]')!.click(); });
  await until(() => !$('[data-testid="knows-finding"]'), 'the finding cleared');
  await act(async () => { const select = $<HTMLSelectElement>('[data-testid="knows-character"]')!; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, 'teo'); select.dispatchEvent(new Event('change', { bubbles: true })); });
  await until(() => $('[data-testid="knows-passage"]')?.textContent, 'what Teo knows');
  await act(async () => { root.unmount(); });
  passed.push('the cast, the lines in doubt with the model and who knows what work on screen');

  // ---- Boltagon closed ------------------------------------------------------------------------------
  closed = true;
  const refused = await runBridgeTool('wh_reading_cast', { projectId: P, writingId: 'w1' });
  assert(!refused.ok && /not running/.test(refused.error ?? ''), 'A closed Boltagon is not reported');
  closed = false;
  setFamilyTransport(null);
  setReadingAudio(null);
  await db.projects.delete(P);
  passed.push('a closed Boltagon says so');
  return passed;
}
