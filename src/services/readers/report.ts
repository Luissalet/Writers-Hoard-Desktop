// The reading as data and as a text: what happened to the readers, where and in
// whose words. For an agent, for another app and for a page to keep.
import { FINDING_KINDS, type Finding, type Place, type Voice } from './findings';
import type { SceneChange } from './compare';
import type { ReadersView } from './store';
import type { MarkLine } from './compare';
import { ROOM_WORDS, type RoomWords } from './words';

const round = (value: number) => Math.round(value * 100) / 100;
export const nameIn = (view: Pick<ReadersView, 'readers'>) => (id: string) => view.readers.find((reader) => reader.id === id)?.name ?? '';

const spot = (view: ReadersView, place: Place) => {
  const scene = view.book.scenes[place.order];
  return { writingId: place.writingId, sceneId: place.sceneId, chapter: scene?.title ?? '', number: scene?.chapter ?? null, scene: (scene?.n ?? 0) + 1, paragraph: place.paragraph, quote: place.quote };
};

export function findingRow(view: ReadersView, finding: Finding, words: RoomWords = ROOM_WORDS.en) {
  const name = nameIn(view), said = (voice: Voice) => ({ reader: name(voice.readerId), says: voice.text || undefined, ...spot(view, voice) });
  return {
    id: finding.id, kind: finding.kind, what: words.find(finding, name), readers: finding.readers.map(name), others: finding.others.map(name), at: spot(view, finding.place),
    names: finding.names, toParagraph: finding.to, voices: finding.voices.map(said),
    clues: finding.clues?.map((clue) => ({ ...said(clue), scenesBefore: clue.scenes, wordsBefore: clue.words, sure: clue.sure })), against: finding.against?.length ? finding.against.map(said) : undefined,
    forgotBy: finding.gone?.length ? finding.gone.map(name) : undefined, bookNotFinished: finding.waiting,
    ...(view.dismissed[finding.id] === undefined ? {} : { putAway: true, why: view.dismissed[finding.id] || undefined }),
  };
}

export function curveRows(view: ReadersView, writingId?: string) {
  const name = nameIn(view), by = (values: Record<string, number>) => Object.fromEntries(Object.entries(values).map(([id, value]) => [name(id), round(value)]));
  return view.curves.filter((row) => !writingId || row.writingId === writingId).map((row) => {
    const scene = view.book.scenes[row.order];
    return { sceneId: row.sceneId, chapter: scene.title, number: scene.chapter, scene: scene.n + 1, words: row.words, interest: row.interest && round(row.interest.mean), followed: row.followed && round(row.followed.mean), interestBy: row.interest && by(row.interest.by), followedBy: row.followed && by(row.followed.by), beforeTheChange: row.old || undefined };
  });
}

export function changeRow(view: ReadersView, change: SceneChange) {
  const name = nameIn(view), scene = view.book.scenes[change.order], lines = (list: readonly MarkLine[]) => list.map(({ quote, text, paragraph }) => ({ quote, says: text, paragraph }));
  return {
    sceneId: change.sceneId, chapter: scene.title, scene: scene.n + 1, interest: round(change.interest), followed: round(change.followed),
    readers: change.readers.map((row) => ({ reader: name(row.readerId), before: row.before.pull, now: row.now.pull, noLonger: lines(row.gone), still: lines(row.still), fresh: lines(row.fresh) })),
  };
}

/** The whole reading as a page: by kind, each thing with its words and who says it. */
export function reportText(view: ReadersView, title: string, words: RoomWords): string {
  const name = nameIn(view), out = [`# ${title}`, ''], read = view.group.filter(({ steps }) => steps.some(({ entry }) => entry));
  const where = (place: Place) => { const scene = view.book.scenes[place.order]; return scene ? words.scene(scene.title || words.untitled, scene.n) : ''; };
  const quote = (text: string) => (text ? ` «${text}»` : '');
  for (const { reader, steps } of read) out.push(`- **${reader.name}**: ${words.group.read(steps.filter(({ entry }) => entry).length, steps.length)}${view.left[reader.id] ? `, ${words.group.leaves(view.book.scenes.find(({ id }) => id === view.left[reader.id])?.title ?? '')}` : ''}`);
  if (view.changes.length) {
    out.push('', `## ${words.changed}`, '');
    for (const change of view.changes) {
      const gone = change.readers.reduce((sum, row) => sum + row.gone.length, 0), fresh = change.readers.reduce((sum, row) => sum + row.fresh.length, 0), scene = view.book.scenes[change.order];
      out.push(`- ${words.scene(scene.title || words.untitled, scene.n)}. ${[gone && words.better(gone), fresh && words.worse(fresh), !gone && !fresh && words.same].filter(Boolean).join('. ')}`);
    }
  }
  for (const kind of FINDING_KINDS) {
    const list = view.findings.filter((finding) => finding.kind === kind);
    if (!list.length) continue;
    out.push('', `## ${words.kinds[kind]}`, '');
    for (const finding of list) {
      out.push(`- ${words.find(finding, name)}. ${where(finding.place)}${quote(finding.place.quote)}`);
      for (const clue of finding.clues ?? []) out.push(`  - ${name(clue.readerId)}, ${words.ahead(clue.scenes, clue.quote)}: ${clue.text}`);
      if (!finding.clues) for (const voice of [...finding.voices, ...(finding.kind === 'split' ? finding.against ?? [] : [])]) if (voice.text) out.push(`  - ${name(voice.readerId)}: ${voice.text}`);
    }
  }
  return `${out.join('\n')}\n`;
}
