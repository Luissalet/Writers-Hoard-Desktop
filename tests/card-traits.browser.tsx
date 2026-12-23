// A character by traits along the story, over the real database, tools and screen: the Hub is a stand-in.
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import CodexCardFaces from '@/components/codex/CodexCardFaces';
import { useStoryFaces } from '@/components/codex/story/useStoryFaces';
import ChapterTraits from '@/components/codex/story/ChapterTraits';
import { db } from '@/db';
import { exportProjectData, importProjectData, updateCodexEntry } from '@/db/operations';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { undoAuditEntry } from '@/services/aiBridge/undo';
import { characterTraitsAt, forgetTraitContexts } from '@/services/cardTraits/store';
import { rememberOwnResults } from '@/services/cardTraits/ops';
import { setWorldPictures, setWorldTransport, type WorldAnswer, type WorldRequest } from '@/services/cardTraits/world';
import { familyThings } from '@/services/familyMaterials';
import { familyMaterial } from '@/services/familyMaterials/material';
import { setReadingVoice } from '@/services/reading/ops';
import { useAiStore } from '@/stores/aiStore';
import { useLocaleStore } from '@/stores/localeStore';
import type { CodexEntry, Project, Writing } from '@/types';

const P = 'traits-check', DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const sorted = (value: unknown): unknown => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1).map(([key, item]) => [key, sorted(item)])) : value;
const equal = (got: unknown, wanted: unknown, message: string) => { const [a, b] = [JSON.stringify(sorted(got)), JSON.stringify(sorted(wanted))]; assert(a === b, `${message}: ${a} ≠ ${b}`); };
const pause = (ms = 30) => new Promise((done) => setTimeout(done, ms));
async function until(check: () => unknown, what: string, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { let ok: unknown; await act(async () => { ok = await check(); await pause(20); }); if (ok) return; }
  throw new Error(`Timed out: ${what}`);
}
const TEXTS = [
  '<p>Nerea Vidal cerró la capitanía con dos vueltas de llave.</p><p>—Mañana zarpa el correo —dijo Teo.</p>',
  '<p>Nerea contó las cajas del muelle. Teo no levantó la vista del cuaderno.</p>',
  '<p>El cabo saltó sin avisar.</p><p>Nerea se llevó la mano a la frente. La herida le dejaría una cicatriz en la ceja izquierda.</p><p>—No es nada —dijo Nerea.</p>',
  '<p>Teo tardó en reconocerla. Nerea se había cortado el pelo por la nuca.</p><p>—¿Y la barba? —preguntó Nerea.</p><p>—Me la quité —dijo Teo.</p>',
  '<p>La voz se le había vuelto ronca. Nerea carraspeó antes de dar la orden.</p>',
];
async function seed() {
  const now = Date.now();
  await db.projects.put({ id: P, title: 'El correo del norte', enabledEngines: ['writings', 'codex'], createdAt: now, updatedAt: now } as Project);
  await db.writings.bulkPut(TEXTS.map((content, i) => ({ id: `t${i + 1}`, projectId: P, title: `Título ${i + 1}`, content, status: 'draft', tags: [], wordCount: 10, chapter: i + 1, createdAt: now, updatedAt: now + i }) as unknown as Writing));
  const card = (id: string, title: string, fields: Record<string, string>, more: Partial<CodexEntry> = {}) => ({ id, projectId: P, type: 'character', title, fields, content: '', tags: [], relations: [], createdAt: now, updatedAt: now, ...more }) as CodexEntry;
  await db.codexEntries.bulkPut([
    card('nerea', 'Nerea Vidal', { role: 'Capitana del puerto', edad: '34', 'género': 'mujer', physicalDescription: 'Alta, de ojos verdes y pelo negro hasta los hombros.', personality: 'Terca y leal' }, { avatar: DOT, avatarOriginal: DOT }),
    card('teo', 'Teo', { 'género': 'hombre', physicalDescription: 'Bajo, con barba de una semana.' }),
  ]);
}

export async function testCardTraits(): Promise<void> {
  useLocaleStore.setState({ locale: 'es' });
  await seed();
  const run = async (name: string, args: Record<string, unknown> = {}) => { const reply = await runBridgeTool(name, { projectId: P, ...args }); assert(reply.ok, `${name}: ${reply.error}`); return reply.result as Record<string, unknown>; };
  const undo = (tool: string, result: unknown) => undoAuditEntry({ entry: { ...(result as { __audit: object }).__audit, tool } });
  const card = async (id = 'nerea') => (await db.codexEntries.get(id))!;

  // What the text says and the card does not
  const found = (await run('wh_trait_findings')).findings as Array<{ id: string; entryId: string; trait: string; value: string; writingId: string; paragraph: number }>;
  equal(found.map(row => [row.entryId, row.trait, row.value, row.writingId]), [['nerea', 'Cicatriz', 'en la ceja izquierda', 't3'], ['nerea', 'Pelo', 'corto, por la nuca', 't4'], ['teo', 'Barba', '', 't4'], ['nerea', 'Voz', 'ronca', 't5']], 'findings of the book');
  const kept = await run('wh_trait_finding_decide', { findingId: found[0].id, keep: true });
  let entry = await card();
  equal(entry.traits?.changes?.map(row => [row.trait, row.value, row.writingId, row.paragraph]), [['Cicatriz', 'en la ceja izquierda', 't3', 1]], 'the scar is on the card from its paragraph');
  equal(entry.traits?.portrait?.used.look, { Constitución: 'Alta', Ojos: 'verdes', Pelo: 'negro hasta los hombros', Género: 'mujer' }, 'the portrait that was there keeps what it showed');
  await undo('wh_trait_finding_decide', kept);
  assert(!(await card()).traits?.changes, 'undone');
  await run('wh_trait_finding_decide', { findingId: found[0].id, keep: true });
  await run('wh_trait_finding_decide', { findingId: found[3].id, keep: false });
  equal(((await run('wh_trait_findings')).findings as typeof found).map(row => row.trait), ['Pelo', 'Barba'], 'kept and dismissed ones are not said again');

  // The person of chapter 2 has no scar yet
  equal((await characterTraitsAt({ projectId: P }, 'nerea', { writingId: 't3', paragraph: 0 })).some(row => row.trait === 'Cicatriz'), false, 'not before its paragraph');
  equal((await characterTraitsAt({ projectId: P }, 'nerea', { writingId: 't3', paragraph: 1 })).find(row => row.trait === 'Cicatriz')?.value, 'en la ceja izquierda', 'from its paragraph on');
  const traits = await run('wh_traits', { entryId: 'nerea', writingId: 't2' });
  assert(!JSON.stringify(traits.traits).includes('Cicatriz') && JSON.stringify(traits.stages).includes('Cicatriz'), 'wh_traits by moment');
  const set = await run('wh_trait_set', { entryId: 'nerea', trait: 'Ojos', value: 'grises' });
  equal((await card()).fields.Ojos, 'grises', 'a trait of the start is a field of the card');
  await undo('wh_trait_set', set);

  // What the family reads
  forgetTraitContexts();
  const row = (await familyThings({ kinds: ['character'], id: 'nerea' }))[0];
  equal(row.traits?.stages.map(stage => [stage.at, (stage.label as { es: string }).es, stage.set]).slice(1), [['t3', 'Capítulo 3', { look: { Cicatriz: 'en la ceja izquierda' } }]], 'stages for the Hub');
  type Doc = { appearance: string; at: { id: string } | null; age: number; sex: string; traits: { look: { revision: string; values: Record<string, string> }; voice?: { revision: string } } };
  const at = async (locator: string | null) => (await familyMaterial('character', 'nerea', 'character/json', locator))?.json as Doc;
  const before = await at('at:t2'), after = await at(null);
  equal([before.appearance, before.at?.id, before.age, before.sex], ['Alta, de ojos verdes y pelo negro hasta los hombros.', 't2', 34, 'f'], 'as the author wrote it while nothing has changed');
  equal(after.appearance, 'mujer; Alta; ojos verdes; pelo negro hasta los hombros; cicatriz en la ceja izquierda'.replace('mujer', 'género mujer'), 'and with the scar afterwards');
  assert(before.traits.look.revision !== after.traits.look.revision && before.traits.voice?.revision === after.traits.voice?.revision, 'only the look has another revision');
  equal(await familyMaterial('character', 'nerea', 'character/json', 'at:nowhere'), null, 'no such chapter');

  // The reading voice is chosen for how they are today
  await setReadingVoice(P, 'nerea', { voice: 'remedios' });
  assert((await card()).traits?.reading?.used.temper, 'the voice remembers what it was chosen for');

  // A copy of the project keeps the story on its own chapters
  const copy = await importProjectData(await exportProjectData(P)) as unknown;
  const copyId = typeof copy === 'string' ? copy : (copy as { id?: string; projectId?: string }).id ?? (copy as { projectId: string }).projectId;
  const twin = (await db.codexEntries.where('projectId').equals(copyId).toArray()).find(item => item.title === 'Nerea Vidal')!;
  const chapter = await db.writings.get(twin.traits!.changes![0].writingId);
  equal([chapter?.projectId, chapter?.chapter], [copyId, 3], 'the change points to the copy\'s chapter');

  // The screen
  const asked: WorldRequest[] = [];
  let kept2 = false, offered = false;
  const result = (n: number) => ({ uri: `hoard://prospero/character/${n}`, path: null, app: 'prospero', app_name: "Prospero's Hoard", title: 'Nerea Vidal', type: 'character', gone: false });
  const why = [{ part: 'look', trait: 'Cicatriz', before: null, now: 'en la ceja izquierda', text: { es: 'La cicatriz es posterior (capítulo 3)', en: 'Cicatriz comes later (chapter 3)' } }];
  const base = { type: 'character', at: null, why: [], until: null, can_redo: true, made_at: null, via: null, offer: null, reads: ['look'] };
  setWorldPictures(async () => ({ ok: true, dataUrl: DOT }));
  setWorldTransport(async (request): Promise<WorldAnswer> => {
    asked.push(request);
    if (request.path.startsWith('/api/world?')) {
      const fresh = { ...base, id: 9, state: 'ok', result: result(2) };
      const made = kept2 ? [fresh] : [{ ...base, id: 4, state: 'old', why, result: result(1), offer: offered ? fresh : null }];
      return { ok: true, thing: { uri: 'hoard://writer/character/nerea', title: 'Nerea Vidal' }, made, behind: kept2 ? 0 : 1, can_make: [{ route: 'r-voice', to: 'boltagon/voice', type: 'voice', label: { es: 'Voz', en: 'Voice' }, app: 'boltagon', app_name: "Boltagon's Hoard", does: { es: 'Le busca voz', en: 'Finds a voice' }, time: 'seconds', needs: [], asks: [], ready: true, starts: [], have: false }] };
    }
    if (request.path === '/api/world/redo') { offered = true; return { ok: true, id: 'mat-1', state: 'running' }; }
    if (request.path.startsWith('/api/materials/convert?')) return { ok: true, state: 'done' };
    if (request.path === '/api/world/decide') { kept2 = request.body?.keep === true; return { ok: true }; }
    if (request.path === '/api/world/undo') { kept2 = false; return { ok: true }; }
    return { ok: true };
  });
  const host = document.createElement('div'); host.style.width = '720px'; document.body.append(host);
  const root = createRoot(host); let where = '', setShown: (id: string) => void = () => undefined;
  function Screen() {
    const [shown, setCard] = useState('nerea'); setShown = setCard;
    const live = useLiveQuery(() => db.codexEntries.get(shown), [shown]), project = useLiveQuery(() => db.projects.get(P), []);
    const faces = useStoryFaces(P, live), location = useLocation(); where = `${location.pathname}${location.search}`;
    return live ? <><CodexCardFaces entry={live} project={project} about={<p>Ficha</p>} notes={null} extra={faces} /><div id="chapter"><ChapterTraits projectId={P} writingId="t4" titles={{ teo: 'Teo', nerea: 'Nerea Vidal' }} onOpen={(id, quote) => { where = `${id}:${quote}`; }} /></div></> : null;
  }
  await act(async () => { root.render(<MemoryRouter><Screen /></MemoryRouter>); });
  const all = <T extends Element = HTMLElement>(selector: string) => [...host.querySelectorAll<T>(selector)];
  const click = async (selector: string) => { const node = all<HTMLButtonElement>(selector)[0]; assert(node, `there is no ${selector}`); await act(async () => { node.click(); await pause(30); }); };
  const type = async (node: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(node instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(node, value);
    node.dispatchEvent(new Event(node instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })); await pause(20);
  });
  await until(() => all('[data-testid="codex-face-traits"]').length === 1, 'the face of the traits');
  await click('[data-testid="codex-face-traits"]');
  await until(() => all('[data-testid="card-traits"] [data-testid="trait-finding"]').length === 1, 'the haircut the card lacks');
  assert(all('[data-trait="Cicatriz"]')[0]?.textContent?.includes('desde el capítulo 3'), 'since when each trait holds');
  await click('[data-testid="trait-stage-start"]');
  assert(!all('[data-trait="Cicatriz"]').length, 'at the start there is no scar');
  await click('[data-testid="trait-stage-latest"]');
  await click('[data-testid="card-traits"] [data-testid="trait-finding"] > button');
  assert(where.startsWith(`/project/${P}/writings?writing=t4&quote=`), `the sentence opens in its chapter: ${where}`);
  await click('[data-testid="card-traits"] [data-testid="trait-finding-keep"]');
  await until(async () => (await card()).traits?.changes?.length === 2, 'the haircut goes to the card');
  await until(() => all('[data-testid="trait-stage-t4"]').length === 1, 'and the story has another stage');
  await click('[data-testid="trait-undo"]');
  await until(async () => (await card()).traits?.changes?.length === 1, 'undone from the screen');
  await click('[data-testid="trait-add"]');
  await type(all<HTMLInputElement>('[data-testid="trait-form"] input')[0], 'Tatuaje'); await type(all<HTMLInputElement>('[data-testid="trait-form"] input')[1], 'un ancla en la muñeca'); await type(all<HTMLSelectElement>('[data-testid="trait-from"]')[0], 't2');
  await click('[data-testid="trait-save"]');
  await until(async () => (await card()).traits?.changes?.some(change => change.trait === 'Tatuaje' && change.part === 'look' && change.writingId === 't2'), 'a trait written by hand');

  await click('[data-testid="codex-face-world"]');
  await until(() => all('[data-testid="world-result"]').length === 1, 'what the other apps have');
  equal([all('[data-testid="world-own-portrait"]')[0].dataset.state, all('[data-testid="world-own-reading"]')[0].dataset.state], ['old', 'ok'], 'the portrait is behind and the voice is not');
  assert(all('[data-testid="world-own-portrait"]')[0].textContent!.includes('Cicatriz: en la ceja izquierda, desde el capítulo 3'), 'and it says why');
  assert(all('[data-testid="world-result"]')[0].textContent!.includes('La cicatriz es posterior (capítulo 3)'), 'the reason of the Hub');
  await click('[data-testid="world-redo"]');
  await until(() => all('[data-testid="world-offer"]').length === 1, 'the new one beside the old one');
  await click('[data-testid="world-keep"]');
  await until(() => all('[data-testid="world-result"]')[0]?.dataset.state === 'ok', 'the new one is kept');
  await click('[data-testid="world-undo"]');
  await until(() => all('[data-testid="world-offer"]').length === 1, 'and the decision is undone');
  await click('[data-testid="world-own-fine-portrait"]');
  await until(async () => 'Tatuaje' in ((await card()).traits?.portrait?.used.look ?? {}), 'the portrait is right as it is');
  await until(() => all('[data-testid="world-own-portrait"]')[0].dataset.state === 'ok', 'and stops asking');
  await click('[data-testid="world-make"]');
  await until(() => asked.some(request => request.path === '/api/materials/convert' && request.body?.route === 'r-voice' && request.body?.uri === 'hoard://writer/character/nerea'), 'what is missing can be made');
  assert(host.scrollWidth <= 720, 'nothing spills');

  // Beside the manuscript, and after an edit of the form
  equal(all('#chapter [data-testid="trait-finding"]').length, 2, 'the chapter has the haircut and the beard');
  localStorage.removeItem(`wh:traits-told:${P}`);
  const originalFetch = globalThis.fetch;
  let prompt = '';
  useAiStore.setState(state => ({ config: { ...state.config, enabled: true, provider: 'proxy' } }));
  let asks = 0;
  globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
    prompt = String(init?.body ?? ''); asks += 1;
    const content = '```json\n[{"id":"teo","part":"temper","trait":"Memoria","value":"tarda en reconocer a la gente","p":0,"quote":"Teo tardó en reconocerla"},{"id":"teo","part":"look","trait":"Nariz","value":"torcida","p":0,"quote":"la nariz torcida de Teo"}]\n```';
    return new Response(JSON.stringify({ choices: [{ message: { content } }], content: [{ type: 'text', text: content }] }), { headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try {
    await click('#chapter [data-testid="traits-ask-model"]');
    await until(() => all('#chapter [data-testid="trait-finding"]').length === 3, 'what the model adds, without what it made up');
    const chapterPrompt = prompt;
    equal((await run('wh_trait_findings', { writingId: 't4' })).unread, 0, 'the chapter is read');
    await click('#chapter [data-testid="traits-ask-book"]');
    await until(() => all('#chapter')[0].textContent!.includes('El modelo ya ha leído el libro'), 'and then the rest of the book');
    const once = asks;
    equal((await run('wh_trait_findings', { model: true })).unread, 0, 'nothing is left to read');
    equal(asks, once, 'and nothing is read twice');
    prompt = chapterPrompt;
  } finally { globalThis.fetch = originalFetch; }
  assert(prompt.includes('Nerea Vidal') && prompt.includes('Ojos: verdes') && prompt.includes('se había cortado el pelo'), 'the model gets the cards and the chapter');
  assert(all('#chapter')[0].textContent!.includes('Lo propone el modelo'), 'and what it says is marked');
  const old = await card('teo');
  await updateCodexEntry('teo', { avatar: DOT }); await rememberOwnResults({ projectId: P }, old, await card('teo'));
  equal((await card('teo')).traits?.portrait?.used.look?.Barba, 'de una semana', 'a new portrait is of today');
  const withBeard = await card('teo');
  await updateCodexEntry('teo', { fields: { ...withBeard.fields, physicalDescription: 'Bajo y lampiño.' } }); await rememberOwnResults({ projectId: P }, withBeard, await card('teo'));
  equal((await card('teo')).traits?.portrait?.used.look?.Barba, 'de una semana', 'and remembers what it showed when the card is rewritten');

  // A place: it burns, it is rebuilt, and remembering the fire later is not news
  await db.codexEntries.put({ ...(await card('teo')), id: 'faro', type: 'location', title: 'Faro de Punta Negra', fields: { notable: 'Torre blanca' }, traits: undefined, avatar: undefined });
  await db.writings.update('t2', { content: `${TEXTS[1]}<p>El Faro de Punta Negra había ardido aquella noche.</p>` });
  const burned = (await run('wh_trait_findings', { entryId: 'faro' })).findings as typeof found;
  equal(burned.map(row => [row.trait, row.value, row.writingId]), [['Estado', 'quemado', 't2']], 'the lighthouse burned down');
  await act(async () => { setShown('faro'); });
  await until(() => all('[data-testid="codex-face-traits"]')[0]?.textContent === 'En la historia (1)', 'its card says there is something');
  await click('[data-testid="codex-face-traits"]');
  await until(() => all('[data-testid="card-traits"] [data-testid="trait-finding"]')[0]?.textContent!.includes('había ardido'), 'and shows it');
  await run('wh_trait_finding_decide', { findingId: burned[0].id, keep: true });
  await db.writings.update('t4', { content: `${TEXTS[3]}<p>Habían reconstruido el Faro de Punta Negra.</p>` });
  const rebuilt = (await run('wh_trait_findings', { entryId: 'faro' })).findings as typeof found;
  equal(rebuilt.map(row => [row.value, row.writingId]), [['reconstruido', 't4']], 'and was rebuilt');
  await run('wh_trait_finding_decide', { findingId: rebuilt[0].id, keep: true });
  await db.writings.update('t5', { content: `${TEXTS[4]}<p>Nadie hablaba ya de la noche en que el Faro de Punta Negra había ardido.</p>` });
  equal((await run('wh_trait_findings', { entryId: 'faro' })).findings, [], 'a memory of the fire is not another fire');
  forgetTraitContexts();
  equal((await familyThings({ kinds: ['place'], id: 'faro' }))[0].traits?.stages.slice(1).map(stage => [stage.at, stage.set.look]), [['t2', { Estado: 'quemado' }], ['t4', { Estado: 'reconstruido' }]], 'the other apps read it by moments');
  await act(async () => { root.unmount(); }); host.remove(); setWorldTransport(null); setWorldPictures(null);
}
