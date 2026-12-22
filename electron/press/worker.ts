/**
 * The press in a process of its own: it keeps the last books in memory so that
 * setting one again after a change is quick, and a book that breaks takes nothing
 * else down with it.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { constants, inflateSync } from 'node:zlib';
import { NodeCompiler } from '@myriaddreamin/typst-ts-node-compiler';
import type { BookInfo, PressBook } from '../../src/engines/writings/press/types';
import { pageBoxes } from './pageBoxes';
import { Press, withAdjust, type TypeSetter } from './press';
import type { PressRequest, PressResult } from './protocol';

const templates = process.env.WH_PRESS_BOOK!;
const work = mkdtempSync(path.join(os.tmpdir(), 'wh-press-'));
for (const name of readdirSync(templates)) if (name.endsWith('.typ')) cpSync(path.join(templates, name), path.join(work, name));
mkdirSync(path.join(work, 'img'));
process.on('exit', () => { try { rmSync(work, { recursive: true, force: true }); } catch { /* the system clears its own folder */ } });

const typst = NodeCompiler.create({ workspace: work, fontArgs: [{ fontPaths: [path.join(templates, 'fonts')] }] });
const inflate = (bytes: Uint8Array): Uint8Array => inflateSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH });

const EXTENSIONS: Record<string, string> = { png: 'png', jpeg: 'jpg', jpg: 'jpg', gif: 'gif', webp: 'webp', 'svg+xml': 'svg' };
/** Pictures travel inside the document as data; Typst reads them from files, kept by content. */
function filed<T>(value: T): T {
  if (Array.isArray(value)) return value.map(filed) as T;
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, each] of Object.entries(value)) {
    const picture = key === 'src' && typeof each === 'string' ? /^data:image\/([a-z+]+);base64,/i.exec(each) : null;
    if (picture) {
      const name = `img/${createHash('sha1').update(each as string).digest('hex')}.${EXTENSIONS[picture[1].toLowerCase()] ?? 'png'}`;
      if (!existsSync(path.join(work, name))) writeFileSync(path.join(work, name), Buffer.from((each as string).slice(picture[0].length), 'base64'));
      out[key] = name;
    } else out[key] = filed(each);
  }
  return out as T;
}

interface Diagnostic { message?: string; severity?: string | number; hints?: string[] }
function run(main: string, input: string, data: unknown, inputs: Record<string, string> = {}) {
  const file = `${input}.json`;
  typst.mapShadow(path.join(work, file), Buffer.from(JSON.stringify(data)));
  const made = typst.compile({ mainFilePath: path.join(work, main), inputs: { [input]: file, ...inputs } });
  const document = made.result;
  if (!document) {
    const error = made.takeDiagnostics() ?? made.takeError();
    const found = error ? typst.fetchDiagnostics(error) as Diagnostic[] : [];
    throw Error(found.map(d => d.message).filter(Boolean).slice(0, 3).join('; ') || error?.compilationStatus || 'The book could not be set.');
  }
  typst.evictCache(12);
  return {
    pages: document.numOfPages,
    pdf: (tags = true): Uint8Array => typst.pdf(document, { pdfTags: tags }),
    field: <T>(label: string): T => (typst.query(document, { selector: label, field: 'value' }) as T[])[0],
  };
}
const setter: TypeSetter = { set(main, input, data) { const made = run(main, input, data); return { pdf: () => made.pdf(false), info: () => made.field<BookInfo>('<info>') }; } };
const press = new Press(setter, inflate);

const slugOf = (book: PressBook): number => { const bleed = book.print?.bleed ?? 0; return book.print?.marks ? Math.max(bleed + 7, 10) : bleed; };
const cut = (pdf: Uint8Array, book: PressBook): Uint8Array => slugOf(book) ? pageBoxes(pdf, slugOf(book), book.print?.bleed ?? 0) : pdf;

function handle(request: PressRequest): PressResult {
  const started = performance.now(), book = filed(request.book);
  const done = (rest: Omit<PressResult, 'tookMs'>): PressResult => ({ ...rest, tookMs: Math.round(performance.now() - started) });
  if (request.action === 'cover') {
    const made = run('cover-main.typ', 'book', { ...book, chapters: [] }, { pages: String(request.pages) });
    return done({ pdf: cut(made.pdf(false), book), pages: 1, cover: made.field('<cover>') });
  }
  if (request.action === 'compose') {
    const { pdf, info, findings, adjust, before, after } = press.compose(book, { rounds: request.rounds });
    return done({ pdf: cut(pdf, book), pages: info.pages, info, findings, adjust, before, after });
  }
  if (request.proofs === false) {
    // The file someone keeps: a reading copy carries its structure, for whoever listens to it.
    const made = run('main.typ', 'book', withAdjust(book)), info = made.field<BookInfo>('<info>');
    return done({ pdf: cut(made.pdf(!slugOf(book)), book), pages: info.pages, info });
  }
  const { pdf, info, findings } = press.set(book);
  return done({ pdf: cut(pdf, book), pages: info.pages, info, findings });
}

process.on('message', ({ id, request }: { id: number; request: PressRequest }) => {
  try { process.send!({ id, ok: true, ...handle(request) }); } catch (error) { process.send!({ id, ok: false, code: 'failed', error: error instanceof Error ? error.message : String(error) }); }
});
process.on('disconnect', () => process.exit(0));
