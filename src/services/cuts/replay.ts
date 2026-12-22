// What the versions Writer already keeps have to tell: the same engine that
// watches the keyboard, run over the past. Nothing is filed until the end, when
// it is known what came back later, here or in another chapter.

import { emptyWatch, observe, settle, type FoundCut, type FoundDraft, type Hand, type Turn, type Watch } from './engine';
import { fileCuts, fileDraft, fileTurns, ownerOf, pack, withoutPictures, type CutsDB } from './store';
import { readBlocks } from './text';

export interface ReplayScope { projectId: string; writingId: string; eraId?: string; title: string }
export interface ReplayTally { cuts: string[]; turns: number; drafts: number }

export class Replay {
  private readonly db: CutsDB;
  readonly scope: ReplayScope;
  private watch: Watch | undefined;
  private last = '';
  private lastHtml = '';
  private readonly cuts = new Map<string, FoundCut>();
  private readonly turns: Turn[] = [];
  private drafts: Array<{ draft: FoundDraft; html: string }> = [];
  private time = 0;

  /** Whether a sentence is in the book today, in any chapter: then it was not thrown away. */
  private readonly living: (hash: string) => boolean;

  constructor(db: CutsDB, scope: ReplayScope, living: (hash: string) => boolean) { this.db = db; this.scope = scope; this.living = living; }

  private take(found: { cuts: FoundCut[]; turns: Turn[]; draft?: FoundDraft }): void {
    for (const cut of found.cuts) this.cuts.set(cut.id, cut);
    this.turns.push(...found.turns);
    if (found.draft && this.last) {
      if (found.draft.replaces) this.drafts = this.drafts.filter(({ draft }) => draft.id !== found.draft!.replaces);
      this.drafts.push({ draft: { ...found.draft, replaces: undefined }, html: this.last });
    }
  }

  async step(html: string, at: number, by?: Hand): Promise<void> {
    if (this.watch && html === this.lastHtml) return;
    const lean = await withoutPictures(this.db, html), blocks = readBlocks(lean);
    // Two versions filed in the same instant still come one after the other.
    this.time = Math.max(at, this.time + 1);
    this.watch ??= emptyWatch(this.time);
    this.take(observe(this.watch, blocks, this.time, { by, elsewhere: this.living }));
    this.last = lean; this.lastHtml = html;
  }

  /** `gone`: the chapter itself was deleted, on that date. */
  async end(gone?: number): Promise<ReplayTally> {
    if (!this.watch) return { cuts: [], turns: 0, drafts: 0 };
    const sure = { force: true, elsewhere: this.living };
    this.take(settle(this.watch, this.time, sure));
    const { owner, base } = { owner: ownerOf(this.scope.projectId, this.scope.writingId, this.scope.eraId), base: this.scope };
    if (gone !== undefined) {
      const time = Math.max(gone, this.time + 60 * 60_000);
      this.take(observe(this.watch, [], time, { elsewhere: this.living })); this.take(settle(this.watch, time, sure));
    }
    const kept = [...this.cuts.values()].filter(cut => cut.hashes.filter(hash => !this.living(hash)).length > cut.hashes.length * 0.3);
    const ids = await fileCuts(this.db, { ...base, origin: gone === undefined ? 'history' : 'deleted' }, kept);
    await fileTurns(this.db, base, this.turns);
    for (const { draft, html } of this.drafts) await fileDraft(this.db, { ...base, owner, origin: 'history' }, draft, await pack(html));
    return { cuts: ids, turns: this.turns.length, drafts: this.drafts.length };
  }
}
