// A translation through the bridge, as an agent sees it: by hand piece by
// piece, with the app's model, every write taken back, any text, and the
// finished book in each format.
import JSZip from 'jszip';
import { db } from '@/db';
import '@/engines';
import { runBridgeTool } from '@/services/aiBridge/dispatch';
import { undoAuditEntry } from '@/services/aiBridge/undo';
import { runner } from '@/services/translation/runner';
import { useLocaleStore } from '@/stores/localeStore';
import { english, fakeModel } from './fixtures/translationEnglish';
import { assert, equal, P, seedStory } from './translation.browser';

type Row = Record<string, unknown>;
const call = async (name: string, args: Row = {}) => {
  const reply = await runBridgeTool(name, { projectId: P, ...args });
  assert(reply.ok, `${name}: ${reply.error}`);
  return reply.result as Row & { __audit?: Row };
};
const refused = async (name: string, args: Row) => { const reply = await runBridgeTool(name, { projectId: P, ...args }); return reply.ok ? 'accepted' : reply.code; };
const undo = (tool: string, answer: Row & { __audit?: Row }) => { assert(answer.__audit, `${tool} left no trace`); return undoAuditEntry({ entry: { ...answer.__audit, tool } } as unknown as Parameters<typeof undoAuditEntry>[0]); };
const bytesOf = (answer: Row) => Uint8Array.from(atob(String(answer.base64)), (c) => c.charCodeAt(0));

export async function testTranslationBridge(): Promise<string[]> {
  const passed: string[] = [];
  useLocaleStore.setState({ locale: 'es' });
  await seedStory();
  const { ask } = fakeModel();
  runner.ask = ask;
  equal((await call('wh_translations')).translations, [], 'No translation yet');
  equal(await refused('wh_translation_scene', { writingId: 'c1' }), 'not-found', 'Reading without one');
  const made = await call('wh_translation_create', { target: 'en-US', propose: true });
  equal([made.source, made.target, made.title, made.proposedByModel], ['es', 'en-US', 'The Parted Tower', true], 'Created');
  equal(await refused('wh_translation_create', { target: 'en-US' }), 'conflict', 'Twice the same');
  const listed = ((await call('wh_translations', { letter: true })).translations as Row[])[0], charter = listed.charter as Row;
  assert((charter.address as Row[]).some((a) => a.id === 'eladio>nuria' && String(a.target).includes('capítulo 3')) && (listed.terms as Row[]).some((t) => t.source === 'Torre Partida' && t.target === 'the Parted Tower'), 'The letter is not told');
  const changed = await call('wh_translation_charter', { tense: 'Simple past.', voices: [{ characterId: 'chispa', target: 'Short and blunt.' }] });
  await undo('wh_translation_charter', changed);
  assert((await db.translations.get(String(made.id)))!.charter.tense.startsWith('El pasado'), 'The charter was not put back');

  // ---- By hand
  const scene = await call('wh_translation_scene', { writingId: 'c1' }), passage = String(scene.passage);
  assert(/⟦1⟧/.test(passage) && String(scene.brief).includes('the Parted Tower'), 'The scene is not told');
  const lines = [...passage.matchAll(/⟦(\d+)⟧\s*(?:\((?:chapter title|footnote|line above the title)\)\s*)?([^⟦]*)/g)].map((m) => ({ n: Number(m[1]), text: m[2].trim() }));
  const text = lines.map(({ n, text: t }) => `⟦${n}⟧ ${t.startsWith('Era una sala redonda') ? english(t)!.replace('sixteen', 'fifteen') : english(t) ?? '…'}`).join('\n');
  const written = await call('wh_translation_write', { writingId: 'c1', piece: scene.piece, text, doubts: [{ n: 2, kind: 'pun', about: 'Partida', why: 'Rota y partida.', options: [{ text: english('La Torre Partida tenía')!.replace('Parted', 'Split') }, { text: english('La Torre Partida tenía')!.replace('Parted', 'Broken') }] }] });
  equal(written.left, [], 'Sentences left');
  const read = async (only?: string) => (await call('wh_translation_read', { writingId: 'c1', ...(only ? { only } : {}) })).sentences as Row[];
  if (passage.includes('Era una sala redonda')) assert((written.findings as Row[]).some((f) => /figures/.test(String(f.what))), `The slip is not told: ${JSON.stringify(written.findings)}`);
  const doubt = (await read('doubts'))[0];
  equal(((doubt.doubts as Row[])[0].options as Row[]).length, 2, 'The doubt');
  const decided = await call('wh_translation_decide', { writingId: 'c1', decisions: [{ segmentId: doubt.segmentId, option: 0 }] });
  assert((await read()).some((s) => String(s.translation).startsWith('The Split Tower')), 'The doubt was not settled');
  await undo('wh_translation_decide', decided);
  const second = await call('wh_translation_write', { writingId: 'c1', piece: scene.piece, text: '⟦2⟧ Another first sentence.', offer: true, why: 'Más corta.' });
  equal([second.written, second.offered, (await read('offers')).length], [0, 1, 1], 'An offer beside the current one');
  await undo('wh_translation_write', second);
  equal((await read('offers')).length, 0, 'The offer taken back');
  await undo('wh_translation_write', written);
  equal((await read('empty')).length, (await read()).length, 'The piece taken back');
  equal(await refused('wh_translation_write', { writingId: 'c1', piece: 1, text: 'No marks here.' }), 'bad-args', 'A text without marks');
  passed.push('an agent reads the letter and the scene, writes a piece with its marks, is told what does not match, leaves doubts and offers, and everything can be taken back');

  // ---- With the app's model
  const run = await call('wh_translation_run', { writingIds: ['c1'], wait: 60 });
  equal([run.running, run.stoppedBecause], [false, undefined], 'The run');
  assert(Number(run.piecesDone) === Number(run.pieces) && Number(run.sentencesFixedByComparison) > 0, `The run says ${JSON.stringify(run)}`);
  const where = await call('wh_translation_term', { source: 'Torre Partida' });
  assert(Number(where.count) >= 3 && (where.places as Row[]).some((p) => p.honoured === true && String(p.translation).includes('Parted Tower')), `Where a word is: ${JSON.stringify(where)}`);
  const term = await call('wh_translation_term', { source: 'Torre Partida', target: 'the Broken Tower' });
  assert(Number(term.sentencesOffered) >= 2 && (await read('offers')).every((s) => String((s.offer as Row).text).includes('Broken Tower')), `Offers: ${JSON.stringify(term)}`);
  await undo('wh_translation_term', term);
  equal((await read('offers')).length, 0, 'The word taken back');
  passed.push('it can run the app\'s own passes, follow them, and change a word in the whole book as offers');

  // ---- The finished book
  const epub = await call('wh_translation_export', { format: 'epub' }), zip = await JSZip.loadAsync(bytesOf(epub));
  const pages = (await Promise.all(Object.keys(zip.files).filter((f) => /\.x?html$/.test(f)).map((f) => zip.file(f)!.async('string')))).join('\n'), opf = await zip.file(Object.keys(zip.files).find((f) => f.endsWith('.opf'))!)!.async('string');
  assert(pages.includes('The Parted Tower had a hundred and twelve steps') && !pages.includes('ciento doce escalones') && /<dc:language>en-US/.test(opf) && opf.includes('The Parted Tower'), `The EPUB is not the translation: ${opf.slice(0, 900)}`);
  equal([epub.filename, epub.chapters], ['The Parted Tower (en-US).epub', 1], 'The file');
  const both = await JSZip.loadAsync(bytesOf(await call('wh_translation_export', { format: 'epub', edition: 'side' }))), pairs = (await Promise.all(Object.keys(both.files).filter((f) => /\.x?html$/.test(f)).map((f) => both.file(f)!.async('string')))).join('\n');
  assert(/<table class="wh-bilingual">/.test(pairs) && /<td[^>]*><p xml:lang="es" lang="es">La Torre Partida tenía ciento doce escalones[\s\S]*?<\/td>\s*<td[^>]*><p xml:lang="en-US" lang="en-US">The Parted Tower had a hundred and twelve steps/.test(pairs), `The two columns: ${pairs.slice(pairs.indexOf('<table'), pairs.indexOf('<table') + 300)}`);
  const word = await JSZip.loadAsync(bytesOf(await call('wh_translation_export', { format: 'docx', edition: 'side' }))), xml = await word.file('word/document.xml')!.async('string');
  assert(xml.includes('<w:tbl>') && xml.includes('hundred and twelve') && xml.includes('ciento doce'), 'The DOCX has no two columns');
  const small = await (await JSZip.loadAsync(bytesOf(await call('wh_translation_export', { format: 'docx', edition: 'under' })))).file('word/document.xml')!.async('string');
  assert(/<w:color w:val="6a6a66"\/><w:sz w:val="19"\/>/i.test(small), 'The original is not smaller in the DOCX');
  const pdf = bytesOf(await call('wh_translation_export', { format: 'pdf', edition: 'under' }));
  equal(new TextDecoder('latin1').decode(pdf.slice(0, 5)), '%PDF-', 'The PDF');
  const keep = globalThis as unknown as { keepFile?: (name: string, base64: string) => Promise<void> };
  if (keep.keepFile) for (const [format, edition] of [['pdf', 'translation'], ['pdf', 'side'], ['pdf', 'under'], ['docx', 'translation'], ['docx', 'side'], ['docx', 'under'], ['epub', 'side'], ['epub', 'under'], ['epub', 'translation']] as const) await keep.keepFile(`${edition}.${format}`, String((await call('wh_translation_export', { format, edition })).base64));
  passed.push('the finished book comes out as EPUB, DOCX and PDF, alone and with the original beside it or under it');

  // ---- Any text
  runner.ask = async ({ system, user }, { step }) => {
    if (step === 'reading') return '<marks>[]</marks>';
    if (step === 'contrast') return '<fixes>[]</fixes><doubts>[]</doubts>';
    if (step === 'settle') return '<verdicts>[]</verdicts>';
    assert(system.length > 0 && user.includes('kettle'), 'The word given is not in the brief');
    const said: Record<string, string> = { 'Cómo hacer té': 'How to make tea', 'Pon la **tetera** al fuego.': 'Put the **kettle** on.', 'Espera 3 minutos.': 'Wait 3 minutes.', 'Agua': 'Water', 'Té': 'Tea' };
    return `<translation>${[...user.slice(user.indexOf('# The passage')).matchAll(/⟦(\d+)⟧\s*([^⟦\n]*)/g)].map((m) => `⟦${m[1]}⟧ ${said[m[2].trim()] ?? `¿${m[2].trim()}?`}`).join('\n')}</translation>`;
  };
  const tea = await call('wh_translate_text', { text: '## Cómo hacer té\n\nPon la **tetera** al fuego. Espera 3 minutos.\n\n- Agua\n- Té', target: 'en-GB', terms: [{ source: 'tetera', target: 'kettle' }] });
  equal(tea.text, '## How to make tea\n\nPut the **kettle** on. Wait 3 minutes.\n\n- Water\n- Tea', 'Any text');
  equal([tea.source, tea.findings], ['es', []], 'Its language and its checks');
  passed.push('any text in Markdown comes back in the other language with its headings, lists and bold');

  await undo('wh_translation_create', made);
  equal([(await call('wh_translations')).translations, await db.translatedChapters.count()], [[], 0], 'The translation taken back');
  runner.ask = null;
  return passed;
}
