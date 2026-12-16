// Sections received with their sources: a chapter made of them, reordering, a
// revision that respects the author's edits, figures renewed in place, and the
// way out to Cicero and Kafka. The other apps are stand-ins.
//   electron scripts/run-focused-browser-tests.cjs tests/evidence-draft.browser.ts testEvidenceDraft 240000
import type { DeliveryReply } from '@/services/evidenceDraft/types';

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }
const RED = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const BLUE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==';

export async function testEvidenceDraft(): Promise<string[]> {
  const { db } = await import('@/db');
  const { runBridgeTool } = await import('@/services/aiBridge/dispatch');
  const { setFamilyTransport } = await import('@/services/familyBridge/client');
  const { sha256Hex } = await import('@/services/judge/text');
  const { writerItemPath } = await import('@/services/familyOpen/open');
  const { familyOpenTarget } = await import('@/services/familyOpen/targets');
  const { updateWriting } = await import('@/engines/writings/operations');
  const out: string[] = [];
  const projectId = `evd-${crypto.randomUUID()}`, now = Date.now();
  await db.projects.add({ id: projectId, title: 'Informe del faro', mode: 'custom', type: 'standalone', color: '#888', description: '', status: 'draft', enabledEngines: ['writings'], engineOrder: ['writings'], createdAt: now, updatedAt: now });

  const bytes = (base64: string) => Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const files: Record<string, string> = { f1: RED, f2: BLUE };
  const asset = async (id: string) => ({ file: { uri: `hoard://atlas/file/${id}`, revision: `sha256:${id}` }, mime: 'image/png', sha256: await sha256Hex(bytes(files[id])), size_bytes: bytes(files[id]).length });
  const sent: Array<{ app: string; tool: string; args: Record<string, unknown> }> = [];
  setFamilyTransport(async ({ app, tool, args }) => {
    sent.push({ app, tool, args });
    const ok = (result: unknown) => ({ ok: true as const, app, tool, result });
    if (tool === 'atlas_file_download') return ok({ state: 'available', filename: 'figure.png', base64: files[String(args.file_id)], sha256: await sha256Hex(bytes(files[String(args.file_id)])) });
    if (tool === 'atlas_projects') return ok({ projects: [{ id: 'demo', name: 'Demo', sphere: 'personal', created: 1 }] });
    if (tool === 'atlas_file_upload') return ok({});
    if (tool === 'register_work_file') return ok({ status: 'done', result: { uri: 'hoard://atlas/file/rendered', revision: 'r1' } });
    if (tool === 'kafka_dossier_status') return ok({ dossiers: [{ id: 7, title: 'Faros', revision: '3' }] });
    if (tool === 'deck_from_sections') return ok({ status: 'done', request_id: args.request_id, result: { uri: 'hoard://cicero/deck/9', revision: '1' } });
    if (tool === 'archive_revision') return ok({ status: 'done', request_id: args.request_id, result: { uri: `hoard://kafka/document/${sent.filter(item => item.tool === tool).length}`, revision: '1' } });
    return { ok: false as const, code: 'tool_failed' as const, error: `unexpected ${app}.${tool}` };
  }, async () => ({ ok: true }));

  type Done = Extract<DeliveryReply, { status: 'done' }>;
  let last: Record<string, unknown> = {};
  const call = async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
    const reply = await runBridgeTool(name, args);
    assert(reply.ok, `${name}: ${JSON.stringify(reply)}`);
    last = reply.result as Record<string, unknown>;
    return reply.result as T;
  };
  const undo = async (tool: string) => { const reply = await runBridgeTool('__undo', { entry: { ...(last.__audit as object), tool } }); assert(reply.ok, `undo ${tool}: ${JSON.stringify(reply)}`); };
  const chapter = async (id: string) => (await db.writings.get(id))!;
  const dom = async (id: string) => { const root = document.createElement('div'); root.innerHTML = (await chapter(id)).content; return root; };
  const quote = (uri: string, locator: string, excerpt: string, revision = '1') => ({ source: { uri, locator, revision }, excerpt });

  const envelope = async (request: string, change: { storm?: string; light?: string; figure?: string; keeper?: string } = {}) => ({
    v: 1, request_id: request, flow_id: 'flow', origin: { uri: 'hoard://coase/case/faro', revision: '1' }, scope: { sphere: 'work', project: 'demo' }, project: { uri: 'hoard://atlas/project/demo', revision: '1' },
    payload: { project: { uri: `hoard://writer/project/${projectId}`, revision: '1' }, title: 'El faro de Punta Norte', sections: [
      { key: 'light', heading: 'La luz', body: change.light ?? 'El faro se encendió en 1890. Alcanza 22 millas.\n\nEl haz gira cada diez segundos.',
        citations: [quote('hoard://kafka/document/1', 'page:2', 'Alcanza 22 millas.'), quote('hoard://links/link/4', 'p/3', 'Otra cita sin sitio en el texto')], figures: [await asset(change.figure ?? 'f1')] },
      { key: 'storm', heading: 'La tormenta', body: change.storm ?? 'En 1911 el mar rompió la linterna [1].\n\nTardaron un mes en repararla.', citations: [quote('hoard://kafka/document/1', 'page:9', change.keeper ?? 'el mar rompió la linterna', change.keeper ? '2' : '1')], figures: [] },
    ] },
  });

  try {
    // ---- received -----------------------------------------------------------
    const first = await envelope('r1');
    const done = await call<Done>('draft_from_evidence', first);
    assert(done.status === 'done' && done.result.uri === `hoard://writer/project/${projectId}`, `done on the project: ${JSON.stringify(done)}`);
    const id = String(done.details.writing_id);
    let page = await dom(id);
    assert((await chapter(id)).title === 'El faro de Punta Norte', 'the chapter takes the title');
    assert([...page.querySelectorAll('h2')].map(item => item.textContent).join('|') === 'La luz|La tormenta', 'a heading per section, in order');
    const paragraphs = () => [...page.querySelectorAll('p')].map(item => item.textContent);
    assert(paragraphs()[0] === 'El faro se encendió en 1890. Alcanza 22 millas.[1]', `a citation follows the words it quotes: ${paragraphs()[0]}`);
    assert(paragraphs()[1] === 'El haz gira cada diez segundos.[2]', `a quote with no words in the text closes the section: ${paragraphs()[1]}`);
    assert(paragraphs().some(text => text === 'En 1911 el mar rompió la linterna [3].'), `the text's own [1] becomes the citation: ${paragraphs().join(' / ')}`);
    assert(page.querySelector('img')?.getAttribute('src')?.endsWith(RED), 'the figure is in the chapter');
    const citations = await db.citations.where('projectId').equals(projectId).toArray();
    assert(citations.length === 2 && citations.every(item => item.familySource), 'one research source per document');
    out.push('received sections become a chapter with citations where their words are');

    const again = await call<Done>('draft_from_evidence', first);
    assert(JSON.stringify(again.result) === JSON.stringify(done.result) && await db.writings.where('projectId').equals(projectId).count() === 1, 'a retry is the same delivery');
    const asked = await call<Done>('family_delivery_get', { request_id: 'r1' });
    assert(asked.result.uri === done.result.uri && asked.result.revision === done.result.revision, 'the receipt can be asked for');
    assert((await call<DeliveryReply>('family_delivery_get', { request_id: 'nope' })).status === 'missing', 'an unknown request is missing');
    const clash = await call<DeliveryReply>('draft_from_evidence', { ...first, flow_id: 'other' });
    assert(clash.status === 'failed' && clash.code === 'request_mismatch', 'the same id with other content is refused');
    out.push('retries, receipts and mismatches');

    // ---- addresses ----------------------------------------------------------
    const address = done.outputs[2];
    const target = familyOpenTarget(address.uri, address.locator);
    assert(target?.kind === 'item', 'a received section has an address');
    assert(await writerItemPath(target) === `/project/${projectId}/writings?writing=${id}&quote=La%20tormenta`, `it opens the chapter at the section: ${await writerItemPath(target)}`);
    const passage = familyOpenTarget(`hoard://writer/writing/${id}`, 'quote/Alcanza 22 millas.');
    assert(passage?.kind === 'item' && (await writerItemPath(passage))?.endsWith('&quote=Alcanza%2022%20millas.'), 'a passage has an address');

    // ---- the author works on it ---------------------------------------------
    await call('wh_edit_evidence_draft', { id, action: 'move', section: 'storm', before: 'light' });
    page = await dom(id);
    assert([...page.querySelectorAll('h2')].map(item => item.textContent).join('|') === 'La tormenta|La luz', 'the sections changed places');
    const view = await call<{ sections: Array<{ key: string; citations: Array<{ source: { uri: string; locator: string }; present: boolean }> }> }>('wh_get_evidence_draft', { id });
    assert(view.sections.map(item => item.key).join() === 'storm,light' && view.sections[0].citations[0].source.locator === 'page:9' && view.sections[1].citations.map(item => item.source.locator).join() === 'page:2,p/3'
      && view.sections.every(item => item.citations.every(citation => citation.present)), `each citation keeps its own source: ${JSON.stringify(view.sections)}`);
    out.push('reordering keeps every citation with its source');

    let row = await chapter(id);
    await updateWriting(id, { content: row.content.replace('Tardaron un mes en repararla.', 'Tardaron un mes largo, sin sueldo, en repararla.').replace('El haz gira', 'El haz <strong>gira</strong>').replace('<img ', '<img data-wh-width="50" ')
      + `<aside data-wh-codex-block="true" data-project-id="${projectId}" data-entry-id="ana" data-label="Ana">Ana</aside>` });

    // ---- a revision ---------------------------------------------------------
    const second = await call<Done>('draft_from_evidence', await envelope('r2', {
      figure: 'f2', keeper: 'el mar rompió la linterna',
      light: 'El faro se encendió en 1891. Alcanza 22 millas.\n\nEl haz gira cada diez segundos.', storm: 'En 1911 el mar rompió la linterna [1].\n\nTardaron cinco semanas en repararla.',
    }));
    assert(String(second.details.writing_id) === id, 'the revision renews the same chapter');
    page = await dom(id);
    assert([...page.querySelectorAll('h2')].map(item => item.textContent).join('|') === 'La tormenta|La luz', 'in the order the author left');
    assert(paragraphs().includes('El faro se encendió en 1891. Alcanza 22 millas.[1]'), `an untouched paragraph is renewed with its citation: ${paragraphs().join(' / ')}`);
    assert(paragraphs().includes('Tardaron un mes largo, sin sueldo, en repararla.'), 'the edited paragraph stays');
    assert(page.querySelector('strong')?.textContent === 'gira', 'formatting the author gave stays');
    assert(page.querySelector('aside[data-entry-id="ana"]'), 'a live block of the chapter is not lost when a tool saves it');
    const image = page.querySelector('img');
    assert(image?.getAttribute('src')?.endsWith(BLUE) && image.getAttribute('data-wh-width') === '50', 'the figure is renewed and keeps its width');
    const renewed = await call<{ sections: Array<{ key: string; parts: Array<{ id: string; state: string; pending?: string }>; citations: Array<{ source: { revision: string }; sourceId: string; present: boolean }> }> }>('wh_get_evidence_draft', { id });
    const storm = renewed.sections.find(item => item.key === 'storm')!;
    const pending = storm.parts.find(item => item.pending);
    assert(pending?.state === 'edited' && pending.pending === 'Tardaron cinco semanas en repararla.', 'the new wording waits');
    assert(storm.citations[0].source.revision === '2' && storm.citations[0].present && (await db.citations.get(storm.citations[0].sourceId))?.familySource?.revision === '2', 'the citation points at the revision it now quotes');
    out.push('a revision renews text, figure and citations, and leaves the edited paragraph');

    await call('wh_edit_evidence_draft', { id, action: 'take', section: 'storm' });
    page = await dom(id);
    assert(paragraphs().includes('Tardaron cinco semanas en repararla.') && !paragraphs().some(text => text?.includes('sin sueldo')), 'the waiting text can be taken');
    await undo('wh_edit_evidence_draft');
    page = await dom(id);
    assert(paragraphs().includes('Tardaron un mes largo, sin sueldo, en repararla.'), 'and undone');
    out.push('the newer wording is taken on request and can be undone');

    // ---- out ----------------------------------------------------------------
    const deck = await call<{ result: { uri: string } }>('wh_send_chapter', { id, destination: 'cicero' });
    assert(deck.result.uri === 'hoard://cicero/deck/9', 'the presentation address comes back');
    const packet = sent.find(item => item.tool === 'deck_from_sections')!.args as { payload: { sections: Array<{ key: string; citations: Array<{ source: { uri: string; locator: string } }>; figures: Array<{ file: { uri: string } }> }> } };
    assert(packet.payload.sections.map(item => item.key).join() === 'storm,light' && packet.payload.sections[1].figures[0].file.uri === 'hoard://atlas/file/f2'
      && packet.payload.sections[0].citations[0].source.locator === 'page:9', `sections travel in the current order with quotes and figures: ${JSON.stringify(packet.payload.sections)}`);
    await call('wh_send_chapter', { id, destination: 'cicero' });
    assert(sent.filter(item => item.tool === 'deck_from_sections').length === 1, 'an unchanged chapter is not sent twice');
    const filed = await call<{ result: { uri: string } }>('wh_send_chapter', { id, destination: 'kafka', dossier: 'Faros' });
    row = await chapter(id);
    await updateWriting(id, { content: `${row.content}<p>Una línea más.</p>` });
    const version = await call<{ result: { uri: string } }>('wh_send_chapter', { id, destination: 'kafka', dossier: 'Faros' });
    const archived = sent.filter(item => item.tool === 'archive_revision').map(item => item.args.payload as { previous?: { uri: string }; citations: unknown[] });
    assert(archived.length === 2 && !archived[0].previous && archived[1].previous?.uri === filed.result.uri && version.result.uri !== filed.result.uri && archived[1].citations.length === 3, `the archive links versions: ${JSON.stringify(archived)}`);
    assert((await chapter(id)).familySent?.length === 3, 'the chapter remembers where it went');
    out.push('the chapter goes to Cicero and Kafka with its quotes, figures and version chain');

    // ---- undo of the whole chapter ------------------------------------------
    const single = await envelope('r3');
    single.origin.uri = 'hoard://hypatia/report/5';
    single.payload.sections = [{ ...single.payload.sections[1], key: 'only' }];
    delete (single.payload as { title?: string }).title;
    const lone = await call<Done>('draft_from_evidence', single);
    const loneId = String(lone.details.writing_id);
    assert((await chapter(loneId)).title === 'La tormenta' && !(await dom(loneId)).querySelector('h2'), 'one section names its chapter instead of repeating the heading');
    await undo('draft_from_evidence');
    assert(!await db.writings.get(loneId), 'undo takes the chapter back');
    assert((await call<DeliveryReply>('draft_from_evidence', { ...single, request_id: 'r4', payload: { ...single.payload, project: { uri: 'hoard://writer/project/nowhere', revision: '1' } } })).status === 'failed', 'a project that is not here is said so');
    out.push('a chapter of one section, undo, and a missing project');
  } finally {
    setFamilyTransport(null);
    const ids = (await db.writings.where('projectId').equals(projectId).toArray()).map(item => item.id);
    await db.writings.bulkDelete(ids);
    await db.writingSnapshots.where('projectId').equals(projectId).delete();
    await db.citations.where('projectId').equals(projectId).delete();
    await db.projects.delete(projectId);
  }
  return out;
}
