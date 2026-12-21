// The book up to a page, for somebody who has not gone further: a reader, or a
// character who has not lived the rest. What comes later is not in the result in
// any form: neither its text nor its titles nor how much of it there is.
import type { StoryBook, StoryScene } from './scenes';

/** A place in the book, its own paragraph included. Without a paragraph, the end of the scene or chapter. */
export type StoryPoint = { sceneId: string; paragraph?: number } | { writingId: string; paragraph?: number };

export interface StoryPlace { order: number; paragraph: number }
export interface StoryPast {
  /** What has been read, in order. The last scene is cut at the point. */
  scenes: readonly StoryScene[];
  at: { sceneId: string; writingId: string; paragraph: number };
}

/** Where a point falls. Throws when the book has no such place. */
export function placeOf(book: StoryBook, point: StoryPoint): StoryPlace {
  const inside = 'sceneId' in point ? book.scenes.filter(({ id }) => id === point.sceneId) : book.scenes.filter(({ writingId }) => writingId === point.writingId);
  if (!inside.length) throw new Error('story_point_missing');
  const scene = point.paragraph === undefined ? inside.at(-1)! : [...inside].reverse().find(({ paragraphs }) => paragraphs[0].index <= point.paragraph!) ?? inside[0];
  const last = scene.paragraphs.at(-1)!.index;
  return { order: scene.order, paragraph: point.paragraph === undefined ? last : Math.min(last, point.paragraph) };
}

export function until(book: StoryBook, point: StoryPoint): StoryPast {
  const place = placeOf(book, point);
  const scenes = book.scenes.slice(0, place.order + 1).map((scene) => {
    const paragraphs = (scene.order < place.order ? scene.paragraphs : scene.paragraphs.filter(({ index }) => index <= place.paragraph)).map((paragraph) => Object.freeze({ ...paragraph }));
    return Object.freeze({ ...scene, paragraphs: Object.freeze(paragraphs) as unknown as StoryScene['paragraphs'] });
  });
  const last = scenes[place.order];
  return Object.freeze({ scenes: Object.freeze(scenes), at: Object.freeze({ sceneId: last.id, writingId: last.writingId, paragraph: place.paragraph }) });
}
