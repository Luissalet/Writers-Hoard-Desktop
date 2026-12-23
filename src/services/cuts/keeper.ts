// Watches the chapters it is shown, one at a time and in order, and files what
// they lose. Runs in a worker; the tests run it in the page.

import { considerDraft, emptyWatch, livingHashes, nextDue, observe, settle, type Found, type Hand } from './engine';
import { fileCuts, fileDraft, fileTurns, markReturned, ownerOf, pack, withoutPictures, type CutOrigin, type CutsDB, type WatchRow } from './store';
import { readBlocks } from './text';

export interface Look {
  projectId: string; writingId: string; eraId?: string; title: string;
  /** The chapter as it is on disk; empty when it has been deleted. */
  html: string; at: number; version: number;
  by?: Hand; tool?: string;
  /** If nobody has looked at it before, only learn how it is now: whatever is missing went earlier. */
  prime?: boolean;
  deleted?: boolean;
  /** Reading old versions, not following the keyboard. */
  replay?: boolean;
}
export interface News { projectId: string; writingId: string; cuts: string[]; turns: number; draft: boolean; returned: string[] }

export class Keeper {
  private readonly db: CutsDB;
  private readonly tell: (news: News) => void;
  private readonly rows = new Map<string, WatchRow>();
  /** Sentences alive in each chapter of a book, to tell a passage moved from a passage cut. */
  private readonly books = new Map<string, Map<string, Set<string>>>();
  private queue: Promise<unknown> = Promise.resolve();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(db: CutsDB, tell: (news: News) => void = () => {}) { this.db = db; this.tell = tell; }

  /** One thing at a time; a failure is this one's alone. */
  private turn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work);
    this.queue = next.catch(() => undefined);
    return next;
  }
  idle(): Promise<unknown> { return this.queue; }

  look(look: Look): Promise<News> { return this.turn(() => this.see(look)); }
  settle(owner: string, at: number, force = false): Promise<News | null> { return this.turn(() => this.rest(owner, at, force)); }

  private async row(owner: string): Promise<WatchRow | undefined> {
    const known = this.rows.get(owner);
    if (known) return known;
    const row = await this.db.watches.get(owner);
    if (row) this.remember(row);
    return row;
  }
  private remember(row: WatchRow): void {
    this.rows.delete(row.owner); this.rows.set(row.owner, row);
    if (this.rows.size > 12) this.rows.delete(this.rows.keys().next().value!);
  }

  private async book(projectId: string): Promise<Map<string, Set<string>>> {
    let book = this.books.get(projectId);
    if (!book) {
      book = new Map();
      const rows = book;
      await this.db.watches.where('projectId').equals(projectId).each(row => { rows.set(row.owner, new Set(livingHashes(row.watch))); });
      if (this.books.size > 3) this.books.clear();
      this.books.set(projectId, book);
    }
    return book;
  }
  private async elsewhere(projectId: string, owner: string): Promise<(hash: string) => boolean> {
    const book = await this.book(projectId);
    return hash => { for (const [other, hashes] of book) if (other !== owner && hashes.has(hash)) return true; return false; };
  }

  /** Whether a sentence is in the book today, in any of its chapters. */
  living(projectId: string): Promise<(hash: string) => boolean> { return this.turn(() => this.elsewhere(projectId, '')); }

  private async see(look: Look): Promise<News> {
    const { projectId, writingId, eraId, at } = look, owner = ownerOf(projectId, writingId, eraId), origin: CutOrigin = look.replay ? 'history' : look.deleted ? 'deleted' : 'live';
    let row = await this.row(owner);
    const html = await withoutPictures(this.db, look.html), blocks = readBlocks(html);
    const watch = row ? structuredClone(row.watch) : emptyWatch(at);
    if (!row) {
      observe(watch, blocks, at);
      row = { owner, projectId, writingId, ...(eraId ? { eraId } : {}), title: look.title, watch, gz: await pack(html) };
      if (look.prime) return this.save(row, look, { cuts: [], turns: [], fresh: [] }, origin, undefined);
    }
    const found = observe(watch, blocks, at, { by: look.by, tool: look.tool, elsewhere: await this.elsewhere(projectId, owner) });
    const past = row.gz;
    if (look.deleted) { const more = settle(watch, at, { force: true, elsewhere: await this.elsewhere(projectId, owner) }); found.cuts.push(...more.cuts); found.turns.push(...more.turns); }
    return this.save({ ...row, title: look.title || row.title, watch, gz: await pack(html) }, look, found, origin, past);
  }

  private async save(row: WatchRow, look: Pick<Look, 'at' | 'version' | 'deleted' | 'replay'>, found: Found, origin: CutOrigin, past: Uint8Array | undefined): Promise<News> {
    const { projectId, writingId, eraId, owner, title } = row, scope = { owner, projectId, writingId, eraId, title, origin };
    const cuts = await fileCuts(this.db, scope, found.cuts);
    await fileTurns(this.db, scope, found.turns);
    if (found.draft && past) await fileDraft(this.db, scope, found.draft, past);
    const here = new Set(livingHashes(row.watch));
    const returned = await markReturned(this.db, projectId, writingId, found.fresh, here, look.at);
    if (look.deleted) { await this.db.watches.delete(owner); await this.db.seen.delete(owner); this.rows.delete(owner); }
    else { await this.db.watches.put(row); if (!look.replay) await this.db.seen.put({ owner, projectId, version: look.version }); this.remember(row); }
    const book = this.books.get(projectId);
    if (book) { if (look.deleted) book.delete(owner); else book.set(owner, here); }
    if (!look.replay && !look.deleted) this.wait(row);
    const news: News = { projectId, writingId, cuts, turns: found.turns.length, draft: !!found.draft, returned };
    if (cuts.length || returned.length || news.draft || news.turns) this.tell(news);
    return news;
  }

  /** Come back when what is waiting has waited enough. */
  private wait(row: WatchRow): void {
    const due = nextDue(row.watch), { owner } = row;
    const old = this.timers.get(owner);
    if (old) clearTimeout(old);
    this.timers.delete(owner);
    if (due === undefined) return;
    this.timers.set(owner, setTimeout(() => { this.timers.delete(owner); void this.settle(owner, Date.now()).catch(() => {}); }, Math.max(500, due - Date.now() + 200)));
  }

  private async rest(owner: string, at: number, force: boolean): Promise<News | null> {
    const row = await this.row(owner);
    if (!row) return null;
    const watch = structuredClone(row.watch), found = settle(watch, at, { force, elsewhere: await this.elsewhere(row.projectId, owner) });
    const { projectId, writingId, eraId, title } = row, scope = { projectId, writingId, eraId, title, origin: 'live' as const };
    const cuts = await fileCuts(this.db, scope, found.cuts);
    await fileTurns(this.db, scope, found.turns);
    const next = { ...row, watch };
    await this.db.watches.put(next);
    this.remember(next); this.wait(next);
    const news: News = { projectId, writingId, cuts, turns: found.turns.length, draft: false, returned: [] };
    if (cuts.length || news.turns) this.tell(news);
    return news;
  }

  /** Say now what was still waiting to be sure: somebody is about to look at the drawer. */
  async settleBook(projectId: string, at: number): Promise<void> {
    const owners = await this.turn(async () => { const list: string[] = []; await this.db.watches.where('projectId').equals(projectId).each(row => { if (nextDue(row.watch) !== undefined) list.push(row.owner); }); return list; });
    for (const owner of owners) await this.settle(owner, at, true);
  }

  /** Keep the chapter as it is now, because somebody asked. */
  keep(projectId: string, writingId: string, eraId?: string, name?: string): Promise<string | null> {
    return this.turn(async () => {
      const owner = ownerOf(projectId, writingId, eraId), row = await this.row(owner);
      if (!row) return null;
      const watch = structuredClone(row.watch), draft = considerDraft(watch, 'manual');
      const key = `${owner}:${draft?.id ?? watch.draft?.id}`;
      if (draft) await fileDraft(this.db, { owner, projectId, writingId, eraId, title: row.title, origin: 'live' }, { ...draft, replaces: undefined }, row.gz);
      if (name !== undefined) await this.db.drafts.update(key, { name });
      const next = { ...row, watch };
      await this.db.watches.put(next); this.remember(next);
      return (await this.db.drafts.get(key)) ? key : null;
    });
  }

  /** Another window, or an import, changed the store. */
  forget(): void { this.rows.clear(); this.books.clear(); for (const timer of this.timers.values()) clearTimeout(timer); this.timers.clear(); }
}
