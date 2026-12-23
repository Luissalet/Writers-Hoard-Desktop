// AI bridge handlers for the book in other languages. An agent can run the
// app's own passes, or translate by hand piece by piece with the same brief
// and the same checks.
import { db } from '@/db';
import { useLocaleStore } from '@/stores/localeStore';
import { assertRowInScope, BridgeError, optBoolean, optEnum, optNumber, optString, optStringArray, requireString, resolveProjectForEngine, resolveProjectId, withAudit, type ToolArgs } from '@/services/aiBridge/tools/shared';
import { generateId } from '@/utils/idGenerator';
import { checkBook, progressOf, sumProgress, type Book } from './book';
import { briefFor, briefText, passageText } from './brief';
import { allowKey, type Finding } from './checks';
import { composeEdition, EDITION_FORMATS, EDITION_MIME, EDITIONS, encodeEdition, extensionOf } from './edition';
import * as edit from './edit';
import { languageName, normalizeTag } from './languages';
import { plainOf } from './markup';
import { modelFor } from './model';
import { refreshCharter } from './propose';
import { readMarks, seenBy } from './prompts';
import { runner, TranslationRunner } from './runner';
import { unitsOf } from './source';
import * as store from './store';
import { translateText } from './text';
import { CHARTER_TEXTS, DIALOGUE_STYLES, DOUBT_KINDS, TERM_RULES, type Doubt, type DoubtKind, type Translation } from './types';

const ENGINE = 'translation';
const locale = (): 'es' | 'en' => useLocaleStore.getState().locale === 'en' ? 'en' : 'es';
const guarded = async <T>(work: Promise<T>): Promise<T> => {
  try { return await work; } catch (error) {
    if (error instanceof BridgeError) throw error;
    if (error instanceof store.TranslationError) throw new BridgeError(error.code, error.message);
    throw new BridgeError('tool-error', error instanceof Error ? error.message : String(error));
  }
};

async function pick(args: ToolArgs, write = false): Promise<Translation> {
  const id = optString(args, 'translationId');
  let row: Translation | undefined;
  if (id) row = await db.translations.get(id);
  else {
    const all = await store.listTranslations(resolveProjectId(args));
    if (all.length > 1) throw new BridgeError('bad-args', `This project has several translations; pass translationId: ${all.map((t) => `${t.id} (${t.target})`).join(', ')}.`);
    [row] = all;
  }
  if (!row) throw new BridgeError('not-found', id ? `No translation "${id}".` : 'This project has no translation yet; start one with wh_translation_create.');
  assertRowInScope(args, row.projectId);
  if (write) await resolveProjectForEngine({ projectId: row.projectId }, ENGINE);
  return row;
}
const chapterIn = (book: Book, writingId: string) => {
  const chapter = book.chapters.find((c) => c.writing.id === writingId);
  if (!chapter) throw new BridgeError('not-found', `Chapter "${writingId}" is not part of this translation.`);
  return chapter;
};
const findingRow = (f: Finding) => ({ key: allowKey(f), level: f.level, what: seenBy(f) });
const audit = (row: Pick<Translation, 'id' | 'projectId'>, summary: string, before: Record<string, unknown>) => ({ projectId: row.projectId, entityId: row.id, table: 'translations', kind: 'update' as const, summary, before });

function runView() {
  const { running, writingId, unit, step, done, total, error, contrast, reading, kind } = runner.snapshot();
  return { running, ...(kind ? { kind } : {}), ...(running ? { chapter: writingId, piece: unit, step } : {}), piecesDone: done, pieces: total, sentencesFixedByComparison: contrast, sentencesFixedByReading: reading, ...(error ? { stoppedBecause: error } : {}) };
}

export const TRANSLATION_HANDLERS = {
  async wh_translations(args: ToolArgs) {
    const projectId = resolveProjectId(args), id = optString(args, 'translationId');
    const rows = (await store.listTranslations(projectId)).filter((t) => !id || t.id === id);
    if (id && !rows.length) throw new BridgeError('not-found', `No translation "${id}" in this project.`);
    return {
      projectId, translations: await Promise.all(rows.map(async (row) => {
        const book = await guarded(store.loadBook(row.id)), { charter } = book.translation;
        const chapters = book.chapters.map((c) => ({ writingId: c.writing.id, title: c.writing.title, pieces: unitsOf(c.blocks).length, ...progressOf(c.cells) }));
        const all = sumProgress(book.chapters.map((c) => progressOf(c.cells)));
        return {
          id: row.id, source: row.source, target: row.target, language: languageName(row.target, 'en'), title: row.title, sentences: all.total, done: all.done, old: all.stale, empty: all.empty, offers: all.offers, doubts: all.doubts, uri: `hoard://writer/translation/${row.id}`,
          chapters: chapters.map(({ stale, waiting: _waiting, words: _words, wordsDone: _done, total, ...rest }) => { void _waiting; void _words; void _done; return { ...rest, sentences: total, old: stale }; }),
          ...(optBoolean(args, 'letter') ? {
            charter: {
              ...Object.fromEntries(CHARTER_TEXTS.map((key) => [key, charter[key]])), dialogue: charter.dialogue,
              address: charter.address.map((a) => ({ id: a.id, from: book.names[a.from], to: book.names[a.to], uses: a.stages.map((x) => ({ form: x.form, times: x.count, since: x.writingId, quote: x.quote })), target: a.target })),
              voices: charter.voices.map((v) => ({ characterId: v.characterId, character: book.names[v.characterId], source: v.source, target: v.target })),
            },
            terms: book.translation.terms.map(({ source, target, kind, rule, why, alternatives, by }) => ({ source, target, kind, rule, by, ...(why ? { why } : {}), ...(alternatives?.length ? { alternatives } : {}) })),
          } : {}),
        };
      })),
      ...(runner.snapshot().running || runner.snapshot().error ? { run: runView() } : {}),
    };
  },

  async wh_translation_create(args: ToolArgs) {
    const projectId = await resolveProjectForEngine(args, ENGINE);
    const row = await guarded(store.createTranslation(projectId, { target: requireString(args, 'target'), source: optString(args, 'source'), title: optString(args, 'title'), locale: locale() }));
    let proposed = false, note: string | undefined;
    if (optBoolean(args, 'propose')) try { await refreshCharter(row.id, locale(), { ask: runner.ask }); proposed = true; } catch (error) { note = `The charter was written without the model: ${error instanceof Error ? error.message : String(error)}`; }
    const now = await db.translations.get(row.id) ?? row;
    return withAudit({ created: true, id: row.id, source: row.source, target: row.target, title: now.title, terms: now.terms.length, undecided: now.terms.filter((t) => !t.target).length, addressPairs: now.charter.address.length, proposedByModel: proposed, ...(note ? { note } : {}) },
      { projectId, entityId: row.id, table: 'translations', kind: 'create', summary: `Started a translation into ${languageName(row.target, 'en')}`, before: { __translationCreated: row.id } });
  },

  async wh_translation_charter(args: ToolArgs) {
    const row = await pick(args, true), texts = Object.fromEntries(CHARTER_TEXTS.flatMap((key) => optString(args, key) !== undefined ? [[key, optString(args, key)!.trim()]] : []));
    const plans = (key: 'address' | 'voices', idKey: string) => new Map((Array.isArray(args[key]) ? args[key] as Array<Record<string, unknown>> : []).flatMap((x) => typeof x[idKey] === 'string' && typeof x.target === 'string' ? [[x[idKey] as string, x.target.trim()] as const] : []));
    const address = plans('address', 'id'), voices = plans('voices', 'characterId'), dialogue = optEnum(args, 'dialogue', DIALOGUE_STYLES), skip = optStringArray(args, 'skip');
    const receipts: store.TranslationReceipt[] = [];
    receipts.push(await guarded(store.updateTranslation(row.id, ({ charter, title, blurb }) => ({
      ...(optString(args, 'title') !== undefined ? { title: optString(args, 'title')!.trim() } : { title }), ...(optString(args, 'blurb') !== undefined ? { blurb: optString(args, 'blurb')!.trim() || undefined } : { blurb }), ...(skip ? { skip: skip.length ? skip : undefined } : {}),
      charter: {
        ...charter, ...texts, ...(dialogue ? { dialogue } : {}), own: [...new Set([...(charter.own ?? []), ...Object.keys(texts), ...(dialogue ? ['dialogue'] : []), ...(optString(args, 'title') ? ['title'] : [])])],
        address: charter.address.map((a) => address.has(a.id) ? { ...a, target: address.get(a.id)!, by: 'author' as const } : a), voices: charter.voices.map((v) => voices.has(v.characterId) ? { ...v, target: voices.get(v.characterId)!, by: 'author' as const } : v),
      },
    }), 'ai')));
    if (optBoolean(args, 'propose')) receipts.push(await guarded(refreshCharter(row.id, locale(), { ask: runner.ask })));
    const changed = [...new Set(receipts.flatMap((r) => Object.keys(r.after)))];
    if (!changed.length) return { id: row.id, changed };
    return withAudit({ id: row.id, changed }, audit(row, 'Changed the charter of a translation', { __translation: receipts }));
  },

  async wh_translation_term(args: ToolArgs) {
    const source = requireString(args, 'source').trim(), target = optString(args, 'target')?.trim(), rule = optEnum(args, 'rule', TERM_RULES), forms = optStringArray(args, 'forms'), accepts = optStringArray(args, 'accepts'), why = optString(args, 'why');
    const reading = target === undefined && !rule && !forms && !accepts && why === undefined && !optBoolean(args, 'remove');
    const row = await pick(args, !reading), term = row.terms.find((t) => [t.source, ...(t.forms ?? [])].some((form) => form.toLowerCase() === source.toLowerCase()));
    if (reading) {
      const book = await guarded(store.loadBook(row.id)), places = store.placesOf(book, term ? [term.source, ...(term.forms ?? [])] : [source], term);
      return { source, decision: term ? { target: term.target, rule: term.rule, kind: term.kind, by: term.by, ...(term.why ? { why: term.why } : {}), ...(term.alternatives?.length ? { alternatives: term.alternatives } : {}) } : null, count: places.length, places: places.slice(0, 80).map((p) => ({ writingId: p.writingId, segmentId: p.segmentId, original: p.source, translation: p.target, honoured: p.honoured })) };
    }
    if (optBoolean(args, 'remove')) {
      if (!term) throw new BridgeError('not-found', `«${source}» is not on the list.`);
      return withAudit({ removed: term.source }, audit(row, `Removed «${term.source}» from the decided words`, { __translation: [await store.removeTerm(row.id, term.id)] }));
    }
    const es = locale() === 'es';
    const done = await guarded(store.setTerm(row.id, { ...(term ? { id: term.id } : {}), source: term?.source ?? source, ...(target !== undefined ? { target } : {}), ...(rule ? { rule } : {}), ...(forms ? { forms } : {}), ...(accepts ? { accepts } : {}), ...(why !== undefined ? { why } : {}), by: 'author' }, { why: (old, next) => es ? `«${old}» pasa a «${next}» en todo el libro.` : `“${old}” becomes “${next}” in the whole book.`, hand: 'ai' }));
    return withAudit({ source: done.term.source, target: done.term.target, rule: done.term.rule, sentencesOffered: done.offered, sentencesToRedo: done.untouched }, audit(row, `Decided «${done.term.source}» → «${done.term.target}»`, { __translationTerm: { translation: done.translation, chapters: done.chapters } }));
  },

  async wh_translation_scene(args: ToolArgs) {
    const row = await pick(args), book = await guarded(store.loadBook(row.id)), chapter = chapterIn(book, requireString(args, 'writingId'));
    const units = unitsOf(chapter.blocks), pending = new Set(chapter.cells.filter((c) => c.state === 'empty' || c.state === 'stale').map((c) => c.block));
    const piece = optNumber(args, 'piece') ?? units.find((u) => u.blocks.some((b) => pending.has(b.index)))?.n ?? 1, brief = briefFor(book, chapter.writing.id, piece);
    if (!brief) throw new BridgeError('not-found', `This chapter has ${units.length} piece(s).`);
    return {
      translationId: row.id, writingId: chapter.writing.id, chapter: chapter.writing.title, piece, pieces: units.length, into: languageName(row.target, 'en'),
      brief: briefText(book, brief), passage: passageText(brief.lines, (line) => chapter.blocks[line.cell.block].role),
      state: brief.lines.filter((l) => l.cell.state !== 'empty').map((l) => ({ n: l.n, segmentId: l.cell.segment?.id, state: l.cell.state === 'stale' ? 'old' : 'done', by: l.cell.segment?.by, translation: l.cell.segment?.target, ...(l.cell.state === 'stale' ? { madeFrom: plainOf(l.cell.segment!.source) } : {}) })),
      format: 'Continuous prose, same paragraphs, ⟦n⟧ before the words of each sentence, in order. Two in one: ⟦4⟧⟦5⟧. Keep *italics*, **bold** and the tags <g1>…</g1>, <x1/>, <br/>.',
    };
  },

  async wh_translation_write(args: ToolArgs) {
    const row = await pick(args, true), writingId = requireString(args, 'writingId'), piece = optNumber(args, 'piece') ?? 1;
    const brief = briefFor(await guarded(store.loadBook(row.id)), chapterIn(await guarded(store.loadBook(row.id)), writingId).writing.id, piece);
    if (!brief) throw new BridgeError('not-found', `There is no piece ${piece} in this chapter.`);
    const { texts, joined } = readMarks(requireString(args, 'text'), brief.lines.length);
    if (!texts.size) throw new BridgeError('bad-args', 'The text has no marks. Put ⟦n⟧ before the words of each sentence, as wh_translation_scene gives them.');
    const doubts = new Map<number, Doubt[]>();
    for (const raw of Array.isArray(args.doubts) ? args.doubts as Array<Record<string, unknown>> : []) {
      const k = Number(raw.n), options = (Array.isArray(raw.options) ? raw.options as Array<Record<string, unknown>> : []).flatMap((o) => typeof o?.text === 'string' && o.text.trim() ? [{ text: o.text.trim(), ...(typeof o.note === 'string' && o.note.trim() ? { note: o.note.trim() } : {}) }] : []);
      if (Number.isInteger(k) && options.length) doubts.set(k, [...(doubts.get(k) ?? []), { id: generateId('td'), kind: DOUBT_KINDS.includes(raw.kind as DoubtKind) ? raw.kind as DoubtKind : 'other', about: String(raw.about ?? ''), why: String(raw.why ?? ''), options: options.slice(0, 3) }]);
    }
    const place = (k: number) => { const line = brief.lines.find((l) => l.n === k)!; return { block: line.cell.block, at: line.cell.at }; };
    const beside = (k: number) => { const segment = brief.lines.find((l) => l.n === k)!.cell.segment; return Boolean(segment?.target) && (optBoolean(args, 'offer') || segment?.by === 'author'); };
    const lines = brief.lines.filter((l) => texts.has(l.n) || joined.has(l.n)), why = optString(args, 'why') ?? '';
    const written = await guarded(store.saveLines(row.id, writingId, lines.filter((l) => !beside(l.n)).map((l) => ({ ...place(l.n), source: l.text, stage: 'checked' as const, ...(texts.has(l.n) ? { text: texts.get(l.n) } : { joinTo: place(joined.get(l.n)!) }), ...(doubts.has(l.n) ? { doubts: doubts.get(l.n) } : {}) })), 'agent'));
    const offered = lines.filter((l) => beside(l.n) && texts.has(l.n) && texts.get(l.n) !== l.cell.segment?.target);
    const offers = offered.length ? await guarded(store.offerLines(row.id, writingId, offered.map((l) => ({ ...place(l.n), source: l.text, text: texts.get(l.n)! })), 'agent', why)) : null;
    const after = await store.loadBook(row.id), inPiece = new Set(brief.unit.blocks.map((b) => b.index)), byId = new Map(chapterIn(after, writingId).cells.flatMap((c) => c.segment ? [[c.segment.id, `${c.block}:${c.at}`] as const] : []));
    const numberOf = new Map(brief.lines.map((l) => [`${l.cell.block}:${l.cell.at}`, l.n]));
    const findings = (checkBook(after, writingId).get(writingId) ?? []).filter((f) => inPiece.has(f.block));
    return withAudit({ written: lines.length - offered.length - written.skipped, offered: offered.length, left: brief.lines.filter((l) => !texts.has(l.n) && !joined.has(l.n) && l.cell.state === 'empty').map((l) => l.n), findings: findings.map((f) => ({ n: numberOf.get(byId.get(f.segmentId) ?? ''), segmentId: f.segmentId, ...findingRow(f) })) },
      audit(row, `Translated piece ${piece} of "${brief.chapter.writing.title}"`, { __segments: [written, ...(offers ? [offers] : [])].map(({ translationId, projectId, writingId: w, changes }) => ({ translationId, projectId, writingId: w, changes })) }));
  },

  async wh_translation_run(args: ToolArgs) {
    const action = optEnum(args, 'action', ['start', 'status', 'stop'] as const) ?? 'start';
    const waitFor = async () => { const until = Date.now() + Math.min(60, Math.max(0, optNumber(args, 'wait') ?? 0)) * 1000; while (runner.snapshot().running && Date.now() < until) await new Promise((done) => setTimeout(done, 400)); };
    if (action === 'stop') { runner.stop(); return runView(); }
    if (action === 'status') { await waitFor(); return runView(); }
    const row = await pick(args, true), kind = optEnum(args, 'kind', ['translate', 'refresh'] as const) ?? 'translate';
    if (runner.snapshot().running) return { ...runView(), note: 'A run was already going on; this one was not started.' };
    const request = { translationId: row.id, writingIds: optStringArray(args, 'writingIds'), kind, draftOnly: optBoolean(args, 'draftOnly') }, jobs = TranslationRunner.jobs(await guarded(store.loadBook(row.id)), request);
    if (!jobs.length) return { ...runView(), pieces: 0, note: kind === 'refresh' ? 'No sentence is waiting for a new version.' : 'Everything asked for is translated.' };
    await runner.start(request);
    await waitFor();
    return runView();
  },

  async wh_translation_read(args: ToolArgs) {
    const row = await pick(args), writingId = requireString(args, 'writingId'), book = await guarded(store.loadBook(row.id)), chapter = chapterIn(book, writingId);
    const only = optEnum(args, 'only', ['doubts', 'offers', 'old', 'empty', 'findings'] as const), findings = checkBook(book, writingId).get(writingId) ?? [];
    const bySegment = new Map<string, Finding[]>();
    for (const f of findings) bySegment.set(f.segmentId, [...(bySegment.get(f.segmentId) ?? []), f]);
    const rows = chapter.cells.filter((c) => !only || (only === 'old' ? c.state === 'stale' || c.state === 'gone' : only === 'empty' ? c.state === 'empty' : only === 'offers' ? c.segment?.offer : only === 'doubts' ? c.segment?.doubts?.some((d) => !d.settled) : bySegment.has(c.segment?.id ?? '')));
    const from = optNumber(args, 'from') ?? 0, page = rows.slice(from, from + (optNumber(args, 'limit') ?? 80));
    return {
      translationId: row.id, writingId, title: chapter.writing.title, total: rows.length, from, ...(from + page.length < rows.length ? { next: from + page.length } : {}),
      sentences: page.map(({ state, sentence, segment }) => ({
        ...(segment ? { segmentId: segment.id } : {}), state: state === 'stale' ? 'old' : state, original: sentence?.text ?? segment!.source, ...(segment?.target ? { translation: segment.target, by: segment.by, stage: segment.stage } : {}), ...(segment?.joined ? { joinedTo: segment.joined } : {}),
        ...(state === 'stale' ? { madeFrom: segment!.source } : {}), ...(segment?.offer ? { offer: { text: segment.offer.text, why: segment.offer.why, from: segment.offer.from } } : {}),
        ...(segment?.doubts?.some((d) => !d.settled) ? { doubts: segment.doubts.filter((d) => !d.settled) } : {}), ...(bySegment.has(segment?.id ?? '') ? { findings: bySegment.get(segment!.id)!.map(findingRow) } : {}),
      })),
    };
  },

  async wh_translation_decide(args: ToolArgs) {
    const row = await pick(args, true), writingId = requireString(args, 'writingId'), decisions = Array.isArray(args.decisions) ? args.decisions as Array<Record<string, unknown>> : [];
    if (!decisions.length) throw new BridgeError('bad-args', 'Pass decisions: [{ segmentId, keep | option | text | allow }].');
    let settled = 0;
    const receipt = await guarded(store.editChapter(row.id, writingId, (segments) => segments.map((segment) => decisions.filter((d) => d.segmentId === segment.id).reduce((now, d) => {
      settled++;
      if (typeof d.text === 'string' && d.text.trim()) return edit.write(now, { text: d.text, stage: 'author', by: 'author' });
      if (typeof d.keep === 'boolean') return d.keep ? edit.keepOffer(now) : edit.dropOffer(now);
      if (typeof d.option === 'number') return edit.settle(now, String(d.doubtId ?? now.doubts?.find((x) => !x.settled)?.id ?? ''), d.option < 0 ? null : d.option);
      if (typeof d.allow === 'string') return edit.allow(now, d.allow);
      return now;
    }, segment)), 'ai'));
    if (!settled) throw new BridgeError('not-found', 'None of those sentences is in this chapter.');
    return withAudit({ writingId, settled, changed: receipt.changes.length }, audit(row, `Settled ${settled} sentence(s) of a translation`, { __segments: [receipt] }));
  },

  async wh_translation_export(args: ToolArgs) {
    const row = await pick(args), format = optEnum(args, 'format', EDITION_FORMATS);
    if (!format) throw new BridgeError('bad-args', `format is one of ${EDITION_FORMATS.join(', ')}.`);
    const made = composeEdition(await guarded(store.loadBook(row.id)), { edition: optEnum(args, 'edition', EDITIONS), writingIds: optStringArray(args, 'writingIds') });
    if (!made.chapters) throw new BridgeError('bad-args', 'Nothing is translated yet.');
    const bytes = await guarded(encodeEdition(made.document, format)), filename = `${made.filename}.${extensionOf(format)}`, about = { filename, mime: EDITION_MIME[format], bytes: bytes.length, chapters: made.chapters, untranslated: made.untranslated };
    const saved = await window.electronAPI?.exporter?.writeEdition?.(bytes, filename);
    if (saved?.ok && saved.filePath) return { ...about, path: saved.filePath };
    let binary = '';
    for (let at = 0; at < bytes.length; at += 16384) binary += String.fromCharCode(...bytes.subarray(at, at + 16384));
    return { ...about, base64: btoa(binary) };
  },

  async wh_translate_text(args: ToolArgs) {
    if (!normalizeTag(requireString(args, 'target'))) throw new BridgeError('bad-args', 'target is a language tag such as en-GB.');
    const done = await guarded(translateText({
      text: requireString(args, 'text'), target: requireString(args, 'target'), source: optString(args, 'source'), title: optString(args, 'title'), notes: optString(args, 'notes'), draftOnly: optBoolean(args, 'draftOnly'),
      terms: (Array.isArray(args.terms) ? args.terms as Array<Record<string, unknown>> : []).map((t) => ({ source: String(t.source ?? ''), target: String(t.target ?? '') })),
    }, { ask: runner.ask ?? modelFor(''), locale: locale() }));
    return { ...done, doubts: done.doubts.map(({ kind, about, why, options, sentence }) => ({ sentence, kind, about, why, options })), findings: done.findings.map(findingRow) };
  },
};

/** Turn back what one of these tools wrote; each receipt says what it replaced. */
export async function undoTranslationAudit(before: Record<string, unknown>): Promise<boolean> {
  try {
    if (typeof before.__translationCreated === 'string') { await store.removeTranslation(before.__translationCreated); return true; }
    if (Array.isArray(before.__translation)) { for (const receipt of [...before.__translation as store.TranslationReceipt[]].reverse()) await store.undoTranslation(receipt); return true; }
    if (Array.isArray(before.__segments)) { for (const receipt of [...before.__segments as store.SegmentsReceipt[]].reverse()) await store.undoSegments(receipt); return true; }
    if (before.__translationTerm) { await store.undoTerm(before.__translationTerm as Pick<store.TermReceipt, 'translation' | 'chapters'>); return true; }
  } catch (error) { throw new BridgeError('cannot-undo', error instanceof Error ? error.message : String(error)); }
  return false;
}
