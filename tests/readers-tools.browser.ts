// The readers through the tools an agent has: the same group, a reading that is
// started and asked about, what it leaves on the text and as a thing of the family.
import { pretendModel } from './fixtures/pretendModel';
import { db } from '@/db';
import { deleteProject } from '@/db/operations';
import { undoAuditEntry } from '@/services/aiBridge/undo';
import { familyThings } from '@/services/familyMaterials';
import { familyMaterial } from '@/services/familyMaterials/material';
import { familyPreview } from '@/services/familyMaterials/preview';
import { familyOpenTarget } from '@/services/familyOpen/targets';
import { BETA_READER_HANDLERS as tools } from '@/services/readers/bridge';
import { BETA_READER_TOOLS } from '@/services/readers/bridgeManifest';
import type { FamilyJob } from '@/services/familyBridge/protocol';
import { useLocaleStore } from '@/stores/localeStore';
import { mendedAgua, novelHtml, readersNovel } from './fixtures/readersNovel';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const refused = async (work: () => Promise<unknown>) => { try { await work(); return ''; } catch (error) { return (error as { code?: string }).code ?? String(error); } };
type Row = Record<string, unknown>;

export async function testReaderTools(): Promise<string[]> {
  const P = `tools-${Date.now()}`, passed: string[] = [], now = Date.now();
  useLocaleStore.setState({ locale: 'es' });
  assert(BETA_READER_TOOLS.every(({ name }) => name in tools) && Object.keys(tools).length === BETA_READER_TOOLS.length, 'every tool has its handler');
  await db.projects.add({ id: P, title: 'Valdehielo', mode: 'novelist', type: 'standalone', color: '#000', description: '', genres: ['Mystery'], status: 'draft', enabledEngines: ['writings'], engineOrder: ['writings'], createdAt: now, updatedAt: now } as never);
  await db.writings.bulkAdd(readersNovel.map((chapter, i) => ({ id: `${P}-${i + 1}`, projectId: P, title: chapter.title, status: 'draft' as const, content: novelHtml(chapter), wordCount: 500, chapter: i + 1, tags: [], createdAt: now + i, updatedAt: now + i })));
  const settled = async () => { for (let i = 0; i < 1200; i++) { const status = await tools.wh_beta_read_status({ projectId: P }); if (status.state !== 'reading') return status; await new Promise((done) => setTimeout(done, 100)); } throw new Error('the reading never ended'); };
  const jobs: FamilyJob[] = [], api = (window.electronAPI ??= {} as never) as { family?: { job?: (job: FamilyJob) => Promise<boolean> } };
  api.family = { ...api.family, job: async (job) => { jobs.push(job); return true; } };
  const audit = (tool: string, result: Row) => { const { projectId, entityId, entityIds, table, kind, before, summary } = result.__audit as Row; return undoAuditEntry({ entry: { tool, projectId, entityId, entityIds, table, kind, before, summary } }); };
  try {
    assert(await refused(() => tools.wh_beta_readers_propose({ projectId: P })) === 'engine-disabled', 'nothing is written where the author cannot see it');
    await db.projects.update(P, { enabledEngines: ['writings', 'beta-reading'] });
    assert(await refused(() => tools.wh_beta_read({ projectId: P })) === 'bad-args', 'nobody reads without readers');
    const group = await tools.wh_beta_readers_propose({ projectId: P }) as Row, names = (group.readers as Row[]).map(({ name }) => String(name));
    assert(names.length === 5 && names.includes('Julián'), names.join());
    const started = await tools.wh_beta_read({ projectId: P });
    assert(started.state === 'reading' && started.total === 55 && started.job, JSON.stringify(started));
    assert(await refused(() => tools.wh_beta_read({ projectId: P })) === 'bad-args', 'one reading at a time');
    const end = await settled();
    assert(end.state === 'done' && end.done === 55 && end.left === 0 && (await tools.wh_beta_read_status({ job: end.job })).state === 'done', JSON.stringify(end));
    assert(pretendModel.requests.every((request) => request.task === 'beta-readers' && request.need === 'back'), 'the queue knows what it is for and that nobody waits');
    assert(jobs[0]?.state === 'started' && jobs.at(-1)?.state === 'done' && jobs.at(-1)?.progress === 1 && jobs[0].title === 'Lectura beta de «Valdehielo»' && new Set(jobs.map(({ id }) => id)).size === 1, `the Hub hears how it goes: ${JSON.stringify(jobs)}`);
    passed.push('an agent proposes the group, starts the reading, asks how it goes and gets to the end');

    const reading = await tools.wh_beta_reading({ projectId: P });
    const find = (kind: string) => reading.findings.filter((row) => row.kind === kind);
    assert(find('lost').some(({ at }) => at.chapter === 'Agua'), 'the chapter where they get lost');
    assert(find('twist').some(({ clues }) => clues?.some(({ quote }) => quote.includes('cajón'))), 'the clue of the turn');
    assert(find('open').some(({ voices }) => voices.some(({ says }) => /maleta azul/.test(says ?? ''))), 'the loose end');
    assert(find('mixed').some(({ names: two }) => two?.join().includes('Marcos') && two.join().includes('Marcial')), 'the two they take for one another');
    assert(reading.curves?.length === 11 && reading.curves.every(({ interest }) => typeof interest === 'number'), 'a point of the curve for each scene');
    const only = await tools.wh_beta_reading({ projectId: P, writingId: `${P}-4`, kinds: ['mixed'], curves: false });
    assert(only.findings.length && only.findings.every(({ kind }) => kind === 'mixed') && !only.curves, 'only what is asked for');
    passed.push('what happened to them comes with its place, its words and who says it');

    const early = await tools.wh_beta_notes({ projectId: P, writingId: `${P}-1`, remembered: true });
    assert(early.scenes.length === 2 && early.scenes[0].notes.length === 5 && early.scenes[0].notes.every(({ remembered }) => (remembered as Row & { events: unknown[] }).events.length === 0), 'nobody remembers anything on the first page');
    assert(!/camelia|1979|lunar|ROCA, ADELA/.test(JSON.stringify(early)), 'nothing of a later page is in the notes of the first chapter');
    pretendModel.requests.length = 0;
    const said = await tools.wh_beta_ask({ projectId: P, readerId: 'julian', writingId: `${P}-1`, question: '¿Por qué no te fías?' }) as Row;
    assert(said.answer && said.reader === 'Julián' && !/camelia|1979|lunar|ROCA, ADELA/.test(JSON.stringify(pretendModel.requests)), 'asked by name, answers from chapter 1');
    await audit('wh_beta_ask', said);
    assert(!(await db.betaTalks.where({ projectId: P }).count()), 'undoing a question takes the answer away');
    passed.push('the notes of a scene and a question stay on this side of the page');

    const away = await tools.wh_beta_finding_set({ projectId: P, id: find('open')[0].id, why: 'Es la segunda parte' }) as Row, less = await tools.wh_beta_reading({ projectId: P, putAway: true });
    assert(less.findings.length === reading.findings.length - 1 && (less.putAway as unknown as Row[])[0].why === 'Es la segunda parte', 'put away, with why');
    await audit('wh_beta_finding_set', away);
    assert((await tools.wh_beta_reading({ projectId: P })).findings.length === reading.findings.length, 'and undone');
    const gone = await tools.wh_beta_reader_remove({ projectId: P, readerId: 'Rosa' }) as Row;
    assert(gone.notes === 11 && !(await db.betaReadings.where({ readerId: String(gone.id) }).count()), 'a reader goes with their notes');
    await audit('wh_beta_reader_remove', gone);
    assert(await db.betaReadings.where({ readerId: String(gone.id) }).count() === 11, 'and comes back with them');
    const slower = await tools.wh_beta_reader_save({ projectId: P, readerId: 'Quique', patience: 5 }) as Row;
    await audit('wh_beta_reader_save', slower);
    assert((await db.betaReaders.get(String(slower.id)))?.patience === 1, 'a change of character is undone');
    passed.push('what the author wants so is put away; removals, changes and questions are undone');

    pretendModel.calls = 0;
    await db.writings.update(`${P}-4`, { content: novelHtml({ title: '', scenes: [mendedAgua, readersNovel[3].scenes[1]] }), updatedAt: Date.now() });
    assert((await tools.wh_beta_read({ projectId: P, scope: 'changed' })).total === 5, 'five readings');
    await settled();
    const after = await tools.wh_beta_reading({ projectId: P });
    assert(pretendModel.calls === 5 && after.changes.length === 1 && after.changes[0].readers.some(({ noLonger }) => noLonger.length), `only the scene that changed: ${pretendModel.calls}`);
    passed.push('after a rewrite only that scene is read again, and what stopped happening is told');

    const [thing] = await familyThings({ kinds: ['reading'], id: `${P}:main` });
    assert(thing?.title === 'Lectura beta de «Valdehielo»' && thing.summary === '5 lectores · 11 escenas' && thing.project?.title === 'Valdehielo', JSON.stringify(thing));
    assert((await familyThings({ kinds: ['project'], id: P })).length === 1 && (await familyThings({ kinds: ['reading'] })).some(({ id }) => id === thing.id), 'listed beside the books');
    const seen = await familyPreview('reading', thing.id), text = (await familyMaterial('reading', thing.id, 'text/markdown'))?.text ?? '';
    assert(seen?.blocks.length === 1 && text.includes('## Sin cerrar') && text.includes('maleta azul') && text.includes('**Julián**'), text.slice(0, 400));
    const target = familyOpenTarget(end.uri);
    assert(target?.kind === 'project' && target.route === `/project/${P}/beta-reading?tab=reading&book=main`, JSON.stringify(target));
    passed.push('the reading is a thing of the family: listed, seen, handed over as text and opened at its place');
    return passed;
  } finally {
    await deleteProject(P);
    if (await db.betaReadings.where({ projectId: P }).count()) throw new Error('the project left readings behind');
  }
}
